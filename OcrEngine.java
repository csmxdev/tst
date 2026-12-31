package com.csm.drive;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;

import com.googlecode.tesseract.android.TessBaseAPI;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

/** Fully offline OCR (Tesseract, Bangla + English). Language data ships inside the APK. */
public class OcrEngine {
    private static TessBaseAPI api;

    private static void init(Context c) throws Exception {
        if (api != null) return;
        File base = new File(c.getFilesDir(), "ocr");
        File td = new File(base, "tessdata");
        td.mkdirs();
        String[] langs = c.getAssets().list("tessdata");
        if (langs == null || langs.length == 0) throw new Exception("OCR language data APK-তে নেই");
        StringBuilder use = new StringBuilder();
        for (String f : langs) {
            if (!f.endsWith(".traineddata")) continue;
            File out = new File(td, f);
            if (!out.exists() || out.length() == 0) {
                try (InputStream in = c.getAssets().open("tessdata/" + f); OutputStream o = new FileOutputStream(out)) {
                    byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) o.write(b, 0, n);
                }
            }
            if (use.length() > 0) use.append('+');
            use.append(f.replace(".traineddata", ""));
        }
        TessBaseAPI t = new TessBaseAPI();
        if (!t.init(base.getAbsolutePath(), use.toString())) throw new Exception("OCR চালু হয়নি");
        api = t;
    }

    /** Returns the recognised text ("" when the picture has no readable text). */
    static synchronized String recognize(Context c, Bitmap bmp) throws Exception {
        init(c);
        api.setImage(bmp);
        String t = api.getUTF8Text();
        int conf = api.meanConfidence();
        api.clear();
        if (t == null) return "";
        t = t.replaceAll("[\\t\\x0B\\f\\r ]+", " ").replaceAll("\\n\\s*\\n+", "\n").trim();
        if (t.length() < 3 || conf < 35) return "";
        return t.length() > 4000 ? t.substring(0, 4000) : t;
    }

    static Bitmap decode(File f, int maxDim) {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        BitmapFactory.decodeFile(f.getPath(), o);
        int s = 1;
        while (o.outWidth / s > maxDim || o.outHeight / s > maxDim) s *= 2;
        BitmapFactory.Options d = new BitmapFactory.Options();
        d.inSampleSize = s;
        return BitmapFactory.decodeFile(f.getPath(), d);
    }

    static String fromFile(Context c, File f) throws Exception {
        Bitmap b = decode(f, 2000);
        if (b == null) return "";
        try { return recognize(c, b); } finally { b.recycle(); }
    }

    /** OCR of a media/queued item before upload (null = skipped/failed). */
    static String fromItem(Context c, Item it) {
        try {
            if (it.mime == null || !it.mime.startsWith("image/")) return null;
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            try (InputStream in = open(c, it)) { BitmapFactory.decodeStream(in, null, o); }
            int s = 1;
            while (o.outWidth / s > 2000 || o.outHeight / s > 2000) s *= 2;
            BitmapFactory.Options d = new BitmapFactory.Options();
            d.inSampleSize = s;
            Bitmap b;
            try (InputStream in = open(c, it)) { b = BitmapFactory.decodeStream(in, null, d); }
            if (b == null) return null;
            try { return recognize(c, b); } finally { b.recycle(); }
        } catch (Throwable e) { return null; }
    }

    private static InputStream open(Context c, Item it) throws Exception {
        return it.uri != null ? c.getContentResolver().openInputStream(it.uri) : new java.io.FileInputStream(it.path);
    }
}
