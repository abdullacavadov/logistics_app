<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SubscriptionDiscountService
{
    public function calculate(object $country, float $subtotal, ?string $promoCode = null, ?int $userId = null, string $subscriptionKind = 'carrier', ?int $subscriptionTargetId = null): array
    {
        $now = now();
        $hasPreviousSuccessfulPayment = $userId !== null && DB::table('payments')
            ->where('user_id', $userId)
            ->where('period_applied', true)
            ->whereExists(function ($query) use ($subscriptionKind, $subscriptionTargetId) {
                $query->select(DB::raw(1))
                    ->from('subscriptions as s')
                    ->whereColumn('s.id', 'payments.subscription_id')
                    ->where('s.kind', $subscriptionKind)
                    ->when($subscriptionTargetId !== null, fn ($q) => $q->where('s.place_id', $subscriptionTargetId));
            })
            ->exists();
        $active = DB::table('discounts')->where('status', 'active')
            ->where(fn ($q) => $q->whereNull('starts_at')->orWhere('starts_at', '<=', $now))
            ->where(fn ($q) => $q->whereNull('ends_at')->orWhere('ends_at', '>=', $now));

        $automatic = (clone $active)->where('discount_type', 'automatic')
            ->where(function ($q) use ($country) {
                $q->where('audience_type', 'all')
                    ->orWhere(fn ($countryQuery) => $countryQuery->where('audience_type', 'country')->where(function ($audience) use ($country) { $audience->whereRaw('UPPER(audience_value) = ?', [strtoupper((string) $country->iso2)])->orWhere('audience_value', (string) $country->id); }))
                    ->orWhere(fn ($continentQuery) => $continentQuery->where('audience_type', 'continent')->whereRaw('LOWER(audience_value) = ?', [strtolower((string) ($country->continent ?? ''))]))
                    ->orWhere(fn ($regionQuery) => $regionQuery->where('audience_type', 'region')->whereRaw('LOWER(audience_value) = ?', [strtolower((string) ($country->region ?? ''))]));
            })->orderByDesc('discount_percent')->first();

        $automaticPercent = (float) ($automatic->discount_percent ?? 0);
        $afterAutomatic = round($subtotal * (1 - $automaticPercent / 100), 2);
        $promo = null;
        $promoPercent = 0.0;

        if ($promoCode !== null && trim($promoCode) !== '') {
            if ($hasPreviousSuccessfulPayment) {
                throw ValidationException::withMessages(['promo_code' => 'Promokod yalnız ilk abunəlik ödənişində istifadə edilə bilər.']);
            }

            $promo = (clone $active)->where('discount_type', 'promo_code')
                ->whereRaw('UPPER(promo_code) = ?', [strtoupper(trim($promoCode))])
                ->where(function ($q) use ($country) {
                    $q->where('audience_type', 'all')
                        ->orWhere(fn ($x) => $x->where('audience_type', 'country')->where(function ($audience) use ($country) { $audience->whereRaw('UPPER(audience_value) = ?', [strtoupper((string) $country->iso2)])->orWhere('audience_value', (string) $country->id); }))
                        ->orWhere(fn ($x) => $x->where('audience_type', 'continent')->whereRaw('LOWER(audience_value) = ?', [strtolower((string) ($country->continent ?? ''))]))
                        ->orWhere(fn ($x) => $x->where('audience_type', 'region')->whereRaw('LOWER(audience_value) = ?', [strtolower((string) ($country->region ?? ''))]));
                })->first();

            if (!$promo) {
                throw ValidationException::withMessages(['promo_code' => 'Promokod etibarsızdır, aktiv deyil və ya profil ölkənizə uyğun gəlmir.']);
            }
            $promoPercent = (float) $promo->discount_percent;
        }

        $total = round($afterAutomatic * (1 - $promoPercent / 100), 2);
        return [
            'automatic_discount_percent' => $automaticPercent,
            'promo_discount_percent' => $promoPercent,
            'promo_code' => $promo ? $promo->promo_code : null,
            'discount_amount_usd' => round($subtotal - $total, 2),
            'total' => $total,
        ];
    }
}
