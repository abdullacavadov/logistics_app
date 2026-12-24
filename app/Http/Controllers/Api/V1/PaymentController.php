<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\KapitalBankService;
use App\Services\SubscriptionService;
use App\Services\SubscriptionDiscountService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

class PaymentController extends Controller
{
    public function checkout(Request $request, KapitalBankService $bank)
    {
        $request->validate(['promo_code' => 'nullable|string|max:64']);
        $user = $request->user();
        if (!DB::table('user_roles')->where('user_id', $user->id)->whereIn('role', ['carrier', 'forwarder'])->exists()) {
            return response()->json([
                'error' => ['code' => 'not_carrier', 'message' => 'Daşıyıcı hüququ lazımdır.'],
            ], 403);
        }

        if (!$user->country_id) {
            return response()->json([
                'error' => ['code' => 'country_required', 'message' => 'Profilinizdə qeydiyyat ölkəsi seçilməyib.'],
            ], 422);
        }

        $country = DB::table('countries')->where('id', $user->country_id)->where('is_active', 1)->first();
        $settings = DB::table('subscription_settings')->where('id', 1)->first();
        $basePrice = (float) ($settings->monthly_base_price_usd ?? 0);
        $multiplier = (float) ($country->subscription_multiplier ?? 0);

        if (!$country || $basePrice <= 0 || $multiplier <= 0) {
            return response()->json([
                'error' => ['code' => 'price_not_configured', 'message' => 'Abunəlik qiyməti hesablanmayıb.'],
            ], 503);
        }

        $isForwarder = DB::table('user_roles')->where(['user_id' => $user->id, 'role' => 'forwarder'])->exists();
        if ($isForwarder) $multiplier *= (float) ($settings->forwarded_multiplier ?? 1);
        $subtotal = round($basePrice * $multiplier, 2);
        $discounts = app(SubscriptionDiscountService::class)->calculate($country, $subtotal, $request->input('promo_code'), (int) $user->id);
        $amount = $discounts['total'];
        $usdToAzn = (float) ($settings->usd_to_azn ?? 1.7);

        $checkoutContext = DB::transaction(function () use ($user, $country, $basePrice, $multiplier, $amount, $subtotal, $discounts, $usdToAzn) {
            DB::table('users')->where('id', $user->id)->lockForUpdate()->first();

            $paidSubscriptionExists = DB::table('subscriptions')
                ->where('user_id', $user->id)
                ->where('kind', 'carrier')
                ->whereIn('status', ['active', 'cancelled'])
                ->where('ends_at', '>=', now())
                ->exists();

            if ($paidSubscriptionExists) {
                return ['error' => 'subscription_active'];
            }

            $pendingPayment = DB::table('payments')
                ->where('payments.user_id', $user->id)
                ->whereIn('payments.status', ['initiated', 'processing'])
                ->whereExists(function ($query) {
                    $query->select(DB::raw(1))
                        ->from('subscriptions as pending_subscriptions')
                        ->whereColumn('pending_subscriptions.id', 'payments.subscription_id')
                        ->where('pending_subscriptions.kind', 'carrier');
                })
                ->orderByDesc('payments.id')
                ->lockForUpdate()
                ->first();

            if ($pendingPayment) {
                return [
                    'existing_payment_id' => $pendingPayment->id,
                    'existing_checkout_url' => $pendingPayment->checkout_url,
                    'existing_provider_order_id' => $pendingPayment->provider_order_id,
                    'existing_provider_order_password_encrypted' => $pendingPayment->provider_order_password_encrypted,
                    'existing_amount' => $pendingPayment->amount,
                    'existing_promo_code' => $pendingPayment->promo_code,
                    'existing_payment_status' => $pendingPayment->provider_status,
                ];
            }

            $graceSubscription = DB::table('subscriptions')
                ->where('user_id', $user->id)
                ->where('kind', 'carrier')
                ->where('status', 'grace')
                ->where('retry_until', '>=', now())
                ->orderByDesc('id')
                ->lockForUpdate()
                ->first();

            if ($graceSubscription) {
                $subscriptionId = $graceSubscription->id;
                DB::table('subscriptions')->where('id', $subscriptionId)->update([
                    'country_id' => $country->id,
                    'base_monthly_price_usd' => $basePrice,
                    'country_multiplier' => $multiplier,
                    'monthly_price_usd' => $amount,
                    'updated_at' => now(),
                ]);
            } else {
                // A new manual subscription supersedes any exhausted retry state.
                DB::table('subscriptions')
                    ->where('user_id', $user->id)
                    ->where('kind', 'carrier')
                    ->where('status', 'grace')
                    ->where(function ($query) {
                        $query->where('retry_until', '<', now())->orWhereNull('retry_until');
                    })
                    ->update([
                        'status' => 'payment_failed',
                        'auto_renew' => false,
                        'next_payment_at' => null,
                        'updated_at' => now(),
                    ]);

                $subscriptionId = DB::table('subscriptions')->insertGetId([
                    'user_id' => $user->id,
                    'kind' => 'carrier',
                    'country_id' => $country->id,
                    'plan_id' => null,
                    'status' => 'payment_pending',
                    'auto_renew' => false,
                    'base_monthly_price_usd' => $basePrice,
                    'country_multiplier' => $multiplier,
                    'monthly_price_usd' => $amount,
                    'failed_payment_attempts' => 0,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            $paymentId = DB::table('payments')->insertGetId([
                'subscription_id' => $subscriptionId,
                'user_id' => $user->id,
                'order_id' => (string) Str::uuid(),
                'amount' => $amount,
                'currency' => 'USD',
                'status' => 'initiated',
                'period_applied' => false,
                'base_amount_usd' => $basePrice,
                'country_multiplier' => $multiplier,
                'subtotal_amount_usd' => $subtotal,
                'automatic_discount_percent' => $discounts['automatic_discount_percent'],
                'promo_discount_percent' => $discounts['promo_discount_percent'],
                'discount_amount_usd' => $discounts['discount_amount_usd'],
                'promo_code' => $discounts['promo_code'],
                'usd_to_azn' => $usdToAzn,
                'country_id' => $country->id,
                'country_iso2' => $country->iso2,
                'country_name' => $country->name,
                'attempt_number' => 1,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            return ['payment_id' => $paymentId];
        });

        if (($checkoutContext['error'] ?? null) === 'subscription_active') {
            return response()->json([
                'error' => ['code' => 'subscription_active', 'message' => 'Aktiv abunəliyiniz var.'],
            ], 409);
        }

        if (isset($checkoutContext['existing_payment_id'])) {
            $requestedPromoCode = strtoupper(trim((string) $request->input('promo_code', '')));
            $existingPromoCode = strtoupper(trim((string) ($checkoutContext['existing_promo_code'] ?? '')));
            $samePriceSnapshot = abs((float) $checkoutContext['existing_amount'] - $amount) < 0.005
                && $existingPromoCode === $requestedPromoCode;

            if (!$samePriceSnapshot) {
                // Never replace an order until Kapital confirms that it is no longer payable.
                if (empty($checkoutContext['existing_provider_order_id'])) {
                    return response()->json([
                        'error' => [
                            'code' => 'payment_reconciliation_required',
                            'message' => 'Əvvəlki bank sifarişinin yaradılma statusu təsdiqlənməyib. Təhlükəsizlik üçün yeni sifariş açılmadı; dəstək xidməti ilə əlaqə saxlayın.',
                        ],
                    ], 409);
                }

                try {
                    $previousOrder = $bank->getOrderDetails((string) $checkoutContext['existing_provider_order_id']);
                } catch (\Throwable $exception) {
                    report(new RuntimeException('Previous Kapital Bank order could not be verified before repricing.'));
                    return response()->json([
                        'error' => [
                            'code' => 'payment_verification_pending',
                            'message' => 'Əvvəlki bank sifarişinin statusunu yoxlamaq mümkün olmadı. Bir qədər sonra yenidən cəhd edin.',
                        ],
                    ], 409);
                }

                if (!$this->orderMatchesPayment($previousOrder, (object) [
                    'amount' => $checkoutContext['existing_amount'],
                ])) {
                    DB::table('payments')->where('id', $checkoutContext['existing_payment_id'])->update([
                        'provider_status' => 'AmountOrCurrencyMismatch',
                        'updated_at' => now(),
                    ]);
                    return response()->json([
                        'error' => [
                            'code' => 'payment_reconciliation_required',
                            'message' => 'Əvvəlki bank sifarişinin məbləğ və ya valyuta məlumatı uyğun gəlmir. Manual yoxlama tələb olunur.',
                        ],
                    ], 409);
                }

                $previousStatus = (string) ($previousOrder['status'] ?? 'Unknown');
                $previousOrderPaid = $previousStatus === 'FullyPaid'
                    || ($previousStatus === 'Closed' && ($previousOrder['prevStatus'] ?? null) === 'FullyPaid');

                if ($previousOrderPaid) {
                    // Reuse the normal verified return flow so card-token storage and
                    // subscription activation are handled exactly as for a bank callback.
                    $request->query->set('payment', (string) $checkoutContext['existing_payment_id']);
                    $request->query->set('refresh', '1');

                    return $this->return($request, $bank, app(SubscriptionService::class));
                }

                $terminalUnpaidStatuses = ['Cancelled', 'Rejected', 'Refused', 'Expired', 'Declined', 'Voided', 'Errors'];
                $previousOrderIsClosedUnpaid = $previousStatus === 'Closed'
                    && ($previousOrder['prevStatus'] ?? null) !== 'FullyPaid';

                if (in_array($previousStatus, $terminalUnpaidStatuses, true) || $previousOrderIsClosedUnpaid) {
                    DB::transaction(function () use ($checkoutContext, $previousStatus) {
                        DB::table('payments')->where('id', $checkoutContext['existing_payment_id'])->update([
                            'status' => 'failed',
                            'provider_status' => $previousStatus,
                            'checkout_url' => null,
                            'failure_reason' => 'Previous Kapital Bank order ended without full payment: ' . $previousStatus,
                            'updated_at' => now(),
                        ]);

                        DB::table('subscriptions')
                            ->where('id', function ($query) use ($checkoutContext) {
                                $query->select('subscription_id')
                                    ->from('payments')
                                    ->where('id', $checkoutContext['existing_payment_id']);
                            })
                            ->where('status', 'payment_pending')
                            ->update([
                                'status' => 'payment_failed',
                                'updated_at' => now(),
                            ]);
                    });

                    // Re-run checkout now that the old bank order is confirmed terminal.
                    return $this->checkout($request, $bank);
                }

                // Local supersession does not cancel the HPP order at Kapital Bank.
                // The old order may still be paid; retain its bank identifiers/status for audit
                // and route any late payment to manual support/refund reconciliation.
                DB::transaction(function () use ($checkoutContext, $previousStatus) {
                    DB::table('payments')->where('id', $checkoutContext['existing_payment_id'])->update([
                        'status' => 'failed',
                        'provider_status' => $previousStatus,
                        'failure_reason' => 'Locally superseded by a replacement checkout after price/promo change. The old Kapital Bank HPP order may still accept payment; manual refund/reconciliation is required if it is paid later.',
                        'updated_at' => now(),
                    ]);

                    DB::table('subscriptions')
                        ->where('id', function ($query) use ($checkoutContext) {
                            $query->select('subscription_id')
                                ->from('payments')
                                ->where('id', $checkoutContext['existing_payment_id']);
                        })
                        ->where('status', 'payment_pending')
                        ->update([
                            'status' => 'payment_failed',
                            'updated_at' => now(),
                        ]);
                });

                // Re-run checkout to create a fresh bank order at the current price.
                return $this->checkout($request, $bank);
            }

            if (
                !empty($checkoutContext['existing_checkout_url'])
                && !empty($checkoutContext['existing_provider_order_id'])
                && !empty($checkoutContext['existing_provider_order_password_encrypted'])
            ) {
                try {
                    $existingCheckoutUrl = $bank->buildHppUrl(
                        (string) $checkoutContext['existing_checkout_url'],
                        (string) $checkoutContext['existing_provider_order_id'],
                        Crypt::decryptString((string) $checkoutContext['existing_provider_order_password_encrypted'])
                    );

                    return response()->json(['data' => [
                        'payment_id' => $checkoutContext['existing_payment_id'],
                        'checkout_url' => $existingCheckoutUrl,
                        'amount' => (float) $checkoutContext['existing_amount'],
                        'currency' => 'USD',
                        'country_multiplier' => $multiplier,
                    ]]);
                } catch (\Throwable $exception) {
                    report(new RuntimeException('Stored Kapital Bank checkout details could not be restored.'));
                }
            }

            $needsReconciliation = in_array(
                $checkoutContext['existing_payment_status'] ?? null,
                ['PartiallyPaid', 'AmountOrCurrencyMismatch', 'CreationUnverified'],
                true
            );

            return response()->json([
                'error' => [
                    'code' => $needsReconciliation ? 'payment_reconciliation_required' : 'payment_pending',
                    'message' => $needsReconciliation
                        ? 'Bank ödənişində uyğunsuzluq var və manual yoxlama tələb olunur. Dəstək xidməti ilə əlaqə saxlayın.'
                        : 'Ödəniş sorğusu artıq yaradılır. Bir qədər sonra yenidən yoxlayın.',
                ],
            ], 409);
        }

        $paymentId = (int) $checkoutContext['payment_id'];

        try {
            $order = $bank->createOrder([
                'typeRid' => 'Order_SMS',
                'amount' => number_format($amount, 2, '.', ''),
                'currency' => 'USD',
                'language' => 'az',
                'initiationEnvKind' => 'Browser',
                'title' => (string) config('app.name'),
                'description' => 'Carrier monthly subscription',
                'hppRedirectUrl' => route('kapital.payment.return', ['payment' => $paymentId]),
                'hppCofCapturePurposes' => ['UnspecifiedMit', 'Cit', 'Recurring'],
                'aut' => ['purpose' => 'AddCard'],
            ]);

            if (empty($order['hppUrl']) || empty($order['id']) || empty($order['password'])) {
                throw new RuntimeException('Kapital Bank HPP response is incomplete.');
            }

            $checkoutUrl = $bank->buildHppUrl(
                (string) $order['hppUrl'],
                (string) $order['id'],
                (string) $order['password']
            );

            DB::table('payments')->where('id', $paymentId)->update([
                'provider_order_id' => (string) $order['id'],
                'provider_order_password_encrypted' => Crypt::encryptString((string) $order['password']),
                'provider_status' => $order['status'] ?? 'Preparing',
                'checkout_url' => $order['hppUrl'],
                'status' => 'processing',
                'updated_at' => now(),
            ]);

            return response()->json([
                'data' => [
                    'payment_id' => $paymentId,
                    'checkout_url' => $checkoutUrl,
                    'amount' => $amount,
                    'currency' => 'USD',
                    'country_multiplier' => $multiplier,
                ],
            ]);
        } catch (\Throwable $exception) {
            // The request may have reached the bank despite a connection/response error.
            // Keep the payment pending until reconciliation to prevent duplicate orders.
            DB::table('payments')->where('id', $paymentId)->update([
                'status' => 'processing',
                'provider_status' => 'CreationUnverified',
                'failure_reason' => 'Kapital Bank order creation outcome requires verification',
                'next_retry_at' => null,
                'updated_at' => now(),
            ]);

            report($exception);

            return response()->json([
                'error' => ['code' => 'payment_provider_unavailable', 'message' => 'Bank ödəniş səhifəsini yaratmaq mümkün olmadı.'],
            ], 502);
        }
    }

    public function checkoutPlace(Request $request, int $placeId, KapitalBankService $bank)
    {
        $request->validate(['promo_code' => 'nullable|string|max:64']);
        $user = $request->user();
        if (!DB::table('user_roles')->where(['user_id' => $user->id, 'role' => 'business_owner'])->exists()) {
            return response()->json(['error' => ['code' => 'business_owner_required', 'message' => 'Məkan sahibi hesabı tələb olunur.']], 403);
        }
        $place = DB::table('business_places')->where('id', $placeId)->where('owner_id', $user->id)->first();
        if (!$place || $place->status === 'deactivated') {
            return response()->json(['error' => ['code' => 'place_not_found', 'message' => 'Məkan tapılmadı.']], 404);
        }
        $country = DB::table('countries')->where('id', $place->country_id)->where('is_active', true)->first();
        $settings = DB::table('subscription_settings')->where('id', 1)->first();
        $basePrice = (float) ($settings->monthly_place_price ?? 0);
        if (!$country || $basePrice <= 0) {
            return response()->json(['error' => ['code' => 'price_not_configured', 'message' => 'Məkan abunəliyinin aylıq qiyməti administrator tərəfindən təyin edilməyib.']], 503);
        }
        $multiplier = (float) ($country->subscription_multiplier ?? 0);
        if ($multiplier <= 0) return response()->json(['error' => ['code' => 'price_not_configured', 'message' => 'Ölkə abunəlik əmsalı düzgün təyin edilməyib.']], 503);
        $subtotal = round($basePrice * $multiplier, 2);
        $discounts = app(SubscriptionDiscountService::class)->calculate($country, $subtotal, $request->input('promo_code'), (int) $user->id, 'business_place', (int) $place->id);
        $amount = $discounts['total'];
        $context = DB::transaction(function () use ($user, $place, $country, $basePrice, $multiplier, $subtotal, $amount, $discounts, $settings) {
            DB::table('users')->where('id', $user->id)->lockForUpdate()->first();
            $paid = DB::table('subscriptions')->where('user_id', $user->id)->where('kind', 'business_place')->where('place_id', $place->id)->whereIn('status', ['active','cancelled'])->where('ends_at', '>=', now())->exists();
            if ($paid) return ['error' => 'active'];
            $pending = DB::table('payments')->where('user_id', $user->id)->whereIn('status', ['initiated','processing'])
                ->whereExists(fn ($q) => $q->select(DB::raw(1))->from('subscriptions as s')->whereColumn('s.id', 'payments.subscription_id')->where('s.kind', 'business_place')->where('s.place_id', $place->id))
                ->orderByDesc('id')->lockForUpdate()->first();
            if ($pending) {
                $samePendingPrice = abs((float) $pending->amount - $amount) < 0.005
                    && strtoupper(trim((string) ($pending->promo_code ?? ''))) === strtoupper(trim((string) ($discounts['promo_code'] ?? '')));
                if (!$samePendingPrice) {
                    return [
                        'error' => 'pending_price_mismatch',
                        'pending_payment_id' => $pending->id,
                        'pending_subscription_id' => $pending->subscription_id,
                        'pending_provider_order_id' => $pending->provider_order_id,
                        'pending_amount' => $pending->amount,
                    ];
                }

                return [
                    'error' => 'pending', 'pending_payment_id' => $pending->id,
                    'pending_checkout_url' => $pending->checkout_url, 'pending_provider_order_id' => $pending->provider_order_id,
                    'pending_provider_password' => $pending->provider_order_password_encrypted, 'pending_amount' => $pending->amount,
                ];
            }
            $subscriptionId = DB::table('subscriptions')->insertGetId([
                'user_id' => $user->id, 'kind' => 'business_place', 'place_id' => $place->id,
                'country_id' => $country->id, 'plan_id' => null, 'status' => 'payment_pending',
                'auto_renew' => false, 'base_monthly_price_usd' => $basePrice, 'country_multiplier' => $multiplier,
                'monthly_price_usd' => $amount, 'failed_payment_attempts' => 0,
                'created_at' => now(), 'updated_at' => now(),
            ]);
            $paymentId = DB::table('payments')->insertGetId([
                'subscription_id' => $subscriptionId, 'user_id' => $user->id, 'order_id' => (string) Str::uuid(),
                'amount' => $amount, 'currency' => 'USD', 'status' => 'initiated', 'period_applied' => false,
                'base_amount_usd' => $basePrice, 'country_multiplier' => $multiplier, 'subtotal_amount_usd' => $subtotal,
                'automatic_discount_percent' => $discounts['automatic_discount_percent'], 'promo_discount_percent' => $discounts['promo_discount_percent'],
                'discount_amount_usd' => $discounts['discount_amount_usd'], 'promo_code' => $discounts['promo_code'],
                'usd_to_azn' => (float) ($settings->usd_to_azn ?? 1.7), 'country_id' => $country->id,
                'country_iso2' => $country->iso2, 'country_name' => $country->name, 'attempt_number' => 1,
                'created_at' => now(), 'updated_at' => now(),
            ]);
            return ['payment_id' => $paymentId];
        });
        if (($context['error'] ?? null) === 'active') return response()->json(['error' => ['code' => 'subscription_active', 'message' => 'Bu məkanın aktiv abunəliyi var.']], 409);
        if (($context['error'] ?? null) === 'pending_price_mismatch') {
            if (empty($context['pending_provider_order_id'])) {
                return response()->json(['error' => [
                    'code' => 'payment_reconciliation_required',
                    'message' => 'Əvvəlki ödənişin bank sifarişi ID-si yoxdur. Bankda sifariş yaranıb-yaranmadığı təsdiqlənmədən yeni ödəniş açmaq təhlükəsiz deyil.',
                ]], 409);
            }

            try {
                $previousOrder = $bank->getOrderDetails((string) $context['pending_provider_order_id']);
            } catch (\Throwable $exception) {
                report(new RuntimeException('Previous business-place bank order could not be verified before repricing.'));
                return response()->json(['error' => [
                    'code' => 'payment_verification_pending',
                    'message' => 'Əvvəlki bank sifarişinin statusunu yoxlamaq mümkün olmadı. Bir qədər sonra yenidən cəhd edin.',
                ]], 409);
            }

            if (!$this->orderMatchesPayment($previousOrder, (object) ['amount' => $context['pending_amount']])) {
                DB::table('payments')->where('id', $context['pending_payment_id'])->update([
                    'provider_status' => 'AmountOrCurrencyMismatch',
                    'updated_at' => now(),
                ]);
                return response()->json(['error' => [
                    'code' => 'payment_reconciliation_required',
                    'message' => 'Əvvəlki bank sifarişinin məbləği və ya valyutası DB məlumatı ilə uyğun gəlmir. Manual yoxlama tələb olunur.',
                ]], 409);
            }

            $previousStatus = (string) ($previousOrder['status'] ?? 'Unknown');
            $previousOrderPaid = $previousStatus === 'FullyPaid'
                || ($previousStatus === 'Closed' && ($previousOrder['prevStatus'] ?? null) === 'FullyPaid');

            if ($previousOrderPaid) {
                $request->query->set('payment', (string) $context['pending_payment_id']);
                $request->query->set('refresh', '1');
                $this->return($request, $bank, app(SubscriptionService::class));

                return response()->json(['error' => [
                    'code' => 'previous_payment_paid',
                    'message' => 'Əvvəlki ödəniş bank tərəfindən təsdiqlənib və məkan abunəliyi aktivləşdirildi. Yeni ödənişə ehtiyac yoxdur.',
                ]], 409);
            }

            $terminalUnpaidStatuses = ['Cancelled', 'Rejected', 'Refused', 'Expired', 'Declined', 'Voided', 'Errors'];
            $previousOrderClosedUnpaid = $previousStatus === 'Closed'
                && ($previousOrder['prevStatus'] ?? null) !== 'FullyPaid';

            if (in_array($previousStatus, $terminalUnpaidStatuses, true) || $previousOrderClosedUnpaid) {
                DB::transaction(function () use ($context, $previousStatus) {
                    DB::table('payments')->where('id', $context['pending_payment_id'])->update([
                        'status' => 'failed',
                        'provider_status' => $previousStatus,
                        'checkout_url' => null,
                        'failure_reason' => 'Previous Kapital Bank order ended unpaid: ' . $previousStatus,
                        'updated_at' => now(),
                    ]);
                    DB::table('subscriptions')->where('id', $context['pending_subscription_id'])
                        ->where('status', 'payment_pending')
                        ->update(['status' => 'payment_failed', 'updated_at' => now()]);
                });

                // Only create a replacement after the bank confirms the old order is no longer payable.
                return $this->checkoutPlace($request, $placeId, $bank);
            }

            // DB status change does not cancel the HPP order at Kapital Bank.
            // Keep the provider order ID/status for audit; a late payment is a manual
            // refund/reconciliation case, while the user receives a new checkout now.
            DB::transaction(function () use ($context, $previousStatus) {
                DB::table('payments')->where('id', $context['pending_payment_id'])->update([
                    'status' => 'failed',
                    'provider_status' => $previousStatus,
                    'failure_reason' => 'Locally superseded by a replacement checkout after price/promo change. The old Kapital Bank HPP order may still accept payment; manual refund/reconciliation is required if it is paid later.',
                    'updated_at' => now(),
                ]);

                DB::table('subscriptions')->where('id', $context['pending_subscription_id'])
                    ->where('status', 'payment_pending')
                    ->update(['status' => 'payment_failed', 'updated_at' => now()]);
            });

            return $this->checkoutPlace($request, $placeId, $bank);
        }
        if (($context['error'] ?? null) === 'pending') {
            if (!empty($context['pending_checkout_url']) && !empty($context['pending_provider_order_id']) && !empty($context['pending_provider_password'])) {
                try {
                    $url = $bank->buildHppUrl((string) $context['pending_checkout_url'], (string) $context['pending_provider_order_id'], Crypt::decryptString((string) $context['pending_provider_password']));
                    return response()->json(['data' => ['payment_id' => $context['pending_payment_id'], 'checkout_url' => $url, 'amount' => (float) $context['pending_amount'], 'currency' => 'USD']]);
                } catch (\Throwable $exception) {
                    report(new RuntimeException('Stored business place checkout details could not be restored.'));
                }
            }
            return response()->json(['error' => ['code' => 'payment_pending', 'message' => 'Bu məkan üçün əvvəlki ödəniş sorğusu yekunlaşmayıb. Təkrar sifariş yaratmamaq üçün bank statusu yoxlanmalıdır.']], 409);
        }
        $paymentId = (int) $context['payment_id'];
        try {
            $order = $bank->createOrder([
                'typeRid' => 'Order_SMS', 'amount' => number_format($amount, 2, '.', ''), 'currency' => 'USD',
                'language' => 'az', 'initiationEnvKind' => 'Browser', 'title' => (string) config('app.name'),
                'description' => 'Business place monthly subscription: ' . $place->name,
                'hppRedirectUrl' => route('kapital.payment.return', ['payment' => $paymentId]),
                'hppCofCapturePurposes' => ['UnspecifiedMit', 'Cit', 'Recurring'], 'aut' => ['purpose' => 'AddCard'],
            ]);
            if (empty($order['hppUrl']) || empty($order['id']) || empty($order['password'])) throw new RuntimeException('Kapital Bank HPP response is incomplete.');
            $checkoutUrl = $bank->buildHppUrl((string) $order['hppUrl'], (string) $order['id'], (string) $order['password']);
            DB::table('payments')->where('id', $paymentId)->update([
                'provider_order_id' => (string) $order['id'], 'provider_order_password_encrypted' => Crypt::encryptString((string) $order['password']),
                'provider_status' => $order['status'] ?? 'Preparing', 'checkout_url' => $order['hppUrl'], 'status' => 'processing', 'updated_at' => now(),
            ]);
            return response()->json(['data' => ['payment_id' => $paymentId, 'checkout_url' => $checkoutUrl, 'amount' => $amount, 'currency' => 'USD']]);
        } catch (\Throwable $exception) {
            DB::table('payments')->where('id', $paymentId)->update(['status' => 'processing', 'provider_status' => 'CreationUnverified', 'failure_reason' => 'Kapital Bank order creation outcome requires verification', 'next_retry_at' => null, 'updated_at' => now()]);
            report($exception);
            return response()->json(['error' => ['code' => 'payment_provider_unavailable', 'message' => 'Bank ödəniş səhifəsini yaratmaq mümkün olmadı.']], 502);
        }
    }

    public function refresh(Request $request, int $paymentId, KapitalBankService $bank, SubscriptionService $subscriptions)
    {
        $payment = DB::table('payments')
            ->where('id', $paymentId)
            ->where('user_id', $request->user()->id)
            ->first();

        if (!$payment) {
            return response()->json(['message' => 'Ödəniş tapılmadı.'], 404);
        }

        if (!$payment->provider_order_id && in_array($payment->status, ['initiated', 'processing'], true)) {
            DB::table('payments')->where('id', $payment->id)->update([
                'status' => 'processing',
                'provider_status' => 'CreationUnverified',
                'next_retry_at' => null,
                'updated_at' => now(),
            ]);
            DB::table('subscriptions')->where('id', $payment->subscription_id)->update([
                'next_payment_at' => null,
                'last_payment_status' => 'verification_pending',
                'updated_at' => now(),
            ]);

            return response()->json(['status' => 'verification_pending']);
        }

        $request->query->set('payment', (string) $paymentId);
        $request->query->set('refresh', '1');

        return $this->return($request, $bank, $subscriptions);
    }

    public function return(Request $request, KapitalBankService $bank, SubscriptionService $subscriptions)
    {
        $paymentId = $request->query('payment');
        $payment = is_numeric($paymentId)
            ? DB::table('payments')->where('id', (int) $paymentId)->first()
            : null;

        if (!$payment) {
            return $this->redirectToFrontend('failed', $request);
        }

        if ($payment->period_applied) {
            $hasSavedCard = DB::table('subscriptions')
                ->where('id', $payment->subscription_id)
                ->whereNotNull('payment_method_id')
                ->exists();

            return $this->redirectToFrontend($hasSavedCard ? 'success' : 'success_card_not_saved', $request);
        }

        if (!$payment->provider_order_id) {
            return $this->redirectToFrontend('failed', $request);
        }

        try {
            // Ignore redirect query status; verify the order directly with Kapital Bank.
            $order = $bank->getOrderDetails($payment->provider_order_id);
        } catch (\Throwable $exception) {
            report(new RuntimeException('Kapital Bank payment status verification failed.'));
            return $this->redirectToFrontend('verification_pending', $request);
        }

        if (!$this->orderMatchesPayment($order, $payment)) {
            DB::table('payments')->where('id', $payment->id)->update([
                'provider_status' => 'AmountOrCurrencyMismatch',
                'checkout_url' => null,
                'updated_at' => now(),
            ]);
            report(new RuntimeException('Kapital Bank order amount or currency did not match the internal payment.'));
            return $this->redirectToFrontend('verification_pending', $request);
        }

        $status = (string) ($order['status'] ?? 'Unknown');
        DB::table('payments')->where('id', $payment->id)->update([
            'provider_status' => $status,
            'provider_txn_id' => data_get($order, 'trans.0.actionId')
                ?? data_get($order, 'trans.0.ridByPmo'),
            'updated_at' => now(),
        ]);

        DB::table('payment_events')->insertOrIgnore([
            'payment_id' => $payment->id,
            'event_key' => 'kapital-order-' . $payment->provider_order_id . '-return-' . $status,
            'payload' => json_encode(['status' => $status], JSON_UNESCAPED_UNICODE),
            'signature_valid' => null,
            'received_at' => now(),
        ]);

        $isPaid = $status === 'FullyPaid' || ($status === 'Closed' && ($order['prevStatus'] ?? null) === 'FullyPaid');

        if ($status === 'PartiallyPaid') {
            // A partial debit is not a full subscription payment and must not be retried blindly.
            DB::table('payments')->where('id', $payment->id)->update([
                'status' => 'processing',
                'provider_status' => 'PartiallyPaid',
                'checkout_url' => null,
                'next_retry_at' => null,
                'updated_at' => now(),
            ]);
            DB::table('subscriptions')->where('id', $payment->subscription_id)->update([
                'next_payment_at' => null,
                'last_payment_status' => 'verification_pending',
                'updated_at' => now(),
            ]);
            return $this->redirectToFrontend('verification_pending', $request);
        }

        if ($isPaid && str_contains((string) ($payment->failure_reason ?? ''), 'Locally superseded by a replacement checkout')) {
            // A superseded HPP order can still be paid at the bank. Record the verified
            // payment for manual refund/reconciliation, but do not apply a second subscription period.
            DB::table('payments')->where('id', $payment->id)->update([
                'status' => 'processing',
                'provider_status' => $status,
                'provider_txn_id' => data_get($order, 'trans.0.actionId')
                    ?? data_get($order, 'trans.0.ridByPmo'),
                'failure_reason' => 'Late payment received for a locally superseded checkout. Subscription period was not applied; manual refund/reconciliation required.',
                'next_retry_at' => null,
                'updated_at' => now(),
            ]);

            DB::table('subscriptions')->where('id', $payment->subscription_id)->update([
                'next_payment_at' => null,
                'last_payment_status' => 'manual_reconciliation_required',
                'updated_at' => now(),
            ]);

            return $this->redirectToFrontend('verification_pending', $request);
        }

        if ($isPaid) {
            $storedTokenId = data_get($order, 'storedTokens.0.id');

            if ($storedTokenId !== null && $storedTokenId !== '') {
                $srcToken = data_get($order, 'srcToken', []);
                $tokenHash = hash('sha256', (string) $storedTokenId);

                DB::transaction(function () use ($payment, $storedTokenId, $srcToken, $tokenHash) {
                    DB::table('payment_methods')->where('user_id', $payment->user_id)
                        ->update(['is_default' => false, 'updated_at' => now()]);

                    DB::table('payment_methods')->updateOrInsert(
                        [
                            'user_id' => $payment->user_id,
                            'provider' => 'kapital_bank',
                            'provider_token_hash' => $tokenHash,
                        ],
                        [
                            'provider_token_encrypted' => Crypt::encryptString((string) $storedTokenId),
                            'display_name' => data_get($srcToken, 'displayName'),
                            'brand' => data_get($srcToken, 'card.brand'),
                            'expiration' => data_get($srcToken, 'card.expiration'),
                            'is_default' => true,
                            'status' => 'active',
                            'updated_at' => now(),
                            'created_at' => now(),
                        ]
                    );

                    $methodId = DB::table('payment_methods')
                        ->where('user_id', $payment->user_id)
                        ->where('provider', 'kapital_bank')
                        ->where('provider_token_hash', $tokenHash)
                        ->value('id');

                    DB::table('subscriptions')->where('id', $payment->subscription_id)->update([
                        'payment_method_id' => $methodId,
                        'auto_renew' => true,
                        'updated_at' => now(),
                    ]);
                });
            }

            $subscriptions->applySuccessfulPayment((int) $payment->id);

            return $this->redirectToFrontend($storedTokenId ? 'success' : 'success_card_not_saved', $request);
        }

        $finalFailureStatuses = ['Cancelled', 'Rejected', 'Refused', 'Expired', 'Declined', 'Errors', 'Voided', 'Refunded'];
        if (in_array($status, $finalFailureStatuses, true) || ($status === 'Closed' && ($order['prevStatus'] ?? null) !== 'FullyPaid')) {
            DB::table('payments')->where('id', $payment->id)->update([
                'status' => 'failed',
                'failure_reason' => 'Kapital Bank order status: ' . $status,
                'updated_at' => now(),
            ]);
            $subscription = DB::table('subscriptions')->where('id', $payment->subscription_id)->first();
            $keepGrace = $subscription
                && $subscription->status === 'grace'
                && $subscription->retry_until
                && strtotime($subscription->retry_until) >= now()->timestamp;

            DB::table('subscriptions')->where('id', $payment->subscription_id)->update([
                'status' => $keepGrace ? 'grace' : 'payment_failed',
                'auto_renew' => $keepGrace,
                'updated_at' => now(),
            ]);

            if (!$keepGrace) {
                $failedSubscription = DB::table('subscriptions')->where('id', $payment->subscription_id)->first();
                if ($failedSubscription) {
                    $subscriptions->moveFailedPlaceSubscriptionToPending($failedSubscription);
                }
            }

            return $this->redirectToFrontend('failed', $request);
        }

        return $this->redirectToFrontend('processing', $request);
    }

    private function orderMatchesPayment(array $order, object $payment): bool
    {
        if (strtoupper((string) ($order['currency'] ?? '')) !== 'USD') {
            return false;
        }

        if (!isset($order['amount']) || !is_numeric($order['amount'])) {
            return false;
        }

        return round((float) $order['amount'], 2) === round((float) $payment->amount, 2);
    }

    private function redirectToFrontend(string $status, ?Request $request = null)
    {
        if ($request?->boolean('refresh')) {
            return response()->json(['status' => $status]);
        }

        $base = rtrim((string) config('services.frontend_url', config('app.url')), '/');
        $paymentId = $request?->query('payment');
        $isPlacePayment = is_numeric($paymentId) && DB::table('payments as p')
            ->join('subscriptions as s', 's.id', '=', 'p.subscription_id')
            ->where('p.id', (int) $paymentId)
            ->where('s.kind', 'business_place')
            ->exists();
        $destination = $isPlacePayment ? '/my/business-places' : '/pricing-analytics';

        return redirect()->away($base . $destination . '?payment=' . urlencode($status));
    }
}
