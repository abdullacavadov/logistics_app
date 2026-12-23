<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\PhoneVerificationService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use RuntimeException;

class AuthController extends Controller
{
    private const LOGIN_IDENTIFIER_MAX_ATTEMPTS = 10;
    private const LOGIN_IP_MAX_ATTEMPTS = 60;
    private const LOGIN_DECAY_SECONDS = 600;

    public function register(Request $request, PhoneVerificationService $verification)
    {
        $data = $request->validate([
            'name' => 'required|string|max:150',
            'phone' => ['required', 'string', 'regex:/^\\+[1-9][0-9]{7,14}$/', 'unique:users,phone'],
            'email' => 'nullable|email|max:190|unique:users,email',
            'password' => 'required|string|min:8|confirmed',
            'country_id' => 'required|integer|exists:countries,id',
            'role' => 'required|in:shipper,carrier,forwarder,business_owner',
            'terms' => 'accepted',
        ]);

        $user = DB::transaction(function () use ($data) {
            $user = User::create([
                'name' => $data['name'],
                'phone' => $data['phone'],
                'email' => isset($data['email']) ? strtolower(trim($data['email'])) : null,
                'password' => $data['password'],
                'country_id' => $data['country_id'],
                'terms_accepted_at' => now(),
            ]);

            DB::table('user_roles')->insert([
                'user_id' => $user->id,
                'role' => $data['role'],
            ]);

            return $user;
        });

        try {
            $challenge = $verification->issue($user);
        } catch (RuntimeException $exception) {
            return response()->json([
                'error' => ['code' => 'send_limit_reached', 'message' => 'Təsdiq SMS-i üçün gündəlik limit bitib.'],
            ], 429);
        }

        return response()->json([
            'data' => [
                'requires_phone_verification' => true,
                'verification_id' => $challenge['verification_id'],
                'phone_masked' => $challenge['phone_masked'],
                'expires_at' => $challenge['expires_at'],
            ],
            'message' => $challenge['sms_sent']
                ? 'Təsdiq kodu telefon nömrənizə göndərildi.'
                : 'SMS göndərilmədi. Yenidən göndərmə funksiyasından istifadə edin.',
        ], $challenge['sms_sent'] ? 202 : 503);
    }

    public function login(Request $request, PhoneVerificationService $verification)
    {
        $data = $request->validate([
            'login' => 'required|string',
            'password' => 'required|string',
        ]);

        $field = filter_var($data['login'], FILTER_VALIDATE_EMAIL) ? 'email' : 'phone';
        $loginValue = $field === 'email'
            ? strtolower(trim($data['login']))
            : '+' . preg_replace('/\\D+/', '', $data['login']);

        // Scope failed attempts to the IP + account identifier pair. A shared
        // office/mobile-network IP must not lock every unrelated user out.
        $identifierKey = 'auth-login:identifier:' . hash('sha256', $request->ip() . '|' . $field . '|' . $loginValue);
        $ipKey = 'auth-login:ip:' . hash('sha256', (string) $request->ip());

        if (
            RateLimiter::tooManyAttempts($identifierKey, self::LOGIN_IDENTIFIER_MAX_ATTEMPTS)
            || RateLimiter::tooManyAttempts($ipKey, self::LOGIN_IP_MAX_ATTEMPTS)
        ) {
            $retryAfter = max(
                RateLimiter::availableIn($identifierKey),
                RateLimiter::availableIn($ipKey)
            );

            return response()->json([
                'error' => [
                    'code' => 'too_many_attempts',
                    'message' => 'Çox sayda uğursuz giriş cəhdi qeydə alınıb. Bir neçə dəqiqə sonra yenidən cəhd edin.',
                    'retry_after' => $retryAfter,
                ],
            ], 429)->header('Retry-After', (string) $retryAfter);
        }

        $user = User::where($field, $loginValue)->first();

        // Preserve support for older phone values stored with common punctuation.
        if (!$user && $field === 'phone') {
            $normalizedDigits = preg_replace('/\\D+/', '', $data['login']);
            $user = User::whereRaw(
                "REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(phone, ' ', ''), '-', ''), '(', ''), ')', ''), '+', '') = ?",
                [$normalizedDigits]
            )->first();
        }

        if (!$user || $user->is_blocked || !$user->password || !Hash::check($data['password'], $user->password)) {
            RateLimiter::hit($identifierKey, self::LOGIN_DECAY_SECONDS);
            RateLimiter::hit($ipKey, self::LOGIN_DECAY_SECONDS);

            return response()->json([
                'error' => [
                    'code' => 'invalid_credentials',
                    'message' => 'Giriş məlumatları yanlışdır',
                ],
            ], 401);
        }

        // Correct credentials reset this account/IP pair immediately, even if
        // the account still needs phone verification.
        RateLimiter::clear($identifierKey);

        if (!$user->phone_verified_at) {
            try {
                $challenge = $verification->issue($user);
            } catch (RuntimeException $exception) {
                return response()->json([
                    'error' => ['code' => 'send_limit_reached', 'message' => 'Təsdiq SMS-i üçün gündəlik limit bitib.'],
                ], 429);
            }

            return response()->json([
                'error' => [
                    'code' => 'phone_not_verified',
                    'message' => $challenge['sms_sent']
                        ? 'Daxil olmaq üçün telefon nömrənizi təsdiqləyin.'
                        : 'Telefon təsdiq SMS-i göndərilmədi. Kodu yenidən göndərin.',
                ],
                'data' => [
                    'verification_id' => $challenge['verification_id'],
                    'phone_masked' => $challenge['phone_masked'],
                    'expires_at' => $challenge['expires_at'],
                ],
            ], $challenge['sms_sent'] ? 403 : 503);
        }

        Auth::guard('web')->login($user);
        $request->session()->regenerate();

        return response()->json([
            'data' => ['user' => $user, 'roles' => $user->roles()],
        ]);
    }

    public function verifyPhone(Request $request, PhoneVerificationService $verification)
    {
        $data = $request->validate([
            'verification_id' => 'required|uuid',
            'code' => 'required|string|regex:/^[0-9]{4}$/',
        ]);

        try {
            $user = $verification->verify($data['verification_id'], $data['code']);
        } catch (RuntimeException $exception) {
            $code = $exception->getMessage();
            $messages = [
                'invalid_code' => 'Təsdiq kodu yanlışdır.',
                'attempt_limit_reached' => 'Cəhd limiti bitib. Yeni kod istəyin.',
                'verification_unavailable' => 'Təsdiq kodunun vaxtı bitib və ya artıq istifadə olunub.',
            ];

            return response()->json([
                'error' => [
                    'code' => $code,
                    'message' => $messages[$code] ?? 'Telefon nömrəsini təsdiqləmək mümkün olmadı.',
                ],
            ], 422);
        }

        Auth::guard('web')->login($user);
        $request->session()->regenerate();

        return response()->json([
            'data' => ['user' => $user, 'roles' => $user->roles()],
            'message' => 'Telefon nömrəsi təsdiqləndi.',
        ]);
    }

    public function resendPhoneCode(Request $request, PhoneVerificationService $verification)
    {
        $data = $request->validate(['verification_id' => 'required|uuid']);

        try {
            $challenge = $verification->resend($data['verification_id']);
        } catch (RuntimeException $exception) {
            $code = $exception->getMessage();
            $messages = [
                'verification_unavailable' => 'Təsdiq sessiyası tapılmadı və ya vaxtı bitib.',
                'send_limit_reached' => 'Kod göndərmə limiti bitib.',
            ];
            $retryAfter = null;

            if ($code === 'resend_too_soon') {
                $challenge = DB::table('phone_verification_challenges')
                    ->where('verification_id', $data['verification_id'])
                    ->whereNull('consumed_at')
                    ->first();
                $retryAfter = $challenge
                    ? max(1, 60 - (int) now()->diffInSeconds($challenge->last_sent_at))
                    : 0;
            }

            return response()->json([
                'error' => [
                    'code' => $code,
                    'message' => $code === 'resend_too_soon'
                        ? "Yeni kod istəməzdən əvvəl {$retryAfter} saniyə gözləyin."
                        : ($messages[$code] ?? 'Yeni kod göndərilmədi.'),
                    'retry_after' => $retryAfter,
                ],
            ], 429);
        }

        return response()->json([
            'data' => [
                'verification_id' => $challenge['verification_id'],
                'phone_masked' => $challenge['phone_masked'],
                'expires_at' => $challenge['expires_at'],
            ],
            'message' => $challenge['sms_sent'] ? 'Yeni kod göndərildi.' : 'SMS göndərilmədi. Bir qədər sonra yenidən cəhd edin.',
        ], $challenge['sms_sent'] ? 200 : 503);
    }

    public function me(Request $request)
    {
        return response()->json([
            'data' => ['user' => $request->user(), 'roles' => $request->user()->roles()],
        ]);
    }

    public function logout(Request $request)
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json(['data' => ['ok' => true]]);
    }
}
