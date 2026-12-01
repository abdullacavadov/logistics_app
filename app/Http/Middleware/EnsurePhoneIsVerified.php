<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsurePhoneIsVerified
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user && !$user->phone_verified_at) {
            return response()->json([
                'error' => [
                    'code' => 'phone_not_verified',
                    'message' => 'Davam etmək üçün telefon nömrənizi təsdiqləyin.',
                ],
            ], 403);
        }

        return $next($request);
    }
}
