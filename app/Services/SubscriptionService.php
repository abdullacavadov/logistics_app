<?php

namespace App\Services;

use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class SubscriptionService
{
    public function hasActiveCarrierSubscription(int $userId, ?\DateTimeInterface $now = null): bool
    {
        $now ??= now();

        return DB::table('subscriptions')
            ->where('user_id', $userId)
            ->where('kind', 'carrier')
            ->where(function ($query) use ($now) {
                $query->where(function ($active) use ($now) {
                    $active->whereIn('status', ['active', 'cancelled'])
                        ->where('ends_at', '>=', $now);
                })->orWhere(function ($grace) use ($now) {
                    $grace->where('status', 'grace')
                        ->where('retry_until', '>=', $now);
                });
            })
            ->exists();
    }

    /** Hide a published place when its linked subscription no longer grants access. */
    public function moveFailedPlaceSubscriptionToPending(object $subscription): void
    {
        if (($subscription->kind ?? null) !== 'business_place' || empty($subscription->place_id)) {
            return;
        }

        DB::table('business_places')
            ->where('id', $subscription->place_id)
            ->where('owner_id', $subscription->user_id)
            ->where('status', 'published')
            ->update(['status' => 'pending', 'updated_at' => now()]);
    }

    /** Prevents a duplicate bank callback from extending the same paid period twice. */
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

            if ($subscription->kind === 'business_place' && $subscription->place_id) {
                DB::table('business_places')->where('id', $subscription->place_id)->where('owner_id', $subscription->user_id)->update([
                    'status' => 'published',
                    'updated_at' => now(),
                ]);
            }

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
