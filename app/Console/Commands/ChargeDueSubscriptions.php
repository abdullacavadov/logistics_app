<?php

namespace App\Console\Commands;

use App\Services\KapitalBankService;
use App\Services\SubscriptionService;
use Carbon\Carbon;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

class ChargeDueSubscriptions extends Command
{
    protected $signature = 'subscriptions:charge-due';

    protected $description = 'Charge due carrier subscriptions through Kapital Bank recurring card tokens.';

    public function handle(KapitalBankService $bank, SubscriptionService $subscriptions): int
    {
        // Expired grace subscriptions must stop granting public place visibility.
        // Keep manually deactivated/rejected places untouched; only published places
        // are moved back to pending so a successful renewal can republish them.
        DB::transaction(function () use ($subscriptions) {
            $expiredGrace = DB::table('subscriptions')
                ->whereIn('kind', ['carrier', 'business_place'])
                ->where('status', 'grace')
                ->where(function ($query) {
                    $query->whereNull('retry_until')->orWhere('retry_until', '<=', now());
                })
                ->get(['id', 'user_id', 'kind', 'place_id']);

            if ($expiredGrace->isEmpty()) {
                return;
            }

            DB::table('subscriptions')->whereIn('id', $expiredGrace->pluck('id'))->update([
                'status' => 'payment_failed',
                'auto_renew' => false,
                'next_payment_at' => null,
                'last_payment_status' => 'failed',
                'updated_at' => now(),
            ]);

            foreach ($expiredGrace as $subscription) {
                $subscriptions->moveFailedPlaceSubscriptionToPending($subscription);
            }
        });

        $ids = DB::table('subscriptions')
            ->whereIn('kind', ['carrier', 'business_place'])
            ->where('auto_renew', true)
            ->whereIn('status', ['active', 'grace'])
            ->whereNotNull('next_payment_at')
            ->where('next_payment_at', '<=', now())
            ->orderBy('id')
            ->pluck('id');

        foreach ($ids as $id) {
            $this->chargeOne((int) $id, $bank, $subscriptions);
        }

        return self::SUCCESS;
    }

    private function chargeOne(int $subscriptionId, KapitalBankService $bank, SubscriptionService $subscriptions): void
    {
        $context = DB::transaction(function () use ($subscriptionId) {
            $subscription = DB::table('subscriptions')
                ->where('id', $subscriptionId)
                ->lockForUpdate()
                ->first();

            if (!$subscription
                || !$subscription->auto_renew
                || !in_array($subscription->status, ['active', 'grace'], true)
                || !$subscription->next_payment_at
                || Carbon::parse($subscription->next_payment_at)->isFuture()) {
                return null;
            }

            $pendingPayment = DB::table('payments')
                ->where('subscription_id', $subscription->id)
                ->where('status', 'processing')
                ->whereNotNull('provider_order_id')
                ->where(function ($query) {
                    $query->whereNull('next_retry_at')->orWhere('next_retry_at', '<=', now());
                })
                ->orderByDesc('id')
                ->lockForUpdate()
                ->first();

            if ($pendingPayment) {
                return ['subscription' => $subscription, 'pending_payment' => $pendingPayment];
            }

            $user = DB::table('users')->where('id', $subscription->user_id)->first();
            $place = $subscription->kind === 'business_place' && $subscription->place_id
                ? DB::table('business_places')->where('id', $subscription->place_id)->where('owner_id', $subscription->user_id)->first()
                : null;
            $countryId = $place?->country_id ?? $user?->country_id;
            $country = $countryId ? DB::table('countries')->where('id', $countryId)->where('is_active', 1)->first() : null;
            $settings = DB::table('subscription_settings')->where('id', 1)->first();
            $configuredPrice = $subscription->kind === 'business_place'
                ? (float) ($settings->monthly_place_price ?? 0)
                : (float) ($settings->monthly_base_price_usd ?? 0);

            if (!$country || !$settings || $configuredPrice <= 0) {
                return ['subscription' => $subscription, 'error' => 'Country or monthly subscription price is not configured.'];
            }

            $paymentMethod = $subscription->payment_method_id
                ? DB::table('payment_methods')->where('id', $subscription->payment_method_id)
                    ->where('user_id', $subscription->user_id)->where('status', 'active')->first()
                : null;

            if (!$paymentMethod) {
                return ['subscription' => $subscription, 'error' => 'No active saved card token is available.'];
            }

            $basePrice = $configuredPrice;
            $multiplier = (float) $country->subscription_multiplier;
            if ($multiplier <= 0) {
                return ['subscription' => $subscription, 'error' => 'Country subscription multiplier is invalid.'];
            }

            $subtotal = round($basePrice * $multiplier, 2);
            $discounts = app(\App\Services\SubscriptionDiscountService::class)->calculate(
                $country, $subtotal, null, (int) $subscription->user_id,
                (string) $subscription->kind, $subscription->kind === 'business_place' ? (int) $subscription->place_id : null
            );
            $amount = $discounts['total'];
            $paymentId = DB::table('payments')->insertGetId([
                'subscription_id' => $subscription->id,
                'user_id' => $subscription->user_id,
                'order_id' => (string) Str::uuid(),
                'amount' => $amount,
                'currency' => 'USD',
                'status' => 'initiated',
                'period_applied' => false,
                'base_amount_usd' => $basePrice,
                'country_multiplier' => $multiplier,
                'subtotal_amount_usd' => $subtotal,
                'automatic_discount_percent' => $discounts['automatic_discount_percent'],
                'promo_discount_percent' => 0,
                'discount_amount_usd' => $discounts['discount_amount_usd'],
                'country_id' => $country->id,
                'country_iso2' => $country->iso2,
                'country_name' => $country->name,
                'attempt_number' => ((int) $subscription->failed_payment_attempts) + 1,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            DB::table('subscriptions')->where('id', $subscription->id)->update([
                'country_id' => $country->id,
                'base_monthly_price_usd' => $basePrice,
                'country_multiplier' => $multiplier,
                'monthly_price_usd' => $amount,
                'next_payment_at' => now()->addDay(),
                'status' => 'grace',
                'retry_until' => $subscription->retry_until ?? now()->addDays(5),
                'updated_at' => now(),
            ]);

            return [
                'subscription' => $subscription,
                'payment_id' => $paymentId,
                'payment_method' => $paymentMethod,
                'amount' => $amount,
                'base_price' => $basePrice,
                'multiplier' => $multiplier,
            ];
        });

        if (!$context) return;

        if (!empty($context['pending_payment'])) {
            $this->verifyPendingPayment(
                $context['subscription'],
                $context['pending_payment'],
                $bank,
                $subscriptions
            );
            return;
        }

        if (!empty($context['error'])) {
            $this->recordFailure($context['subscription'], null, $context['error']);
            return;
        }

        $subscription = $context['subscription'];
        $paymentId = (int) $context['payment_id'];

        try {
            $storedTokenId = Crypt::decryptString($context['payment_method']->provider_token_encrypted);

            $order = $bank->createOrder([
                'typeRid' => 'Order_REC',
                'amount' => number_format($context['amount'], 2, '.', ''),
                'currency' => 'USD',
                'language' => 'az',
                'title' => (string) config('app.name'),
                'description' => $subscription->kind === 'business_place' ? 'Business place monthly subscription renewal' : 'Carrier monthly subscription renewal',
            ]);

            DB::table('payments')->where('id', $paymentId)->update([
                'provider_order_id' => (string) $order['id'],
                'provider_order_password_encrypted' => Crypt::encryptString((string) $order['password']),
                'provider_status' => $order['status'] ?? 'Preparing',
                'status' => 'processing',
                'updated_at' => now(),
            ]);

            $bank->setSourceToken($order['id'], (string) $order['password'], $storedTokenId);
            $bank->executeRecurring($order['id']);
            $details = $bank->getOrderDetails($order['id']);
            if (!$this->orderMatchesPayment($details, (float) $context['amount'])) {
                $this->markUnresolvedPayment($subscription, $paymentId, 'AmountOrCurrencyMismatch');
                report(new RuntimeException('Kapital Bank recurring order amount or currency mismatch.'));
                return;
            }
            $status = (string) ($details['status'] ?? 'Unknown');

            DB::table('payments')->where('id', $paymentId)->update([
                'provider_status' => $status,
                'provider_txn_id' => data_get($details, 'trans.0.actionId')
                    ?? data_get($details, 'trans.0.ridByPmo'),
                'updated_at' => now(),
            ]);

            DB::table('payment_events')->insertOrIgnore([
                'payment_id' => $paymentId,
                'event_key' => 'kapital-order-' . $order['id'] . '-recurring-check-' . $status,
                'payload' => json_encode(['status' => $status], JSON_UNESCAPED_UNICODE),
                'signature_valid' => null,
                'received_at' => now(),
            ]);

            $isPaid = $status === 'FullyPaid' || ($status === 'Closed' && ($details['prevStatus'] ?? null) === 'FullyPaid');

            if ($isPaid) {
                $subscriptions->applySuccessfulPayment($paymentId);
                return;
            }

            if ($status === 'PartiallyPaid') {
                $this->markUnresolvedPayment($subscription, $paymentId, 'PartiallyPaid');
                return;
            }

            if (in_array($status, ['Cancelled', 'Rejected', 'Refused', 'Expired', 'Declined', 'Errors', 'Voided', 'Refunded'], true)
                || ($status === 'Closed' && ($details['prevStatus'] ?? null) !== 'FullyPaid')) {
                $this->recordFailure($subscription, $paymentId, 'Kapital Bank order status: ' . $status);
                return;
            }

            // Non-final bank states are left pending; do not start another charge while status is uncertain.
            DB::table('payments')->where('id', $paymentId)->update([
                'status' => 'processing',
                'next_retry_at' => now()->addHour(),
                'updated_at' => now(),
            ]);
            DB::table('subscriptions')->where('id', $subscription->id)->update([
                'next_payment_at' => now()->addHour(),
                'updated_at' => now(),
            ]);
        } catch (\Throwable $exception) {
            $payment = DB::table('payments')->where('id', $paymentId)->first();
            if ($payment && $payment->provider_order_id) {
                $this->verifyPendingPayment($subscription, $payment, $bank, $subscriptions);
            } else {
                // The create-order response may have been lost. The API contract
                // has no order lookup by our internal UUID, so do not retry blindly.
                $this->markUnresolvedPayment($subscription, $paymentId, 'CreationUnverified');
            }
            report(new RuntimeException('Kapital Bank recurring charge requires reconciliation.'));
        }
    }

    private function verifyPendingPayment(
        object $subscription,
        object $payment,
        KapitalBankService $bank,
        SubscriptionService $subscriptions
    ): void {
        try {
            $details = $bank->getOrderDetails($payment->provider_order_id);
            if (!$this->orderMatchesPayment($details, (float) $payment->amount)) {
                $this->markUnresolvedPayment($subscription, (int) $payment->id, 'AmountOrCurrencyMismatch');
                report(new RuntimeException('Kapital Bank recurring order amount or currency mismatch during status check.'));
                return;
            }
            $status = (string) ($details['status'] ?? 'Unknown');

            DB::table('payments')->where('id', $payment->id)->update([
                'provider_status' => $status,
                'provider_txn_id' => data_get($details, 'trans.0.actionId')
                    ?? data_get($details, 'trans.0.ridByPmo'),
                'updated_at' => now(),
            ]);

            DB::table('payment_events')->insertOrIgnore([
                'payment_id' => $payment->id,
                'event_key' => 'kapital-order-' . $payment->provider_order_id . '-recurring-status-' . $status,
                'payload' => json_encode([
                    'status' => $status,
                    'prevStatus' => $details['prevStatus'] ?? null,
                ], JSON_UNESCAPED_UNICODE),
                'signature_valid' => null,
                'received_at' => now(),
            ]);

            $isPaid = $status === 'FullyPaid'
                || ($status === 'Closed' && ($details['prevStatus'] ?? null) === 'FullyPaid');

            if ($isPaid) {
                $subscriptions->applySuccessfulPayment((int) $payment->id);
                return;
            }

            if ($status === 'PartiallyPaid') {
                $this->markUnresolvedPayment($subscription, (int) $payment->id, 'PartiallyPaid');
                return;
            }

            if (in_array($status, ['Cancelled', 'Rejected', 'Refused', 'Expired', 'Declined', 'Errors', 'Voided', 'Refunded'], true)
                || ($status === 'Closed' && ($details['prevStatus'] ?? null) !== 'FullyPaid')) {
                $this->recordFailure($subscription, (int) $payment->id, 'Kapital Bank order status: ' . $status);
                return;
            }

            $freshSubscription = DB::table('subscriptions')->where('id', $subscription->id)->first();
            if ($freshSubscription?->retry_until && strtotime($freshSubscription->retry_until) <= now()->timestamp) {
                $this->recordFailure($subscription, (int) $payment->id, 'Kapital Bank order remained pending beyond the retry window.');
                return;
            }

            DB::table('payments')->where('id', $payment->id)->update([
                'next_retry_at' => now()->addHour(),
                'updated_at' => now(),
            ]);
            DB::table('subscriptions')->where('id', $subscription->id)->update([
                'next_payment_at' => now()->addHour(),
                'updated_at' => now(),
            ]);
        } catch (\Throwable $exception) {
            $freshSubscription = DB::table('subscriptions')->where('id', $subscription->id)->first();
            if ($freshSubscription?->retry_until && strtotime($freshSubscription->retry_until) <= now()->timestamp) {
                $this->recordFailure($subscription, (int) $payment->id, 'Kapital Bank payment status could not be verified before retry window expired.');
                return;
            }

            DB::table('payments')->where('id', $payment->id)->update([
                'next_retry_at' => now()->addHour(),
                'updated_at' => now(),
            ]);
            DB::table('subscriptions')->where('id', $subscription->id)->update([
                'next_payment_at' => now()->addHour(),
                'updated_at' => now(),
            ]);
            report(new RuntimeException('Kapital Bank recurring payment status poll failed.'));
        }
    }

    private function orderMatchesPayment(array $order, float $expectedAmount): bool
    {
        if (strtoupper((string) ($order['currency'] ?? '')) !== 'USD') return false;
        if (!isset($order['amount']) || !is_numeric($order['amount'])) return false;

        return round((float) $order['amount'], 2) === round($expectedAmount, 2);
    }

    private function markUnresolvedPayment(object $subscription, int $paymentId, string $providerStatus): void
    {
        DB::transaction(function () use ($subscription, $paymentId, $providerStatus) {
            DB::table('payments')->where('id', $paymentId)->update([
                'status' => 'processing',
                'provider_status' => mb_substr($providerStatus, 0, 50),
                'next_retry_at' => null,
                'updated_at' => now(),
            ]);

            DB::table('subscriptions')->where('id', $subscription->id)->update([
                'status' => 'grace',
                'next_payment_at' => null,
                'last_payment_status' => 'verification_pending',
                'updated_at' => now(),
            ]);
        });
    }

    private function recordFailure(object $subscription, ?int $paymentId, string $reason): void
    {
        DB::transaction(function () use ($subscription, $paymentId, $reason) {
            $fresh = DB::table('subscriptions')->where('id', $subscription->id)->lockForUpdate()->first();
            if (!$fresh) return;

            $attempts = ((int) $fresh->failed_payment_attempts) + 1;
            $retryUntil = $fresh->retry_until ? Carbon::parse($fresh->retry_until) : now()->addDays(5);
            $shouldRetry = $attempts < 5 && now()->lt($retryUntil);

            DB::table('subscriptions')->where('id', $fresh->id)->update([
                'status' => $shouldRetry ? 'grace' : 'payment_failed',
                'failed_payment_attempts' => $attempts,
                'retry_until' => $shouldRetry ? $retryUntil : null,
                'next_payment_at' => $shouldRetry ? now()->addDay() : null,
                'auto_renew' => $shouldRetry,
                'last_payment_status' => 'failed',
                'updated_at' => now(),
            ]);

            if (!$shouldRetry) {
                $subscriptions = DB::table('subscriptions')->where('id', $fresh->id)->first();
                if ($subscriptions) {
                    app(SubscriptionService::class)->moveFailedPlaceSubscriptionToPending($subscriptions);
                }
            }

            if ($paymentId) {
                DB::table('payments')->where('id', $paymentId)->update([
                    'status' => 'failed',
                    'failure_reason' => mb_substr($reason, 0, 255),
                    'next_retry_at' => $shouldRetry ? now()->addDay() : null,
                    'updated_at' => now(),
                ]);
            }
        });
    }
}
