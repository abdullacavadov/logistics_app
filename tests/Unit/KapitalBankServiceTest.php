<?php

namespace Tests\Unit;

use App\Services\KapitalBankService;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class KapitalBankServiceTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        config([
            'services.kapital_bank.base_url' => 'https://bank.example.test/api',
            'services.kapital_bank.username' => 'merchant-test',
            'services.kapital_bank.password' => 'secret-test',
        ]);
    }

    public function test_it_creates_only_usd_orders_with_basic_auth(): void
    {
        Http::fake([
            'https://bank.example.test/api/order' => Http::response([
                'order' => ['id' => 123, 'password' => 'order-pass', 'hppUrl' => 'https://bank.example.test/flex'],
            ], 200),
        ]);

        $order = app(KapitalBankService::class)->createOrder([
            'typeRid' => 'Order_SMS',
            'amount' => '12.50',
            'currency' => 'USD',
        ]);

        $this->assertSame(123, $order['id']);
        Http::assertSent(fn (Request $request) =>
            $request->url() === 'https://bank.example.test/api/order'
            && $request['order']['currency'] === 'USD'
            && $request->hasHeader('Authorization', 'Basic ' . base64_encode('merchant-test:secret-test'))
        );
    }

    public function test_it_rejects_non_usd_orders_before_sending_them(): void
    {
        Http::fake();

        $this->expectException(\RuntimeException::class);

        app(KapitalBankService::class)->createOrder([
            'typeRid' => 'Order_SMS',
            'amount' => '12.50',
            'currency' => 'AZN',
        ]);

        Http::assertNothingSent();
    }

    public function test_it_builds_the_complete_hpp_url_from_order_credentials(): void
    {
        $url = app(KapitalBankService::class)->buildHppUrl(
            'https://txpgtst.kapitalbank.az/flex',
            12345,
            'order-pass'
        );

        $this->assertSame(
            'https://txpgtst.kapitalbank.az/flex?id=12345&password=order-pass',
            $url
        );
        $this->assertStringNotContainsString('/flex/flex', $url);
    }

    public function test_it_preserves_existing_hpp_query_parameters(): void
    {
        $url = app(KapitalBankService::class)->buildHppUrl(
            'https://txpgtst.kapitalbank.az/flex?source=checkout',
            12345,
            'order pass'
        );

        $this->assertSame(
            'https://txpgtst.kapitalbank.az/flex?source=checkout&id=12345&password=order%20pass',
            $url
        );
    }

    public function test_it_uses_server_initiated_recurring_token_flow(): void
    {
        Http::fake([
            'https://bank.example.test/api/order/456/set-src-token*' => Http::response(['order' => ['status' => 'Preparing']], 200),
            'https://bank.example.test/api/order/456/exec-tran' => Http::response(['tran' => ['status' => 'Approved']], 200),
            'https://bank.example.test/api/order/456?*' => Http::response(['order' => ['status' => 'FullyPaid']], 200),
        ]);

        $bank = app(KapitalBankService::class);
        $bank->setSourceToken(456, 'order-pass', 789);
        $bank->executeRecurring(456);
        $order = $bank->getOrderDetails(456);

        $this->assertSame('FullyPaid', $order['status']);
        Http::assertSent(fn (Request $request) =>
            str_contains($request->url(), '/set-src-token?password=order-pass')
            && $request['order']['initiationEnvKind'] === 'Server'
            && $request['token']['storedId'] === 789
        );
        Http::assertSent(fn (Request $request) =>
            str_contains($request->url(), '/exec-tran')
            && $request['tran']['conditions']['cofUsage'] === 'Recurring'
        );
    }
}
