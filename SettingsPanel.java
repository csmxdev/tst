package com.csm.drive;

import android.Manifest;
import android.app.AlertDialog;
import android.app.Dialog;
import android.app.PendingIntent;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** All settings of the app in one floating menu (auto upload, security, cloud, OCR, phone). */
public class SettingsPanel {
    static final int REQ_PERM = 77, REQ_DELETE = 811;
    private static final int FG = 0xFFE8EEF7, ACC = 0xFF19E3A5, MUTED = 0xFF8A97AB, CARD = 0xFF0F1522, SURF = 0xFF182033, DANGER = 0xFFFF5D6C;
    private static final String[] LOCK_LABELS = {"Every time", "1 minute", "5 minutes", "15 minutes", "1 hour", "6 hours", "24 hours"};
    private static final long[] LOCK_MS = {0L, 60000L, 300000L, 900000L, 3600000L, 21600000L, 86400000L};

    private final GalleryActivity a;
    private final ExecutorService ex = Executors.newSingleThreadExecutor();
    private final Handler ui = new Handler(Looper.getMainLooper());
    private Dialog dlg;
    private TextView status;
    private TextView maxBtn, lockBtn, decoyTxt;

    SettingsPanel(GalleryActivity a) { this.a = a; }

    private int dp(int v) { return (int) (v * a.getResources().getDisplayMetrics().density + 0.5f); }
    private void toast(String m) { Toast.makeText(a, m, Toast.LENGTH_LONG).show(); }
    private JSONObject cfg() { return BackupStore.getConfig(a); }

    private void put(String k, Object v) {
        try {
            JSONObject c = cfg(); c.put(k, v); BackupStore.setConfig(a, c);
            if (c.optBoolean("enabled", true)) BackupScheduler.schedule(a); else BackupScheduler.cancelAll(a);
            if ("paused".equals(k) && c.optBoolean("enabled", true)) {
                if (c.optBoolean("service", true)) BackupService.start(a);
                if (!Boolean.TRUE.equals(v)) BackupScheduler.runNow(a, false);
            }
        } catch (Exception ignored) { }
    }

    private GradientDrawable shape(int c, int r) { GradientDrawable g = new GradientDrawable(); g.setColor(c); g.setCornerRadius(dp(r)); return g; }

    private TextView tv(String t, int sp, int col, boolean bold) {
        TextView x = new TextView(a);
        x.setText(t); x.setTextSize(sp); x.setTextColor(col);
        if (bold) x.setTypeface(Typeface.DEFAULT_BOLD);
        return x;
    }

    private TextView section(String t) {
        TextView x = tv(t.toUpperCase(), 11, ACC, true);
        x.setLetterSpacing(0.12f);
        x.setPadding(dp(2), dp(20), 0, dp(6));
        return x;
    }

    private TextView note(String t) {
        TextView x = tv(t, 12, MUTED, false);
        x.setPadding(dp(2), 0, dp(2), dp(4));
        return x;
    }

    private TextView btn(String t, View.OnClickListener l) {
        TextView b = tv(t, 14, FG, false);
        b.setPadding(dp(16), dp(13), dp(16), dp(13));
        b.setBackground(shape(SURF, 12));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(6);
        b.setLayoutParams(lp);
        b.setOnClickListener(l);
        return b;
    }

    private CheckBox cb(String t, boolean v, final String key) {
        CheckBox c = new CheckBox(a);
        c.setText(t); c.setChecked(v); c.setTextColor(FG); c.setTextSize(14);
        c.setPadding(dp(6), dp(8), 0, dp(8));
        c.setOnCheckedChangeListener((x, on) -> put(key, on));
        return c;
    }

    void dismiss() { if (dlg != null) dlg.dismiss(); }

    boolean isShowing() { return dlg != null && dlg.isShowing(); }

    void show() {
        if (isShowing()) return;
        final JSONObject cfg = cfg();
        LinearLayout p = new LinearLayout(a);
        p.setOrientation(LinearLayout.VERTICAL);
        p.setPadding(dp(18), dp(14), dp(18), dp(20));
        p.setBackground(shape(CARD, 24));

        LinearLayout head = new LinearLayout(a);
        head.setGravity(Gravity.CENTER_VERTICAL);
        head.addView(tv("Settings", 22, FG, true), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        ImageView x = new ImageView(a);
        x.setImageDrawable(Icons.get(a, "close", FG, 22));
        x.setPadding(dp(8), dp(8), dp(8), dp(8));
        x.setOnClickListener(v -> dlg.dismiss());
        head.addView(x);
        p.addView(head);

        status = tv("", 13, FG, false);
        status.setPadding(dp(14), dp(12), dp(14), dp(12));
        status.setBackground(shape(SURF, 14));
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        slp.topMargin = dp(8);
        p.addView(status, slp);

        // ── auto upload ──
        p.addView(section("Auto upload"));
        p.addView(cb("Auto upload is on", cfg.optBoolean("enabled", true), "enabled"));
        p.addView(cb("Pause uploads (also available in the notification)", cfg.optBoolean("paused", false), "paused"));
        p.addView(cb("Wi-Fi only (turn off to upload on mobile data)", cfg.optBoolean("wifiOnly", true), "wifiOnly"));
        p.addView(cb("Only while charging", cfg.optBoolean("chargingOnly", false), "chargingOnly"));
        p.addView(cb("Keep running when the app is closed / after restart", cfg.optBoolean("service", true), "service"));
        p.addView(cb("Read text in new photos (offline OCR)", cfg.optBoolean("ocr", true), "ocr"));
        p.addView(btn("1. Allow access to photos", v -> requestPerms()));
        p.addView(btn("2. Choose folders to upload", v -> pickAlbums()));
        maxBtn = btn("", v -> pickMax());
        p.addView(maxBtn); updateMax();
        p.addView(btn("Upload now", v -> { BackupScheduler.runNow(a, true); toast("Upload started"); ui.postDelayed(this::refreshStatus, 3000); }));
        p.addView(btn("Retry failed files", v -> { new BackupStore.Db(a).clearStatus("failed"); BackupScheduler.runNow(a, true); refreshStatus(); }));
        p.addView(btn("Free up phone space (backed-up files)", v -> freeUpSpace()));

        p.addView(section("Keep it running (Realme / Oppo / Xiaomi)"));
        p.addView(note("Needed so uploads continue after you swipe the app away."));
        p.addView(btn("Battery: set to Unrestricted", v -> batteryExempt()));
        p.addView(btn("Turn on Auto-start", v -> openAutoStart()));

        // ── security ──
        p.addView(section("Security"));
        CheckBox lk = new CheckBox(a);
        lk.setText("App lock"); lk.setTextColor(FG); lk.setTextSize(14); lk.setPadding(dp(6), dp(8), 0, dp(8));
        lk.setChecked(AppLock.enabled(a));
        lk.setOnCheckedChangeListener((bv, on) -> {
            AppLock.set(a, on, AppLock.timeoutMs(a));
            a.fbAsync("PUT", "settings/passcodeEnabled", String.valueOf(on), null);
        });
        p.addView(lk);
        lockBtn = btn("", v -> pickLockTimeout());
        p.addView(lockBtn); updateLockBtn();
        p.addView(btn("Test the lock now", v -> { dlg.dismiss(); AppLock.test(a); }));
        p.addView(btn(Security.hasPass(a) ? "Change 4-digit passcode" : "Set 4-digit passcode", v -> setCode(false)));
        p.addView(btn(Security.hasPattern(a) ? "Change unlock pattern" : "Set unlock pattern", v -> setPattern(false)));
        if (Security.hasPattern(a)) p.addView(btn("Remove unlock pattern", v -> removeField("pattern", false)));
        p.addView(note("Duress mode: a second passcode or pattern that opens only the decoy files you pick (select files, tap the shield icon). Everything else, including settings, stays hidden."));
        p.addView(btn(Security.hasDuressPass(a) ? "Change duress passcode" : "Set duress passcode", v -> setCode(true)));
        if (Security.hasDuressPass(a)) p.addView(btn("Remove duress passcode", v -> removeField("duressPasscode", true)));
        p.addView(btn(Security.hasDuressPattern(a) ? "Change duress pattern" : "Set duress pattern", v -> setPattern(true)));
        if (Security.hasDuressPattern(a)) p.addView(btn("Remove duress pattern", v -> removeField("duressPattern", true)));
        decoyTxt = note("Decoy files: " + a.decoyCount());
        p.addView(decoyTxt);
        p.addView(btn("Clear all decoy files", v -> { a.clearDecoys(); toast("Decoy set cleared"); dlg.dismiss(); }));

        // ── cloud ──
        p.addView(section("Cloud and text reading"));
        p.addView(btn("Storage and cloud accounts", v -> { dlg.dismiss(); new StorageSheet(a).show(); }));
        p.addView(btn("Read text in all remaining photos (on this phone)", v -> { dlg.dismiss(); a.ocrAll(); }));
        p.addView(btn("Run server OCR now (Worker backlog)", v -> a.workerPost("/cloudinary/ocr-backlog", null, "Server OCR")));

        p.addView(section("Account"));
        p.addView(btn("Sign out (stops auto upload)", v -> {
            BackupStore.clearAuth(a); BackupScheduler.cancelAll(a);
            dlg.dismiss(); a.startActivity(new Intent(a, BackupActivity.class)); a.finish();
        }));

        ScrollView sv = new ScrollView(a);
        sv.addView(p);
        dlg = new Dialog(a, android.R.style.Theme_DeviceDefault_Dialog_NoActionBar);
        dlg.requestWindowFeature(Window.FEATURE_NO_TITLE);
        dlg.setContentView(sv);
        Window w = dlg.getWindow();
        if (w != null) {
            w.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
            w.setLayout((int) (a.getResources().getDisplayMetrics().widthPixels * 0.94), ViewGroup.LayoutParams.WRAP_CONTENT);
            w.setDimAmount(0.65f);
        }
        dlg.show();
        Anim.layout(p);
        Anim.deepPress(p);
        Anim.popIn(sv);
        refreshStatus();
    }

    /* ─── first-run helper: permission, folders, background ─── */
    void autoSetupIfNeeded() {
        JSONObject al = cfg().optJSONObject("albums");
        if (al != null && al.length() > 0 && hasMedia()) return;
        new AlertDialog.Builder(a).setTitle("Set up auto upload")
                .setMessage("Choose which gallery folders (Camera, Screenshots, WhatsApp...) should upload automatically. First allow access to your photos.")
                .setPositiveButton("Continue", (d, w) -> { if (!hasMedia()) requestPerms(); else pickAlbums(); })
                .setNegativeButton("Later", null).show();
    }

    /* ─── status ─── */
    void refreshStatus() {
        final Context c = a.getApplicationContext();
        ex.execute(() -> {
            String text;
            try {
                BackupStore.Db db = new BackupStore.Db(c);
                JSONObject s = BackupStore.getStatus(c);
                int pending = db.queue().size();
                if (hasMedia()) pending += MediaScanner.scan(c, BackupStore.getConfig(c), db).size();
                JSONObject al = cfg().optJSONObject("albums");
                int n = al == null ? 0 : al.length();
                String msg = s.optString("msg").isEmpty() ? "Ready" : s.optString("msg");
                text = msg + "\nPhoto access: " + (hasMedia() ? "allowed" : "NOT allowed (tap step 1)")
                        + "\nFolders chosen: " + n + (n == 0 ? "  (tap step 2)" : "")
                        + "\nWaiting: " + pending + "   Failed: " + db.countStatus("failed") + "   Uploaded so far: " + s.optLong("uploaded", 0);
            } catch (Exception e) { text = "Status error: " + e.getMessage(); }
            final String tt = text;
            ui.post(() -> { if (isShowing() && status != null) status.setText(tt); });
        });
    }

    /* ─── permissions ─── */
    private boolean hasMedia() {
        String p = Build.VERSION.SDK_INT >= 33 ? "android.permission.READ_MEDIA_IMAGES" : Manifest.permission.READ_EXTERNAL_STORAGE;
        return a.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED;
    }

    private void requestPerms() {
        if (hasMedia()) { toast("Photo access is already allowed"); return; }
        List<String> l = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= 33) {
            l.add("android.permission.READ_MEDIA_IMAGES"); l.add("android.permission.READ_MEDIA_VIDEO"); l.add("android.permission.POST_NOTIFICATIONS");
        } else l.add(Manifest.permission.READ_EXTERNAL_STORAGE);
        a.requestPermissions(l.toArray(new String[0]), REQ_PERM);
    }

    void onPermResult() {
        if (!hasMedia()) { toast("Photo access was not allowed"); return; }
        toast("Photo access allowed");
        JSONObject al = cfg().optJSONObject("albums");
        if (al == null || al.length() == 0) pickAlbums();
        refreshStatus();
    }

    /* ─── albums ─── */
    private void pickAlbums() {
        if (!hasMedia()) { toast("Allow photo access first"); requestPerms(); return; }
        ex.execute(() -> {
            final Map<String, String> names = new LinkedHashMap<>();
            final Map<String, Integer> counts = new LinkedHashMap<>();
            Uri[] bases = {MediaStore.Images.Media.EXTERNAL_CONTENT_URI, MediaStore.Video.Media.EXTERNAL_CONTENT_URI};
            for (Uri base : bases) {
                try (Cursor c = a.getContentResolver().query(base,
                        new String[]{MediaStore.MediaColumns.BUCKET_ID, MediaStore.MediaColumns.BUCKET_DISPLAY_NAME}, null, null, null)) {
                    if (c == null) continue;
                    while (c.moveToNext()) {
                        String id = c.getString(0);
                        if (id == null) continue;
                        names.put(id, c.getString(1) == null ? id : c.getString(1));
                        Integer n = counts.get(id);
                        counts.put(id, n == null ? 1 : n + 1);
                    }
                }
            }
            final List<String> ids = new ArrayList<>(names.keySet());
            final String[] labels = new String[ids.size()];
            final boolean[] on = new boolean[ids.size()];
            JSONObject al = cfg().optJSONObject("albums");
            for (int i = 0; i < ids.size(); i++) {
                labels[i] = names.get(ids.get(i)) + " (" + counts.get(ids.get(i)) + ")";
                on[i] = al != null && al.has(ids.get(i));
            }
            ui.post(() -> {
                if (ids.isEmpty()) { toast("No folders found"); return; }
                new AlertDialog.Builder(a).setTitle("Folders to upload")
                    .setMultiChoiceItems(labels, on, (d, i, chk) -> on[i] = chk)
                    .setPositiveButton("Save", (d, w) -> {
                        final Map<String, String> sel = new LinkedHashMap<>();
                        for (int i = 0; i < ids.size(); i++) if (on[i]) sel.put(ids.get(i), names.get(ids.get(i)));
                        new AlertDialog.Builder(a).setMessage("Also upload the photos and videos already in these folders?")
                            .setPositiveButton("Yes, old ones too", (d2, w2) -> saveAlbums(sel, true))
                            .setNegativeButton("No, only new ones", (d2, w2) -> saveAlbums(sel, false)).show();
                    }).setNegativeButton("Cancel", null).show();
            });
        });
    }

    private void saveAlbums(Map<String, String> sel, boolean existing) {
        try {
            JSONObject old = cfg();
            JSONObject oldAl = old.optJSONObject("albums");
            long now = System.currentTimeMillis() / 1000L;
            JSONObject albums = new JSONObject();
            for (Map.Entry<String, String> e : sel.entrySet()) {
                JSONObject x = new JSONObject();
                x.put("name", e.getValue());
                boolean had = oldAl != null && oldAl.has(e.getKey());
                x.put("since", existing ? 0 : (had ? oldAl.getJSONObject(e.getKey()).optLong("since", now) : now));
                albums.put(e.getKey(), x);
            }
            old.put("albums", albums);
            if (!old.has("enabled")) old.put("enabled", true);
            BackupStore.setConfig(a, old);
            if (old.optBoolean("enabled", true) && albums.length() > 0) { BackupScheduler.schedule(a); BackupScheduler.runNow(a, true); }
            else BackupScheduler.cancelAll(a);
            toast("Saved " + albums.length() + " folders" + (albums.length() > 0 ? ". Uploading started." : ""));
            refreshStatus();
            if (albums.length() > 0) {
                PowerManager pm = (PowerManager) a.getSystemService(Context.POWER_SERVICE);
                if (pm != null && !pm.isIgnoringBatteryOptimizations(a.getPackageName())) {
                    new AlertDialog.Builder(a).setTitle("Keep uploading in background")
                        .setMessage("Allow the app to run without battery limits so uploads continue when it is closed.")
                        .setPositiveButton("Allow", (d, w) -> batteryExempt()).setNegativeButton("Later", null).show();
                }
            }
        } catch (Exception e) { toast("Save failed: " + e.getMessage()); }
    }

    private void updateMax() { if (maxBtn != null) maxBtn.setText("Largest file to upload: " + (long) cfg().optDouble("maxMb", 50) + " MB (tap to change)"); }

    private void pickMax() {
        final EditText e = new EditText(a);
        e.setInputType(InputType.TYPE_CLASS_NUMBER);
        e.setText(String.valueOf((long) cfg().optDouble("maxMb", 50)));
        new AlertDialog.Builder(a).setTitle("Largest file (MB)").setView(e)
            .setPositiveButton("Save", (d, w) -> {
                try { put("maxMb", Double.parseDouble(e.getText().toString().trim())); } catch (Exception ignored) { }
                updateMax();
            }).setNegativeButton("Cancel", null).show();
    }

    /* ─── lock ─── */
    private void updateLockBtn() {
        if (lockBtn == null) return;
        long t = AppLock.timeoutMs(a);
        String label = LOCK_LABELS[2];
        for (int i = 0; i < LOCK_MS.length; i++) if (LOCK_MS[i] == t) label = LOCK_LABELS[i];
        lockBtn.setText("Lock again after being away: " + label);
    }

    private void pickLockTimeout() {
        new AlertDialog.Builder(a).setTitle("Lock again after being away for")
            .setItems(LOCK_LABELS, (d, which) -> { AppLock.set(a, AppLock.enabled(a), LOCK_MS[which]); updateLockBtn(); }).show();
    }

    /* ─── passcode / pattern (same Firebase `settings` the web app used) ─── */
    private void setCode(final boolean duress) {
        final EditText e = new EditText(a);
        e.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        e.setHint("4 digits");
        e.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(4)});
        new AlertDialog.Builder(a).setTitle(duress ? "Duress passcode" : "App passcode").setView(e)
            .setPositiveButton("Save", (d, w) -> {
                final String code = e.getText().toString().trim();
                if (!code.matches("\\d{4}")) { toast("Enter exactly 4 digits"); return; }
                if (duress && Security.checkPass(a, code) == 1) { toast("Must differ from your real passcode"); return; }
                if (!duress && Security.checkPass(a, code) == 2) { toast("Must differ from your duress passcode"); return; }
                a.fbAsync("PUT", "settings/" + (duress ? "duressPasscode" : "passcode"), JSONObject.quote(code), () -> {
                    if (duress) Security.setDuressPass(a, code); else Security.setPass(a, code);
                    toast("Saved"); if (isShowing()) { dlg.dismiss(); show(); }
                });
            }).setNegativeButton("Cancel", null).show();
    }

    private void setPattern(final boolean duress) {
        final PatternView pv = new PatternView(a);
        final TextView msg = tv("Draw a pattern (at least 4 dots)", 14, MUTED, false);
        msg.setGravity(Gravity.CENTER);
        LinearLayout box = new LinearLayout(a);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER_HORIZONTAL);
        box.setPadding(dp(16), dp(16), dp(16), dp(8));
        box.addView(msg);
        box.addView(pv, new LinearLayout.LayoutParams(dp(260), dp(260)));
        final List<List<Integer>> first = new ArrayList<>();
        final AlertDialog d = new AlertDialog.Builder(a).setTitle(duress ? "Duress pattern" : "Unlock pattern").setView(box)
                .setNegativeButton("Cancel", null).create();
        pv.setListener(p -> {
            if (p.size() < 4) { pv.showWrong(); msg.setText("Too short: connect at least 4 dots"); ui.postDelayed(pv::reset, 600); return; }
            if (first.isEmpty()) { first.add(p); msg.setText("Draw it again to confirm"); ui.postDelayed(pv::reset, 400); return; }
            if (!Security.pat(first.get(0)).equals(Security.pat(p))) {
                first.clear(); pv.showWrong(); msg.setText("Did not match. Start again"); ui.postDelayed(pv::reset, 700); return;
            }
            int clash = Security.checkPattern(a, p);
            if ((duress && clash == 1) || (!duress && clash == 2)) { first.clear(); pv.showWrong(); msg.setText("Must differ from the other pattern"); ui.postDelayed(pv::reset, 700); return; }
            JSONArray arr = new JSONArray();
            for (int i : p) arr.put(i);
            final List<Integer> fp = p;
            d.dismiss();
            a.fbAsync("PUT", "settings/" + (duress ? "duressPattern" : "pattern"), arr.toString(), () -> {
                if (duress) Security.setDuressPattern(a, fp); else Security.setPattern(a, fp);
                toast("Saved"); if (isShowing()) { dlg.dismiss(); show(); }
            });
        });
        d.show();
    }

    private void removeField(final String field, final boolean duress) {
        a.fbAsync("DELETE", "settings/" + field, null, () -> {
            if (field.equals("pattern")) Security.setPattern(a, null);
            else if (field.equals("duressPattern")) Security.setDuressPattern(a, null);
            else if (field.equals("duressPasscode")) Security.setDuressPass(a, null);
            toast("Removed"); if (isShowing()) { dlg.dismiss(); show(); }
        });
    }

    /* ─── free up space ─── */
    private void freeUpSpace() {
        if (Build.VERSION.SDK_INT < 30) { toast("Needs Android 11 or newer"); return; }
        ex.execute(() -> {
            try {
                long[] tot = new long[1];
                final List<Uri> l = MediaScanner.doneUris(a, cfg(), new BackupStore.Db(a), tot);
                final long mb = tot[0] / 1048576;
                ui.post(() -> {
                    if (l.isEmpty()) { toast("No backed-up files to remove"); return; }
                    new AlertDialog.Builder(a)
                        .setMessage(l.size() + " files (about " + mb + " MB) are already backed up. Move them to the phone's trash to free space? You can restore them from the phone gallery trash.")
                        .setPositiveButton("Yes", (d, w) -> {
                            try {
                                PendingIntent pi = MediaStore.createTrashRequest(a.getContentResolver(), l, true);
                                a.startIntentSenderForResult(pi.getIntentSender(), REQ_DELETE, null, 0, 0, 0);
                            } catch (Exception e) { toast("Failed: " + e.getMessage()); }
                        }).setNegativeButton("No", null).show();
                });
            } catch (Exception e) { ui.post(() -> toast("Failed: " + e.getMessage())); }
        });
    }

    /* ─── battery / autostart ─── */
    private void batteryExempt() {
        try {
            PowerManager pm = (PowerManager) a.getSystemService(Context.POWER_SERVICE);
            if (pm.isIgnoringBatteryOptimizations(a.getPackageName())) { toast("Already unrestricted"); return; }
            a.startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + a.getPackageName())));
        } catch (Exception e) { toast("Could not open: " + e.getMessage()); }
    }

    private void openAutoStart() {
        String[][] targets = {
                {"com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"},
                {"com.oplus.battery", "com.oplus.powermanager.fastsleepsetting.StartupAppListActivity"},
                {"com.coloros.safecenter", "com.coloros.safecenter.startupapp.StartupAppListActivity"},
                {"com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"},
        };
        for (String[] t : targets) {
            try { a.startActivity(new Intent().setComponent(new ComponentName(t[0], t[1]))); return; } catch (Exception ignored) { }
        }
        try {
            a.startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + a.getPackageName())));
            toast("App info: turn on Auto-start and Battery");
        } catch (Exception ignored) { }
    }
}
