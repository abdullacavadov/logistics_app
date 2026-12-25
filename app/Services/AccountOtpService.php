<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use RuntimeException;

class AccountOtpService
{
    public function __construct(private PostaGuverciniSmsService $sms) {}

    public function issue(?User $user, string $phone, string $purpose): array
    {
        // Versioned key avoids carrying stale counters from the earlier OTP implementation.
        // Include the target phone so an abandoned request for another number cannot
        // exhaust the current phone-change/reset attempt's allowance.
        $phoneKey = hash('sha256', $phone);
        $limitKey = 'account-otp:v2:' . $purpose . ':' . ($user?->id ?? 'guest') . ':' . $phoneKey;
        if (RateLimiter::tooManyAttempts($limitKey, 5)) {
            throw new RuntimeException('send_limit_reached:' . RateLimiter::availableIn($limitKey));
        }
        RateLimiter::hit($limitKey, 86400);

        $code = (string) random_int(1000, 9999);
        $verificationId = (string) Str::uuid();
        $now = now();

        DB::transaction(function () use ($user, $phone, $purpose, $code, $verificationId, $now) {
            DB::table('account_otp_challenges')->where('purpose', $purpose)
                ->when($user, fn ($query) => $query->where('user_id', $user->id), fn ($query) => $query->where('phone', $phone))
                ->whereNull('consumed_at')->update(['consumed_at' => $now, 'updated_at' => $now]);

            DB::table('account_otp_challenges')->insert([
                'verification_id' => $verificationId,
                'user_id' => $user?->id,
                'phone' => $phone,
                'purpose' => $purpose,
                'code_hash' => Hash::make($code),
                'attempts' => 0,
                'send_count' => 1,
                'last_sent_at' => $now,
                'expires_at' => $now->copy()->addMinutes(5),
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        });

        $sent = false;
        try {
            $this->sms->sendOtp($phone, $code);
            $sent = true;
        } catch (\Throwable $exception) {
            Log::warning('Account OTP SMS delivery failed.', ['purpose' => $purpose, 'exception_class' => get_class($exception)]);
        }

        return [
            'verification_id' => $verificationId,
            'phone_masked' => $this->maskPhone($phone),
            'expires_at' => $now->copy()->addMinutes(5)->toISOString(),
            'sms_sent' => $sent,
        ];
    }

    public function issuePasswordReset(string $phone): array
    {
        $user = User::where('phone', $phone)->whereNotNull('phone_verified_at')->first();
        // Keep the response shape identical to avoid revealing whether a phone is registered.
        if (!$user) {
            return ['verification_id' => (string) Str::uuid(), 'phone_masked' => $this->maskPhone($phone), 'expires_at' => now()->addMinutes(5)->toISOString(), 'sms_sent' => true];
        }
        return $this->issue($user, $phone, 'password_reset');
    }

    public function verifyPhoneChange(User $authenticatedUser, string $verificationId, string $code): User
    {
        $result = DB::transaction(function () use ($authenticatedUser, $verificationId, $code) {
            $challenge = DB::table('account_otp_challenges')->where('verification_id', $verificationId)->lockForUpdate()->first();
            if (!$challenge || $challenge->purpose !== 'phone_change' || (int) $challenge->user_id !== $authenticatedUser->id || $challenge->consumed_at || now()->greaterThan($challenge->expires_at)) {
                return ['error' => 'verification_unavailable'];
            }
            if ($challenge->attempts >= 5) return ['error' => 'attempt_limit_reached'];
            if (!Hash::check($code, $challenge->code_hash)) {
                DB::table('account_otp_challenges')->where('id', $challenge->id)->increment('attempts');
                return ['error' => 'invalid_code'];
            }
            if (User::where('phone', $challenge->phone)->where('id', '!=', $authenticatedUser->id)->exists()) {
                return ['error' => 'phone_already_used'];
            }
            DB::table('account_otp_challenges')->where('user_id', $authenticatedUser->id)->where('purpose', 'phone_change')->whereNull('consumed_at')->update(['consumed_at' => now(), 'updated_at' => now()]);
            $user = User::lockForUpdate()->findOrFail($authenticatedUser->id);
            $user->forceFill(['phone' => $challenge->phone, 'phone_verified_at' => now()])->save();
            return ['user' => $user];
        });

        if (isset($result['error'])) throw new RuntimeException($result['error']);
        return $result['user'];
    }

    public function resendPasswordReset(string $verificationId): array
    {
        $code = (string) random_int(1000, 9999);

        $result = DB::transaction(function () use ($verificationId, $code) {
            $challenge = DB::table('account_otp_challenges')
                ->where('verification_id', $verificationId)
                ->lockForUpdate()
                ->first();

            if (!$challenge || $challenge->purpose !== 'password_reset' || $challenge->consumed_at || now()->greaterThan($challenge->expires_at)) {
                throw new RuntimeException('verification_unavailable');
            }
            if ($challenge->send_count >= 5) {
                throw new RuntimeException('send_limit_reached:86400');
            }
            // Carbon's diffInSeconds may be signed (and fractional) across versions.
            // Use timestamps and clamp future DB timestamps to avoid reporting an
            // incorrect multi-minute cooldown to the client.
            $lastSentAt = \\Illuminate\\Support\\Carbon::parse($challenge->last_sent_at)->getTimestamp();
            $elapsedSeconds = max(0, now()->getTimestamp() - $lastSentAt);
            if ($elapsedSeconds < 60) {
                throw new RuntimeException('resend_too_soon:' . (60 - $elapsedSeconds));
            }

            // Keep the current OTP valid if the provider fails. Only rotate the hash
            // after the provider has accepted the replacement SMS.
            DB::table('account_otp_challenges')->where('id', $challenge->id)->update([
                'send_count' => $challenge->send_count + 1,
                'last_sent_at' => now(),
                'updated_at' => now(),
            ]);

            $sent = false;
            try {
                $this->sms->sendOtp((string) $challenge->phone, $code);
                $sent = true;
            } catch (\Throwable $exception) {
                Log::warning('Password reset OTP resend failed.', [
                    'exception_class' => get_class($exception),
                ]);
            }

            if ($sent) {
                DB::table('account_otp_challenges')->where('id', $challenge->id)->update([
                    'code_hash' => Hash::make($code),
                    'attempts' => 0,
                    'expires_at' => now()->addMinutes(5),
                    'updated_at' => now(),
                ]);
            }

            return [
                'verification_id' => $verificationId,
                'phone_masked' => $this->maskPhone((string) $challenge->phone),
                'expires_at' => ($sent ? now()->addMinutes(5) : \Illuminate\Support\Carbon::parse($challenge->expires_at))->toISOString(),
                'sms_sent' => $sent,
                'retry_after' => 60,
            ];
        });

        return $result;
    }

    public function resetPassword(string $verificationId, string $code, string $password): void
    {
        $result = DB::transaction(function () use ($verificationId, $code, $password) {
            $challenge = DB::table('account_otp_challenges')->where('verification_id', $verificationId)->lockForUpdate()->first();
            if (!$challenge || $challenge->purpose !== 'password_reset' || $challenge->consumed_at || now()->greaterThan($challenge->expires_at)) {
                return ['error' => 'verification_unavailable'];
            }
            if ($challenge->attempts >= 5) return ['error' => 'attempt_limit_reached'];
            if (!Hash::check($code, $challenge->code_hash)) {
                DB::table('account_otp_challenges')->where('id', $challenge->id)->increment('attempts');
                return ['error' => 'invalid_code'];
            }
            $user = User::lockForUpdate()->findOrFail($challenge->user_id);
            $user->forceFill(['password' => $password])->save();
            DB::table('account_otp_challenges')->where('user_id', $user->id)->where('purpose', 'password_reset')->whereNull('consumed_at')->update(['consumed_at' => now(), 'updated_at' => now()]);
            return ['ok' => true];
        });

        if (isset($result['error'])) throw new RuntimeException($result['error']);
    }

    private function maskPhone(string $phone): string
    {
        $digits = preg_replace('/\\D+/', '', $phone);
        return strlen($digits) <= 4 ? '••••' : '+' . substr($digits, 0, 3) . str_repeat('•', max(3, strlen($digits) - 5)) . substr($digits, -2);
    }
}
