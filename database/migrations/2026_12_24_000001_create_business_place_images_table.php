<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('business_place_images', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_place_id')->constrained('business_places')->cascadeOnDelete();
            $table->string('path', 500);
            $table->unsignedTinyInteger('sort_order')->default(0);
            $table->timestamps();
            $table->index(['business_place_id', 'sort_order']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('business_place_images');
    }
};
