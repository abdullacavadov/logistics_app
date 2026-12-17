<?php
namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\SubscriptionService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Yük elanına müraciət — yalnız sayt hesabına bağlı elanlar. */
class ApplicationController extends Controller
{
    public function store(Request $r, int $loadId, SubscriptionService $subs)
    {
        $user = $r->user();
        $data = $r->validate(['message' => 'nullable|string|max:1000']);
        if ($user->is_blocked) return $this->err('account_blocked', 'Hesab bloklanıb', 403);
        if (!DB::table('user_roles')->where(['user_id' => $user->id, 'role' => 'carrier'])->exists())
            return $this->err('not_carrier', 'Daşıyıcı hüququ yoxdur', 403);
        if (!$subs->hasActiveCarrierSubscription($user->id))
            return $this->err('subscription_required', 'Aktiv abunəlik tələb olunur', 402, ['subscription_url' => '/account/subscription']);

        return DB::transaction(function () use ($data, $loadId, $user) {
            $load = DB::table('loads')->where('id', $loadId)->lockForUpdate()->first();
            if (!$load || !in_array($load->status, ['published', 'has_applications']))
                return $this->err('load_inactive', 'Elan aktiv deyil', 422);
            // Imported WP ads have no local owner account and must not accept applications.
            if (empty($load->user_id) || ($load->applications ?? null) !== 'web')
                return $this->err('application_unavailable', 'Bu elan sayt üzərindən yerləşdirilməyib və müraciət qəbul etmir', 422);
            if ((int) $load->user_id === (int) $user->id)
                return $this->err('own_load', 'Öz elanınıza müraciət edə bilməzsiniz', 422);
            $exists = DB::table('applications')->where(['load_id' => $load->id, 'carrier_id' => $user->id])
                ->whereIn('status', ['pending', 'accepted'])->lockForUpdate()->exists();
            if ($exists) return $this->err('duplicate', 'Bu elana artıq müraciət etmisiniz', 409);

            $id = DB::table('applications')->insertGetId([
                'load_id' => $load->id, 'carrier_id' => $user->id, 'message' => $data['message'] ?? null,
                'status' => 'pending', 'created_at' => now(), 'updated_at' => now(),
            ]);
            DB::table('loads')->where('id', $load->id)->where('status', 'published')->update(['status' => 'has_applications']);
            DB::table('notifications')->insert([
                'id' => (string) \Illuminate\Support\Str::uuid(),
                'type' => 'App\\Notifications\\LoadApplicationReceived',
                'notifiable_type' => 'App\\Models\\User', 'notifiable_id' => $load->user_id,
                'data' => json_encode([
                    'type' => 'load_application', 'application_id' => $id, 'load_id' => $load->id,
                    'load_title' => $load->title, 'driver_id' => $user->id, 'driver_name' => $user->name,
                    'message' => 'Elanınıza yeni müraciət daxil olub.',
                ], JSON_UNESCAPED_UNICODE),
                'read_at' => null, 'created_at' => now(), 'updated_at' => now(),
            ]);
            return response()->json(['data' => ['id' => $id, 'status' => 'pending']], 201);
        });
    }

    private function err(string $code, string $msg, int $http, array $extra = [])
    {
        return response()->json(['error' => ['code' => $code, 'message' => $msg] + $extra], $http);
    }
}
