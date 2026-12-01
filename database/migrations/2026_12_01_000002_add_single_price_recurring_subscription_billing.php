<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (!Schema::hasColumn('countries', 'subscription_multiplier')) {
            Schema::table('countries', function (Blueprint $table) {
                $table->decimal('subscription_multiplier', 8, 4)->default(1.0000)->after('default_currency');
            });
        }

        Schema::create('subscription_settings', function (Blueprint $table) {
            $table->unsignedTinyInteger('id')->primary();
            $table->decimal('monthly_base_price_usd', 12, 2)->default(0);
            $table->timestamps();
        });

        DB::table('subscription_settings')->insert([
            'id' => 1,
            'monthly_base_price_usd' => 0,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        Schema::create('payment_methods', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('provider', 40)->default('kapital_bank');
            $table->text('provider_token_encrypted');
            $table->char('provider_token_hash', 64);
            $table->string('display_name', 40)->nullable();
            $table->string('brand', 30)->nullable();
            $table->string('expiration', 10)->nullable();
            $table->boolean('is_default')->default(true);
            $table->string('status', 20)->default('active');
            $table->timestamps();

            $table->unique(['user_id', 'provider', 'provider_token_hash'], 'payment_method_token_unique');
            $table->index(['user_id', 'status']);
        });

        Schema::table('subscriptions', function (Blueprint $table) {
            $table->unsignedBigInteger('plan_id')->nullable()->change();
            $table->foreignId('payment_method_id')->nullable()->after('plan_id')
                ->constrained('payment_methods')->nullOnDelete();
            $table->decimal('base_monthly_price_usd', 12, 2)->nullable();
            $table->decimal('country_multiplier', 8, 4)->nullable();
            $table->decimal('monthly_price_usd', 12, 2)->nullable();
            $table->unsignedTinyInteger('failed_payment_attempts')->default(0);
            $table->timestamp('retry_until')->nullable();
            $table->index(['status', 'next_payment_at'], 'subscriptions_due_payment_index');
        });

        Schema::table('payments', function (Blueprint $table) {
            $table->string('provider_order_id', 64)->nullable()->unique();
            $table->text('checkout_url')->nullable();
            $table->text('provider_order_password_encrypted')->nullable();
            $table->decimal('base_amount_usd', 12, 2)->nullable();
            $table->decimal('country_multiplier', 8, 4)->nullable();
            $table->unsignedBigInteger('country_id')->nullable();
            $table->char('country_iso2', 2)->nullable();
            $table->string('country_name', 100)->nullable();
            $table->unsignedTinyInteger('attempt_number')->default(1);
            $table->string('provider_status', 50)->nullable();
            $table->string('failure_reason', 255)->nullable();
            $table->timestamp('next_retry_at')->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->index(['status', 'next_retry_at'], 'payments_retry_queue_index');
        });
    }

    public function down(): void
    {
        Schema::table('payments', function (Blueprint $table) {
            $table->dropIndex('payments_retry_queue_index');
            $table->dropUnique(['provider_order_id']);
            $table->dropColumn([
                'provider_order_id',
                'checkout_url',
                'provider_order_password_encrypted',
                'base_amount_usd',
                'country_multiplier',
                'country_id',
                'country_iso2',
                'country_name',
                'attempt_number',
                'provider_status',
                'failure_reason',
                'next_retry_at',
                'paid_at',
            ]);
        });

        Schema::table('subscriptions', function (Blueprint $table) {
            $table->dropForeign(['payment_method_id']);
            $table->dropIndex('subscriptions_due_payment_index');
            $table->dropColumn([
                'payment_method_id',
                'base_monthly_price_usd',
                'country_multiplier',
                'monthly_price_usd',
                'failed_payment_attempts',
                'retry_until',
            ]);
        });

        Schema::dropIfExists('payment_methods');
        Schema::dropIfExists('subscription_settings');

        if (Schema::hasColumn('countries', 'subscription_multiplier')) {
            Schema::table('countries', function (Blueprint $table) {
                $table->dropColumn('subscription_multiplier');
            });
        }

        if (!DB::table('subscriptions')->whereNull('plan_id')->exists()) {
            Schema::table('subscriptions', function (Blueprint $table) {
                $table->unsignedBigInteger('plan_id')->nullable(false)->change();
            });
        }
    }
};
