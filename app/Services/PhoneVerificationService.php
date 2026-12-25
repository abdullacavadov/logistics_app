<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use RuntimeException;

class PhoneVerificationService
{
    public function __construct(private PostaGuverciniSmsService $sms) {}

    public function issue(User $user): array
    {
        if (!RateLimiter::attempt('phone-verification:' . $user->id, 5, fn () => true, 86400)) {
            throw new RuntimeException('send_limit_reached');
        }

        $code = (string) random_int(1000, 9999);
        $verificationId = (string) Str::uuid();
        $now = now();

        DB::transaction(function () use ($user, $code, $verificationId, $now) {
            DB::table('phone_verification_challenges')
                ->where('user_id', $user->id)
                ->whereNull('consumed_at')
                ->update(['consumed_at' => $now, 'updated_at' => $now]);

            DB::table('phone_verification_challenges')->insert([
                'verification_id' => $verificationId,
                'user_id' => $user->id,
                'code_hash' => Hash::make($code),
                'attempts' => 0,
                'send_count' => 1,
                'last_sent_at' => $now,
                'expires_at' => $now->copy()->addMinutes(5),
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        });

        $providerMessageId = null;
        $sent = false;
        try {
            $providerMessageId = $this->sms->sendOtp((string) $user->phone, $code);
            $sent = true;
        } catch (\Throwable $exception) {
            // The provider service emits a sanitized diagnostic. Never log OTP,
            // phone number, public/private keys, or the full request URL here.
            Log::warning('Phone verification SMS delivery failed.', [
                'exception_class' => get_class($exception),
                'reason' => str_starts_with($exception->getMessage(), 'PG365 ')
                    ? $exception->getMessage()
                    : 'Unexpected SMS provider error.',
            ]);
        }

        if ($sent) {
            DB::table('phone_verification_challenges')
                ->where('verification_id', $verificationId)
                ->update(['provider_message_id' => $providerMessageId, 'updated_at' => now()]);
        }

        return [
            'verification_id' => $verificationId,
            'phone_masked' => $this->maskPhone((string) $user->phone),
            'expires_at' => $now->copy()->addMinutes(5)->toISOString(),
            'sms_sent' => $sent,
        ];
    }

    public function resend(string $verificationId): array
    {
        $code = (string) random_int(1000, 9999);
        $challenge = DB::transaction(function () use ($verificationId, $code) {
            $challenge = DB::table('phone_verification_challenges')
                ->where('verification_id', $verificationId)
                ->lockForUpdate()
                ->first();

            if (!$challenge || $challenge->consumed_at || now()->greaterThan($challenge->expires_at)) {
                throw new RuntimeException('verification_unavailable');
            }
            // Avoid Carbon's version-dependent signed diff behavior and keep
            // the server's cooldown response bounded to the intended 60 seconds.
            $lastSentAt = \\Illuminate\\Support\\Carbon::parse($challenge->last_sent_at)->getTimestamp();
            $elapsedSeconds = max(0, now()->getTimestamp() - $lastSentAt);
            if ($elapsedSeconds < 60) {
                throw new RuntimeException('resend_too_soon:' . (60 - $elapsedSeconds));
            }
            if ($challenge->send_count >= 5 || !RateLimiter::attempt(
                'phone-verification:' . $challenge->user_id,
                5,
                fn () => true,
                86400
            )) {
                throw new RuntimeException('send_limit_reached');
            }

            DB::table('phone_verification_challenges')->where('id', $challenge->id)->update([
                'code_hash' => Hash::make($code),
                'attempts' => 0,
                'send_count' => $challenge->send_count + 1,
                'provider_message_id' => null,
                'last_sent_at' => now(),
                'expires_at' => now()->addMinutes(5),
                'updated_at' => now(),
            ]);

            // Return the pre-rotation challenge snapshot. If SMS delivery fails,
            // restore the previous hash so a code that the user already has remains valid.
            return $challenge;
        });

        $user = User::findOrFail($challenge->user_id);
        $sent = false;
        try {
            $providerMessageId = $this->sms->sendOtp((string) $user->phone, $code);
            $sent = true;
            DB::table('phone_verification_challenges')
                ->where('id', $challenge->id)
                ->update(['provider_message_id' => $providerMessageId, 'updated_at' => now()]);
        } catch (\Throwable $exception) {
            Log::warning('Phone verification SMS resend failed.', [
                'exception_class' => get_class($exception),
                'reason' => str_starts_with($exception->getMessage(), 'PG365 ')
                    ? $exception->getMessage()
                    : 'Unexpected SMS provider error.',
            ]);
        }

        return [
            'verification_id' => $verificationId,
            'phone_masked' => $this->maskPhone((string) $user->phone),
            'expires_at' => $sent ? now()->addMinutes(5)->toISOString() : $challenge->expires_at,
            'sms_sent' => $sent,
        ];
    }

    public function verify(string $verificationId, string $code): User
    {
        $result = DB::transaction(function () use ($verificationId, $code) {
            $challenge = DB::table('phone_verification_challenges')
                ->where('verification_id', $verificationId)
                ->lockForUpdate()
                ->first();

            if (!$challenge || $challenge->consumed_at || now()->greaterThan($challenge->expires_at)) {
                return ['error' => 'verification_unavailable'];
            }
            if ($challenge->attempts >= 5) {
                return ['error' => 'attempt_limit_reached'];
            }

            if (!Hash::check($code, $challenge->code_hash)) {
                DB::table('phone_verification_challenges')
                    ->where('id', $challenge->id)
                    ->increment('attempts');
                return ['error' => 'invalid_code'];
            }

            DB::table('phone_verification_challenges')->where('id', $challenge->id)->update([
                'consumed_at' => now(),
                'updated_at' => now(),
            ]);

            $user = User::lockForUpdate()->findOrFail($challenge->user_id);
            $user->forceFill(['phone_verified_at' => now()])->save();

            return ['user' => $user];
        });

        if (isset($result['error'])) {
            throw new RuntimeException($result['error']);
        }

        return $result['user'];
    }

    private function maskPhone(string $phone): string
    {
        $digits = preg_replace('/\D+/', '', $phone);
        if (strlen($digits) <= 4) return '••••';
        return '+' . substr($digits, 0, 3) . str_repeat('•', max(3, strlen($digits) - 5)) . substr($digits, -2);
    }
}
