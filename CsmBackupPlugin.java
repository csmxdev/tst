package com.csm.drive;

import android.Manifest;
import android.content.ComponentName;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.OutputStream;
import java.util.LinkedHashMap;
import java.util.Map;

@CapacitorPlugin(
        name = "CsmBackup",
        permissions = {
                @Permission(alias = "media", strings = {Manifest.permission.READ_EXTERNAL_STORAGE}),
                @Permission(alias = "media33", strings = {"android.permission.READ_MEDIA_IMAGES", "android.permission.READ_MEDIA_VIDEO"}),
                @Permission(alias = "notif", strings = {"android.permission.POST_NOTIFICATIONS"})
        })
public class CsmBackupPlugin extends Plugin {

    private String mediaAlias() { return Build.VERSION.SDK_INT >= 33 ? "media33" : "media"; }

    /** Opens the native gallery/viewer (optionally straight at one file). */
    @PluginMethod
    public void openGallery(PluginCall call) {
        Intent i = new Intent(getContext(), GalleryActivity.class);
        String id = call.getString("id");
        if (id != null && !id.isEmpty()) i.putExtra("id", id);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    /** Tells the web app whether the native app lock is on (then the web passcode screen is skipped). */
    @PluginMethod
    public void getAppLock(PluginCall call) {
        JSObject r = new JSObject();
        r.put("enabled", AppLock.enabled(getContext()));
        call.resolve(r);
    }

    /** Opens the native Auto Backup screen. */
    @PluginMethod
    public void openBackup(PluginCall call) {
        Intent i = new Intent(getContext(), BackupActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    /* ─── auth from the web app (Firebase refresh token) ─── */
    @PluginMethod
    public void setAuth(PluginCall call) {
        try {
            BackupStore.saveAuth(getContext(), call.getString("apiKey", ""), call.getString("dbUrl", ""),
                    call.getString("workerUrl", ""), call.getString("uid", ""), call.getString("refreshToken", ""));
            call.resolve();
        } catch (Exception e) { call.reject(e.getMessage()); }
    }

    @PluginMethod
    public void clearAuth(PluginCall call) {
        BackupStore.clearAuth(getContext());
        BackupScheduler.cancelAll(getContext());
        call.resolve();
    }

    /* ─── permissions ─── */
    @PluginMethod
    public void ensurePermission(PluginCall call) {
        if (getPermissionState(mediaAlias()) == PermissionState.GRANTED) {
            JSObject r = new JSObject(); r.put("granted", true); call.resolve(r);
        } else {
            requestPermissionForAlias(mediaAlias(), call, "permCb");
        }
    }

    @PermissionCallback
    private void permCb(PluginCall call) {
        JSObject r = new JSObject();
        r.put("granted", getPermissionState(mediaAlias()) == PermissionState.GRANTED);
        call.resolve(r);
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notif") != PermissionState.GRANTED) {
            requestPermissionForAlias("notif", call, "noop");
        }
    }

    @PermissionCallback
    private void noop(PluginCall call) { }

    /* ─── albums ─── */
    @PluginMethod
    public void getAlbums(PluginCall call) {
        if (getPermissionState(mediaAlias()) != PermissionState.GRANTED) { call.reject("permission"); return; }
        Map<String, String> names = new LinkedHashMap<>();
        Map<String, Integer> counts = new LinkedHashMap<>();
        Uri[] bases = {MediaStore.Images.Media.EXTERNAL_CONTENT_URI, MediaStore.Video.Media.EXTERNAL_CONTENT_URI};
        for (Uri base : bases) {
            try (Cursor c = getContext().getContentResolver().query(base,
                    new String[]{MediaStore.MediaColumns.BUCKET_ID, MediaStore.MediaColumns.BUCKET_DISPLAY_NAME},
                    null, null, null)) {
                if (c == null) continue;
                while (c.moveToNext()) {
                    String id = c.getString(0);
                    if (id == null) continue;
                    names.put(id, c.getString(1) == null ? "(unnamed)" : c.getString(1));
                    counts.put(id, (counts.containsKey(id) ? counts.get(id) : 0) + 1);
                }
            }
        }
        JSONObject cfg = BackupStore.getConfig(getContext());
        JSONObject sel = cfg.optJSONObject("albums");
        JSArray arr = new JSArray();
        for (Map.Entry<String, String> e : names.entrySet()) {
            JSObject o = new JSObject();
            o.put("id", e.getKey());
            o.put("name", e.getValue());
            o.put("count", counts.get(e.getKey()));
            o.put("selected", sel != null && sel.has(e.getKey()));
            arr.put(o);
        }
        JSObject r = new JSObject();
        r.put("albums", arr);
        call.resolve(r);
    }

    /* ─── config ─── */
    @PluginMethod
    public void setConfig(PluginCall call) {
        try {
            Context c = getContext();
            JSONObject old = BackupStore.getConfig(c);
            JSONObject oldAlbums = old.optJSONObject("albums");
            JSONObject albums = new JSONObject();
            boolean all = call.getBoolean("includeExisting", false);
            long nowSec = System.currentTimeMillis() / 1000L;
            JSArray arr = call.getArray("albums");
            if (arr != null) {
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject a = arr.getJSONObject(i);
                    String id = a.getString("id");
                    JSONObject e = new JSONObject();
                    e.put("name", a.optString("name", ""));
                    long since = (oldAlbums != null && oldAlbums.has(id))
                            ? oldAlbums.getJSONObject(id).optLong("since", nowSec)
                            : (all ? 0 : nowSec);
                    e.put("since", since);
                    albums.put(id, e);
                }
            }
            JSONObject cfg = new JSONObject();
            cfg.put("albums", albums);
            cfg.put("wifiOnly", call.getBoolean("wifiOnly", true));
            cfg.put("chargingOnly", call.getBoolean("chargingOnly", false));
            cfg.put("maxMb", call.getDouble("maxMb", 50.0));
            cfg.put("enabled", call.getBoolean("enabled", true));
            BackupStore.setConfig(c, cfg);
            if (cfg.optBoolean("enabled", true)) BackupScheduler.schedule(c); else BackupScheduler.cancelAll(c);
            call.resolve();
        } catch (Exception e) { call.reject(e.getMessage()); }
    }

    @PluginMethod
    public void getConfig(PluginCall call) {
        JSObject r = new JSObject();
        try {
            JSONObject cfg = BackupStore.getConfig(getContext());
            r.put("wifiOnly", cfg.optBoolean("wifiOnly", true));
            r.put("chargingOnly", cfg.optBoolean("chargingOnly", false));
            r.put("maxMb", cfg.optDouble("maxMb", 50));
            r.put("enabled", cfg.optBoolean("enabled", true));
        } catch (Exception ignored) { }
        call.resolve(r);
    }

    /* ─── actions ─── */
    @PluginMethod
    public void backupNow(PluginCall call) {
        BackupScheduler.runNow(getContext(), true);
        call.resolve();
    }

    @PluginMethod
    public void retryFailed(PluginCall call) {
        new BackupStore.Db(getContext()).clearStatus("failed");
        BackupScheduler.runNow(getContext(), true);
        call.resolve();
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        try {
            Context c = getContext();
            BackupStore.Db db = new BackupStore.Db(c);
            JSObject r = JSObject.fromJSONObject(BackupStore.getStatus(c));
            int pending = db.queue().size();
            if (getPermissionState(mediaAlias()) == PermissionState.GRANTED)
                pending += MediaScanner.scan(c, BackupStore.getConfig(c), db).size();
            r.put("pending", pending);
            r.put("failed", db.countStatus("failed"));
            r.put("loggedIn", BackupStore.getAuth(c) != null);
            call.resolve(r);
        } catch (Exception e) { call.reject(e.getMessage()); }
    }

    /* ─── battery / autostart (Realme, Oppo, Xiaomi… kill background jobs) ─── */
    @PluginMethod
    public void batteryExempt(PluginCall call) {
        Context c = getContext();
        JSObject r = new JSObject();
        try {
            PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
            boolean already = pm.isIgnoringBatteryOptimizations(c.getPackageName());
            r.put("already", already);
            if (!already) {
                Intent i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                        Uri.parse("package:" + c.getPackageName()));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                c.startActivity(i);
            }
        } catch (Exception e) { r.put("error", e.getMessage()); }
        call.resolve(r);
    }

    @PluginMethod
    public void openAutoStart(PluginCall call) {
        Context c = getContext();
        String[][] targets = {
                {"com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"},
                {"com.oplus.battery", "com.oplus.powermanager.fastsleepsetting.StartupAppListActivity"},
                {"com.coloros.safecenter", "com.coloros.safecenter.startupapp.StartupAppListActivity"},
                {"com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"},
        };
        for (String[] t : targets) {
            try {
                Intent i = new Intent().setComponent(new ComponentName(t[0], t[1]));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                c.startActivity(i);
                call.resolve();
                return;
            } catch (Exception ignored) { }
        }
        try {
            Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + c.getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            c.startActivity(i);
        } catch (Exception ignored) { }
        call.resolve();
    }

    /* ─── save a decrypted file to Downloads (WebView can't download blob: links) ─── */
    @PluginMethod
    public void saveFile(PluginCall call) {
        if (Build.VERSION.SDK_INT < 29) { call.reject("Android 10+ required"); return; }
        try {
            String name = call.getString("name", "file");
            String mime = call.getString("mime", "application/octet-stream");
            byte[] data = Base64.decode(call.getString("base64", ""), Base64.DEFAULT);
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, "Download/CSM Drive");
            Uri u = getContext().getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (u == null) throw new Exception("insert failed");
            try (OutputStream o = getContext().getContentResolver().openOutputStream(u)) { o.write(data); }
            JSObject r = new JSObject(); r.put("uri", u.toString());
            call.resolve(r);
        } catch (Exception e) { call.reject(e.getMessage()); }
    }
}
