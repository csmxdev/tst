package com.csm.drive;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import org.json.JSONObject;

/** Notification buttons (Pause / Resume) and the 15-minute heartbeat alarm. */
public class BackupControlReceiver extends BroadcastReceiver {
    static final String PAUSE = "com.csm.drive.PAUSE";
    static final String RESUME = "com.csm.drive.RESUME";
    static final String TICK = "com.csm.drive.TICK";

    static PendingIntent pi(Context c, String action) {
        Intent i = new Intent(c, BackupControlReceiver.class).setAction(action);
        return PendingIntent.getBroadcast(c, action.hashCode() & 0xFFFF, i,
                PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
    }

    /** Re-arms a lightweight alarm so a run happens even if WorkManager / the service was killed. */
    static void armHeartbeat(Context c) {
        try {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            long at = System.currentTimeMillis() + 15 * 60 * 1000L;
            if (Build.VERSION.SDK_INT >= 23) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi(c, TICK));
            else am.set(AlarmManager.RTC_WAKEUP, at, pi(c, TICK));
        } catch (Exception ignored) { }
    }

    @Override public void onReceive(Context c, Intent intent) {
        String a = intent == null ? null : intent.getAction();
        if (a == null) return;
        Context app = c.getApplicationContext();
        try {
            if (PAUSE.equals(a)) {
                BackupStore.setPaused(app, true);
                BackupStore.setStatus(app, "paused", "আপলোড পজ করা আছে");
                ((NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE)).cancel(4242);
                BackupService.start(app); // refresh its notification (now shows Resume)
            } else if (RESUME.equals(a)) {
                BackupStore.setPaused(app, false);
                BackupStore.setStatus(app, "idle", "আবার চালু হয়েছে");
                BackupService.start(app);
                BackupScheduler.runNow(app, false);
            } else if (TICK.equals(a)) {
                JSONObject cfg = BackupStore.getConfig(app);
                JSONObject al = cfg.optJSONObject("albums");
                if (BackupStore.getAuth(app) != null && cfg.optBoolean("enabled", true) && al != null && al.length() > 0) {
                    armHeartbeat(app);
                    BackupScheduler.ensureRunning(app);
                    if (!cfg.optBoolean("paused", false)) BackupScheduler.runNow(app, false);
                }
            }
        } catch (Exception ignored) { }
    }
}
