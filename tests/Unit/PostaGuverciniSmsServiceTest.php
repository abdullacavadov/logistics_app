<?php

namespace Tests\Unit;

use App\Services\PostaGuverciniSmsService;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class PostaGuverciniSmsServiceTest extends TestCase
{
    public function test_it_sends_an_otp_using_the_documented_pg365_contract(): void
    {
        config([
            'services.posta_guvercini.base_url' => 'https://sms.example.test',
            'services.posta_guvercini.public_key' => 'public-test-key',
            'services.posta_guvercini.private_key' => 'private-test-key',
            'services.posta_guvercini.originator' => 'LOGISTICS',
            'services.posta_guvercini.encoding' => 'LATIN',
            'services.posta_guvercini.otp_template' => 'Your code is {code}',
        ]);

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
                && $request['Purpose'] === 'OTP'
                && $request['Text'] === 'Your code is 123456'
                && $request['Receivers'][0]['Receiver'] === '994501234567';
        });
    }
}
