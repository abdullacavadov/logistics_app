<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (!Schema::hasColumn('subscription_settings', 'monthly_place_price')) {
            Schema::table('subscription_settings', function (Blueprint $table) {
                $table->decimal('monthly_place_price', 12, 2)->default(0)->after('monthly_base_price_usd');
            });
        }

        if (Schema::hasColumn('user_roles', 'role')) {
            $roleColumn = DB::selectOne("SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'user_roles' AND COLUMN_NAME = 'role'");
            if ($roleColumn && str_starts_with(strtolower($roleColumn->COLUMN_TYPE), 'enum(') && !str_contains($roleColumn->COLUMN_TYPE, 'business_owner')) {
                DB::statement("ALTER TABLE user_roles MODIFY role ENUM('shipper','carrier','forwarder','admin','business_owner') NOT NULL");
            }
        }

        if (!Schema::hasTable('business_categories')) {
            Schema::create('business_categories', function (Blueprint $table) {
                $table->id();
                $table->string('name', 100);
                $table->boolean('is_active')->default(true);
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('business_places')) {
            Schema::create('business_places', function (Blueprint $table) {
                $table->id();
                $table->foreignId('owner_id')->constrained('users')->cascadeOnDelete();
                $table->foreignId('category_id')->constrained('business_categories');
                $table->string('name', 200);
                $table->text('description')->nullable();
                $table->foreignId('country_id')->constrained('countries');
                $table->foreignId('location_id')->nullable()->constrained('locations')->nullOnDelete();
                $table->string('address', 255);
                $table->decimal('lat', 10, 7);
                $table->decimal('lng', 10, 7);
                $table->string('phone', 30);
                $table->string('email', 190)->nullable();
                $table->json('socials')->nullable();
                $table->string('website', 255)->nullable();
                $table->enum('status', ['pending', 'published', 'rejected', 'deactivated'])->default('pending');
                $table->timestamps();
                $table->index(['owner_id', 'status']);
                $table->index(['country_id', 'location_id', 'category_id']);
            });
        }

        if (Schema::hasColumn('subscriptions', 'kind')) {
            $column = DB::selectOne("SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'subscriptions' AND COLUMN_NAME = 'kind'");
            if ($column && str_starts_with(strtolower($column->COLUMN_TYPE), 'enum(') && !str_contains($column->COLUMN_TYPE, 'business_place')) {
                DB::statement("ALTER TABLE subscriptions MODIFY kind ENUM('carrier','business_place') NOT NULL DEFAULT 'carrier'");
            }
        }
        if (!Schema::hasColumn('subscriptions', 'place_id')) {
            Schema::table('subscriptions', function (Blueprint $table) {
                $table->unsignedBigInteger('place_id')->nullable()->after('kind');
                $table->index(['kind', 'place_id', 'status'], 'subscriptions_place_status_idx');
                $table->foreign('place_id', 'subscriptions_place_id_foreign')->references('id')->on('business_places')->nullOnDelete();
            });
        }

        if (DB::table('business_categories')->doesntExist()) {
            DB::table('business_categories')->insert([
                ['name' => 'Mağaza', 'is_active' => true, 'created_at' => now(), 'updated_at' => now()],
                ['name' => 'Otel', 'is_active' => true, 'created_at' => now(), 'updated_at' => now()],
                ['name' => 'YDM', 'is_active' => true, 'created_at' => now(), 'updated_at' => now()],
                ['name' => 'Anbar', 'is_active' => true, 'created_at' => now(), 'updated_at' => now()],
                ['name' => 'Logistika mərkəzi', 'is_active' => true, 'created_at' => now(), 'updated_at' => now()],
                ['name' => 'Digər', 'is_active' => true, 'created_at' => now(), 'updated_at' => now()],
            ]);
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('subscriptions', 'place_id')) {
            Schema::table('subscriptions', function (Blueprint $table) {
                $table->dropIndex('subscriptions_place_status_idx');
                $table->dropForeign('subscriptions_place_id_foreign');
                $table->dropColumn('place_id');
            });
        }
        Schema::dropIfExists('business_places');
        Schema::dropIfExists('business_categories');
        if (Schema::hasColumn('subscription_settings', 'monthly_place_price')) {
            Schema::table('subscription_settings', fn (Blueprint $table) => $table->dropColumn('monthly_place_price'));
        }
    }
};
