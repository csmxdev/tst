package com.csm.drive;

import android.app.Activity;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.ArrayList;

/** "Share → CSM Drive": invisible screen that copies shared photos/videos into the upload queue. */
public class ShareActivity extends Activity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        handle(getIntent());
    }

    private void handle(Intent intent) {
        String action = intent == null ? null : intent.getAction();
        final ArrayList<Uri> uris = new ArrayList<>();
        if (Intent.ACTION_SEND.equals(action)) {
            Uri u = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (u != null) uris.add(u);
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            ArrayList<Uri> l = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (l != null) uris.addAll(l);
        }
        if (uris.isEmpty()) { finish(); return; }
        final android.content.Context app = getApplicationContext();
        new Thread(() -> {
            int added = 0;
            BackupStore.Db db = new BackupStore.Db(app);
            File dir = new File(app.getCacheDir(), "share");
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
            for (Uri u : uris) {
                try {
                    String mime = app.getContentResolver().getType(u);
                    if (mime == null || !(mime.startsWith("image/") || mime.startsWith("video/"))) continue;
                    String name = "shared_" + System.currentTimeMillis();
                    try (Cursor c = app.getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                        if (c != null && c.moveToFirst() && c.getString(0) != null) name = c.getString(0);
                    }
                    File out = new File(dir, System.nanoTime() + "_" + name.replaceAll("[^A-Za-z0-9._-]", "_"));
                    try (InputStream in = app.getContentResolver().openInputStream(u);
                         FileOutputStream o = new FileOutputStream(out)) {
                        byte[] buf = new byte[65536]; int n;
                        while (in != null && (n = in.read(buf)) > 0) o.write(buf, 0, n);
                    }
                    db.addQueue(out.getAbsolutePath(), name, mime);
                    added++;
                } catch (Exception ignored) { }
            }
            final int n = added;
            if (n > 0) BackupScheduler.runNow(app, true);
            runOnUiThread(() -> {
                Toast.makeText(app, n > 0 ? n + " টা ফাইল আপলোড কিউতে যোগ হয়েছে" : "কোনো ছবি/ভিডিও পাওয়া যায়নি",
                        Toast.LENGTH_LONG).show();
                finish();
            });
        }).start();
    }
}
