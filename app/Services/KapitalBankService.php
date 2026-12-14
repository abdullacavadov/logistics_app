<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class KapitalBankService
{
    private function baseUrl(): string
    {
        $url = rtrim((string) config('services.kapital_bank.base_url'), '/');
        $username = (string) config('services.kapital_bank.username');
        $password = (string) config('services.kapital_bank.password');

        if ($url === '' || $username === '' || $password === '') {
            throw new RuntimeException('Kapital Bank E-commerce configuration is incomplete.');
        }

        if (!str_starts_with($url, 'https://')) {
            throw new RuntimeException('Kapital Bank API must use HTTPS.');
        }

        return $url;
    }

    private function request()
    {
        return Http::withBasicAuth(
            (string) config('services.kapital_bank.username'),
            (string) config('services.kapital_bank.password')
        )->acceptJson()->asJson()->timeout(30);
    }

    public function createOrder(array $order): array
    {
        if (($order['currency'] ?? null) !== 'USD') {
            throw new RuntimeException('Only USD orders are allowed.');
        }

        $response = $this->request()->post($this->baseUrl() . '/order', ['order' => $order]);
        $payload = $response->json();

        if (!$response->successful() || !is_array($payload) || empty($payload['order']['id']) || empty($payload['order']['password'])) {
            // Log only non-sensitive diagnostics; never log the full provider response.
            $errorCode = data_get($payload, 'error.code')
                ?? data_get($payload, 'errorCode')
                ?? data_get($payload, 'code');
            $errorMessage = data_get($payload, 'error.description')
                ?? data_get($payload, 'error.message')
                ?? data_get($payload, 'errorDescription')
                ?? data_get($payload, 'message');

            Log::error('Kapital Bank order creation was rejected or returned an invalid response.', [
                'http_status' => $response->status(),
                'error_code' => is_scalar($errorCode) ? (string) $errorCode : null,
                'error_message' => is_scalar($errorMessage) ? mb_substr((string) $errorMessage, 0, 500) : null,
                'response_is_json' => is_array($payload),
                'response_top_level_keys' => is_array($payload) ? array_slice(array_keys($payload), 0, 20) : [],
            ]);

            $details = 'HTTP ' . $response->status();
            if (is_scalar($errorCode) && (string) $errorCode !== '') $details .= ', code ' . (string) $errorCode;
            if (is_scalar($errorMessage) && (string) $errorMessage !== '') $details .= ': ' . mb_substr((string) $errorMessage, 0, 300);

            throw new RuntimeException('Kapital Bank could not create the payment order (' . $details . ').');
        }

        return $payload['order'];
    }

    public function buildHppUrl(string $hppUrl, string|int $orderId, string $orderPassword): string
    {
        $parts = parse_url($hppUrl);

        if (
            $parts === false
            || ($parts['scheme'] ?? null) !== 'https'
            || empty($parts['host'])
        ) {
            throw new RuntimeException('Kapital Bank returned an invalid HPP URL.');
        }

        $query = [];
        if (!empty($parts['query'])) {
            parse_str($parts['query'], $query);
        }

        $query['id'] = (string) $orderId;
        $query['password'] = $orderPassword;

        $url = $parts['scheme'] . '://' . $parts['host'];
        if (isset($parts['port'])) {
            $url .= ':' . $parts['port'];
        }
        $url .= $parts['path'] ?? '';

        return $url . '?' . http_build_query($query, '', '&', PHP_QUERY_RFC3986);
    }

    public function setSourceToken(string|int $orderId, string $orderPassword, string|int $storedTokenId): array
    {
        $url = $this->baseUrl() . '/order/' . rawurlencode((string) $orderId)
            . '/set-src-token?password=' . urlencode($orderPassword);

        $storedId = ctype_digit((string) $storedTokenId)
            ? (int) $storedTokenId
            : (string) $storedTokenId;

        $response = $this->request()->post($url, [
            'order' => ['initiationEnvKind' => 'Server'],
            'token' => ['storedId' => $storedId],
        ]);

        $payload = $response->json();
        if (!$response->successful() || !is_array($payload) || !isset($payload['order'])) {
            throw new RuntimeException('Kapital Bank could not attach the saved card token.');
        }

        return $payload;
    }

    public function executeRecurring(string|int $orderId): array
    {
        $url = $this->baseUrl() . '/order/' . rawurlencode((string) $orderId) . '/exec-tran';
        $response = $this->request()->post($url, [
            'tran' => [
                'phase' => 'Single',
                'conditions' => ['cofUsage' => 'Recurring'],
            ],
        ]);

        $payload = $response->json();
        if (!$response->successful() || !is_array($payload)) {
            throw new RuntimeException('Kapital Bank recurring transaction request failed.');
        }

        return $payload;
    }

    public function getOrderDetails(string|int $orderId): array
    {
        $url = $this->baseUrl() . '/order/' . rawurlencode((string) $orderId)
            . '?tranDetailLevel=2&tokenDetailLevel=2&orderDetailLevel=2';

        $response = $this->request()->get($url);
        $payload = $response->json();

        if (!$response->successful() || !is_array($payload) || !isset($payload['order'])) {
            throw new RuntimeException('Kapital Bank order status could not be verified.');
        }

        return $payload['order'];
    }
}
