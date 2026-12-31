package com.csm.drive;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;

/**
 * Passcode / pattern (+ duress variants). Same data the web app keeps in Firebase `settings`
 * (passcode, pattern, duressPasscode, duressPattern); only hashes are stored on the phone.
 */
public class Security {
    /** true for the rest of the unlocked session once a duress code was used. */
    static volatile boolean duress = false;
    static volatile Runnable listener;
    static volatile Runnable onLock;

    private static SharedPreferences sp(Context c) { return c.getSharedPreferences("csm_sec", Context.MODE_PRIVATE); }

    private static String h(String s) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(("csm|" + s).getBytes("UTF-8"));
            StringBuilder b = new StringBuilder();
            for (byte x : d) b.append(String.format("%02x", x));
            return b.toString();
        } catch (Exception e) { return ""; }
    }

    static String pat(List<Integer> p) {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < p.size(); i++) { if (i > 0) b.append(','); b.append(p.get(i)); }
        return b.toString();
    }

    private static void put(Context c, String k, String raw) {
        SharedPreferences.Editor e = sp(c).edit();
        if (raw == null || raw.isEmpty()) e.remove(k); else e.putString(k, h(raw));
        e.apply();
    }

    static void setPass(Context c, String v) { put(c, "pass", v); }
    static void setPattern(Context c, List<Integer> p) { put(c, "pat", p == null ? null : pat(p)); }
    static void setDuressPass(Context c, String v) { put(c, "dpass", v); }
    static void setDuressPattern(Context c, List<Integer> p) { put(c, "dpat", p == null ? null : pat(p)); }

    static boolean hasPass(Context c) { return sp(c).contains("pass"); }
    static boolean hasPattern(Context c) { return sp(c).contains("pat"); }
    static boolean hasDuressPass(Context c) { return sp(c).contains("dpass"); }
    static boolean hasDuressPattern(Context c) { return sp(c).contains("dpat"); }
    static boolean hasLock(Context c) { return hasPass(c) || hasPattern(c); }

    /** 0 wrong, 1 real, 2 duress */
    static int checkPass(Context c, String code) {
        String x = h(code);
        if (x.equals(sp(c).getString("pass", null))) return 1;
        if (x.equals(sp(c).getString("dpass", null))) return 2;
        return 0;
    }

    static int checkPattern(Context c, List<Integer> p) {
        String x = h(pat(p));
        if (x.equals(sp(c).getString("pat", null))) return 1;
        if (x.equals(sp(c).getString("dpat", null))) return 2;
        return 0;
    }

    private static List<Integer> list(JSONArray a) {
        List<Integer> l = new ArrayList<>();
        for (int i = 0; i < a.length(); i++) l.add(a.optInt(i));
        return l;
    }

    /** Mirror the Firebase `settings` node (the web app's source of truth) onto this phone. */
    static void syncFrom(Context c, JSONObject s) {
        if (s == null) return;
        // The phone is the source of truth. Cloud values only seed a fresh install, so a flaky or
        // offline sync can never wipe or replace the code the user set here.
        if (hasLock(c)) return;
        String pass = s.optString("passcode", "");
        if (!pass.isEmpty()) setPass(c, pass);
        JSONArray pt = s.optJSONArray("pattern");
        if (pt != null && pt.length() >= 4) setPattern(c, list(pt));
        String dp = s.optString("duressPasscode", "");
        if (!dp.isEmpty()) setDuressPass(c, dp);
        JSONArray dpt = s.optJSONArray("duressPattern");
        if (dpt != null && dpt.length() >= 4) setDuressPattern(c, list(dpt));
    }
}
