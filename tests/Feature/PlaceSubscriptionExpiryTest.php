<?php

namespace Tests\Feature;

use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class PlaceSubscriptionExpiryTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        // Force this feature test onto its own in-memory SQLite database.
        // Do not let a developer's local .env DB settings point tests at MySQL.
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
            $table->dateTime('retry_until')->nullable();
            $table->boolean('auto_renew')->default(false);
            $table->dateTime('next_payment_at')->nullable();
            $table->string('last_payment_status')->nullable();
            $table->dateTime('updated_at')->nullable();
        });

        Schema::connection('sqlite')->create('business_places', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('owner_id');
            $table->string('status');
            $table->dateTime('updated_at')->nullable();
        });
    }

    public function test_expired_grace_hides_published_places_but_keeps_manual_deactivation(): void
    {
        DB::table('business_places')->insert([
            ['id' => 101, 'owner_id' => 1, 'status' => 'published'],
            ['id' => 102, 'owner_id' => 1, 'status' => 'published'],
            ['id' => 103, 'owner_id' => 1, 'status' => 'deactivated'],
        ]);

        DB::table('subscriptions')->insert([
            [
                'id' => 201, 'user_id' => 1, 'kind' => 'business_place', 'place_id' => 101,
                'status' => 'grace', 'retry_until' => now()->subDay(), 'auto_renew' => true,
                'next_payment_at' => now()->subDay(), 'last_payment_status' => 'failed',
            ],
            [
                'id' => 202, 'user_id' => 1, 'kind' => 'business_place', 'place_id' => 102,
                'status' => 'grace', 'retry_until' => now()->addDay(), 'auto_renew' => true,
                'next_payment_at' => now()->addDay(), 'last_payment_status' => 'failed',
            ],
            [
                'id' => 203, 'user_id' => 1, 'kind' => 'business_place', 'place_id' => 103,
                'status' => 'grace', 'retry_until' => now()->subDay(), 'auto_renew' => true,
                'next_payment_at' => now()->subDay(), 'last_payment_status' => 'failed',
            ],
        ]);

        Artisan::call('subscriptions:charge-due');

        $this->assertSame('payment_failed', DB::table('subscriptions')->where('id', 201)->value('status'));
        $this->assertFalse((bool) DB::table('subscriptions')->where('id', 201)->value('auto_renew'));
        $this->assertSame('pending', DB::table('business_places')->where('id', 101)->value('status'));

        $this->assertSame('grace', DB::table('subscriptions')->where('id', 202)->value('status'));
        $this->assertSame('published', DB::table('business_places')->where('id', 102)->value('status'));

        $this->assertSame('payment_failed', DB::table('subscriptions')->where('id', 203)->value('status'));
        $this->assertSame('deactivated', DB::table('business_places')->where('id', 103)->value('status'));
    }
}
