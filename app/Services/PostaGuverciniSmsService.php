<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use RuntimeException;

class PostaGuverciniSmsService
{
    /**
     * Sends one OTP SMS using the Figensoft Posta Güvercini SMS API v1.0.4.
     * Provider credentials and host are supplied only through server environment.
     */
    public function sendOtp(string $phone, string $code): ?string
    {
        $baseUrl = rtrim((string) config('services.posta_guvercini.base_url'), '/');
        $publicKey = (string) config('services.posta_guvercini.public_key');
        $privateKey = (string) config('services.posta_guvercini.private_key');

        if ($baseUrl === '' || $publicKey === '' || $privateKey === '') {
            throw new RuntimeException('Posta Güvercini SMS configuration is incomplete.');
        }

        if (!str_starts_with($baseUrl, 'https://')) {
            throw new RuntimeException('Posta Güvercini SMS API must use HTTPS.');
        }

        $message = str_replace('{code}', $code, (string) config(
            'services.posta_guvercini.otp_template',
            'LogisticsApp tesdiq kodu: {code}. Kod 5 deqiqe erzinde etibarlidir.'
        ));

        $options = [
            'Encoding' => (string) config('services.posta_guvercini.encoding', 'LATIN'),
            'SmsType' => 'SMS',
            'ReportLabel' => 'LogisticsApp phone verification',
        ];

        $originator = trim((string) config('services.posta_guvercini.originator', ''));
        if ($originator !== '') {
            $options['Originator'] = $originator;
        }

        $url = $baseUrl . '/gateway/api/sms/v1/message/send?publicKey=' . urlencode($publicKey);
        $response = Http::acceptJson()
            ->asJson()
            ->withToken($privateKey)
            ->timeout(15)
            ->post($url, [
                'Text' => $message,
                'Purpose' => 'OTP',
                'Options' => $options,
                'Receivers' => [[
                    'Receiver' => preg_replace('/\\D+/', '', $phone),
                ]],
            ]);

        if (!$response->successful()) {
            throw new RuntimeException('Posta Güvercini rejected the SMS request.');
        }

        $payload = $response->json();
        if (!is_array($payload) || (int) ($payload['Status'] ?? 0) !== 200) {
            throw new RuntimeException('Posta Güvercini returned an unsuccessful SMS status.');
        }

        $accepted = data_get($payload, 'Result.ReceiversAccepted.0');
        if (!is_array($accepted) || empty($accepted['id'])) {
            throw new RuntimeException('Posta Güvercini did not accept the OTP recipient.');
        }

        return (string) $accepted['id'];
    }
}
