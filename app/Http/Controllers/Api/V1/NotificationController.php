<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class NotificationController extends Controller
{
    public function index(Request $request)
    {
        $rows = DB::table('notifications')
            ->where('notifiable_type', 'App\\Models\\User')
            ->where('notifiable_id', $request->user()->id)
            ->orderByDesc('created_at')->limit(30)->get();
        $unreadCount = DB::table('notifications')
            ->where('notifiable_type', 'App\\Models\\User')
            ->where('notifiable_id', $request->user()->id)
            ->whereNull('read_at')->count();
        $applicationUnreadCount = DB::table('notifications')
            ->where('notifiable_type', 'App\\Models\\User')
            ->where('notifiable_id', $request->user()->id)
            ->whereNull('read_at')
            ->where('data', 'like', '%\"type\":\"load_application\"%')
            ->count();
        return response()->json(['data' => $rows->map(function ($row) {
            $row->data = json_decode($row->data, true);
            return $row;
        }), 'unread_count' => $unreadCount, 'application_unread_count' => $applicationUnreadCount]);
    }

    public function markRead(Request $request, string $id)
    {
        $updated = DB::table('notifications')
            ->where('id', $id)->where('notifiable_type', 'App\\Models\\User')
            ->where('notifiable_id', $request->user()->id)->update(['read_at' => now(), 'updated_at' => now()]);
        if (!$updated) return response()->json(['error' => ['code' => 'not_found', 'message' => 'Bildiriş tapılmadı']], 404);
        return response()->json(['data' => ['read' => true]]);
    }
}
