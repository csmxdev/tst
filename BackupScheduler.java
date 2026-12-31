package com.csm.drive;

import android.content.Context;
import android.os.Build;
import android.provider.MediaStore;

import androidx.work.BackoffPolicy;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;

import org.json.JSONObject;

import java.util.concurrent.TimeUnit;

public class BackupScheduler {

    /** Periodic safety-net run (every 15 min, honours Wi-Fi/charging settings) + the instant media trigger. */
    static void schedule(Context c) {
        JSONObject cfg = BackupStore.getConfig(c);
        boolean wifi = cfg.optBoolean("wifiOnly", true);
        boolean charging = cfg.optBoolean("chargingOnly", false);
        Constraints cons = new Constraints.Builder()
                .setRequiredNetworkType(wifi ? NetworkType.UNMETERED : NetworkType.CONNECTED)
                .setRequiresCharging(charging)
                .build();
        PeriodicWorkRequest p = new PeriodicWorkRequest.Builder(BackupWorker.class, 15, TimeUnit.MINUTES)
                .setConstraints(cons)
                .setBackoffCriteria(BackoffPolicy.LINEAR, 30, TimeUnit.SECONDS).build();
        WorkManager.getInstance(c).enqueueUniquePeriodicWork("csm-periodic", ExistingPeriodicWorkPolicy.UPDATE, p);
        armTrigger(c);
        BackupControlReceiver.armHeartbeat(c);
        startServiceIfWanted(c);
    }

    /** Cheap, idempotent: make sure periodic work, the media trigger and the watcher service are alive. */
    static void ensureRunning(Context c) {
        JSONObject cfg = BackupStore.getConfig(c);
        JSONObject al = cfg.optJSONObject("albums");
        if (BackupStore.getAuth(c) == null || !cfg.optBoolean("enabled", true) || al == null || al.length() == 0) return;
        schedule(c);
    }

    private static void startServiceIfWanted(Context c) {
        JSONObject cfg = BackupStore.getConfig(c);
        JSONObject al = cfg.optJSONObject("albums");
        if (cfg.optBoolean("service", true) && cfg.optBoolean("enabled", true) && al != null && al.length() > 0)
            BackupService.start(c);
        else BackupService.stop(c);
    }

    static void cancelAll(Context c) {
        BackupService.stop(c);
        WorkManager wm = WorkManager.getInstance(c);
        wm.cancelUniqueWork("csm-periodic");
        wm.cancelUniqueWork("csm-trigger");
        wm.cancelUniqueWork("csm-run");
        wm.cancelUniqueWork("csm-manual");
    }

    /** Fires when a new photo/video appears in MediaStore (even if the app is closed). */
    static void armTrigger(Context c) {
        if (Build.VERSION.SDK_INT < 24) return;
        Constraints.Builder b = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED);
        b.addContentUriTrigger(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, true);
        b.addContentUriTrigger(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, true);
        b.setTriggerContentUpdateDelay(5, TimeUnit.SECONDS);
        b.setTriggerContentMaxDelay(30, TimeUnit.SECONDS);
        OneTimeWorkRequest r = new OneTimeWorkRequest.Builder(TriggerWorker.class).setConstraints(b.build()).build();
        WorkManager.getInstance(c).enqueueUniqueWork("csm-trigger", ExistingWorkPolicy.REPLACE, r);
    }

    /** manual=true ignores Wi-Fi/charging limits (user tapped "Backup now" or shared files). */
    static void runNow(Context c, boolean manual) {
        if (manual) BackupStore.setPaused(c, false); // an explicit upload request always un-pauses
        JSONObject cfg = BackupStore.getConfig(c);
        boolean wifi = !manual && cfg.optBoolean("wifiOnly", true);
        boolean charging = !manual && cfg.optBoolean("chargingOnly", false);
        Constraints cons = new Constraints.Builder()
                .setRequiredNetworkType(wifi ? NetworkType.UNMETERED : NetworkType.CONNECTED)
                .setRequiresCharging(charging)
                .build();
        OneTimeWorkRequest r = new OneTimeWorkRequest.Builder(BackupWorker.class).setConstraints(cons)
                .setBackoffCriteria(BackoffPolicy.LINEAR, 30, TimeUnit.SECONDS).build();
        WorkManager.getInstance(c).enqueueUniqueWork(manual ? "csm-manual" : "csm-run",
                manual ? ExistingWorkPolicy.REPLACE : ExistingWorkPolicy.KEEP, r);
    }
}
