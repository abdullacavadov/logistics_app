<?php

use Illuminate\\Database\\Migrations\\Migration;
use Illuminate\\Support\\Facades\\DB;

return new class extends Migration {
    public function up(): void
    {
        DB::statement('ALTER TABLE load_assignments DROP FOREIGN KEY load_assignments_vehicle_id_foreign');
        DB::statement('ALTER TABLE load_assignments MODIFY vehicle_id BIGINT UNSIGNED NULL');
        DB::statement('ALTER TABLE load_assignments ADD CONSTRAINT load_assignments_vehicle_id_foreign FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE RESTRICT');
    }

    public function down(): void
    {
        if (DB::table('load_assignments')->whereNull('vehicle_id')->exists()) {
            throw new RuntimeException('Cannot rollback: assignments without vehicles exist.');
        }
        DB::statement('ALTER TABLE load_assignments DROP FOREIGN KEY load_assignments_vehicle_id_foreign');
        DB::statement('ALTER TABLE load_assignments MODIFY vehicle_id BIGINT UNSIGNED NOT NULL');
        DB::statement('ALTER TABLE load_assignments ADD CONSTRAINT load_assignments_vehicle_id_foreign FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE RESTRICT');
    }
};
