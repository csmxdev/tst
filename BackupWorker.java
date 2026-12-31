package com.csm.drive;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.work.ForegroundInfo;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import org.json.JSONObject;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;

/** Encrypts + uploads every new photo/video from the chosen albums and the share queue. */
public class BackupWorker extends Worker {
    private static final AtomicBoolean RUNNING = new AtomicBoolean(false);
    /** Set when a new run was requested while one was active — the active run then scans again. */
    static final AtomicBoolean DIRTY = new AtomicBoolean(false);
    private static final String CHANNEL = "csm_backup";
    private static final int NOTIF_ID = 4242;

    public BackupWorker(@NonNull Context context, @NonNull WorkerParameters params) { super(context, params); }

    @NonNull @Override
    public Result doWork() {
        if (!RUNNING.compareAndSet(false, true)) { DIRTY.set(true); return Result.success(); } // active run will re-scan
        try {
            Result r;
            int rounds = 0;
            do {
                DIRTY.set(false);
                r = run();
                rounds++;
            } while (DIRTY.get() && rounds < 20 && !isStopped() && !BackupStore.isPaused(getApplicationContext())
                    && r.equals(Result.success()));
            return r;
        } catch (Exception e) {
            BackupStore.setStatus(getApplicationContext(), "error", "Unexpected: " + e.getMessage());
            return Result.retry();
        } finally { RUNNING.set(false); }
    }

    private Result run() throws Exception {
        final Context ctx = getApplicationContext();
        JSONObject auth = BackupStore.getAuth(ctx);
        if (auth == null) {
            BackupStore.setStatus(ctx, "error", "অ্যাপ খুলে একবার লগইন করুন");
            return Result.success();
        }
        JSONObject cfg = BackupStore.getConfig(ctx);
        if (!cfg.optBoolean("enabled", true)) return Result.success();
        if (cfg.optBoolean("paused", false)) {
            BackupStore.setStatus(ctx, "paused", "আপলোড পজ করা আছে");
            return Result.success();
        }

        BackupStore.Db db = new BackupStore.Db(ctx);
        List<Item> items = new ArrayList<>(db.queue());
        items.addAll(MediaScanner.scan(ctx, cfg, db));
        if (items.isEmpty()) {
            BackupStore.setStatus(ctx, "idle", "সব আপ-টু-ডেট");
            return Result.success();
        }

        String workerUrl = auth.getString("workerUrl");
        String dbUrl = auth.getString("dbUrl");
        String idToken; byte[] key;
        try {
            idToken = Backend.refreshIdToken(ctx, auth);
            key = Backend.fetchKey(workerUrl, idToken);
        } catch (Backend.HttpError e) {
            if (e.code >= 500) return Result.retry();
            BackupStore.setStatus(ctx, "error", "লগইন/key সমস্যা: " + e.getMessage() + " — অ্যাপ খুলে আবার লগইন করুন");
            return Result.success();
        } catch (IOException e) {
            BackupStore.setStatus(ctx, "offline", "অফলাইন — অনলাইন হলে নিজে থেকে আপলোড শুরু হবে (" + items.size() + " টা অপেক্ষায়)");
            return Result.retry(); // no network: files stay queued, WorkManager + the network callback resume later
        }
        long tokenAt = System.currentTimeMillis();

        int ok = 0, failed = 0, total = items.size();
        createChannel(ctx);
        for (int i = 0; i < total; i++) {
            if (isStopped()) { BackupStore.addUploaded(ctx, ok); return Result.retry(); }
            if (BackupStore.isPaused(ctx)) {
                BackupStore.addUploaded(ctx, ok);
                BackupStore.setStatus(ctx, "paused", "আপলোড পজ করা আছে (" + ok + " টা হয়েছে)");
                ((NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE)).cancel(NOTIF_ID);
                return Result.success();
            }
            Item it = items.get(i);
            progress(ctx, "আপলোড হচ্ছে " + (i + 1) + "/" + total, i, total);
            BackupStore.setStatus(ctx, "running", "আপলোড হচ্ছে " + (i + 1) + "/" + total);

            try {
                if (System.currentTimeMillis() - tokenAt > 40 * 60 * 1000L) {
                    idToken = Backend.refreshIdToken(ctx, auth);
                    tokenAt = System.currentTimeMillis();
                }
                uploadOne(ctx, db, it, workerUrl, dbUrl, idToken, key);
                ok++;
            } catch (Backend.HttpError e) {
                if (e.code == 401 || e.code == 403) {
                    try { // token may have just expired — refresh once and retry this file
                        idToken = Backend.refreshIdToken(ctx, auth);
                        tokenAt = System.currentTimeMillis();
                        uploadOne(ctx, db, it, workerUrl, dbUrl, idToken, key);
                        ok++;
                        continue;
                    } catch (Exception e2) {
                        BackupStore.addUploaded(ctx, ok);
                        BackupStore.setStatus(ctx, "error", "অনুমতি সমস্যা: " + e.getMessage());
                        return Result.success();
                    }
                }
                if (e.code == 507) { // all Cloudinary accounts full
                    BackupStore.addUploaded(ctx, ok);
                    BackupStore.setStatus(ctx, "error", "Cloudinary ভর্তি: " + e.getMessage());
                    return Result.success();
                }
                if (e.code >= 500 || e.code == 408 || e.code == 429) { BackupStore.addUploaded(ctx, ok); return Result.retry(); }
                failed++; // permanent per-file problem
                if (it.key != null) db.mark(it.key, "failed");
                else if (it.queueId >= 0) db.delQueue(it.queueId);
            } catch (java.io.FileNotFoundException e) { // file vanished / unreadable: skip it for good
                failed++;
                if (it.key != null) db.mark(it.key, "failed");
                else if (it.queueId >= 0) db.delQueue(it.queueId);
            } catch (IOException e) {
                BackupStore.addUploaded(ctx, ok);
                BackupStore.setStatus(ctx, "offline", "নেটওয়ার্ক নেই — অনলাইন হলে বাকিগুলো নিজে আপলোড হবে");
                return Result.retry();
            } catch (Exception e) {
                failed++;
                if (it.key != null) db.mark(it.key, "failed");
                else if (it.queueId >= 0) db.delQueue(it.queueId);
            }
        }
        BackupStore.addUploaded(ctx, ok);
        BackupStore.setStatus(ctx, failed > 0 ? "warn" : "ok",
                ok + " টা আপলোড হয়েছে" + (failed > 0 ? ", " + failed + " টা ব্যর্থ" : ""));
        ((NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE)).cancel(NOTIF_ID);
        return Result.success();
    }

    private void uploadOne(Context ctx, BackupStore.Db db, Item it, String workerUrl, String dbUrl,
                           String idToken, byte[] key) throws Exception {
        File enc = new File(ctx.getCacheDir(), "enc_" + System.nanoTime() + ".tmp");
        try {
            String iv;
            try (InputStream in = it.uri != null ? ctx.getContentResolver().openInputStream(it.uri)
                                                  : new java.io.FileInputStream(it.path)) {
                if (in == null) throw new IOException("cannot open " + it.name);
                iv = Backend.encrypt(in, enc, key);
            }
            JSONObject up = Backend.upload(workerUrl, idToken, enc, it.name + ".txt");
            String id = Backend.pushRecord(dbUrl, idToken, it, up, iv);
            if (it.key != null) db.mark(it.key, "done");
            // Text reading is best-effort and runs only AFTER the upload is safely recorded,
            // so an OCR problem can never block or repeat an upload.
            if (!id.isEmpty() && it.size < 25L * 1024 * 1024 && BackupStore.getConfig(ctx).optBoolean("ocr", true)) {
                try {
                    String t = OcrEngine.fromItem(ctx, it);
                    if (t != null) {
                        Backend.fbSetField(dbUrl, idToken, id, "ocrText", JSONObject.quote(t));
                        Backend.fbSetField(dbUrl, idToken, id, "ocrDone", "true");
                    }
                } catch (Throwable ignored) { }
            }
            if (it.queueId >= 0) { db.delQueue(it.queueId); new File(it.path).delete(); }
        } finally {
            //noinspection ResultOfMethodCallIgnored
            enc.delete();
        }
    }

    /* ─── notification ─── */
    private void createChannel(Context ctx) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Auto backup", NotificationManager.IMPORTANCE_LOW);
            ((NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE)).createNotificationChannel(ch);
        }
    }

    private void progress(Context ctx, String text, int done, int total) {
        Notification n = new NotificationCompat.Builder(ctx, CHANNEL)
                .setSmallIcon(android.R.drawable.stat_sys_upload)
                .setContentTitle("CSM Drive ব্যাকআপ")
                .setContentText(text)
                .setProgress(total, done, false)
                .addAction(android.R.drawable.ic_media_pause, "Pause", BackupControlReceiver.pi(ctx, BackupControlReceiver.PAUSE))
                .setContentIntent(PendingIntent.getActivity(ctx, 0, new Intent(ctx, BackupActivity.class),
                        Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0))
                .setOngoing(true).setOnlyAlertOnce(true).build();
        try {
            ForegroundInfo info = Build.VERSION.SDK_INT >= 29
                    ? new ForegroundInfo(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
                    : new ForegroundInfo(NOTIF_ID, n);
            setForegroundAsync(info);
        } catch (Exception ignored) { }
    }
}
