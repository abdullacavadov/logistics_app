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

        if (!Schema::hasTable('subscription_settings')) {
            Schema::create('subscription_settings', function (Blueprint $table) {
                $table->unsignedTinyInteger('id')->primary();
                $table->decimal('monthly_base_price_usd', 12, 2)->default(0);
                $table->timestamps();
            });
        }

        // Preserve an existing configured price; only seed the singleton row when absent.
        DB::table('subscription_settings')->insertOrIgnore([
            'id' => 1,
            'monthly_base_price_usd' => 0,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        if (!Schema::hasTable('payment_methods')) {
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
        }

        // subscriptions.plan_id references subscription_plans.id (BIGINT UNSIGNED).
        // Keep the original BIGINT type; changing it to INT breaks the foreign key.
        $planId = DB::selectOne(
            'SELECT IS_NULLABLE, COLUMN_TYPE FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?',
            ['subscriptions', 'plan_id']
        );

        if ($planId && strtoupper($planId->IS_NULLABLE) !== 'YES') {
            $hadPlanForeignKey = $this->hasForeignKey('subscriptions', 'plan_id');

            if ($hadPlanForeignKey) {
                Schema::table('subscriptions', function (Blueprint $table) {
                    $table->dropForeign(['plan_id']);
                });
            }

            Schema::table('subscriptions', function (Blueprint $table) {
                $table->unsignedBigInteger('plan_id')->nullable()->change();
            });

            if ($hadPlanForeignKey) {
                Schema::table('subscriptions', function (Blueprint $table) {
                    $table->foreign('plan_id', 'subscriptions_plan_id_foreign')
                        ->references('id')->on('subscription_plans');
                });
            }
        }

        Schema::table('subscriptions', function (Blueprint $table) {
            if (!Schema::hasColumn('subscriptions', 'payment_method_id')) {
                $table->unsignedBigInteger('payment_method_id')->nullable()->after('plan_id');
            }
            if (!Schema::hasColumn('subscriptions', 'base_monthly_price_usd')) {
                $table->decimal('base_monthly_price_usd', 12, 2)->nullable();
            }
            if (!Schema::hasColumn('subscriptions', 'country_multiplier')) {
                $table->decimal('country_multiplier', 8, 4)->nullable();
            }
            if (!Schema::hasColumn('subscriptions', 'monthly_price_usd')) {
                $table->decimal('monthly_price_usd', 12, 2)->nullable();
            }
            if (!Schema::hasColumn('subscriptions', 'failed_payment_attempts')) {
                $table->unsignedTinyInteger('failed_payment_attempts')->default(0);
            }
            if (!Schema::hasColumn('subscriptions', 'retry_until')) {
                $table->timestamp('retry_until')->nullable();
            }
        });

        if (Schema::hasColumn('subscriptions', 'payment_method_id')
            && !$this->hasForeignKey('subscriptions', 'payment_method_id')) {
            Schema::table('subscriptions', function (Blueprint $table) {
                $table->foreign('payment_method_id', 'subscriptions_payment_method_id_foreign')
                    ->references('id')->on('payment_methods')->nullOnDelete();
            });
        }

        if (!$this->hasIndex('subscriptions', 'subscriptions_due_payment_index')) {
            Schema::table('subscriptions', function (Blueprint $table) {
                $table->index(['status', 'next_payment_at'], 'subscriptions_due_payment_index');
            });
        }

        Schema::table('payments', function (Blueprint $table) {
            if (!Schema::hasColumn('payments', 'provider_order_id')) {
                $table->string('provider_order_id', 64)->nullable();
            }
            if (!Schema::hasColumn('payments', 'checkout_url')) {
                $table->text('checkout_url')->nullable();
            }
            if (!Schema::hasColumn('payments', 'provider_order_password_encrypted')) {
                $table->text('provider_order_password_encrypted')->nullable();
            }
            if (!Schema::hasColumn('payments', 'base_amount_usd')) {
                $table->decimal('base_amount_usd', 12, 2)->nullable();
            }
            if (!Schema::hasColumn('payments', 'country_multiplier')) {
                $table->decimal('country_multiplier', 8, 4)->nullable();
            }
            if (!Schema::hasColumn('payments', 'country_id')) {
                $table->unsignedBigInteger('country_id')->nullable();
            }
            if (!Schema::hasColumn('payments', 'country_iso2')) {
                $table->char('country_iso2', 2)->nullable();
            }
            if (!Schema::hasColumn('payments', 'country_name')) {
                $table->string('country_name', 100)->nullable();
            }
            if (!Schema::hasColumn('payments', 'attempt_number')) {
                $table->unsignedTinyInteger('attempt_number')->default(1);
            }
            if (!Schema::hasColumn('payments', 'provider_status')) {
                $table->string('provider_status', 50)->nullable();
            }
            if (!Schema::hasColumn('payments', 'failure_reason')) {
                $table->string('failure_reason', 255)->nullable();
            }
            if (!Schema::hasColumn('payments', 'next_retry_at')) {
                $table->timestamp('next_retry_at')->nullable();
            }
            if (!Schema::hasColumn('payments', 'paid_at')) {
                $table->timestamp('paid_at')->nullable();
            }
        });

        if (!$this->hasIndex('payments', 'payments_provider_order_id_unique')) {
            Schema::table('payments', function (Blueprint $table) {
                $table->unique('provider_order_id', 'payments_provider_order_id_unique');
            });
        }

        if (!$this->hasIndex('payments', 'payments_retry_queue_index')) {
            Schema::table('payments', function (Blueprint $table) {
                $table->index(['status', 'next_retry_at'], 'payments_retry_queue_index');
            });
        }
    }

    private function hasIndex(string $table, string $index): bool
    {
        $result = DB::selectOne(
            'SELECT COUNT(*) AS aggregate FROM information_schema.STATISTICS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?',
            [$table, $index]
        );

        // Laravel's migrate --pretend returns no rows for SELECT statements.
        return $result !== null && (int) $result->aggregate > 0;
    }

    private function hasForeignKey(string $table, string $column): bool
    {
        $result = DB::selectOne(
            'SELECT COUNT(*) AS aggregate FROM information_schema.KEY_COLUMN_USAGE
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?
               AND COLUMN_NAME = ? AND REFERENCED_TABLE_NAME IS NOT NULL',
            [$table, $column]
        );

        // Treat an empty pretend-mode result as absent; real migrations return the count.
        return $result !== null && (int) $result->aggregate > 0;
    }

    public function down(): void
    {
        if ($this->hasIndex('payments', 'payments_retry_queue_index')) {
            Schema::table('payments', function (Blueprint $table) {
                $table->dropIndex('payments_retry_queue_index');
            });
        }
        if ($this->hasIndex('payments', 'payments_provider_order_id_unique')) {
            Schema::table('payments', function (Blueprint $table) {
                $table->dropUnique('payments_provider_order_id_unique');
            });
        }

        Schema::table('payments', function (Blueprint $table) {
            foreach ([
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
            ] as $column) {
                if (Schema::hasColumn('payments', $column)) {
                    $table->dropColumn($column);
                }
            }
        });

        if ($this->hasIndex('subscriptions', 'subscriptions_due_payment_index')) {
            Schema::table('subscriptions', function (Blueprint $table) {
                $table->dropIndex('subscriptions_due_payment_index');
            });
        }

        Schema::table('subscriptions', function (Blueprint $table) {
            if ($this->hasForeignKey('subscriptions', 'payment_method_id')) {
                $table->dropForeign('subscriptions_payment_method_id_foreign');
            }

            foreach ([
                'payment_method_id',
                'base_monthly_price_usd',
                'country_multiplier',
                'monthly_price_usd',
                'failed_payment_attempts',
                'retry_until',
            ] as $column) {
                if (Schema::hasColumn('subscriptions', $column)) {
                    $table->dropColumn($column);
                }
            }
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
