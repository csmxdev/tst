package com.csm.drive;

import android.content.ContentValues;
import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;

import androidx.security.crypto.EncryptedSharedPreferences;
import androidx.security.crypto.MasterKey;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Auth (encrypted), config, status and the synced/queue database. */
public class BackupStore {

    private static SharedPreferences secure(Context c) throws Exception {
        MasterKey mk = new MasterKey.Builder(c).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build();
        return EncryptedSharedPreferences.create(c, "csm_auth", mk,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM);
    }

    private static SharedPreferences prefs(Context c, String name) {
        return c.getSharedPreferences(name, Context.MODE_PRIVATE);
    }

    static synchronized void saveAuth(Context c, String apiKey, String dbUrl, String workerUrl,
                                      String uid, String refresh) throws Exception {
        secure(c).edit().putString("apiKey", apiKey).putString("dbUrl", dbUrl)
                .putString("workerUrl", workerUrl).putString("uid", uid)
                .putString("refreshToken", refresh).apply();
    }

    static synchronized JSONObject getAuth(Context c) {
        try {
            SharedPreferences p = secure(c);
            String r = p.getString("refreshToken", null);
            if (r == null || r.isEmpty()) return null;
            JSONObject o = new JSONObject();
            o.put("apiKey", p.getString("apiKey", ""));
            o.put("dbUrl", p.getString("dbUrl", ""));
            o.put("workerUrl", p.getString("workerUrl", ""));
            o.put("uid", p.getString("uid", ""));
            o.put("refreshToken", r);
            return o;
        } catch (Exception e) {
            return null;
        }
    }

    static synchronized void setRefresh(Context c, String r) {
        try { secure(c).edit().putString("refreshToken", r).apply(); } catch (Exception ignored) { }
    }

    static synchronized void clearAuth(Context c) {
        try { secure(c).edit().clear().apply(); } catch (Exception ignored) { }
    }

    static JSONObject getConfig(Context c) {
        try { return new JSONObject(prefs(c, "csm_cfg").getString("cfg", "{}")); }
        catch (Exception e) { return new JSONObject(); }
    }

    static void setConfig(Context c, JSONObject o) {
        prefs(c, "csm_cfg").edit().putString("cfg", o.toString()).apply();
    }

    static boolean isPaused(Context c) { return getConfig(c).optBoolean("paused", false); }

    static void setPaused(Context c, boolean v) {
        try { JSONObject o = getConfig(c); o.put("paused", v); setConfig(c, o); } catch (Exception ignored) { }
    }

    static void setStatus(Context c, String state, String msg) {
        prefs(c, "csm_status").edit().putString("state", state).putString("msg", msg)
                .putLong("ts", System.currentTimeMillis()).apply();
    }

    static void addUploaded(Context c, int n) {
        SharedPreferences p = prefs(c, "csm_status");
        p.edit().putLong("uploaded", p.getLong("uploaded", 0) + n).apply();
    }

    static JSONObject getStatus(Context c) {
        SharedPreferences p = prefs(c, "csm_status");
        JSONObject o = new JSONObject();
        try {
            o.put("state", p.getString("state", "idle"));
            o.put("msg", p.getString("msg", ""));
            o.put("ts", p.getLong("ts", 0));
            o.put("uploaded", p.getLong("uploaded", 0));
        } catch (Exception ignored) { }
        return o;
    }

    /** synced(k,status) + queue(path,name,mime). */
    static class Db extends SQLiteOpenHelper {
        Db(Context c) { super(c, "csm_backup.db", null, 1); }

        @Override public void onCreate(SQLiteDatabase d) {
            d.execSQL("CREATE TABLE synced (k TEXT PRIMARY KEY, status TEXT, ts INTEGER)");
            d.execSQL("CREATE TABLE queue (id INTEGER PRIMARY KEY AUTOINCREMENT, path TEXT, name TEXT, mime TEXT)");
        }

        @Override public void onUpgrade(SQLiteDatabase d, int o, int n) { }

        Set<String> allKeys() {
            Set<String> s = new HashSet<>();
            try (Cursor c = getReadableDatabase().rawQuery("SELECT k FROM synced", null)) {
                while (c.moveToNext()) s.add(c.getString(0));
            }
            return s;
        }

        Set<String> keysWithStatus(String status) {
            Set<String> s = new HashSet<>();
            try (Cursor c = getReadableDatabase().rawQuery("SELECT k FROM synced WHERE status=?", new String[]{status})) {
                while (c.moveToNext()) s.add(c.getString(0));
            }
            return s;
        }

        void mark(String key, String status) {
            ContentValues v = new ContentValues();
            v.put("k", key); v.put("status", status); v.put("ts", System.currentTimeMillis());
            getWritableDatabase().insertWithOnConflict("synced", null, v, SQLiteDatabase.CONFLICT_REPLACE);
        }

        int countStatus(String status) {
            try (Cursor c = getReadableDatabase().rawQuery("SELECT COUNT(*) FROM synced WHERE status=?", new String[]{status})) {
                return c.moveToFirst() ? c.getInt(0) : 0;
            }
        }

        void clearStatus(String status) {
            getWritableDatabase().delete("synced", "status=?", new String[]{status});
        }

        long addQueue(String path, String name, String mime) {
            ContentValues v = new ContentValues();
            v.put("path", path); v.put("name", name); v.put("mime", mime);
            return getWritableDatabase().insert("queue", null, v);
        }

        List<Item> queue() {
            List<Item> out = new ArrayList<>();
            try (Cursor c = getReadableDatabase().rawQuery("SELECT id,path,name,mime FROM queue ORDER BY id", null)) {
                while (c.moveToNext()) {
                    Item it = new Item();
                    it.queueId = c.getLong(0); it.path = c.getString(1);
                    it.name = c.getString(2); it.mime = c.getString(3);
                    java.io.File f = new java.io.File(it.path);
                    it.size = f.length(); it.takenMs = System.currentTimeMillis();
                    out.add(it);
                }
            }
            return out;
        }

        void delQueue(long id) {
            getWritableDatabase().delete("queue", "id=?", new String[]{String.valueOf(id)});
        }
    }
}
