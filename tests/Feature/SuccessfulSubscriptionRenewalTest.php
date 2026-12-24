<?php

namespace Tests\\Feature;

use App\\Services\\SubscriptionService;
use Carbon\\Carbon;
use Illuminate\\Database\\Schema\\Blueprint;
use Illuminate\\Support\\Facades\\DB;
use Illuminate\\Support\\Facades\\Schema;
use Tests\\TestCase;

class SuccessfulSubscriptionRenewalTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        // Isolate this test from developer-configured local databases.
        config([
            'database.default' => 'sqlite',
            'database.connections.sqlite.database' => ':memory:',
            'database.connections.sqlite.url' => null,
        ]);
        DB::purge('sqlite');
        DB::setDefaultConnection('sqlite');
        DB::purge();

        Schema::connection('sqlite')->create('subscriptions', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('user_id');
            $table->string('kind');
            $table->unsignedBigInteger('place_id')->nullable();
            $table->string('status');
            $table->dateTime('starts_at')->nullable();
            $table->dateTime('ends_at')->nullable();
            $table->dateTime('next_payment_at')->nullable();
            $table->string('last_payment_status')->nullable();
            $table->unsignedTinyInteger('failed_payment_attempts')->default(0);
            $table->dateTime('retry_until')->nullable();
            $table->dateTime('updated_at')->nullable();
        });

        Schema::connection('sqlite')->create('business_places', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('owner_id');
            $table->string('status');
            $table->dateTime('updated_at')->nullable();
        });

        Schema::connection('sqlite')->create('payments', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('subscription_id');
            $table->string('status')->default('initiated');
            $table->boolean('period_applied')->default(false);
            $table->dateTime('paid_at')->nullable();
            $table->dateTime('next_retry_at')->nullable();
            $table->string('failure_reason')->nullable();
            $table->dateTime('updated_at')->nullable();
        });
    }

    public function test_successful_payment_reactivates_place_and_applies_one_month_once(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-12-24 12:00:00'));

        DB::table('business_places')->insert([
            'id' => 51,
            'owner_id' => 7,
            'status' => 'pending',
        ]);

        DB::table('subscriptions')->insert([
            'id' => 31,
            'user_id' => 7,
            'kind' => 'business_place',
            'place_id' => 51,
            'status' => 'payment_failed',
            'starts_at' => Carbon::now()->subMonths(2),
            'ends_at' => Carbon::now()->subDay(),
            'next_payment_at' => null,
            'last_payment_status' => 'failed',
            'failed_payment_attempts' => 3,
            'retry_until' => Carbon::now()->subDay(),
        ]);

        DB::table('payments')->insert([
            'id' => 91,
            'subscription_id' => 31,
            'status' => 'success',
            'period_applied' => false,
        ]);

        $service = app(SubscriptionService::class);

        $this->assertTrue($service->applySuccessfulPayment(91));

        $subscription = DB::table('subscriptions')->where('id', 31)->first();
        $this->assertSame('active', $subscription->status);
        $this->assertSame('success', $subscription->last_payment_status);
        $this->assertSame(0, (int) $subscription->failed_payment_attempts);
        $this->assertNull($subscription->retry_until);
        $this->assertSame(Carbon::now()->addMonth()->toDateTimeString(), Carbon::parse($subscription->ends_at)->toDateTimeString());
        $this->assertSame(Carbon::now()->addMonth()->toDateTimeString(), Carbon::parse($subscription->next_payment_at)->toDateTimeString());
        $this->assertSame('published', DB::table('business_places')->where('id', 51)->value('status'));

        $payment = DB::table('payments')->where('id', 91)->first();
        $this->assertSame('success', $payment->status);
        $this->assertTrue((bool) $payment->period_applied);
        $this->assertNotNull($payment->paid_at);
        $this->assertNull($payment->next_retry_at);
        $this->assertNull($payment->failure_reason);

        // Duplicate bank callbacks must not add another month.
        $this->assertFalse($service->applySuccessfulPayment(91));
        $subscriptionAfterDuplicate = DB::table('subscriptions')->where('id', 31)->first();
        $this->assertSame($subscription->ends_at, $subscriptionAfterDuplicate->ends_at);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }
}
