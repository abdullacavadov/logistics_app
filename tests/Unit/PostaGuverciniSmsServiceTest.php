<?php

namespace Tests\Unit;

use App\Services\PostaGuverciniSmsService;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use RuntimeException;
use Tests\TestCase;

class PostaGuverciniSmsServiceTest extends TestCase
{
    private function configureProvider(string $url = 'https://sms.example.test'): void
    {
        config([
            'services.posta_guvercini.base_url' => $url,
            'services.posta_guvercini.public_key' => 'public-test-key',
            'services.posta_guvercini.private_key' => 'private-test-key',
            'services.posta_guvercini.originator' => 'LOGISTICS',
            'services.posta_guvercini.purpose' => 'INF',
            'services.posta_guvercini.encoding' => 'LATIN',
            'services.posta_guvercini.sms_type' => 'SMS',
            'services.posta_guvercini.report_label' => 'Test verification',
            'services.posta_guvercini.otp_template' => 'Your code is {code}',
        ]);
    }

    public function test_it_sends_a_phone_verification_sms_using_env_configured_pg365_contract(): void
    {
        $this->configureProvider();

        Http::fake([
            'https://sms.example.test/gateway/api/sms/v1/message/send*' => Http::response([
                'Status' => 200,
                'Result' => [
                    'ReceiversAccepted' => [
                        ['id' => 'pg365-message-1', 'Receiver' => '994501234567'],
                    ],
                    'ReceiversRejected' => [],
                ],
            ], 200),
        ]);

        $id = app(PostaGuverciniSmsService::class)->sendOtp('+994501234567', '123456');

        $this->assertSame('pg365-message-1', $id);
        Http::assertSent(function (Request $request) {
            return str_contains($request->url(), 'publicKey=public-test-key')
                && $request->hasHeader('Authorization', 'Bearer private-test-key')
                && $request['Purpose'] === 'INF'
                && $request['Options']['Originator'] === 'LOGISTICS'
                && $request['Options']['Encoding'] === 'LATIN'
                && $request['Options']['SmsType'] === 'SMS'
                && $request['Options']['ReportLabel'] === 'Test verification'
                && $request['Text'] === 'Your code is 123456'
                && $request['Receivers'][0]['Receiver'] === '994501234567';
        });
    }

    public function test_it_does_not_append_the_send_endpoint_twice_when_a_full_api_url_is_configured(): void
    {
        $this->configureProvider('https://sms.example.test/gateway/api/sms/v1/message/send');

        Http::fake([
            'https://sms.example.test/gateway/api/sms/v1/message/send*' => Http::response([
                'Status' => 200,
                'Result' => ['ReceiversAccepted' => [['id' => 'pg365-message-2']]],
            ], 200),
        ]);

        app(PostaGuverciniSmsService::class)->sendOtp('+994501234567', '123456');

        Http::assertSent(fn (Request $request) =>
            str_starts_with($request->url(), 'https://sms.example.test/gateway/api/sms/v1/message/send?')
        );
    }

    public function test_it_reports_http_status_without_exposing_provider_credentials(): void
    {
        $this->configureProvider();

        Http::fake([
            'https://sms.example.test/gateway/api/sms/v1/message/send*' => Http::response(['message' => 'Unauthorized'], 401),
        ]);

        try {
            app(PostaGuverciniSmsService::class)->sendOtp('+994501234567', '123456');
            $this->fail('Expected the provider request to fail.');
        } catch (RuntimeException $exception) {
            $this->assertSame('PG365 HTTP error: 401.', $exception->getMessage());
            $this->assertStringNotContainsString('private-test-key', $exception->getMessage());
            $this->assertStringNotContainsString('public-test-key', $exception->getMessage());
        }
    }
    public function test_it_uses_the_current_application_name_for_default_sms_branding(): void
    {
        $this->configureProvider();

        config([
            'app.name' => 'New Project Name',
            'services.posta_guvercini.report_label' => null,
            'services.posta_guvercini.otp_template' => null,
        ]);

        Http::fake([
            'https://sms.example.test/gateway/api/sms/v1/message/send*' => Http::response([
                'Status' => 200,
                'Result' => [
                    'ReceiversAccepted' => [['id' => 'pg365-message-brand']],
                    'ReceiversRejected' => [],
                ],
            ], 200),
        ]);

        app(PostaGuverciniSmsService::class)->sendOtp('+994501234567', '654321');

        Http::assertSent(fn (Request $request) =>
            $request['Options']['ReportLabel'] === 'New Project Name phone verification'
            && $request['Text'] === 'New Project Name tesdiq kodu: 654321. Kod 5 deqiqe erzinde etibarlidir.'
        );
    }

}
