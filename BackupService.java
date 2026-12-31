package com.csm.drive;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.database.ContentObserver;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.MediaStore;

import androidx.core.app.NotificationCompat;

/**
 * Always-on watcher (foreground service). Survives swiping the app away from Recents, restarts itself,
 * and starts a backup run a few seconds after a new photo/video appears.
 */
public class BackupService extends Service {
    private static final int NID = 4243;
    private static final String CHANNEL = "csm_watch2";

    private final Handler h = new Handler(Looper.getMainLooper());
    private ContentObserver obs;
    private boolean registered = false;
    private ConnectivityManager.NetworkCallback netCb;
    private long lastNet = 0;

    private final Runnable fire = new Runnable() {
        @Override public void run() { BackupScheduler.runNow(getApplicationContext(), false); }
    };

    static void start(Context c) {
        try {
            Intent i = new Intent(c, BackupService.class);
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
        } catch (Exception ignored) { /* background-start limits on newer Android — WorkManager still covers us */ }
    }

    static void stop(Context c) {
        try { c.stopService(new Intent(c, BackupService.class)); } catch (Exception ignored) { }
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        Notification n = notification();
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            else startForeground(NID, n);
        } catch (Exception e) { stopSelf(); return START_NOT_STICKY; }
        BackupControlReceiver.armHeartbeat(getApplicationContext());
        if (!registered) {
            obs = new ContentObserver(h) {
                @Override public void onChange(boolean selfChange, Uri uri) {
                    h.removeCallbacks(fire);
                    h.postDelayed(fire, 6000); // let the camera finish writing
                }
            };
            getContentResolver().registerContentObserver(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, true, obs);
            getContentResolver().registerContentObserver(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, true, obs);
            registered = true;
            h.postDelayed(fire, 3000); // catch anything that arrived while we were off
        }
        if (netCb == null && Build.VERSION.SDK_INT >= 24) {
            // Back online after being offline → start uploading whatever is waiting, no tap needed.
            try {
                ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
                netCb = new ConnectivityManager.NetworkCallback() {
                    @Override public void onAvailable(Network n) {
                        long now = System.currentTimeMillis();
                        if (now - lastNet < 4000) return;
                        lastNet = now;
                        h.postDelayed(fire, 2500);
                    }
                };
                cm.registerDefaultNetworkCallback(netCb);
            } catch (Exception ignored) { netCb = null; }
        }
        return START_STICKY;
    }

    private Notification notification() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Backup watcher", NotificationManager.IMPORTANCE_LOW);
            ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).createNotificationChannel(ch);
        }
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, BackupActivity.class),
                Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        boolean paused = BackupStore.isPaused(this);
        NotificationCompat.Builder nb = new NotificationCompat.Builder(this, CHANNEL)
                .setSmallIcon(paused ? android.R.drawable.ic_media_pause : android.R.drawable.stat_sys_upload_done)
                .setContentTitle(paused ? "CSM Drive আপলোড পজ করা" : "CSM Drive অটো-ব্যাকআপ চালু")
                .setContentText(paused ? "Resume চাপলে আবার শুরু হবে" : "নতুন ছবি/ভিডিও নিজে আপলোড হবে")
                .setOngoing(true).setShowWhen(false)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setContentIntent(open);
        if (paused) nb.addAction(android.R.drawable.ic_media_play, "Resume", BackupControlReceiver.pi(this, BackupControlReceiver.RESUME));
        else nb.addAction(android.R.drawable.ic_media_pause, "Pause", BackupControlReceiver.pi(this, BackupControlReceiver.PAUSE));
        return nb.build();
    }

    /** User swiped the app from Recents: come back right away (some phones kill services on swipe). */
    @Override public void onTaskRemoved(Intent rootIntent) {
        try {
            if (BackupStore.getConfig(this).optBoolean("enabled", true)) {
                Intent i = new Intent(getApplicationContext(), BackupService.class);
                int fl = Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_ONE_SHOT : PendingIntent.FLAG_ONE_SHOT;
                PendingIntent pi = Build.VERSION.SDK_INT >= 26
                        ? PendingIntent.getForegroundService(getApplicationContext(), 7, i, fl)
                        : PendingIntent.getService(getApplicationContext(), 7, i, fl);
                ((AlarmManager) getSystemService(Context.ALARM_SERVICE))
                        .set(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + 1500, pi);
                BackupScheduler.armTrigger(getApplicationContext());
            }
        } catch (Exception ignored) { }
        super.onTaskRemoved(rootIntent);
    }

    @Override public void onDestroy() {
        if (obs != null) { getContentResolver().unregisterContentObserver(obs); obs = null; }
        registered = false;
        h.removeCallbacks(fire);
        if (netCb != null) {
            try { ((ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE)).unregisterNetworkCallback(netCb); } catch (Exception ignored) { }
            netCb = null;
        }
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
