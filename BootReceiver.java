package com.csm.drive;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import org.json.JSONObject;

/** Phone restarted (or the app was updated): bring auto-backup back without opening the app. */
public class BootReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent intent) {
        try {
            JSONObject cfg = BackupStore.getConfig(c);
            JSONObject al = cfg.optJSONObject("albums");
            if (BackupStore.getAuth(c) == null || !cfg.optBoolean("enabled", true) || al == null || al.length() == 0) return;
            BackupScheduler.ensureRunning(c);
            BackupControlReceiver.armHeartbeat(c);
            if (!cfg.optBoolean("paused", false)) BackupScheduler.runNow(c, false);
        } catch (Exception ignored) { }
    }
}
