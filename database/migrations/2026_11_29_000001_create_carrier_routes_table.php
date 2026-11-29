<?php

use Illuminate\\Database\\Migrations\\Migration;
use Illuminate\\Database\\Schema\\Blueprint;
use Illuminate\\Support\\Facades\\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('carrier_routes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('from_country_id')->constrained('countries');
            $table->foreignId('from_location_id')->nullable()->constrained('locations')->nullOnDelete();
            $table->foreignId('to_country_id')->constrained('countries');
            $table->foreignId('to_location_id')->nullable()->constrained('locations')->nullOnDelete();
            $table->foreignId('load_vehicle_type_id')->constrained('load_vehicle_types');
            $table->decimal('weight_tons', 12, 2);
            $table->unsignedInteger('quantity')->default(1);
            $table->date('loading_date')->nullable();
            $table->boolean('is_ready_for_loading')->default(false);
            $table->text('additional_info')->nullable();
            $table->decimal('price', 14, 2)->nullable();
            $table->char('currency', 3)->nullable();
            $table->boolean('price_negotiable')->default(true);
            $table->string('status', 20)->default('active');
            $table->timestamps();
            $table->index(['status', 'loading_date']);
            $table->index(['from_country_id', 'to_country_id']);
            $table->index(['user_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('carrier_routes');
    }
};
