<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\SubscriptionService;
use App\Services\SubscriptionDiscountService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SubscriptionController extends Controller
{
    /** One monthly USD base price; country multiplier is applied only to the signed-in user's profile country. */
    public function plans()
    {
        $settings = DB::table('subscription_settings')->where('id', 1)->first();

        return response()->json(['data' => $settings ? [[
            'id' => 1,
            'kind' => 'carrier',
            'unit_price' => (float) $settings->monthly_base_price_usd,
            'currency' => 'USD',
            'duration_months' => 1,
        ]] : []]);
    }

    public function adminIndex(Request $request)
    {
        if (!$this->isAdmin($request)) return $this->forbidden();

        return response()->json([
            'data' => [
                'settings' => DB::table('subscription_settings')->where('id', 1)->first(),
                'countries' => DB::table('countries')
                    ->select('id', 'iso2', 'name', 'subscription_multiplier', 'is_active')
                    ->orderBy('name')
                    ->get(),
            ],
        ]);
    }

    public function updateSettings(Request $request)
    {
        if (!$this->isAdmin($request)) return $this->forbidden();

        $data = $request->validate([
            'monthly_base_price_usd' => 'required|numeric|gt:0|max:999999999',
            'monthly_place_price' => 'sometimes|numeric|gt:0|max:999999999',
            'forwarded_multiplier' => 'sometimes|numeric|gt:0|max:100',
            'usd_to_azn' => 'sometimes|numeric|gt:0|max:100000',
        ]);

        DB::table('subscription_settings')->where('id', 1)->update([
            'monthly_base_price_usd' => round((float) $data['monthly_base_price_usd'], 2),
            'monthly_place_price' => round((float) ($data['monthly_place_price'] ?? DB::table('subscription_settings')->where('id', 1)->value('monthly_place_price') ?? 0), 2),
            'forwarded_multiplier' => round((float) ($data['forwarded_multiplier'] ?? DB::table('subscription_settings')->where('id', 1)->value('forwarded_multiplier') ?? 1), 4),
            'usd_to_azn' => round((float) ($data['usd_to_azn'] ?? DB::table('subscription_settings')->where('id', 1)->value('usd_to_azn') ?? 1.7), 6),
            'updated_at' => now(),
        ]);

        return response()->json([
            'data' => DB::table('subscription_settings')->where('id', 1)->first(),
        ]);
    }

    public function updateCountryMultiplier(Request $request, int $countryId)
    {
        if (!$this->isAdmin($request)) return $this->forbidden();

        $data = $request->validate([
            'subscription_multiplier' => 'required|numeric|gt:0|max:100',
        ]);

        $countryExists = DB::table('countries')->where('id', $countryId)->exists();
        if (!$countryExists) {
            return response()->json([
                'error' => ['code' => 'country_not_found', 'message' => 'Ölkə tapılmadı.'],
            ], 404);
        }

        DB::table('countries')->where('id', $countryId)->update([
            'subscription_multiplier' => round((float) $data['subscription_multiplier'], 4),
        ]);

        return response()->json([
            'data' => DB::table('countries')
                ->select('id', 'iso2', 'name', 'subscription_multiplier', 'is_active')
                ->find($countryId),
        ]);
    }

    public function quote(Request $request)
    {
        $request->validate(['promo_code' => 'nullable|string|max:64']);
        $user = $request->user();
        if (!DB::table('user_roles')->where('user_id', $user->id)->whereIn('role', ['carrier', 'forwarder'])->exists()) {
            return response()->json([
                'error' => ['code' => 'not_carrier', 'message' => 'Daşıyıcı hüququ lazımdır'],
            ], 403);
        }

        if (!$user->country_id) {
            return response()->json([
                'error' => ['code' => 'country_required', 'message' => 'Profilinizdə qeydiyyat ölkəsi seçilməyib.'],
            ], 422);
        }

        $country = DB::table('countries')
            ->where('id', $user->country_id)
            ->where('is_active', 1)
            ->first();

        if (!$country) {
            return response()->json([
                'error' => ['code' => 'country_unavailable', 'message' => 'Profil ölkəniz aktiv deyil.'],
            ], 422);
        }

        $settings = DB::table('subscription_settings')->where('id', 1)->first();
        $basePrice = (float) ($settings->monthly_base_price_usd ?? 0);
        $multiplier = (float) ($country->subscription_multiplier ?? 1);
        $isForwarder = DB::table('user_roles')->where(['user_id' => $user->id, 'role' => 'forwarder'])->exists();
        if ($isForwarder) $multiplier *= (float) ($settings->forwarded_multiplier ?? 1);
        $subtotal = round($basePrice * $multiplier, 2);
        $discounts = app(SubscriptionDiscountService::class)->calculate($country, $subtotal, $request->query('promo_code'), (int) $user->id);

        if ($basePrice <= 0 || $multiplier <= 0) {
            return response()->json([
                'error' => ['code' => 'price_not_configured', 'message' => 'Abunəlik qiyməti hələ administrator tərəfindən təyin edilməyib.'],
            ], 503);
        }

        $total = $discounts['total'];

        return response()->json(['data' => [
            'country_id' => $country->id,
            'country_iso2' => $country->iso2,
            'country_name' => $country->name,
            'base_monthly_price_usd' => $basePrice,
            'country_multiplier' => $multiplier,
            'subtotal' => $subtotal,
            'automatic_discount_percent' => $discounts['automatic_discount_percent'],
            'promo_discount_percent' => $discounts['promo_discount_percent'],
            'promo_code' => $discounts['promo_code'],
            'discount_amount_usd' => $discounts['discount_amount_usd'],
            'usd_to_azn' => (float) ($settings->usd_to_azn ?? 1.7),
            'total' => $total,
            'currency' => 'USD',
            'billing_period' => 'monthly',
            'payment_available' => (bool) config('services.kapital_bank.username')
                && (bool) config('services.kapital_bank.password')
                && (bool) config('services.kapital_bank.base_url'),
        ]]);
    }

    public function mine(Request $request, SubscriptionService $subscriptions)
    {
        $subscription = DB::table('subscriptions as s')
            ->leftJoin('payment_methods as pm', 'pm.id', '=', 's.payment_method_id')
            ->where('s.user_id', $request->user()->id)
            ->where('s.kind', 'carrier')
            ->orderByDesc('s.id')
            ->select(
                's.*',
                'pm.display_name as payment_card_display_name',
                'pm.brand as payment_card_brand',
                'pm.expiration as payment_card_expiration',
                'pm.status as payment_card_status'
            )
            ->first();

        return response()->json(['data' => [
            'subscription' => $subscription,
            'is_active' => $subscriptions->hasActiveCarrierSubscription($request->user()->id),
        ]]);
    }

    public function paymentHistory(Request $request)
    {
        $payments = DB::table('payments as p')
            ->where('p.user_id', $request->user()->id)
            ->where('p.currency', 'USD')
            ->whereExists(function ($query) {
                $query->select(DB::raw(1))
                    ->from('subscriptions as s')
                    ->whereColumn('s.id', 'p.subscription_id')
                    ->where('s.kind', 'carrier');
            })
            ->orderByDesc('p.id')
            ->limit(30)
            ->get([
                'p.id',
                'p.amount',
                'p.currency',
                'p.status',
                'p.base_amount_usd',
                'p.country_multiplier',
                'p.country_name',
                'p.country_iso2',
                'p.attempt_number',
                'p.provider_status',
                'p.failure_reason',
                'p.created_at',
                'p.paid_at',
            ]);

        return response()->json(['data' => $payments]);
    }

    public function cancel(Request $request)
    {
        $subscription = DB::table('subscriptions')
            ->where('user_id', $request->user()->id)
            ->where('kind', 'carrier')
            ->whereIn('status', ['active', 'grace'])
            ->orderByDesc('id')
            ->first();

        if (!$subscription) {
            return response()->json([
                'error' => ['code' => 'subscription_not_found', 'message' => 'Aktiv abunəlik tapılmadı.'],
            ], 404);
        }

        DB::table('subscriptions')->where('id', $subscription->id)->update([
            'auto_renew' => false,
            'status' => 'cancelled',
            'cancelled_at' => now(),
            'cancel_reason' => 'user_cancelled',
            'updated_at' => now(),
        ]);

        return response()->json([
            'data' => [
                'cancelled' => true,
                'ends_at' => $subscription->ends_at,
                'message' => 'Avtomatik yenilənmə dayandırıldı. Ödənilmiş müddət bitənədək giriş aktiv qalacaq.',
            ],
        ]);
    }

    private function isAdmin(Request $request): bool
    {
        return DB::table('user_roles')->where([
            'user_id' => $request->user()->id,
            'role' => 'admin',
        ])->exists();
    }

    private function forbidden()
    {
        return response()->json([
            'error' => ['code' => 'forbidden', 'message' => 'Administrator hüququ tələb olunur'],
        ], 403);
    }
}
