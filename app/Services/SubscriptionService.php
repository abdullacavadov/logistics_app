<?php

namespace App\Services;

use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

/** Abunəlik statusu və ödəniş müddəti yalnız serverdə hesablanır. */
class SubscriptionService
{
    public function hasActiveCarrierSubscription(int $userId, ?\DateTimeInterface $now = null): bool
    {
        $now ??= now();

        return DB::table('subscriptions')
            ->where('user_id', $userId)
            ->where('kind', 'carrier')
            ->whereIn('status', ['active', 'grace'])
            ->where('ends_at', '>=', $now)
            ->exists()
            || DB::table('subscriptions')
                ->where('user_id', $userId)
                ->where('kind', 'carrier')
                ->where('status', 'cancelled')
                ->where('ends_at', '>=', $now)
                ->exists();
    }

    /** Eyni uğurlu bank nəticəsi təkrar emal olunsa, abunəlik müddəti ikinci dəfə uzadılmır. */
    public function applySuccessfulPayment(int $paymentId): bool
    {
        return DB::transaction(function () use ($paymentId) {
            $payment = DB::table('payments')->where('id', $paymentId)->lockForUpdate()->first();
            if (!$payment || $payment->period_applied) {
                return false;
            }

            $subscription = DB::table('subscriptions')
                ->where('id', $payment->subscription_id)
                ->lockForUpdate()
                ->first();

            if (!$subscription) {
                return false;
            }

            $base = $subscription->ends_at && Carbon::parse($subscription->ends_at)->isFuture()
                ? Carbon::parse($subscription->ends_at)
                : now();
            $endsAt = $base->copy()->addMonth();

            DB::table('subscriptions')->where('id', $subscription->id)->update([
                'status' => 'active',
                'starts_at' => $subscription->starts_at ?? now(),
                'ends_at' => $endsAt,
                'next_payment_at' => $endsAt,
                'last_payment_status' => 'success',
                'failed_payment_attempts' => 0,
                'retry_until' => null,
                'updated_at' => now(),
            ]);

            DB::table('payments')->where('id', $payment->id)->update([
                'status' => 'success',
                'period_applied' => true,
                'paid_at' => now(),
                'next_retry_at' => null,
                'failure_reason' => null,
                'updated_at' => now(),
            ]);

            return true;
        });
    }
}
