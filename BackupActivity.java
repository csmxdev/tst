package com.csm.drive;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.text.InputType;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import android.app.PendingIntent;
import android.content.IntentSender;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** 100% native Auto Backup screen — no web code involved. */
public class BackupActivity extends Activity {

    static final String API_KEY = "AIzaSyCGtdOhkjdN8lNlWshA4NDj-kgXZ_Gb4o8";
    static final String DB_URL = "https://csm-drive-default-rtdb.firebaseio.com";
    static final String WORKER_URL = "https://driver.csm-mohasin.workers.dev";

    private static final int BG = 0xFF0B0F1A, FG = 0xFFE6EDF3, ACC = 0xFF00FFA3, MUTED = 0xFF8B98A9, CARD = 0xFF111827;

    private final ExecutorService ex = Executors.newSingleThreadExecutor();
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final Map<String, String> selected = new LinkedHashMap<>(); // album id -> name

    private TextView statusView, selView;
    private CheckBox cbWifi, cbCharge, cbEnabled, cbExisting, cbService;
    private static final int REQ_DELETE = 811;
    private EditText etMax;
    private boolean mainShown = false;
    private Button lockTimeBtn;
    private static final String[] LOCK_LABELS = {"প্রতিবার (বের হলেই)", "১ মিনিট", "৫ মিনিট", "১৫ মিনিট", "১ ঘণ্টা", "৬ ঘণ্টা", "২৪ ঘণ্টা"};
    private static final long[] LOCK_MS = {0L, 60000L, 300000L, 900000L, 3600000L, 21600000L, 86400000L};

    private final Runnable ticker = new Runnable() {
        @Override public void run() {
            if (mainShown) refreshStatus();
            ui.postDelayed(this, 5000);
        }
    };

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        Shortcuts.register(this);
        if (BackupStore.getAuth(this) == null) showLogin(); else { goGallery(); }
    }

    /** Settings now live in the gallery's floating ⚙ menu; this screen is only the one-time login. */
    private void goGallery() {
        BackupScheduler.ensureRunning(this);
        Intent g = new Intent(this, GalleryActivity.class);
        if (getIntent().getBooleanExtra("run_now", false)) { BackupScheduler.runNow(this, true); }
        if (getIntent().getBooleanExtra("settings", false)) g.putExtra("open_settings", true);
        startActivity(g);
        finish();
    }

    /** Frees phone storage: deletes only media that is already safely backed up (system asks to confirm). */
    private void freeUpSpace() {
        if (Build.VERSION.SDK_INT < 30) { toast("এই সুবিধা Android 11+ এ"); return; }
        ex.execute(() -> {
            try {
                long[] tot = new long[1];
                final List<Uri> l = MediaScanner.doneUris(this, BackupStore.getConfig(this), new BackupStore.Db(this), tot);
                final long mb = tot[0] / 1048576;
                ui.post(() -> {
                    if (l.isEmpty()) { toast("মোছার মতো ব্যাকআপ-করা ফাইল নেই"); return; }
                    new AlertDialog.Builder(this)
                        .setMessage(l.size() + " টা ফাইল (~" + mb + " MB) ব্যাকআপ হয়ে গেছে। ফোন থেকে মুছে জায়গা খালি করবেন? (ট্র্যাশে যাবে, ফোনের গ্যালারি থেকে ফেরত আনা যাবে)")
                        .setPositiveButton("হ্যাঁ, মুছুন", (d, w) -> {
                            try {
                                PendingIntent pi = MediaStore.createTrashRequest(getContentResolver(), l, true);
                                startIntentSenderForResult(pi.getIntentSender(), REQ_DELETE, null, 0, 0, 0);
                            } catch (Exception e) { toast("ব্যর্থ: " + e.getMessage()); }
                        }).setNegativeButton("না", null).show();
                });
            } catch (Exception e) { ui.post(() -> toast("ব্যর্থ: " + e.getMessage())); }
        });
    }

    @Override protected void onResume() { super.onResume(); ui.post(ticker); AppLock.guard(this); }
    @Override protected void onPause() { super.onPause(); ui.removeCallbacks(ticker); AppLock.markLeft(this); }

    /* ─── tiny view helpers ─── */
    private int dp(int v) { return (int) (v * getResources().getDisplayMetrics().density + 0.5f); }

    private LinearLayout page() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setPadding(dp(18), dp(28), dp(18), dp(28));
        l.setBackgroundColor(BG);
        return l;
    }

    private void show(LinearLayout content) {
        ScrollView sv = new ScrollView(this);
        sv.setBackgroundColor(BG);
        sv.setFillViewport(true);
        sv.addView(content, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        setContentView(sv);
    }

    private TextView tv(String t, int sp, int color) {
        TextView x = new TextView(this);
        x.setText(t); x.setTextSize(sp); x.setTextColor(color);
        x.setPadding(0, dp(4), 0, dp(4));
        return x;
    }

    private Button btn(String t, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(t); b.setAllCaps(false); b.setTextColor(ACC);
        GradientDrawable g = new GradientDrawable();
        g.setColor(CARD); g.setStroke(dp(1), ACC); g.setCornerRadius(dp(10));
        b.setBackground(g);
        b.setOnClickListener(l);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.setMargins(0, dp(8), 0, 0);
        b.setLayoutParams(lp);
        return b;
    }

    private CheckBox cb(String t, boolean v) {
        CheckBox c = new CheckBox(this);
        c.setText(t); c.setChecked(v); c.setTextColor(FG);
        return c;
    }

    private EditText et(String hint, int type) {
        EditText e = new EditText(this);
        e.setHint(hint); e.setInputType(type); e.setTextColor(FG); e.setHintTextColor(MUTED);
        e.setSingleLine(true);
        return e;
    }

    private void toast(String m) { Toast.makeText(this, m, Toast.LENGTH_LONG).show(); }

    /* ─── login screen ─── */
    private void showLogin() {
        mainShown = false;
        LinearLayout p = page();
        p.addView(tv("CSM DRIVE", 24, ACC));
        p.addView(tv("Auto Backup — লগইন", 16, FG));
        p.addView(tv("আপনার CSM Drive অ্যাকাউন্টের ইমেইল ও পাসওয়ার্ড দিন (একবারই লাগবে)।", 13, MUTED));
        final EditText email = et("Email", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
        email.setText("admin@mohasin.bro.bd");
        final EditText pass = et("Password", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        final TextView msg = tv("", 13, MUTED);
        p.addView(email); p.addView(pass);
        p.addView(btn("Login", v -> {
            final String em = email.getText().toString().trim(), pw = pass.getText().toString();
            if (em.isEmpty() || pw.isEmpty()) { msg.setText("ইমেইল ও পাসওয়ার্ড দিন"); return; }
            msg.setText("লগইন হচ্ছে…");
            ex.execute(() -> {
                try {
                    JSONObject r = Backend.signIn(API_KEY, em, pw);
                    BackupStore.saveAuth(this, API_KEY, DB_URL, WORKER_URL, r.getString("localId"), r.getString("refreshToken"));
                    String warn = "";
                    try { // check the Worker hands out the key (UID + MASTER_KEY)
                        JSONObject auth = BackupStore.getAuth(this);
                        Backend.fetchKey(WORKER_URL, Backend.refreshIdToken(this, auth));
                    } catch (Exception e) { warn = "লগইন OK, কিন্তু Worker key সমস্যা: " + e.getMessage(); }
                    final String w = warn;
                    ui.post(() -> { if (!w.isEmpty()) toast(w); goGallery(); });
                } catch (Exception e) {
                    ui.post(() -> msg.setText("ব্যর্থ: " + e.getMessage()));
                }
            });
        }));
        p.addView(msg);
        show(p);
    }

    /* ─── main screen ─── */
    private void showMain() {
        mainShown = true;
        JSONObject cfg = BackupStore.getConfig(this);
        selected.clear();
        JSONObject al = cfg.optJSONObject("albums");
        if (al != null) {
            java.util.Iterator<String> it = al.keys();
            while (it.hasNext()) { String id = it.next(); JSONObject a = al.optJSONObject(id); selected.put(id, a == null ? id : a.optString("name", id)); }
        }
        LinearLayout p = page();
        p.addView(tv("CSM DRIVE", 24, ACC));
        p.addView(tv("Auto Backup", 16, FG));
        statusView = tv("…", 14, FG);
        p.addView(statusView);

        p.addView(btn("১) গ্যালারির অনুমতি দিন", v -> requestPerms()));
        p.addView(btn("২) অ্যালবাম বাছুন", v -> pickAlbums()));
        selView = tv("", 13, MUTED);
        p.addView(selView);

        cbWifi = cb("শুধু Wi-Fi তে", cfg.optBoolean("wifiOnly", true));
        cbCharge = cb("শুধু চার্জে থাকলে", cfg.optBoolean("chargingOnly", false));
        cbEnabled = cb("অটো ব্যাকআপ চালু", cfg.optBoolean("enabled", true));
        cbExisting = cb("সিলেক্ট করা অ্যালবামের পুরনো ছবিও আপলোড করুন", false);
        cbService = cb("সবসময় চালু (অ্যাপ বন্ধ/Recents থেকে সরালেও আপলোড চলবে, ফোন রিস্টার্টে নিজে চালু)", cfg.optBoolean("service", true));
        p.addView(cbWifi); p.addView(cbCharge); p.addView(cbEnabled); p.addView(cbService); p.addView(cbExisting);
        p.addView(tv("সর্বোচ্চ ফাইল সাইজ (MB):", 13, MUTED));
        etMax = et("50", InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
        etMax.setText(String.valueOf((int) cfg.optDouble("maxMb", 50)));
        p.addView(etMax);

        p.addView(btn("৩) Save", v -> save()));
        p.addView(btn("এখনই Backup শুরু করুন", v -> { BackupScheduler.runNow(this, true); toast("Backup শুরু হচ্ছে…"); ui.postDelayed(this::refreshStatus, 3000); }));
        p.addView(btn("ব্যর্থগুলো আবার চেষ্টা করুন", v -> { new BackupStore.Db(this).clearStatus("failed"); BackupScheduler.runNow(this, true); refreshStatus(); }));

        p.addView(tv("Realme/Oppo: ব্যাকগ্রাউন্ডে চালু রাখতে দুটোই করুন", 13, MUTED));
        p.addView(btn("Battery: Unrestricted করুন", v -> batteryExempt()));
        p.addView(btn("Auto-start চালু করুন", v -> openAutoStart()));
        p.addView(tv("অ্যাপ লক", 16, FG));
        p.addView(tv("ফেস/ফিঙ্গারপ্রিন্ট; না চাইলে ফোনের PIN/Pattern। প্রতিবার নয়, নিচের সময় পার হলে তবেই চাইবে।", 12, MUTED));
        final CheckBox cbLock = cb("অ্যাপ লক চালু", AppLock.enabled(this));
        cbLock.setOnCheckedChangeListener((bv, on) -> AppLock.set(this, on, AppLock.timeoutMs(this)));
        p.addView(cbLock);
        lockTimeBtn = btn("", v -> pickLockTimeout());
        p.addView(lockTimeBtn);
        updateLockBtn();
        p.addView(btn("এখনই লক টেস্ট করুন", v -> AppLock.test(this)));

        p.addView(btn("ফোনের জায়গা খালি করুন (ব্যাকআপ-করা ফাইল)", v -> freeUpSpace()));
        p.addView(btn("নেটিভ গ্যালারি খুলুন", v -> startActivity(new Intent(this, GalleryActivity.class))));
        p.addView(btn("ওয়েব অ্যাপ খুলুন", v -> startActivity(new Intent(this, MainActivity.class))));
        p.addView(btn("Logout (ব্যাকআপ বন্ধ)", v -> {
            BackupStore.clearAuth(this); BackupScheduler.cancelAll(this); showLogin();
        }));
        show(p);
        updateSelView();
        refreshStatus();
    }

    private void updateLockBtn() {
        if (lockTimeBtn == null) return;
        long t = AppLock.timeoutMs(this);
        String label = LOCK_LABELS[2];
        for (int i = 0; i < LOCK_MS.length; i++) if (LOCK_MS[i] == t) label = LOCK_LABELS[i];
        lockTimeBtn.setText("কতক্ষণ বাইরে থাকলে লক হবে: " + label);
    }

    private void pickLockTimeout() {
        new AlertDialog.Builder(this)
                .setTitle("কতক্ষণ অ্যাপের বাইরে থাকলে আবার লক চাইবে?")
                .setItems(LOCK_LABELS, (d, which) -> {
                    AppLock.set(this, AppLock.enabled(this), LOCK_MS[which]);
                    updateLockBtn();
                }).show();
    }

    private void updateSelView() {
        if (selView == null) return;
        selView.setText(selected.isEmpty() ? "কোনো অ্যালবাম বাছা হয়নি" : "বাছা অ্যালবাম: " + android.text.TextUtils.join(", ", selected.values()));
    }

    /* ─── permissions ─── */
    private String[] mediaPerms() {
        List<String> l = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= 33) {
            l.add("android.permission.READ_MEDIA_IMAGES");
            l.add("android.permission.READ_MEDIA_VIDEO");
            l.add("android.permission.POST_NOTIFICATIONS");
        } else {
            l.add(Manifest.permission.READ_EXTERNAL_STORAGE);
        }
        return l.toArray(new String[0]);
    }

    private boolean hasMedia() {
        String p = Build.VERSION.SDK_INT >= 33 ? "android.permission.READ_MEDIA_IMAGES" : Manifest.permission.READ_EXTERNAL_STORAGE;
        return checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED;
    }

    private void requestPerms() {
        if (hasMedia()) { toast("অনুমতি আগেই দেওয়া আছে"); return; }
        requestPermissions(mediaPerms(), 77);
    }

    @Override public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        toast(hasMedia() ? "অনুমতি পাওয়া গেছে" : "অনুমতি দেওয়া হয়নি");
        refreshStatus();
    }

    /* ─── albums ─── */
    private void pickAlbums() {
        if (!hasMedia()) { toast("আগে ১) গ্যালারির অনুমতি দিন"); requestPerms(); return; }
        ex.execute(() -> {
            final Map<String, String> names = new LinkedHashMap<>();
            final Map<String, Integer> counts = new LinkedHashMap<>();
            Uri[] bases = {MediaStore.Images.Media.EXTERNAL_CONTENT_URI, MediaStore.Video.Media.EXTERNAL_CONTENT_URI};
            for (Uri base : bases) {
                try (Cursor c = getContentResolver().query(base,
                        new String[]{MediaStore.MediaColumns.BUCKET_ID, MediaStore.MediaColumns.BUCKET_DISPLAY_NAME}, null, null, null)) {
                    if (c == null) continue;
                    while (c.moveToNext()) {
                        String id = c.getString(0);
                        if (id == null) continue;
                        names.put(id, c.getString(1) == null ? "(unnamed)" : c.getString(1));
                        counts.put(id, (counts.containsKey(id) ? counts.get(id) : 0) + 1);
                    }
                }
            }
            ui.post(() -> {
                final List<String> ids = new ArrayList<>(names.keySet());
                final String[] labels = new String[ids.size()];
                final boolean[] checked = new boolean[ids.size()];
                for (int i = 0; i < ids.size(); i++) {
                    labels[i] = names.get(ids.get(i)) + "  (" + counts.get(ids.get(i)) + ")";
                    checked[i] = selected.containsKey(ids.get(i));
                }
                if (ids.isEmpty()) { toast("কোনো অ্যালবাম পাওয়া যায়নি"); return; }
                new AlertDialog.Builder(this)
                        .setTitle("কোন অ্যালবাম ব্যাকআপ হবে?")
                        .setMultiChoiceItems(labels, checked, (d, which, isChecked) -> {
                            if (isChecked) selected.put(ids.get(which), names.get(ids.get(which)));
                            else selected.remove(ids.get(which));
                        })
                        .setPositiveButton("OK", (d, w) -> updateSelView())
                        .show();
            });
        });
    }

    /* ─── save ─── */
    private void save() {
        try {
            JSONObject old = BackupStore.getConfig(this);
            JSONObject oldAlbums = old.optJSONObject("albums");
            long nowSec = System.currentTimeMillis() / 1000L;
            boolean all = cbExisting.isChecked();
            JSONObject albums = new JSONObject();
            for (Map.Entry<String, String> e : selected.entrySet()) {
                JSONObject a = new JSONObject();
                a.put("name", e.getValue());
                long since = all ? 0 : (oldAlbums != null && oldAlbums.has(e.getKey())
                        ? oldAlbums.getJSONObject(e.getKey()).optLong("since", nowSec) : nowSec);
                a.put("since", since);
                albums.put(e.getKey(), a);
            }
            double max = 50;
            try { max = Double.parseDouble(etMax.getText().toString().trim()); } catch (Exception ignored) { }
            JSONObject cfg = new JSONObject();
            cfg.put("albums", albums);
            cfg.put("wifiOnly", cbWifi.isChecked());
            cfg.put("chargingOnly", cbCharge.isChecked());
            cfg.put("enabled", cbEnabled.isChecked());
            cfg.put("service", cbService.isChecked());
            cfg.put("maxMb", max);
            BackupStore.setConfig(this, cfg);
            if (cbEnabled.isChecked()) BackupScheduler.schedule(this); else BackupScheduler.cancelAll(this);
            cbExisting.setChecked(false);
            toast("Save হয়েছে");
            refreshStatus();
        } catch (Exception e) { toast("Save ব্যর্থ: " + e.getMessage()); }
    }

    /* ─── status ─── */
    private void refreshStatus() {
        final Context c = getApplicationContext();
        ex.execute(() -> {
            String text;
            try {
                BackupStore.Db db = new BackupStore.Db(c);
                JSONObject s = BackupStore.getStatus(c);
                int pending = db.queue().size();
                if (hasMedia()) pending += MediaScanner.scan(c, BackupStore.getConfig(c), db).size();
                String state = s.optString("state", "idle");
                String icon = "ok".equals(state) || "idle".equals(state) ? "" : "warn".equals(state) ? "!" : "না";
                text = icon + " " + (s.optString("msg").isEmpty() ? "প্রস্তুত" : s.optString("msg"))
                        + "\nগ্যালারি অনুমতি: " + (hasMedia() ? "" : "না (১ চাপুন)")
                        + "\nবাকি: " + pending + "  ব্যর্থ: " + db.countStatus("failed") + "  মোট আপলোড: " + s.optLong("uploaded", 0);
            } catch (Exception e) { text = "Status error: " + e.getMessage(); }
            final String t = text;
            ui.post(() -> { if (statusView != null && mainShown) statusView.setText(t); });
        });
    }

    /* ─── battery / autostart ─── */
    private void batteryExempt() {
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm.isIgnoringBatteryOptimizations(getPackageName())) { toast("Battery optimization আগেই বন্ধ"); return; }
            startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName())));
        } catch (Exception e) { toast("খোলা যায়নি: " + e.getMessage()); }
    }

    private void openAutoStart() {
        String[][] targets = {
                {"com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"},
                {"com.oplus.battery", "com.oplus.powermanager.fastsleepsetting.StartupAppListActivity"},
                {"com.coloros.safecenter", "com.coloros.safecenter.startupapp.StartupAppListActivity"},
                {"com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"},
        };
        for (String[] t : targets) {
            try { startActivity(new Intent().setComponent(new ComponentName(t[0], t[1]))); return; } catch (Exception ignored) { }
        }
        try {
            startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
            toast("App info → Battery / Auto-start চালু করুন");
        } catch (Exception ignored) { }
    }
}
