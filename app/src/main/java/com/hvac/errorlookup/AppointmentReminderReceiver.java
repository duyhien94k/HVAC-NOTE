package com.hvac.errorlookup;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.HashSet;
import java.util.Set;

/**
 * Nhắc riêng từng hẹn việc trước 1 giờ hẹn.
 *
 * JS (jobs.js) đẩy danh sách hẹn sắp tới qua bridge
 * scheduleAppointmentReminders(json) mỗi khi mở app / lưu / sửa / xoá /
 * hoàn thành hẹn. Danh sách được lưu SharedPreferences để đặt lại báo
 * thức sau khi khởi động máy (BOOT_COMPLETED) hoặc cập nhật app
 * (MY_PACKAGE_REPLACED) mà không cần mở app.
 *
 * Báo thức: exact khi máy đã cấp quyền báo thức chính xác
 * (SCHEDULE_EXACT_ALARM, Android 12+), không thì inexact
 * setAndAllowWhileIdle — có thể trễ ít phút khi máy ngủ sâu.
 * Hẹn tạo/sửa khi đã trong vòng 1 giờ trước giờ hẹn: thông báo ngay
 * một lần (chống lặp theo id + giờ hẹn đã thông báo).
 */
public class AppointmentReminderReceiver extends BroadcastReceiver {

    static final String PREFS = "hvac_appt_reminders";
    static final String KEY_LIST = "scheduled_json";
    static final String KEY_NOTIFIED = "notified_keys";
    static final String ACTION_REMIND = "com.hvac.errorlookup.APPT_REMIND";
    private static final String CHANNEL_ID = "nhac_hen_viec";
    private static final int NOTIF_ID_BASE = 10000;

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action)
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            rescheduleStored(context);
            return;
        }
        if (!ACTION_REMIND.equals(action)) return;
        String id = intent.getStringExtra("id");
        long at = intent.getLongExtra("at", 0L);
        // Receiver exported (cần cho BOOT_COMPLETED): chỉ thông báo khi
        // hẹn còn nằm trong danh sách đã lưu, tránh app khác giả mạo.
        JSONObject item = findStored(context, id, at);
        if (item == null) return;
        postNotification(context, item);
    }

    /** JS gọi: thay toàn bộ lịch nhắc bằng danh sách mới. */
    static boolean scheduleAll(Context context, String json) {
        try {
            JSONArray list = new JSONArray(json == null ? "[]" : json);
            SharedPreferences prefs =
                    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            // Huỷ báo thức của danh sách cũ trước khi đặt danh sách mới
            // (hẹn đã xoá/hoàn thành/đổi giờ không còn nhắc nữa).
            cancelAll(context, parse(prefs.getString(KEY_LIST, "[]")));
            prefs.edit().putString(KEY_LIST, list.toString()).apply();
            applySchedule(context, list);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private static void rescheduleStored(Context context) {
        try {
            SharedPreferences prefs =
                    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            applySchedule(context, parse(prefs.getString(KEY_LIST, "[]")));
        } catch (Exception ignored) {
        }
    }

    private static JSONArray parse(String json) {
        try {
            return new JSONArray(json == null ? "[]" : json);
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    private static void applySchedule(Context context, JSONArray list) {
        AlarmManager am =
                (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        long now = System.currentTimeMillis();
        for (int i = 0; i < list.length(); i++) {
            JSONObject item = list.optJSONObject(i);
            if (item == null) continue;
            long at = item.optLong("at", 0L);
            long remindAt = item.optLong("remindAt", 0L);
            if (at <= now) continue; // giờ hẹn đã qua: không nhắc nữa
            if (remindAt <= now) {
                // Đã trong vòng 1 giờ trước giờ hẹn: nhắc ngay, một lần.
                if (!alreadyNotified(context, item)) {
                    postNotification(context, item);
                }
                continue;
            }
            if (am == null) continue;
            PendingIntent pi = reminderPendingIntent(context, item);
            try {
                if (Build.VERSION.SDK_INT >= 31 && am.canScheduleExactAlarms()) {
                    am.setExactAndAllowWhileIdle(
                            AlarmManager.RTC_WAKEUP, remindAt, pi);
                } else if (Build.VERSION.SDK_INT >= 23) {
                    // Chưa được cấp báo thức chính xác: inexact, vẫn
                    // thức dậy được khi máy ngủ nhưng có thể trễ ít phút.
                    am.setAndAllowWhileIdle(
                            AlarmManager.RTC_WAKEUP, remindAt, pi);
                } else {
                    am.setExact(AlarmManager.RTC_WAKEUP, remindAt, pi);
                }
            } catch (Exception ignored) {
            }
        }
    }

    private static void cancelAll(Context context, JSONArray list) {
        AlarmManager am =
                (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        for (int i = 0; i < list.length(); i++) {
            JSONObject item = list.optJSONObject(i);
            if (item == null) continue;
            try {
                am.cancel(reminderPendingIntent(context, item));
            } catch (Exception ignored) {
            }
        }
    }

    private static int requestCode(JSONObject item) {
        String key = item.optString("id", "") + "@" + item.optLong("at", 0L);
        return NOTIF_ID_BASE + Math.abs(key.hashCode() % 100000);
    }

    private static PendingIntent reminderPendingIntent(
            Context context, JSONObject item) {
        Intent intent = new Intent(context, AppointmentReminderReceiver.class);
        intent.setAction(ACTION_REMIND);
        intent.putExtra("id", item.optString("id", ""));
        intent.putExtra("at", item.optLong("at", 0L));
        int flags = PendingIntent.FLAG_UPDATE_CURRENT
                | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getBroadcast(
                context, requestCode(item), intent, flags);
    }

    private static JSONObject findStored(Context context, String id, long at) {
        if (id == null) return null;
        SharedPreferences prefs =
                context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONArray list = parse(prefs.getString(KEY_LIST, "[]"));
        for (int i = 0; i < list.length(); i++) {
            JSONObject item = list.optJSONObject(i);
            if (item != null && id.equals(item.optString("id", ""))
                    && at == item.optLong("at", 0L)) {
                return item;
            }
        }
        return null;
    }

    private static String notifiedKey(JSONObject item) {
        return item.optString("id", "") + "@" + item.optLong("at", 0L);
    }

    private static boolean alreadyNotified(Context context, JSONObject item) {
        SharedPreferences prefs =
                context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        Set<String> keys = prefs.getStringSet(KEY_NOTIFIED, null);
        return keys != null && keys.contains(notifiedKey(item));
    }

    private static void markNotified(Context context, JSONObject item) {
        SharedPreferences prefs =
                context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        Set<String> keys = new HashSet<String>();
        Set<String> old = prefs.getStringSet(KEY_NOTIFIED, null);
        if (old != null) keys.addAll(old);
        keys.add(notifiedKey(item));
        // Giữ danh sách chống lặp gọn: chỉ cần các hẹn còn trong lịch.
        JSONArray list = parse(prefs.getString(KEY_LIST, "[]"));
        Set<String> live = new HashSet<String>();
        for (int i = 0; i < list.length(); i++) {
            JSONObject it = list.optJSONObject(i);
            if (it != null) live.add(notifiedKey(it));
        }
        keys.retainAll(live);
        prefs.edit().putStringSet(KEY_NOTIFIED, keys).apply();
    }

    private static void postNotification(Context context, JSONObject item) {
        try {
            if (Build.VERSION.SDK_INT >= 33
                    && context.checkSelfPermission(
                            android.Manifest.permission.POST_NOTIFICATIONS)
                            != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return;
            }
            NotificationManager nm = (NotificationManager)
                    context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            if (Build.VERSION.SDK_INT >= 26) {
                NotificationChannel channel = new NotificationChannel(
                        CHANNEL_ID, "Nhắc giờ hẹn",
                        NotificationManager.IMPORTANCE_HIGH);
                channel.setDescription("Nhắc trước 1 giờ khi sắp tới giờ hẹn việc");
                channel.setShowBadge(true);
                nm.createNotificationChannel(channel);
            }
            int icon = context.getResources().getIdentifier(
                    "ic_stat_badge", "drawable", context.getPackageName());
            if (icon == 0) icon = android.R.drawable.ic_dialog_info;
            Intent open = new Intent(context, MainActivity.class);
            open.putExtra("open_work_tab", true);
            open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                    | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT
                    | (Build.VERSION.SDK_INT >= 23
                            ? PendingIntent.FLAG_IMMUTABLE : 0);
            PendingIntent content = PendingIntent.getActivity(
                    context, requestCode(item), open, piFlags);
            String title = item.optString("title", "Sắp tới giờ hẹn");
            String body = item.optString("body", "");
            Notification.Builder builder = Build.VERSION.SDK_INT >= 26
                    ? new Notification.Builder(context, CHANNEL_ID)
                    : new Notification.Builder(context);
            builder.setSmallIcon(icon)
                    .setContentTitle(title)
                    .setContentText(body)
                    .setStyle(new Notification.BigTextStyle().bigText(body))
                    .setContentIntent(content)
                    .setCategory(Notification.CATEGORY_REMINDER)
                    .setVisibility(Notification.VISIBILITY_PUBLIC)
                    .setPriority(Notification.PRIORITY_HIGH)
                    .setAutoCancel(true);
            if (Build.VERSION.SDK_INT >= 26) {
                builder.setBadgeIconType(Notification.BADGE_ICON_SMALL);
            }
            nm.notify(requestCode(item), builder.build());
            markNotified(context, item);
        } catch (Exception ignored) {
        }
    }
}
