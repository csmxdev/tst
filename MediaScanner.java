package com.csm.drive;

import android.content.ContentUris;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.provider.MediaStore;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Set;

/** Finds new photos/videos inside the albums the user selected. */
public class MediaScanner {

    /** Media already backed up (status 'done') that is still on the phone. totals[0] gets the byte sum. */
    static List<Uri> doneUris(Context ctx, JSONObject cfg, BackupStore.Db db, long[] totals) {
        List<Uri> out = new ArrayList<>();
        JSONObject albums = cfg.optJSONObject("albums");
        if (albums == null) return out;
        Set<String> done = db.keysWithStatus("done");
        Iterator<String> it = albums.keys();
        while (it.hasNext()) {
            String bid = it.next();
            for (int t = 0; t < 2; t++) {
                Uri base = t == 0 ? MediaStore.Images.Media.EXTERNAL_CONTENT_URI : MediaStore.Video.Media.EXTERNAL_CONTENT_URI;
                try (Cursor c = ctx.getContentResolver().query(base,
                        new String[]{MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME, MediaStore.MediaColumns.SIZE},
                        MediaStore.MediaColumns.BUCKET_ID + "=?", new String[]{bid}, null)) {
                    if (c == null) continue;
                    while (c.moveToNext()) {
                        String key = bid + "|" + c.getString(1) + "|" + c.getLong(2);
                        if (done.contains(key)) { out.add(ContentUris.withAppendedId(base, c.getLong(0))); totals[0] += c.getLong(2); }
                    }
                }
            }
        }
        return out;
    }

    static List<Item> scan(Context ctx, JSONObject cfg, BackupStore.Db db) {
        List<Item> out = new ArrayList<>();
        JSONObject albums = cfg.optJSONObject("albums");
        if (albums == null) return out;
        double maxMb = cfg.optDouble("maxMb", 50);
        Set<String> have = db.allKeys();
        Iterator<String> it = albums.keys();
        while (it.hasNext()) {
            String bid = it.next();
            JSONObject a = albums.optJSONObject(bid);
            long since = a == null ? 0 : a.optLong("since", 0);
            for (int t = 0; t < 2; t++) {
                Uri base = t == 0 ? MediaStore.Images.Media.EXTERNAL_CONTENT_URI
                                  : MediaStore.Video.Media.EXTERNAL_CONTENT_URI;
                String[] proj = {
                        MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME,
                        MediaStore.MediaColumns.SIZE, MediaStore.MediaColumns.MIME_TYPE,
                        MediaStore.MediaColumns.DATE_ADDED, "datetaken"};
                String sel = MediaStore.MediaColumns.BUCKET_ID + "=? AND "
                        + MediaStore.MediaColumns.DATE_ADDED + ">?";
                try (Cursor c = ctx.getContentResolver().query(base, proj, sel,
                        new String[]{bid, String.valueOf(since)},
                        MediaStore.MediaColumns.DATE_ADDED + " ASC")) {
                    if (c == null) continue;
                    while (c.moveToNext()) {
                        long id = c.getLong(0);
                        String name = c.getString(1);
                        long size = c.getLong(2);
                        String mime = c.getString(3);
                        long added = c.getLong(4);
                        long taken = c.getLong(5);
                        if (name == null || size <= 0) continue;
                        String key = bid + "|" + name + "|" + size;
                        if (have.contains(key)) continue;
                        if (size / 1024.0 / 1024.0 > maxMb) { db.mark(key, "skipped"); continue; }
                        Item item = new Item();
                        item.key = key;
                        item.uri = ContentUris.withAppendedId(base, id);
                        item.name = name;
                        item.mime = mime == null ? "application/octet-stream" : mime;
                        item.size = size;
                        item.takenMs = taken > 0 ? taken : added * 1000L;
                        out.add(item);
                    }
                }
            }
        }
        return out;
    }
}
