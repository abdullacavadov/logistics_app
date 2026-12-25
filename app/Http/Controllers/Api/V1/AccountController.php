<?php

namespace App\\Http\\Controllers\\Api\\V1;

use App\\Http\\Controllers\\Controller;
use App\\Models\\User;
use App\\Services\\AccountOtpService;
use Illuminate\\Http\\Request;
use Illuminate\\Support\\Facades\\DB;
use Illuminate\\Support\\Facades\\Hash;
use Illuminate\\Validation\\Rule;

class AccountController extends Controller
{
    public function updateProfile(Request $request)
    {
        $user = $request->user();
        $data = $request->validate([
            'name' => 'required|string|max:150',
            'email' => ['nullable', 'email', 'max:190', Rule::unique('users', 'email')->ignore($user->id)],
        ]);

        $user->forceFill([
            'name' => trim($data['name']),
            'email' => isset($data['email']) && trim($data['email']) !== '' ? strtolower(trim($data['email'])) : null,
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

        $challenge = $otp->issue($request->user(), $data['phone'], 'phone_change');

        return response()->json([
            'data' => ['verification_id' => $challenge['verification_id'], 'phone_masked' => $challenge['phone_masked'], 'expires_at' => $challenge['expires_at']],
            'message' => $challenge['sms_sent'] ? 'Yeni nömrəyə təsdiq kodu göndərildi.' : 'SMS göndərilmədi. Yenidən cəhd edin.',
        ], $challenge['sms_sent'] ? 202 : 503);
    }

    public function verifyPhoneChange(Request $request, AccountOtpService $otp)
    {
        $data = $request->validate(['verification_id' => 'required|uuid', 'code' => 'required|string|regex:/^[0-9]{4}$/']);
        $user = $otp->verifyPhoneChange($request->user(), $data['verification_id'], $data['code']);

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
        $challenge = $otp->issuePasswordReset($data['phone']);

        return response()->json([
            'data' => ['verification_id' => $challenge['verification_id'], 'phone_masked' => $challenge['phone_masked'], 'expires_at' => $challenge['expires_at']],
            'message' => 'Əgər bu nömrə hesabla əlaqəlidirsə, təsdiq kodu SMS ilə göndərilib.',
        ], 200);
    }

    public function resetPassword(Request $request, AccountOtpService $otp)
    {
        $data = $request->validate([
            'verification_id' => 'required|uuid',
            'code' => 'required|string|regex:/^[0-9]{4}$/',
            'password' => 'required|string|min:8|confirmed',
        ]);

        $otp->resetPassword($data['verification_id'], $data['code'], $data['password']);

        return response()->json(['message' => 'Şifrə yeniləndi. Yeni şifrə ilə daxil ola bilərsiniz.']);
    }
}
