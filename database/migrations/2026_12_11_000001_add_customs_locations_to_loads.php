<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('loads', function (Blueprint $table) {
            if (!Schema::hasColumn('loads', 'from_customs_location')) {
                $table->string('from_customs_location', 255)->nullable()->after('from_location_id');
            }

            if (!Schema::hasColumn('loads', 'to_customs_location')) {
                $table->string('to_customs_location', 255)->nullable()->after('to_location_id');
            }
        });
    }

    public function down(): void
    {
        Schema::table('loads', function (Blueprint $table) {
            $columns = [];
            if (Schema::hasColumn('loads', 'from_customs_location')) {
                $columns[] = 'from_customs_location';
            }
            if (Schema::hasColumn('loads', 'to_customs_location')) {
                $columns[] = 'to_customs_location';
            }

            if ($columns !== []) {
                $table->dropColumn($columns);
            }
        });
    }
};
