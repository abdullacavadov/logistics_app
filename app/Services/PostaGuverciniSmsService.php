<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;
use Throwable;

class PostaGuverciniSmsService
{
    /**
     * Sends a phone-verification SMS using the Figensoft Posta Güvercini SMS API v1.0.4.
     * Provider credentials and request settings are supplied through Laravel config,
     * which is populated from the server environment.
     */
    public function sendOtp(string $phone, string $code): ?string
    {
        $configuredUrl = trim((string) config('services.posta_guvercini.base_url'));
        $publicKey = trim((string) config('services.posta_guvercini.public_key'));
        $privateKey = trim((string) config('services.posta_guvercini.private_key'));

        if ($configuredUrl === '' || $publicKey === '' || $privateKey === '') {
            throw new RuntimeException('PG365 configuration incomplete: set PG365_API_URL, PG365_PUBLIC_KEY and PG365_PRIVATE_KEY.');
        }

        if (!str_starts_with(strtolower($configuredUrl), 'https://')) {
            throw new RuntimeException('PG365 configuration invalid: PG365_API_URL must use HTTPS.');
        }

        // Accept the provider host, /gateway/api base, or complete send endpoint.
        $endpointPath = '/gateway/api/sms/v1/message/send';
        $url = rtrim($configuredUrl, '/');
        if (!str_ends_with($url, $endpointPath)) {
            if (str_ends_with($url, '/gateway/api')) {
                $url .= '/sms/v1/message/send';
            } else {
                $url .= $endpointPath;
            }
        }
        $url .= (str_contains($url, '?') ? '&' : '?') . 'publicKey=' . urlencode($publicKey);

        $appName = trim((string) config('app.name', 'Application'));
        $otpTemplate = trim((string) config('services.posta_guvercini.otp_template', ''));
        if ($otpTemplate === '') {
            $otpTemplate = $appName . ' tesdiq kodu: {code}. Kod 5 deqiqe erzinde etibarlidir.';
        }
        $otpTemplate = str_replace('{app_name}', $appName, $otpTemplate);
        $message = str_replace('{code}', $code, $otpTemplate);

        $reportLabel = trim((string) config('services.posta_guvercini.report_label', ''));
        if ($reportLabel === '') {
            $reportLabel = $appName . ' phone verification';
        }

        $options = [
            'Encoding' => (string) config('services.posta_guvercini.encoding', 'LATIN'),
            'SmsType' => (string) config('services.posta_guvercini.sms_type', 'SMS'),
            'ReportLabel' => $reportLabel,
        ];

        $originator = trim((string) config('services.posta_guvercini.originator', ''));
        if ($originator !== '') {
            $options['Originator'] = $originator;
        }

        $purpose = trim((string) config('services.posta_guvercini.purpose', 'INF'));
        if ($purpose === '') {
            throw new RuntimeException('PG365 configuration invalid: PG_SMS_PURPOSE must not be empty.');
        }

        try {
            $response = Http::acceptJson()
                ->asJson()
                ->withToken($privateKey)
                ->timeout(15)
                ->post($url, [
                    'Text' => $message,
                    'Purpose' => $purpose,
                    'Options' => $options,
                    'Receivers' => [[
                        'Receiver' => preg_replace('/\D+/', '', $phone),
                    ]],
                ]);
        } catch (Throwable $exception) {
            // Do not log exception messages: HTTP client messages may contain credentials.
            Log::warning('PG365 SMS transport failure.', [
                'exception_class' => get_class($exception),
            ]);

            throw new RuntimeException('PG365 transport failure: ' . get_class($exception), 0, $exception);
        }

        if (!$response->successful()) {
            Log::warning('PG365 SMS HTTP request rejected.', [
                'http_status' => $response->status(),
            ]);

            throw new RuntimeException('PG365 HTTP error: ' . $response->status() . '.');
        }

        $payload = $response->json();
        if (!is_array($payload) || (int) ($payload['Status'] ?? 0) !== 200) {
            $diagnostics = [];
            $diagnosticKeys = ['Message', 'Description', 'Error', 'ErrorMessage', 'StatusMessage'];

            if (is_array($payload)) {
                foreach ($diagnosticKeys as $key) {
                    $value = $payload[$key] ?? null;

                    if (is_string($value) || is_numeric($value)) {
                        $safeValue = preg_replace('/\b\d{4,}\b/', '[redacted-number]', (string) $value);
                        $diagnostics[$key] = mb_substr((string) $safeValue, 0, 300);
                    }
                }
            }

            Log::warning('PG365 returned an unsuccessful provider status.', [
                'http_status' => $response->status(),
                'provider_status' => is_array($payload) ? ($payload['Status'] ?? null) : null,
                'provider_response_keys' => is_array($payload) ? array_keys($payload) : [],
                'provider_diagnostics' => $diagnostics,
            ]);

            throw new RuntimeException('PG365 provider status was unsuccessful.');
        }

        $accepted = data_get($payload, 'Result.ReceiversAccepted.0');

        return (string) $accepted['id'];
    }
}
