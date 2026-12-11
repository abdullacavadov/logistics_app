<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('subscription_settings', function (Blueprint $table) {
            if (!Schema::hasColumn('subscription_settings', 'forwarded_multiplier')) {
                $table->decimal('forwarded_multiplier', 8, 4)->default(1.0000);
            }
            if (!Schema::hasColumn('subscription_settings', 'usd_to_azn')) {
                $table->decimal('usd_to_azn', 12, 6)->default(1.700000);
            }
        });

        Schema::table('countries', function (Blueprint $table) {
            if (!Schema::hasColumn('countries', 'continent')) $table->string('continent', 40)->nullable();
            if (!Schema::hasColumn('countries', 'region')) $table->string('region', 80)->nullable();
        });

        Schema::table('payments', function (Blueprint $table) {
            if (!Schema::hasColumn('payments', 'subtotal_amount_usd')) $table->decimal('subtotal_amount_usd', 12, 2)->nullable();
            if (!Schema::hasColumn('payments', 'automatic_discount_percent')) $table->decimal('automatic_discount_percent', 5, 2)->default(0);
            if (!Schema::hasColumn('payments', 'promo_discount_percent')) $table->decimal('promo_discount_percent', 5, 2)->default(0);
            if (!Schema::hasColumn('payments', 'discount_amount_usd')) $table->decimal('discount_amount_usd', 12, 2)->default(0);
            if (!Schema::hasColumn('payments', 'promo_code')) $table->string('promo_code', 64)->nullable();
            if (!Schema::hasColumn('payments', 'usd_to_azn')) $table->decimal('usd_to_azn', 12, 6)->nullable();
        });

        if (!Schema::hasTable('discounts')) {
            Schema::create('discounts', function (Blueprint $table) {
                $table->id();
                $table->string('name', 150);
                $table->enum('discount_type', ['automatic', 'promo_code']);
                $table->decimal('discount_percent', 5, 2);
                $table->enum('audience_type', ['all', 'country', 'continent', 'region'])->default('all');
                $table->string('audience_value', 100)->nullable();
                $table->timestamp('starts_at')->nullable();
                $table->timestamp('ends_at')->nullable();
                $table->enum('status', ['active', 'inactive'])->default('inactive');
                $table->string('promo_code', 64)->nullable()->unique();
                $table->timestamps();
                $table->index(['discount_type', 'status', 'starts_at', 'ends_at'], 'discounts_active_window_idx');
                $table->index(['audience_type', 'audience_value'], 'discounts_audience_idx');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('discounts');
        Schema::table('payments', function (Blueprint $table) {
            foreach (['subtotal_amount_usd','automatic_discount_percent','promo_discount_percent','discount_amount_usd','promo_code','usd_to_azn'] as $column) {
                if (Schema::hasColumn('payments', $column)) $table->dropColumn($column);
            }
        });
        Schema::table('countries', function (Blueprint $table) {
            foreach (['continent','region'] as $column) if (Schema::hasColumn('countries', $column)) $table->dropColumn($column);
        });
        Schema::table('subscription_settings', function (Blueprint $table) {
            foreach (['forwarded_multiplier','usd_to_azn'] as $column) if (Schema::hasColumn('subscription_settings', $column)) $table->dropColumn($column);
        });
    }
};
