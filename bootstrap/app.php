<?php

use Illuminate\\Foundation\\Application;
use Illuminate\\Foundation\\Configuration\\Exceptions;
use Illuminate\\Foundation\\Configuration\\Middleware;
use Illuminate\\Http\\Request;
use Illuminate\\Auth\\AuthenticationException;
use Illuminate\\Auth\\Access\\AuthorizationException;
use Illuminate\\Database\\Eloquent\\ModelNotFoundException;
use Illuminate\\Validation\\ValidationException;
use Symfony\\Component\\HttpKernel\\Exception\\HttpExceptionInterface;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->statefulApi();
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->render(function (\\Throwable $exception, Request $request) {
            if (!$request->is('api/*') || !$request->expectsJson() || $exception instanceof ValidationException) {
                return null;
            }

            $status = match (true) {
                $exception instanceof AuthenticationException => 401,
                $exception instanceof AuthorizationException => 403,
                $exception instanceof ModelNotFoundException => 404,
                $exception instanceof HttpExceptionInterface => $exception->getStatusCode(),
                default => 500,
            };

            $message = match ($status) {
                401 => 'Sessiyanız başa çatıb. Davam etmək üçün yenidən daxil olun.',
                403 => 'Bu əməliyyatı yerinə yetirmək üçün icazəniz yoxdur.',
                404 => 'Axtardığınız məlumat tapılmadı.',
                419 => 'Sessiyanın vaxtı bitib. Səhifəni yeniləyib yenidən cəhd edin.',
                429 => 'Çox sayda sorğu göndərildi. Bir qədər gözləyib yenidən cəhd edin.',
                default => 'Gözlənilməz xəta baş verdi. Zəhmət olmasa, bir qədər sonra yenidən cəhd edin.',
            };

            return response()->json([
                'error' => [
                    'code' => 'http_' . $status,
                    'message' => $message,
                ],
            ], $status);
        });
    })->create();
