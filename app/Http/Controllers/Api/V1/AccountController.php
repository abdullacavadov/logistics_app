<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\AccountOtpService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use RuntimeException;

class AccountController extends Controller
{
    public function updateProfile(Request $request)
    {
        $user = $request->user();
        $data = $request->validate([
            'name' => 'required|string|max:150',
            'email' => ['nullable', 'email', 'max:190', Rule::unique('users', 'email')->ignore($user->id)],
        ]);

        $email = isset($data['email']) && trim($data['email']) !== '' ? strtolower(trim($data['email'])) : null;
        $emailChanged = $email !== $user->email;

        $user->forceFill([
            'name' => trim($data['name']),
            'email' => $email,
            'email_verified_at' => $emailChanged ? null : $user->email_verified_at,
        ])->save();

        return response()->json(['data' => ['user' => $user, 'roles' => $user->roles()], 'message' => 'Profil məlumatları yeniləndi.']);
    }

    public function requestPhoneChange(Request $request, AccountOtpService $otp)
    {
        $data = $request->validate([
            'phone' => ['required', 'string', 'regex:/^\\+[1-9][0-9]{7,14}$/', Rule::unique('users', 'phone')->ignore($request->user()->id)],
        ]);

        if ($data['phone'] === $request->user()->phone) {
            return response()->json(['message' => 'Telefon nömrəsi dəyişməyib.']);
        }

        try {
            $challenge = $otp->issue($request->user(), $data['phone'], 'phone_change');
        } catch (RuntimeException $exception) {
            $limit = $this->otpLimitDetails($exception);
            return response()->json(['error' => ['code' => 'send_limit_reached', 'message' => $limit['message'], 'retry_after' => $limit['retry_after']]], 429, ['Retry-After' => (string) $limit['retry_after']]);
        }

        return response()->json([
            'data' => ['verification_id' => $challenge['verification_id'], 'phone_masked' => $challenge['phone_masked'], 'expires_at' => $challenge['expires_at']],
            'message' => $challenge['sms_sent'] ? 'Yeni nömrəyə təsdiq kodu göndərildi.' : 'SMS göndərilmədi. Yenidən cəhd edin.',
        ], $challenge['sms_sent'] ? 202 : 503);
    }

    public function verifyPhoneChange(Request $request, AccountOtpService $otp)
    {
        $data = $request->validate(['verification_id' => 'required|uuid', 'code' => 'required|string|regex:/^[0-9]{4}$/']);
        try {
            $user = $otp->verifyPhoneChange($request->user(), $data['verification_id'], $data['code']);
        } catch (RuntimeException $exception) {
            $code = $exception->getMessage();
            $messages = ['invalid_code' => 'Təsdiq kodu yanlışdır.', 'attempt_limit_reached' => 'Cəhd limiti bitib. Yeni kod istəyin.', 'verification_unavailable' => 'Təsdiq kodunun vaxtı bitib və ya artıq istifadə olunub.', 'phone_already_used' => 'Bu telefon nömrəsi başqa hesabda istifadə olunur.'];
            return response()->json(['error' => ['code' => $code, 'message' => $messages[$code] ?? 'Telefonu təsdiqləmək mümkün olmadı.']], 422);
        }

        return response()->json(['data' => ['user' => $user, 'roles' => $user->roles()], 'message' => 'Telefon nömrəsi dəyişdirildi və təsdiqləndi.']);
    }

    public function updatePassword(Request $request)
    {
        $data = $request->validate([
            'current_password' => 'required|string',
            'password' => 'required|string|min:8|confirmed',
        ]);

        $user = $request->user();
        if (!$user->password || !Hash::check($data['current_password'], $user->password)) {
            return response()->json(['error' => ['code' => 'current_password_invalid', 'message' => 'Cari şifrə yanlışdır.']], 422);
        }

        $user->forceFill(['password' => $data['password']])->save();

        return response()->json(['message' => 'Şifrə uğurla yeniləndi.']);
    }

    public function requestPasswordReset(Request $request, AccountOtpService $otp)
    {
        $data = $request->validate(['phone' => ['required', 'string', 'regex:/^\\+[1-9][0-9]{7,14}$/']]);
        try {
            $challenge = $otp->issuePasswordReset($data['phone']);
        } catch (RuntimeException $exception) {
            $limit = $this->otpLimitDetails($exception);
            return response()->json(['error' => ['code' => 'send_limit_reached', 'message' => $limit['message'], 'retry_after' => $limit['retry_after']]], 429, ['Retry-After' => (string) $limit['retry_after']]);
        }

        return response()->json([
            'data' => ['verification_id' => $challenge['verification_id'], 'phone_masked' => $challenge['phone_masked'], 'expires_at' => $challenge['expires_at']],
            'message' => 'Əgər bu nömrə hesabla əlaqəlidirsə, təsdiq kodu SMS ilə göndərilib.',
        ], 200);
    }

    private function otpLimitDetails(RuntimeException $exception): array
    {
        $retryAfter = 86400;
        if (str_starts_with($exception->getMessage(), 'send_limit_reached:')) {
            $retryAfter = max(1, (int) substr($exception->getMessage(), strlen('send_limit_reached:')));
        }
        $minutes = (int) ceil($retryAfter / 60);
        $message = $minutes >= 60
            ? 'SMS sorğusu limiti dolub. Təxminən ' . (int) ceil($minutes / 60) . ' saat sonra yenidən cəhd edin.'
            : 'SMS sorğusu limiti dolub. ' . $minutes . ' dəqiqə sonra yenidən cəhd edin.';
        return ['retry_after' => $retryAfter, 'message' => $message];
    }

    public function resendPasswordReset(Request $request, AccountOtpService $otp)
    {
        $data = $request->validate(['verification_id' => 'required|uuid']);

        try {
            $challenge = $otp->resendPasswordReset($data['verification_id']);
        } catch (RuntimeException $exception) {
            $code = $exception->getMessage();
            $retryAfter = null;
            if (str_starts_with($code, 'resend_too_soon:')) {
                $retryAfter = max(1, (int) substr($code, strlen('resend_too_soon:')));
            } elseif (str_starts_with($code, 'send_limit_reached:')) {
                $retryAfter = max(1, (int) substr($code, strlen('send_limit_reached:')));
            }

            $messages = [
                'verification_unavailable' => 'Təsdiq sessiyası tapılmadı və ya vaxtı bitib. Yeni kod istəyin.',
                'send_limit_reached' => 'Kod göndərmə limiti bitib.',
            ];
            return response()->json([
                'error' => [
                    'code' => str_starts_with($code, 'resend_too_soon:') ? 'resend_too_soon' : $code,
                    'message' => $retryAfter && $retryAfter < 86400
                        ? "Yeni kod istəməzdən əvvəl {$retryAfter} saniyə gözləyin."
                        : ($messages[$code] ?? 'Yeni kod göndərilmədi. Bir qədər sonra yenidən cəhd edin.'),
                    'retry_after' => $retryAfter,
                ],
            ], 429, $retryAfter ? ['Retry-After' => (string) $retryAfter] : []);
        }

        return response()->json([
            'data' => [
                'verification_id' => $challenge['verification_id'],
                'phone_masked' => $challenge['phone_masked'],
                'expires_at' => $challenge['expires_at'],
            ],
            'message' => $challenge['sms_sent']
                ? 'Yeni şifrə bərpa kodu SMS ilə göndərildi.'
                : 'SMS göndərilmədi. Əvvəlki kodunuz hələ etibarlıdır. Bir qədər sonra yenidən cəhd edin.',
            'error' => $challenge['sms_sent'] ? null : ['code' => 'sms_delivery_failed'],
        ], $challenge['sms_sent'] ? 200 : 503);
    }

    public function resetPassword(Request $request, AccountOtpService $otp)
    {
        $data = $request->validate([
            'verification_id' => 'required|uuid',
            'code' => 'required|string|regex:/^[0-9]{4}$/',
            'password' => 'required|string|min:8|confirmed',
        ]);

        try {
            $otp->resetPassword($data['verification_id'], $data['code'], $data['password']);
        } catch (RuntimeException $exception) {
            $code = $exception->getMessage();
            $messages = ['invalid_code' => 'Təsdiq kodu yanlışdır.', 'attempt_limit_reached' => 'Cəhd limiti bitib. Yeni kod istəyin.', 'verification_unavailable' => 'Təsdiq kodu yanlışdır, vaxtı bitib və ya istifadə olunub.'];
            return response()->json(['error' => ['code' => $code, 'message' => $messages[$code] ?? 'Şifrəni yeniləmək mümkün olmadı.']], 422);
        }

        return response()->json(['message' => 'Şifrə yeniləndi. Yeni şifrə ilə daxil ola bilərsiniz.']);
    }
}
