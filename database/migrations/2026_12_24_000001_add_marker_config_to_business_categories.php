<?php

use Illuminate\\Database\\Migrations\\Migration;
use Illuminate\\Database\\Schema\\Blueprint;
use Illuminate\\Support\\Facades\\DB;
use Illuminate\\Support\\Facades\\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (!Schema::hasColumn('business_categories', 'marker_color')) {
            Schema::table('business_categories', function (Blueprint $table) {
                $table->string('marker_color', 7)->default('#2563eb')->after('name');
            });
        }

        if (!Schema::hasColumn('business_categories', 'marker_icon')) {
            Schema::table('business_categories', function (Blueprint $table) {
                $table->string('marker_icon', 40)->default('map-pin')->after('marker_color');
            });
        }

        $defaults = [
            'Mağaza' => ['#2563eb', 'store'],
            'Otel' => ['#9333ea', 'hotel'],
            'YDM' => ['#0891b2', 'truck'],
            'Anbar' => ['#d97706', 'warehouse'],
            'Logistika mərkəzi' => ['#16a34a', 'building-2'],
            'Digər' => ['#64748b', 'map-pin'],
        ];

        foreach ($defaults as $name => [$color, $icon]) {
            DB::table('business_categories')->where('name', $name)->update([
                'marker_color' => $color,
                'marker_icon' => $icon,
                'updated_at' => now(),
            ]);
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('business_categories', 'marker_icon')) {
            Schema::table('business_categories', fn (Blueprint $table) => $table->dropColumn('marker_icon'));
        }
        if (Schema::hasColumn('business_categories', 'marker_color')) {
            Schema::table('business_categories', fn (Blueprint $table) => $table->dropColumn('marker_color'));
        }
    }
};
