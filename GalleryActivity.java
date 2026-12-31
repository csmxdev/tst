package com.csm.drive;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Outline;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.media.ExifInterface;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.util.LruCache;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewOutlineProvider;
import android.view.inputmethod.InputMethodManager;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.MediaController;
import android.widget.TextView;
import android.widget.Toast;
import android.widget.VideoView;

import androidx.core.content.FileProvider;
import androidx.recyclerview.widget.GridLayoutManager;
import androidx.recyclerview.widget.RecyclerView;
import androidx.viewpager.widget.PagerAdapter;
import androidx.viewpager.widget.ViewPager;

import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Calendar;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Home screen of the app: the whole encrypted library as a native, professional gallery. */
public class GalleryActivity extends Activity {

    static class Rec {
        String id, name, ext, cat, url, iv, mime, folder = "";
        String publicId, account, resType, ocrText = "";
        long time, bytes;
        double sizeMb;
        boolean starred, encrypted, locked, trash, ocrDone, duress, acctLocked;
        JSONObject raw;
        boolean isLocked() { return locked || acctLocked; }
        boolean isVideo() { return "video".equals(cat); }
        boolean isImage() { return "image".equals(cat); }
        boolean isFile() { return !isVideo() && !isImage(); }
        String fullName() { return name + (ext.isEmpty() ? "" : "." + ext); }
    }

    static class Folder { String id, name; int color = 0xFF00E5A0; }
    static class Acct {
        String id, label = "", cloud = "";
        double used, limit;
        boolean enabled = true, hidden, locked, isDefault, isShot;
    }

    private static final int BG = 0xFF0A0E17, SURF = 0xFF131A28, SURF2 = 0xFF1B2436, LINE = 0xFF263149;
    private static final int ACC = 0xFF19E3A5, FG = 0xFFE8EEF7, MUTED = 0xFF8A97AB, DANGER = 0xFFFF5D6C, STAR = 0xFFFFC857;
    private static final int REQ_FILES = 901, REQ_TREE = 902;
    private static final Object USAGE = new Object();
    private static final ConcurrentHashMap<String, Object> LOCKS = new ConcurrentHashMap<>();
    private static final String[] TABS = {"All", "Photos", "Videos", "Files", "Starred", "Locked", "Trash"};
    private static final String[] SORTS = {"Newest first", "Oldest first", "Name A to Z", "Name Z to A", "Largest first", "Smallest first"};

    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService net = Executors.newFixedThreadPool(3);
    private final List<Rec> all = new ArrayList<>();
    private final List<Folder> folders = new ArrayList<>();
    private final List<Acct> accts = new ArrayList<>();
    private final List<Rec> shown = new ArrayList<>();
    private final List<Object> rows = new ArrayList<>();
    private final Set<String> sel = new HashSet<>();
    private LruCache<String, Bitmap> thumbs;
    private byte[] key;
    private File thumbDir, decDir;
    private int tab = 0, sort = 0;
    private String folderId = null, query = "", openId;
    private boolean selecting = false;
    private volatile boolean ocrRunning = false;
    private SettingsPanel panel;

    // views
    private FrameLayout root;
    private RecyclerView rv;
    private RecyclerView.Adapter<RecyclerView.ViewHolder> adapter;
    private GridLayoutManager glm;
    private LinearLayout appBar, selBar, searchBar, tabRow, folderRow, selActions;
    private LinearLayout tabInner, folderInner;
    private TextView statusView, emptyView, selCount, subTitle;
    private LinearLayout navBar;
    private final List<TextView> navLabels = new ArrayList<>();
    private final List<ImageView> navIcons = new ArrayList<>();
    private EditText searchInput;
    private View fabUpload, fabGear;
    private int cell;

    // viewer
    private FrameLayout viewer;
    private ViewPager pager;
    private PagerAdapter pagerAdapter;
    private LinearLayout vTop, vBottom;
    private TextView vTitle, vSub;
    private boolean barsOn = true;
    private final java.util.Map<String, VideoView> videos = new java.util.HashMap<>();

    /* ═════════════ lifecycle ═════════════ */
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        openId = getIntent().getStringExtra("id");
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        thumbDir = new File(getFilesDir(), "thumbs"); thumbDir.mkdirs();
        decDir = new File(getCacheDir(), "dec"); decDir.mkdirs();
        trim(decDir, 300L * 1024 * 1024);
        thumbs = new LruCache<>((int) (Runtime.getRuntime().maxMemory() / 1024 / 8));
        cell = (getResources().getDisplayMetrics().widthPixels - dp(4)) / 3;
        panel = new SettingsPanel(this);
        Security.listener = () -> ui.post(this::applyDuress);
        Security.onLock = () -> { try { if (panel != null && panel.isShowing()) panel.dismiss(); } catch (Exception ignored) { } };
        buildUi();
        load();
        if (getIntent().getBooleanExtra("open_settings", false)) ui.postDelayed(() -> panel.show(), 400);
        else ui.postDelayed(() -> { if (!AppLock.locked() && !Security.duress) panel.autoSetupIfNeeded(); }, 1200);
    }

    private boolean netOk() {
        try {
            android.net.ConnectivityManager cm = (android.net.ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
            android.net.NetworkInfo ni = cm.getActiveNetworkInfo();
            return ni != null && ni.isConnected();
        } catch (Exception e) { return true; }
    }
    private android.animation.ValueAnimator syncPulse;
    private LinearLayout syncBar; private TextView syncText, syncBtn; private ImageView syncIcon;
    private final Runnable syncTick = new Runnable() {
        @Override public void run() { refreshSync(); ui.postDelayed(this, 2000); }
    };

    /** Live upload status strip with Pause / Resume. */
    private void refreshSync() {
        if (syncBar == null) return;
        boolean paused = BackupStore.isPaused(this);
        JSONObject cfg = BackupStore.getConfig(this);
        JSONObject al = cfg.optJSONObject("albums");
        boolean configured = cfg.optBoolean("enabled", true) && al != null && al.length() > 0;
        JSONObject st = BackupStore.getStatus(this);
        String state = st.optString("state");
        if (!configured && !paused) { syncBar.setVisibility(View.GONE); return; }
        syncBar.setVisibility(View.VISIBLE);
        int col; String msg; String ic;
        if (paused) { col = STAR; msg = "Uploads paused"; ic = "cloud"; }
        else if ("running".equals(state) && System.currentTimeMillis() - st.optLong("ts") < 120000) { col = ACC; msg = st.optString("msg"); ic = "cloud_upload"; }
        else if (!netOk()) { col = STAR; msg = "Offline · uploads resume automatically when online"; ic = "cloud"; }
        else if ("offline".equals(state)) { col = STAR; msg = st.optString("msg"); ic = "cloud"; }
        else if ("error".equals(state)) { col = DANGER; msg = st.optString("msg"); ic = "info"; }
        else { col = ACC; msg = "Auto upload on"; ic = "check_circle"; }
        syncText.setText(msg.isEmpty() ? "Auto upload on" : msg);
        boolean runningNow = "cloud_upload".equals(ic);
        if (runningNow && syncPulse == null) syncPulse = Anim.pulse(syncIcon);
        else if (!runningNow && syncPulse != null) { syncPulse.cancel(); syncPulse = null; syncIcon.setAlpha(1f); }
        syncIcon.setImageDrawable(Icons.get(this, ic, col, 18));
        syncBtn.setText(paused ? "Resume" : "Pause");
        syncBtn.setOnClickListener(v -> {
            if (BackupStore.isPaused(this)) sendBroadcast(new Intent(this, BackupControlReceiver.class).setAction(BackupControlReceiver.RESUME));
            else sendBroadcast(new Intent(this, BackupControlReceiver.class).setAction(BackupControlReceiver.PAUSE));
            ui.postDelayed(this::refreshSync, 400);
        });
    }

    @Override protected void onResume() { super.onResume(); AppLock.guard(this); ui.removeCallbacks(syncTick); ui.post(syncTick); }
    @Override protected void onPause() { super.onPause(); ui.removeCallbacks(syncTick); AppLock.markLeft(this); pauseVideos(null); }
    @Override protected void onDestroy() { super.onDestroy(); ocrRunning = false; net.shutdownNow(); }

    /** Called right after every unlock: duress codes show only the decoy files. */
    private void applyDuress() {
        sel.clear(); selecting = false;
        if (viewer.getVisibility() == View.VISIBLE) closeViewer();
        if (tab > 3 && dur()) tab = 0;
        if (dur()) folderId = null;
        refreshChips(); rebuild();
    }

    @Override public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        if (code == SettingsPanel.REQ_PERM) panel.onPermResult();
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        if (i.getBooleanExtra("open_settings", false)) panel.show();
    }

    @Override public void onBackPressed() {
        if (AppLock.locked()) { moveTaskToBack(true); return; }
        if (viewer.getVisibility() == View.VISIBLE) closeViewer();
        else if (panel.isShowing()) { }
        else if (!query.isEmpty()) closeSearch();
        else if (selecting) clearSel();
        else if (tab != 0 || folderId != null) { tab = 0; folderId = null; refreshChips(); rebuild(); }
        else super.onBackPressed();
    }

    /* ═════════════ small UI helpers ═════════════ */
    private int dp(int v) { return (int) (v * getResources().getDisplayMetrics().density + 0.5f); }

    private GradientDrawable shape(int color, int radiusDp) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color); g.setCornerRadius(dp(radiusDp));
        return g;
    }

    private GradientDrawable circle(int color) {
        GradientDrawable g = new GradientDrawable();
        g.setShape(GradientDrawable.OVAL); g.setColor(color);
        return g;
    }

    private ImageView icon(String name, int color, int sizeDp, View.OnClickListener l) {
        ImageView v = new ImageView(this);
        v.setImageDrawable(Icons.get(this, name, color, sizeDp));
        v.setScaleType(ImageView.ScaleType.CENTER);
        int pad = dp(10);
        v.setPadding(pad, pad, pad, pad);
        TypedValue tv = new TypedValue();
        if (getTheme().resolveAttribute(android.R.attr.selectableItemBackgroundBorderless, tv, true)) v.setBackgroundResource(tv.resourceId);
        if (l != null) { v.setOnClickListener(l); Anim.press(v); }
        return v;
    }

    private TextView text(String t, int sp, int color, boolean bold) {
        TextView x = new TextView(this);
        x.setText(t); x.setTextSize(sp); x.setTextColor(color);
        if (bold) x.setTypeface(Typeface.DEFAULT_BOLD);
        return x;
    }

    private LinearLayout.LayoutParams weight() { return new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f); }

    private TextView chip(String label, boolean on, View.OnClickListener l) {
        TextView t = text(label, 13, on ? 0xFF05221A : FG, on);
        t.setGravity(Gravity.CENTER);
        t.setPadding(dp(14), dp(7), dp(14), dp(7));
        t.setBackground(shape(on ? ACC : SURF2, 18));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.rightMargin = dp(8);
        t.setLayoutParams(lp);
        t.setOnClickListener(l);
        Anim.press(t);
        return t;
    }

    private void toast(String m) { Toast.makeText(this, m, Toast.LENGTH_SHORT).show(); }

    private void confirm(String msg, final Runnable yes) {
        new AlertDialog.Builder(this).setMessage(msg)
                .setPositiveButton("Yes", (d, w) -> yes.run()).setNegativeButton("Cancel", null).show();
    }

    /* ═════════════ UI construction ═════════════ */
    private void buildUi() {
        root = new FrameLayout(this);
        root.setBackgroundColor(BG);

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);

        // app bar (normal) + selection bar share one slot
        FrameLayout barSlot = new FrameLayout(this);
        appBar = new LinearLayout(this);
        appBar.setOrientation(LinearLayout.HORIZONTAL);
        appBar.setGravity(Gravity.CENTER_VERTICAL);
        appBar.setPadding(dp(16), dp(6), dp(6), dp(6));
        LinearLayout titles = new LinearLayout(this);
        titles.setOrientation(LinearLayout.VERTICAL);
        titles.addView(text("Library", 26, FG, true));
        subTitle = text("Encrypted cloud gallery", 12, MUTED, false);
        titles.addView(subTitle);
        appBar.addView(titles, weight());
        appBar.addView(icon("sort", FG, 22, v -> pickSort()));
        appBar.addView(icon("more", FG, 22, v -> moreMenu()));
        barSlot.addView(appBar, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(64)));

        selBar = new LinearLayout(this);
        selBar.setOrientation(LinearLayout.HORIZONTAL);
        selBar.setGravity(Gravity.CENTER_VERTICAL);
        selBar.setBackgroundColor(SURF);
        selBar.setPadding(dp(4), dp(6), dp(4), dp(6));
        selBar.setVisibility(View.GONE);
        selBar.addView(icon("close", FG, 22, v -> clearSel()));
        selCount = text("0", 17, FG, true);
        selBar.addView(selCount, weight());
        selActions = new LinearLayout(this);
        selActions.setOrientation(LinearLayout.HORIZONTAL);
        selBar.addView(selActions);
        barSlot.addView(selBar, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(64)));
        col.addView(barSlot);

        // search bar
        searchBar = new LinearLayout(this);
        searchBar.setOrientation(LinearLayout.HORIZONTAL);
        searchBar.setGravity(Gravity.CENTER_VERTICAL);
        searchBar.setBackground(shape(SURF2, 24));
        searchBar.setPadding(dp(10), 0, dp(4), 0);
        searchBar.addView(icon("search", MUTED, 20, null));
        searchInput = new EditText(this);
        searchInput.setHint("Search photos, files, or text inside images");
        searchInput.setHintTextColor(MUTED); searchInput.setTextColor(FG); searchInput.setTextSize(14);
        searchInput.setSingleLine(true); searchInput.setBackgroundColor(0);
        searchInput.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void afterTextChanged(Editable s) { query = s.toString().trim().toLowerCase(Locale.ROOT); rebuild(); }
        });
        searchBar.addView(searchInput, weight());
        searchBar.addView(icon("close", MUTED, 18, v -> closeSearch()));
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(46));
        slp.setMargins(dp(14), dp(2), dp(14), dp(8));
        col.addView(searchBar, slp);

        // live upload status
        syncBar = new LinearLayout(this);
        syncBar.setOrientation(LinearLayout.HORIZONTAL);
        syncBar.setGravity(Gravity.CENTER_VERTICAL);
        syncBar.setBackground(shape(SURF, 16));
        syncBar.setPadding(dp(12), dp(6), dp(6), dp(6));
        syncIcon = new ImageView(this);
        syncBar.addView(syncIcon, new LinearLayout.LayoutParams(dp(18), dp(18)));
        syncText = text("", 12, MUTED, false);
        syncText.setSingleLine(true);
        syncText.setPadding(dp(10), 0, dp(8), 0);
        syncBar.addView(syncText, weight());
        syncBtn = text("Pause", 12, 0xFF05221A, true);
        syncBtn.setGravity(Gravity.CENTER);
        syncBtn.setPadding(dp(14), dp(6), dp(14), dp(6));
        syncBtn.setBackground(shape(ACC, 14));
        syncBar.addView(syncBtn);
        syncBar.setVisibility(View.GONE);
        LinearLayout.LayoutParams sblp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        sblp.setMargins(dp(14), 0, dp(14), dp(6));
        col.addView(syncBar, sblp);

        // category chips
        tabRow = new LinearLayout(this);
        HorizontalScrollView hs = new HorizontalScrollView(this);
        hs.setHorizontalScrollBarEnabled(false);
        tabInner = new LinearLayout(this);
        tabInner.setOrientation(LinearLayout.HORIZONTAL);
        tabInner.setPadding(dp(12), dp(4), dp(8), dp(4));
        hs.addView(tabInner);
        col.addView(hs);

        // folder chips
        HorizontalScrollView hs2 = new HorizontalScrollView(this);
        hs2.setHorizontalScrollBarEnabled(false);
        folderInner = new LinearLayout(this);
        folderInner.setOrientation(LinearLayout.HORIZONTAL);
        folderInner.setPadding(dp(12), dp(2), dp(8), dp(6));
        hs2.addView(folderInner);
        col.addView(hs2);

        statusView = text("Loading…", 13, MUTED, false);
        statusView.setPadding(dp(16), dp(6), dp(16), dp(6));
        col.addView(statusView);

        // grid
        rv = new RecyclerView(this);
        glm = new GridLayoutManager(this, 3);
        glm.setSpanSizeLookup(new GridLayoutManager.SpanSizeLookup() {
            @Override public int getSpanSize(int pos) { return pos < rows.size() && rows.get(pos) instanceof Rec ? 1 : 3; }
        });
        rv.setLayoutManager(glm);
        rv.setClipToPadding(false);
        rv.setPadding(dp(2), 0, dp(2), dp(110));
        adapter = new GridAdapter();
        rv.setAdapter(adapter);
        col.addView(rv, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        root.addView(col, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        emptyView = text("", 14, MUTED, false);
        emptyView.setGravity(Gravity.CENTER);
        emptyView.setPadding(dp(32), 0, dp(32), 0);
        FrameLayout.LayoutParams elp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER);
        root.addView(emptyView, elp);

        // floating bottom navigation (pill): Library | Starred | [Upload] | Storage | Settings
        navBar = new LinearLayout(this);
        navBar.setOrientation(LinearLayout.HORIZONTAL);
        navBar.setGravity(Gravity.CENTER_VERTICAL);
        GradientDrawable nbg = shape(0xF2141C2C, 32);
        nbg.setStroke(dp(1), LINE);
        navBar.setBackground(nbg);
        navBar.setElevation(dp(14));
        navBar.setPadding(dp(8), dp(8), dp(8), dp(8));
        navBar.addView(navItem("image", "Library", v -> { clearSel(); tab = 0; folderId = null; refreshChips(); rebuild(); }));
        navBar.addView(navItem("star_border", "Starred", v -> pickTab(4)));
        FrameLayout up = new FrameLayout(this);
        up.setBackground(circle(ACC));
        ImageView upi = new ImageView(this);
        upi.setImageDrawable(Icons.get(this, "cloud_upload", 0xFF05221A, 26));
        up.addView(upi, new FrameLayout.LayoutParams(dp(26), dp(26), Gravity.CENTER));
        up.setOnClickListener(v -> uploadMenu());
        Anim.press(up);
        LinearLayout.LayoutParams ulp = new LinearLayout.LayoutParams(dp(54), dp(54));
        ulp.setMargins(dp(6), 0, dp(6), 0);
        navBar.addView(up, ulp);
        navBar.addView(navItem("cloud", "Storage", v -> new StorageSheet(this).show()));
        navBar.addView(navItem("settings", "Settings", v -> panel.show()));
        FrameLayout.LayoutParams nlp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM);
        nlp.setMargins(dp(18), 0, dp(18), dp(16));
        root.addView(navBar, nlp);
        fabUpload = navBar; fabGear = navBar;

        buildViewer();
        setContentView(root);
        refreshChips();
        Anim.layout(col);
        Anim.deepPress(root);
        col.setAlpha(0f);
        col.animate().alpha(1f).setDuration(400).start();
        navBar.setTranslationY(dp(120));
        navBar.animate().translationY(0).setDuration(520).setStartDelay(150)
                .setInterpolator(new android.view.animation.OvershootInterpolator(1.2f)).start();
    }

    private View navItem(String ic, String label, View.OnClickListener l) {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setGravity(Gravity.CENTER);
        ImageView i = new ImageView(this);
        i.setImageDrawable(Icons.get(this, ic, MUTED, 22));
        c.addView(i, new LinearLayout.LayoutParams(dp(22), dp(22)));
        TextView t = text(label, 10, MUTED, false);
        t.setPadding(0, dp(3), 0, 0);
        c.addView(t);
        c.setOnClickListener(l);
        Anim.press(c);
        c.setLayoutParams(new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        navLabels.add(t); navIcons.add(i);
        return c;
    }

    private String animKey = "";
    private final java.util.HashSet<String> animSeen = new java.util.HashSet<>();
    private int lastActive = -2;
    private void refreshNav() {
        String[] icons = {"image", "star_border", null, "cloud", "settings"};
        int active = tab == 4 ? 1 : (tab == 0 ? 0 : -1);
        int k = 0;
        for (int n = 0; n < icons.length; n++) {
            if (icons[n] == null) continue;
            boolean on = (n == active);
            if (k < navIcons.size()) {
                if (on && lastActive != n) Anim.bounce(navIcons.get(k));
                navIcons.get(k).setImageDrawable(Icons.get(this, on && n == 1 ? "star" : icons[n], on ? ACC : MUTED, 22));
                navLabels.get(k).setTextColor(on ? ACC : MUTED);
            }
            k++;
        }
        lastActive = active;
    }

    private void refreshChips() {
        refreshNav();
        tabInner.removeAllViews();
        for (int i = 0; i < (dur() ? 4 : TABS.length); i++) {
            final int t = i;
            tabInner.addView(chip(TABS[i], tab == i, v -> pickTab(t)));
        }
        folderInner.removeAllViews();
        folderInner.setVisibility(dur() ? View.GONE : View.VISIBLE);
        TextView all = chip("All folders", folderId == null, v -> { folderId = null; refreshChips(); rebuild(); });
        all.setCompoundDrawablesWithIntrinsicBounds(Icons.get(this, "folder", folderId == null ? 0xFF05221A : MUTED, 16), null, null, null);
        all.setCompoundDrawablePadding(dp(6));
        folderInner.addView(all);
        for (final Folder f : folders) {
            boolean on = f.id.equals(folderId);
            TextView c = chip(f.name, on, v -> { folderId = f.id; refreshChips(); rebuild(); });
            c.setCompoundDrawablesWithIntrinsicBounds(Icons.get(this, "folder", on ? 0xFF05221A : f.color, 16), null, null, null);
            c.setCompoundDrawablePadding(dp(6));
            c.setOnLongClickListener(v -> { folderOptions(f); return true; });
            folderInner.addView(c);
        }
        TextView nf = chip("New folder", false, v -> createFolder());
        nf.setCompoundDrawablesWithIntrinsicBounds(Icons.get(this, "add", ACC, 16), null, null, null);
        nf.setCompoundDrawablePadding(dp(6));
        folderInner.addView(nf);
    }

    private void pickTab(final int t) {
        clearSel();
        if (t == 5) { AppLock.authenticate(this, () -> { tab = 5; refreshChips(); rebuild(); }); return; }
        tab = t; refreshChips(); rebuild();
    }

    /* ═════════════ grid adapter ═════════════ */
    private class GridAdapter extends RecyclerView.Adapter<RecyclerView.ViewHolder> {
        @Override public int getItemCount() { return rows.size(); }
        @Override public int getItemViewType(int p) {
            Object o = rows.get(p);
            return o == USAGE ? 0 : (o instanceof String ? 1 : 2);
        }

        @Override public RecyclerView.ViewHolder onCreateViewHolder(ViewGroup parent, int type) {
            if (type == 0) return new RecyclerView.ViewHolder(buildUsageCard()) { };
            if (type == 1) {
                TextView h = text("", 13, MUTED, true);
                h.setLetterSpacing(0.04f);
                h.setPadding(dp(14), dp(16), dp(14), dp(6));
                h.setLayoutParams(new RecyclerView.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
                return new RecyclerView.ViewHolder(h) { };
            }
            FrameLayout f = new FrameLayout(GalleryActivity.this);
            f.setLayoutParams(new RecyclerView.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, cell));
            f.setPadding(dp(2), dp(2), dp(2), dp(2));
            ImageView iv = new ImageView(GalleryActivity.this);
            iv.setScaleType(ImageView.ScaleType.CENTER_CROP);
            iv.setBackgroundColor(SURF);
            iv.setOutlineProvider(new ViewOutlineProvider() {
                @Override public void getOutline(View v, Outline o) { o.setRoundRect(0, 0, v.getWidth(), v.getHeight(), dp(10)); }
            });
            iv.setClipToOutline(true);
            f.addView(iv, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            ImageView mid = new ImageView(GalleryActivity.this);
            f.addView(mid, new FrameLayout.LayoutParams(dp(34), dp(34), Gravity.CENTER));
            TextView ext = text("", 10, MUTED, true);
            f.addView(ext, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER | Gravity.BOTTOM));
            ImageView st = new ImageView(GalleryActivity.this);
            FrameLayout.LayoutParams slp = new FrameLayout.LayoutParams(dp(18), dp(18), Gravity.BOTTOM | Gravity.END);
            slp.setMargins(0, 0, dp(6), dp(6));
            f.addView(st, slp);
            ImageView lk = new ImageView(GalleryActivity.this);
            FrameLayout.LayoutParams llp = new FrameLayout.LayoutParams(dp(16), dp(16), Gravity.TOP | Gravity.END);
            llp.setMargins(0, dp(6), dp(6), 0);
            f.addView(lk, llp);
            View dim = new View(GalleryActivity.this);
            dim.setBackgroundColor(0x6619E3A5);
            f.addView(dim, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            ImageView ck = new ImageView(GalleryActivity.this);
            FrameLayout.LayoutParams clp = new FrameLayout.LayoutParams(dp(22), dp(22), Gravity.TOP | Gravity.START);
            clp.setMargins(dp(7), dp(7), 0, 0);
            f.addView(ck, clp);
            f.setTag(new View[]{iv, mid, ext, st, lk, dim, ck});
            return new RecyclerView.ViewHolder(f) { };
        }

        @Override public void onBindViewHolder(RecyclerView.ViewHolder h, int pos) {
            Object o = rows.get(pos);
            if (o == USAGE) { bindUsage((LinearLayout) h.itemView); return; }
            if (o instanceof String) { ((TextView) h.itemView).setText((String) o); return; }
            final Rec r = (Rec) o;
            String ak = tab + "|" + folderId + "|" + sort;
            if (!ak.equals(animKey)) { animKey = ak; animSeen.clear(); }
            if (animSeen.add(r.id) && !selecting) Anim.stagger(h.itemView, pos); else Anim.resetView(h.itemView);
            View[] vs = (View[]) h.itemView.getTag();
            ImageView iv = (ImageView) vs[0], mid = (ImageView) vs[1], st = (ImageView) vs[3], lk = (ImageView) vs[4], ck = (ImageView) vs[6];
            TextView ext = (TextView) vs[2];
            View dim = vs[5];
            boolean on = sel.contains(r.id);
            iv.setTag(r.id);
            Bitmap bm = thumbs.get(r.id);
            iv.setImageBitmap(bm);
            mid.setImageDrawable(null); ext.setText("");
            if (r.isFile()) {
                mid.setImageDrawable(Icons.get(GalleryActivity.this, "file", 0xFF7AA2FF, 30));
                ext.setText(r.ext.toUpperCase(Locale.ROOT));
            } else if (r.isVideo()) {
                mid.setImageDrawable(Icons.get(GalleryActivity.this, "play", 0xCCFFFFFF, 30));
                if (bm == null) loadVideoThumbIfCached(r, iv);
            } else if (bm == null) loadThumb(r, iv);
            st.setImageDrawable(r.starred ? Icons.get(GalleryActivity.this, "star", STAR, 16) : null);
            lk.setImageDrawable(r.isLocked() ? Icons.get(GalleryActivity.this, "lock", 0xFFFFFFFF, 14) : null);
            dim.setVisibility(on ? View.VISIBLE : View.GONE);
            if (selecting) { ck.setImageDrawable(Icons.get(GalleryActivity.this, on ? "check_circle" : "circle_outline", on ? ACC : 0xCCFFFFFF, 20)); if (on) Anim.bounce(ck); }
            else ck.setImageDrawable(null);
            final int p = h.getAdapterPosition();
            h.itemView.setOnClickListener(v -> { if (selecting) toggleSel(r); else openViewer(shown.indexOf(r)); });
            h.itemView.setOnLongClickListener(v -> { toggleSel(r); return true; });
        }
    }

    private LinearLayout buildUsageCard() {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable ug = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{0xFF173A4A, 0xFF10303A, 0xFF0F2A2E});
        ug.setCornerRadius(dp(22)); ug.setStroke(dp(1), 0x3319E3A5);
        c.setBackground(ug);
        c.setPadding(dp(18), dp(16), dp(18), dp(16));
        RecyclerView.LayoutParams lp = new RecyclerView.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.setMargins(dp(10), dp(6), dp(10), dp(6));
        c.setLayoutParams(lp);
        LinearLayout top = new LinearLayout(this);
        top.setOrientation(LinearLayout.HORIZONTAL);
        top.setGravity(Gravity.CENTER_VERTICAL);
        ImageView ci = new ImageView(this);
        ci.setImageDrawable(Icons.get(this, "cloud", ACC, 20));
        top.addView(ci, new LinearLayout.LayoutParams(dp(20), dp(20)));
        TextView t = text("Cloud storage", 13, MUTED, false);
        t.setPadding(dp(8), 0, 0, 0);
        top.addView(t, weight());
        TextView amount = text("", 13, FG, true);
        top.addView(amount);
        c.addView(top);
        FrameLayout track = new FrameLayout(this);
        track.setBackground(shape(SURF2, 4));
        View fill = new View(this);
        fill.setBackground(shape(ACC, 4));
        track.addView(fill, new FrameLayout.LayoutParams(0, dp(8)));
        LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(8));
        tlp.topMargin = dp(10);
        c.addView(track, tlp);
        TextView stats = text("", 12, MUTED, false);
        stats.setPadding(0, dp(10), 0, 0);
        c.addView(stats);
        c.setOnClickListener(v -> new StorageSheet(this).show());
        c.setTag(new Object[]{amount, track, fill, stats});
        return c;
    }

    private void bindUsage(LinearLayout c) {
        Object[] t = (Object[]) c.getTag();
        TextView amount = (TextView) t[0], stats = (TextView) t[3];
        final FrameLayout track = (FrameLayout) t[1];
        final View fill = (View) t[2];
        double used = 0, limit = 0;
        for (Acct a : accts) { if (!a.enabled || a.hidden) continue; used += a.used; limit += a.limit; }
        if (limit <= 0) { double mb = 0; for (Rec r : all) mb += r.sizeMb; used = mb; limit = 1024; }
        amount.setText(fmtMb(used) + " / " + fmtMb(limit));
        final float frac = (float) Math.min(1.0, used / Math.max(1, limit));
        track.post(() -> {
            FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) fill.getLayoutParams();
            lp.width = Math.max(dp(8), (int) (track.getWidth() * frac));
            fill.setLayoutParams(lp);
        });
        int im = 0, vd = 0, fl = 0, sr = 0, tr = 0;
        for (Rec r : all) {
            if (r.trash) { tr++; continue; }
            if (r.isLocked()) continue;
            if (r.isImage()) im++; else if (r.isVideo()) vd++; else fl++;
            if (r.starred) sr++;
        }
        stats.setText(im + " photos   " + vd + " videos   " + fl + " files   " + sr + " starred   " + tr + " in trash");
    }

    private static String fmtMb(double mb) {
        return mb >= 1024 ? String.format(Locale.US, "%.2f GB", mb / 1024.0) : String.format(Locale.US, "%.0f MB", mb);
    }

    /* ═════════════ data ═════════════ */
    private static final class Raw { String acc, fol, lib, set; }
    private boolean offline = false;

    private String safeGet(String url) { try { return Backend.httpGet(url); } catch (Exception e) { return null; } }

    private File cacheFile() { return new File(getFilesDir(), "lib_cache.json"); }

    private void cacheWrite(Raw r) {
        try {
            JSONObject o = new JSONObject();
            o.put("lib", r.lib == null ? "" : r.lib); o.put("acc", r.acc == null ? "" : r.acc);
            o.put("fol", r.fol == null ? "" : r.fol); o.put("set", r.set == null ? "" : r.set);
            try (OutputStream os = new FileOutputStream(cacheFile())) { os.write(o.toString().getBytes("UTF-8")); }
        } catch (Exception ignored) { }
    }

    private Raw cacheRead() {
        try {
            File f = cacheFile();
            if (!f.exists()) return null;
            byte[] buf = new byte[(int) f.length()];
            try (InputStream in = new FileInputStream(f)) { int off = 0, n; while (off < buf.length && (n = in.read(buf, off, buf.length - off)) > 0) off += n; }
            JSONObject o = new JSONObject(new String(buf, "UTF-8"));
            Raw r = new Raw();
            r.lib = o.optString("lib", ""); r.acc = o.optString("acc", ""); r.fol = o.optString("fol", ""); r.set = o.optString("set", "");
            return r.lib.isEmpty() ? null : r;
        } catch (Exception e) { return null; }
    }

    private static boolean has(String s) { return s != null && !s.trim().isEmpty() && !s.trim().equals("null"); }

    private void ensureKey() throws Exception {
        if (key != null) return;
        JSONObject auth = BackupStore.getAuth(this);
        key = Backend.fetchKey(auth.getString("workerUrl"), Backend.refreshIdToken(this, auth));
    }

    private void load() {
        net.execute(() -> {
            Raw raw = new Raw();
            boolean off = false;
            try {
                JSONObject auth = BackupStore.getAuth(this);
                if (auth == null) { say("Sign in first"); return; }
                String idToken = Backend.refreshIdToken(this, auth);
                String dbUrl = auth.getString("dbUrl");
                try { key = Backend.fetchKey(auth.getString("workerUrl"), idToken); }
                catch (Backend.HttpError e) { throw e; }
                catch (Exception ignored) { /* offline: cached files still open */ }
                raw.lib = Backend.httpGet(dbUrl + "/my_gallery.json?auth=" + idToken);
                raw.acc = safeGet(dbUrl + "/cloudinary_accounts.json?auth=" + idToken);
                raw.fol = safeGet(dbUrl + "/folders.json?auth=" + idToken);
                raw.set = safeGet(dbUrl + "/settings.json?auth=" + idToken);
                cacheWrite(raw);
            } catch (Backend.HttpError e) {
                say("Load failed: " + e.getMessage());
                return;
            } catch (Exception e) {
                raw = cacheRead();
                if (raw == null) { say("Load failed (check internet): " + e.getMessage()); return; }
                off = true;
            }
            try {
                if (has(raw.set)) Security.syncFrom(this, new JSONObject(raw.set));
                final List<Acct> al = new ArrayList<>();
                final Set<String> hidden = new HashSet<>();
                final Set<String> lockedAcct = new HashSet<>();
                if (has(raw.acc)) {
                    JSONObject ao = new JSONObject(raw.acc);
                    for (Iterator<String> it = ao.keys(); it.hasNext(); ) {
                        String k = it.next();
                        JSONObject a = ao.optJSONObject(k);
                        if (a == null) continue;
                        Acct x = new Acct();
                        x.id = k; x.label = a.optString("label", k); x.cloud = a.optString("cloud_name", "");
                        x.used = a.optDouble("used_mb", 0); x.limit = a.optDouble("limit_mb", 0);
                        x.enabled = a.optBoolean("enabled", true); x.hidden = a.optBoolean("hidden", false);
                        x.locked = a.optBoolean("locked", false); x.isDefault = a.optBoolean("default", false);
                        x.isShot = a.optBoolean("isScreenshotTarget", false);
                        if (x.hidden) hidden.add(k);
                        if (x.locked) lockedAcct.add(k);
                        al.add(x);
                    }
                    Collections.sort(al, (p, q) -> p.id.compareToIgnoreCase(q.id));
                }
                final List<Folder> fl = new ArrayList<>();
                if (has(raw.fol)) {
                    JSONObject fo = new JSONObject(raw.fol);
                    for (Iterator<String> it = fo.keys(); it.hasNext(); ) {
                        String k = it.next();
                        JSONObject f = fo.optJSONObject(k);
                        if (f == null) continue;
                        Folder x = new Folder();
                        x.id = k; x.name = f.optString("name", "Folder");
                        try { x.color = Color.parseColor(f.optString("color", "#19E3A5")); } catch (Exception ignored) { }
                        fl.add(x);
                    }
                    Collections.sort(fl, (p, q) -> p.name.compareToIgnoreCase(q.name));
                }
                final List<Rec> list = new ArrayList<>();
                if (has(raw.lib)) {
                    JSONObject o = new JSONObject(raw.lib);
                    for (Iterator<String> it = o.keys(); it.hasNext(); ) {
                        String id = it.next();
                        JSONObject j = o.optJSONObject(id);
                        if (j == null) continue;
                        if (hidden.contains(j.optString("account", ""))) continue;
                        Rec r = new Rec();
                        r.raw = j;
                        r.id = id; r.name = j.optString("name", id); r.ext = j.optString("ext", "");
                        r.cat = j.optString("cat", "file"); r.url = j.optString("url", ""); r.iv = j.optString("iv", "");
                        r.mime = j.optString("origType", "");
                        if (r.mime.isEmpty()) r.mime = "image".equals(r.cat) ? "image/jpeg" : "video".equals(r.cat) ? "video/mp4" : "application/octet-stream";
                        r.time = j.optLong("time", 0); r.starred = j.optBoolean("starred", false);
                        r.encrypted = j.optBoolean("encrypted", false) && !r.iv.isEmpty();
                        r.ocrText = j.optString("ocrText", ""); r.ocrDone = j.optBoolean("ocrDone", false);
                        r.locked = j.optBoolean("locked", false); r.trash = j.optBoolean("trash", false);
                        r.duress = j.optBoolean("duress", false);
                        r.folder = j.optString("folder", "");
                        r.publicId = j.optString("publicId", ""); r.account = j.optString("account", "");
                        r.acctLocked = lockedAcct.contains(r.account);
                        r.resType = j.optString("resourceType", "");
                        double sz = 0;
                        try { sz = Double.parseDouble(j.optString("size", "0").replaceAll("[^0-9.]", "")); } catch (Exception ignored) { }
                        r.bytes = j.optLong("bytes", 0);
                        if (sz <= 0) sz = r.bytes / 1048576.0;
                        if (r.bytes <= 0) r.bytes = (long) (sz * 1048576);
                        r.sizeMb = sz;
                        if (!r.url.isEmpty()) list.add(r);
                    }
                }
                final boolean offFinal = off;
                ui.post(() -> {
                    offline = offFinal;
                    all.clear(); all.addAll(list);
                    accts.clear(); accts.addAll(al);
                    folders.clear(); folders.addAll(fl);
                    if (folderId != null) { boolean ok = false; for (Folder f : folders) if (f.id.equals(folderId)) ok = true; if (!ok) folderId = null; }
                    if (offline) { statusView.setVisibility(View.VISIBLE); statusView.setText("Offline - showing cached data"); }
                    else statusView.setVisibility(View.GONE);
                    refreshChips();
                    rebuild();
                    if (openId != null) {
                        final String oid = openId; openId = null;
                        for (final Rec r : all) if (r.id.equals(oid)) {
                            if (r.isLocked()) AppLock.authenticate(this, () -> { tab = 5; refreshChips(); rebuild(); openById(oid); });
                            else if (r.trash) { tab = 6; refreshChips(); rebuild(); openById(oid); }
                            else { tab = 0; refreshChips(); rebuild(); openById(oid); }
                            break;
                        }
                    }
                });
            } catch (Exception e) {
                say("Load failed: " + e.getMessage());
            }
        });
    }

    /** Fire-and-forget Firebase call from other screens (storage sheet etc.). */
    void fbAsync(final String method, final String path, final String body, final Runnable ok) {
        net.execute(() -> {
            try {
                JSONObject auth = BackupStore.getAuth(this);
                Backend.fbRequest(auth.getString("dbUrl"), Backend.refreshIdToken(this, auth), method, path, body);
                if (ok != null) ui.post(ok);
            } catch (Exception e) { ui.post(() -> toast("Failed: " + e.getMessage())); }
        });
    }

    void reload() { load(); }

    /** POST to a Worker route (sync usage, OCR backlog...). */
    void workerPost(final String path, final Runnable done, final String okMsg) {
        net.execute(() -> {
            try {
                JSONObject auth = BackupStore.getAuth(this);
                String r = Backend.workerPost(auth.getString("workerUrl"), path, Backend.refreshIdToken(this, auth));
                String extra = "";
                try { JSONObject o = new JSONObject(r); if (o.has("processed")) extra = ": processed " + o.optInt("processed") + ", " + o.optInt("remaining") + " left"; } catch (Exception ignored) { }
                final String m = okMsg + extra;
                ui.post(() -> { toast(m); if (done != null) done.run(); });
            } catch (Exception e) { ui.post(() -> toast("Failed: " + e.getMessage())); }
        });
    }

    List<Acct> accountList() { return accts; }
    List<Rec> allRecs() { return all; }
    int decoyCount() { int n = 0; for (Rec r : all) if (r.duress) n++; return n; }

    void clearDecoys() {
        final List<Rec> l = new ArrayList<>();
        for (Rec r : all) if (r.duress) l.add(r);
        if (!l.isEmpty()) mutate(l, "duress", false, null);
    }

    private void say(final String m) { ui.post(() -> { statusView.setVisibility(View.VISIBLE); statusView.setText(m); }); }

    private boolean dur() { return Security.duress; }

    private boolean pass(Rec r) {
        if (dur() && (!r.duress || r.trash || r.isLocked())) return false;
        if (tab == 6) { if (!r.trash) return false; }
        else if (r.trash) return false;
        else if (tab == 5) { if (!r.isLocked()) return false; }
        else if (r.isLocked()) return false;
        if (tab == 1 && !r.isImage()) return false;
        if (tab == 2 && !r.isVideo()) return false;
        if (tab == 3 && !r.isFile()) return false;
        if (tab == 4 && !r.starred) return false;
        if (folderId != null && !folderId.equals(r.folder)) return false;
        if (!query.isEmpty() && !(r.name.toLowerCase(Locale.ROOT).contains(query) || r.ocrText.toLowerCase(Locale.ROOT).contains(query))) return false;
        return true;
    }

    private void rebuild() {
        shown.clear();
        for (Rec r : all) if (pass(r)) shown.add(r);
        Comparator<Rec> cmp;
        switch (sort) {
            case 1: cmp = (a, b) -> Long.compare(a.time, b.time); break;
            case 2: cmp = (a, b) -> a.name.compareToIgnoreCase(b.name); break;
            case 3: cmp = (a, b) -> b.name.compareToIgnoreCase(a.name); break;
            case 4: cmp = (a, b) -> Long.compare(b.bytes, a.bytes); break;
            case 5: cmp = (a, b) -> Long.compare(a.bytes, b.bytes); break;
            default: cmp = (a, b) -> Long.compare(b.time, a.time);
        }
        Collections.sort(shown, cmp);
        rows.clear();
        if (tab == 0 && query.isEmpty() && folderId == null && !dur()) rows.add(USAGE);
        boolean grouped = sort <= 1;
        String last = null;
        for (Rec r : shown) {
            if (grouped) {
                String h = dayLabel(r.time);
                if (!h.equals(last)) { rows.add(h); last = h; }
            }
            rows.add(r);
        }
        sel.retainAll(idsOf(shown));
        if (sel.isEmpty()) selecting = false;
        if (subTitle != null) subTitle.setText(shown.size() + (shown.size() == 1 ? " item" : " items") + "  |  end-to-end encrypted");
        updateBars();
        emptyView.setText(shown.isEmpty() && statusView.getVisibility() != View.VISIBLE ? emptyText() : "");
        adapter.notifyDataSetChanged();
    }

    private String emptyText() {
        if (!query.isEmpty()) return "No results for \"" + query + "\"";
        if (tab == 6) return "Trash is empty";
        if (tab == 5) return "No locked files";
        if (tab == 4) return "No starred files yet";
        return "Nothing here yet.\nTap the upload button to add files.";
    }

    private String dayLabel(long t) {
        if (t <= 0) return "Unknown date";
        Calendar c = Calendar.getInstance(), x = Calendar.getInstance();
        x.setTimeInMillis(t);
        if (c.get(Calendar.YEAR) == x.get(Calendar.YEAR) && c.get(Calendar.DAY_OF_YEAR) == x.get(Calendar.DAY_OF_YEAR)) return "Today";
        c.add(Calendar.DAY_OF_YEAR, -1);
        if (c.get(Calendar.YEAR) == x.get(Calendar.YEAR) && c.get(Calendar.DAY_OF_YEAR) == x.get(Calendar.DAY_OF_YEAR)) return "Yesterday";
        return new SimpleDateFormat("d MMMM yyyy", Locale.ENGLISH).format(new Date(t));
    }

    private static Set<String> idsOf(List<Rec> l) { Set<String> s = new HashSet<>(); for (Rec r : l) s.add(r.id); return s; }

    /* ═════════════ search / sort / menus ═════════════ */
    private void openSearch() {
        searchBar.setVisibility(View.VISIBLE);
        searchInput.requestFocus();
        InputMethodManager im = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
        if (im != null) im.showSoftInput(searchInput, 0);
    }

    private void closeSearch() {
        searchInput.setText("");
        searchInput.clearFocus();
        query = "";
        InputMethodManager im = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
        if (im != null) im.hideSoftInputFromWindow(searchInput.getWindowToken(), 0);
        rebuild();
    }

    private void pickSort() {
        new AlertDialog.Builder(this).setTitle("Sort by")
                .setSingleChoiceItems(SORTS, sort, (d, w) -> { sort = w; d.dismiss(); rebuild(); }).show();
    }

    private void moreMenu() {
        final List<String> items = new ArrayList<>();
        final List<Runnable> acts = new ArrayList<>();
        if (!dur()) { items.add("Select items"); acts.add(() -> { if (!shown.isEmpty()) toggleSel(shown.get(0)); }); }
        items.add("Refresh"); acts.add(() -> { statusView.setVisibility(View.VISIBLE); statusView.setText("Loading…"); load(); });
        if (tab == 6) {
            items.add("Restore all"); acts.add(() -> { List<Rec> l = new ArrayList<>(shown); if (!l.isEmpty()) confirm("Restore " + l.size() + " files?", () -> mutate(l, "trash", false, null)); });
            items.add("Empty trash"); acts.add(() -> { final List<Rec> l = new ArrayList<>(shown); if (!l.isEmpty()) confirm("Permanently delete " + l.size() + " files? This also removes them from Cloudinary and cannot be undone.", () -> purge(l)); });
        }
        if (!dur()) {
            items.add("Read text in remaining photos (OCR)"); acts.add(this::ocrAll);
            items.add("Settings"); acts.add(() -> panel.show());
        }
        new AlertDialog.Builder(this).setItems(items.toArray(new String[0]), (d, w) -> acts.get(w).run()).show();
    }

    private void uploadMenu() {
        new AlertDialog.Builder(this).setTitle("Upload")
                .setItems(new String[]{"Choose files", "Choose a folder"}, (d, w) -> {
                    if (w == 0) {
                        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                        i.addCategory(Intent.CATEGORY_OPENABLE); i.setType("*/*");
                        i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                        startActivityForResult(i, REQ_FILES);
                    } else startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE), REQ_TREE);
                }).show();
    }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == SettingsPanel.REQ_DELETE) { panel.refreshStatus(); return; }
        if (res != RESULT_OK || data == null) return;
        if (req == REQ_FILES) {
            final List<Uri> l = new ArrayList<>();
            if (data.getClipData() != null) { ClipData cd = data.getClipData(); for (int i = 0; i < cd.getItemCount(); i++) l.add(cd.getItemAt(i).getUri()); }
            else if (data.getData() != null) l.add(data.getData());
            enqueue(l);
        } else if (req == REQ_TREE && data.getData() != null) {
            final Uri tree = data.getData();
            toast("Scanning folder…");
            net.execute(() -> {
                final List<Uri> l = new ArrayList<>();
                try { walk(tree, DocumentsContract.getTreeDocumentId(tree), l, 0); } catch (Exception ignored) { }
                ui.post(() -> {
                    if (l.isEmpty()) { toast("No files found in that folder"); return; }
                    confirm(l.size() + " files found. Upload all?", () -> enqueue(l));
                });
            });
        }
    }

    private void walk(Uri tree, String docId, List<Uri> out, int depth) {
        Uri ch = DocumentsContract.buildChildDocumentsUriUsingTree(tree, docId);
        try (Cursor c = getContentResolver().query(ch, new String[]{DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                DocumentsContract.Document.COLUMN_MIME_TYPE}, null, null, null)) {
            if (c == null) return;
            while (c.moveToNext() && out.size() < 3000) {
                String id = c.getString(0), m = c.getString(1);
                if (DocumentsContract.Document.MIME_TYPE_DIR.equals(m)) { if (depth < 4) walk(tree, id, out, depth + 1); }
                else out.add(DocumentsContract.buildDocumentUriUsingTree(tree, id));
            }
        }
    }

    /** Copies picked files into the upload queue; the background worker encrypts and uploads them. */
    private void enqueue(final List<Uri> uris) {
        if (uris.isEmpty()) return;
        toast("Adding " + uris.size() + " files to the upload queue…");
        net.execute(() -> {
            int added = 0;
            BackupStore.Db db = new BackupStore.Db(getApplicationContext());
            File dir = new File(getCacheDir(), "share");
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
            for (Uri u : uris) {
                try {
                    String mime = getContentResolver().getType(u);
                    if (mime == null) mime = "application/octet-stream";
                    String name = "file_" + System.currentTimeMillis();
                    try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                        if (c != null && c.moveToFirst() && c.getString(0) != null) name = c.getString(0);
                    }
                    File out = new File(dir, System.nanoTime() + "_" + name.replaceAll("[^A-Za-z0-9._-]", "_"));
                    try (InputStream in = getContentResolver().openInputStream(u); FileOutputStream o = new FileOutputStream(out)) {
                        byte[] buf = new byte[65536]; int n;
                        while (in != null && (n = in.read(buf)) > 0) o.write(buf, 0, n);
                    }
                    db.addQueue(out.getAbsolutePath(), name, mime);
                    added++;
                } catch (Exception ignored) { }
            }
            final int n = added;
            if (n > 0) BackupScheduler.runNow(getApplicationContext(), true);
            ui.post(() -> toast(n > 0 ? n + " files queued. Uploading in background; pull Refresh later." : "Could not read those files"));
        });
    }

    /* ═════════════ folders ═════════════ */
    private static final int[] PALETTE = {0xFF19E3A5, 0xFF00B8FF, 0xFF8B5CF6, 0xFFFF5D6C, 0xFFFFC857, 0xFF34D399, 0xFFFF8A4C, 0xFFFF4D9D};

    private void createFolder() {
        final EditText e = new EditText(this);
        e.setSingleLine(true); e.setHint("Folder name");
        new AlertDialog.Builder(this).setTitle("New folder").setView(e)
                .setPositiveButton("Create", (d, w) -> {
                    final String name = e.getText().toString().trim();
                    if (name.isEmpty()) return;
                    final int col = PALETTE[folders.size() % PALETTE.length];
                    net.execute(() -> {
                        try {
                            JSONObject auth = BackupStore.getAuth(this);
                            String tok = Backend.refreshIdToken(this, auth);
                            JSONObject b = new JSONObject();
                            b.put("name", name); b.put("color", String.format("#%06X", col & 0xFFFFFF)); b.put("time", System.currentTimeMillis());
                            String r = Backend.fbRequest(auth.getString("dbUrl"), tok, "POST", "folders", b.toString());
                            Folder f = new Folder();
                            f.id = new JSONObject(r).getString("name"); f.name = name; f.color = col;
                            ui.post(() -> { folders.add(f); refreshChips(); toast("Folder created"); });
                        } catch (Exception ex) { ui.post(() -> toast("Failed: " + ex.getMessage())); }
                    });
                }).setNegativeButton("Cancel", null).show();
    }

    private void folderOptions(final Folder f) {
        new AlertDialog.Builder(this).setTitle(f.name).setItems(new String[]{"Rename", "Delete folder"}, (d, w) -> {
            if (w == 0) {
                final EditText e = new EditText(this);
                e.setSingleLine(true); e.setText(f.name);
                new AlertDialog.Builder(this).setTitle("Rename folder").setView(e).setPositiveButton("Save", (d2, w2) -> {
                    final String nn = e.getText().toString().trim();
                    if (nn.isEmpty()) return;
                    net.execute(() -> {
                        try {
                            JSONObject auth = BackupStore.getAuth(this);
                            Backend.fbRequest(auth.getString("dbUrl"), Backend.refreshIdToken(this, auth), "PUT", "folders/" + f.id + "/name", JSONObject.quote(nn));
                            ui.post(() -> { f.name = nn; refreshChips(); });
                        } catch (Exception ex) { ui.post(() -> toast("Failed: " + ex.getMessage())); }
                    });
                }).setNegativeButton("Cancel", null).show();
            } else confirm("Delete folder \"" + f.name + "\"? Files inside are kept (they become unfiled).", () -> net.execute(() -> {
                try {
                    JSONObject auth = BackupStore.getAuth(this);
                    String tok = Backend.refreshIdToken(this, auth), db = auth.getString("dbUrl");
                    for (Rec r : all) if (f.id.equals(r.folder)) { Backend.fbRequest(db, tok, "PUT", "my_gallery/" + r.id + "/folder", "\"\""); r.folder = ""; }
                    Backend.fbRequest(db, tok, "DELETE", "folders/" + f.id, null);
                    ui.post(() -> { folders.remove(f); if (f.id.equals(folderId)) folderId = null; refreshChips(); rebuild(); });
                } catch (Exception ex) { ui.post(() -> toast("Failed: " + ex.getMessage())); }
            }));
        }).show();
    }

    private void moveToFolder(final List<Rec> l) {
        if (l.isEmpty()) return;
        final List<String> names = new ArrayList<>(); final List<String> ids = new ArrayList<>();
        names.add("No folder"); ids.add("");
        for (Folder f : folders) { names.add(f.name); ids.add(f.id); }
        new AlertDialog.Builder(this).setTitle("Move to folder").setItems(names.toArray(new String[0]), (d, w) -> {
            final String fid = ids.get(w);
            net.execute(() -> {
                int ok = 0;
                try {
                    JSONObject auth = BackupStore.getAuth(this);
                    String tok = Backend.refreshIdToken(this, auth), db = auth.getString("dbUrl");
                    for (Rec r : l) { try { Backend.fbRequest(db, tok, "PUT", "my_gallery/" + r.id + "/folder", JSONObject.quote(fid)); r.folder = fid; ok++; } catch (Exception ignored) { } }
                } catch (Exception ignored) { }
                final int n = ok;
                ui.post(() -> { toast(n + " moved"); clearSel(); rebuild(); });
            });
        }).show();
    }

    /* ═════════════ move / copy between cloud accounts ═════════════ */
    private double getUsed(String db, String tok, String acct) {
        try { return Double.parseDouble(Backend.fbRequest(db, tok, "GET", "cloudinary_accounts/" + acct + "/used_mb", null).trim()); }
        catch (Exception e) { return 0; }
    }

    private void adjustUsage(String db, String tok, String acct, double delta) {
        if (acct == null || acct.isEmpty() || delta == 0) return;
        try { Backend.fbRequest(db, tok, "PUT", "cloudinary_accounts/" + acct + "/used_mb", String.valueOf(Math.max(0, getUsed(db, tok, acct) + delta))); }
        catch (Exception ignored) { }
    }

    private void transferDialog(final List<Rec> l) {
        if (l.isEmpty()) return;
        final List<Acct> targets = new ArrayList<>();
        for (Acct a : accts) if (a.enabled) targets.add(a);
        if (targets.isEmpty()) { toast("No other enabled account"); return; }
        final String[] names = new String[targets.size()];
        for (int i = 0; i < names.length; i++) names[i] = targets.get(i).label.isEmpty() ? targets.get(i).id : targets.get(i).label;
        new AlertDialog.Builder(this).setTitle("Account to use").setItems(names, (d, w) -> {
            final Acct t = targets.get(w);
            new AlertDialog.Builder(this).setTitle("Move or copy?")
                    .setMessage("Move relabels the files as belonging to this account (instant, no re-upload). Copy adds a second listing that points to the same stored file (no extra storage).")
                    .setPositiveButton("Move", (d2, w2) -> doTransfer(l, t, true))
                    .setNeutralButton("Copy", (d2, w2) -> doTransfer(l, t, false))
                    .setNegativeButton("Cancel", null).show();
        }).show();
    }

    private void doTransfer(final List<Rec> l, final Acct t, final boolean move) {
        net.execute(() -> {
            int ok = 0;
            try {
                JSONObject auth = BackupStore.getAuth(this);
                String tok = Backend.refreshIdToken(this, auth), db = auth.getString("dbUrl");
                for (Rec r : l) {
                    try {
                        if (t.id.equals(r.account) && move) continue;
                        if (move) {
                            Backend.fbRequest(db, tok, "PUT", "my_gallery/" + r.id + "/account", JSONObject.quote(t.id));
                            adjustUsage(db, tok, r.account, -r.sizeMb);
                        } else {
                            JSONObject c = new JSONObject(r.raw.toString());
                            c.put("account", t.id); c.put("time", System.currentTimeMillis());
                            Backend.fbRequest(db, tok, "POST", "my_gallery", c.toString());
                        }
                        adjustUsage(db, tok, t.id, r.sizeMb);
                        ok++;
                    } catch (Exception ignored) { }
                }
            } catch (Exception ignored) { }
            final int n = ok;
            ui.post(() -> { toast(n + " " + (move ? "moved" : "copied")); clearSel(); load(); });
        });
    }

    /* ═════════════ selection ═════════════ */
    private void toggleSel(Rec r) {
        if (dur()) return;
        if (!sel.remove(r.id)) sel.add(r.id);
        selecting = !sel.isEmpty();
        updateBars();
        adapter.notifyDataSetChanged();
    }

    private void clearSel() { sel.clear(); selecting = false; updateBars(); adapter.notifyDataSetChanged(); }

    private List<Rec> selected() {
        List<Rec> l = new ArrayList<>();
        for (Rec r : all) if (sel.contains(r.id)) l.add(r);
        return l;
    }

    private void updateBars() {
        appBar.setVisibility(selecting ? View.GONE : View.VISIBLE);
        selBar.setVisibility(selecting ? View.VISIBLE : View.GONE);
        int vis = selecting || dur() || viewer.getVisibility() == View.VISIBLE ? View.GONE : View.VISIBLE;
        fabUpload.setVisibility(vis); fabGear.setVisibility(vis);
        if (!selecting) return;
        selCount.setText(sel.size() + " selected");
        selActions.removeAllViews();
        selActions.addView(icon("select_all", FG, 22, v -> { for (Rec r : shown) sel.add(r.id); updateBars(); adapter.notifyDataSetChanged(); }));
        if (tab == 6) {
            selActions.addView(icon("restore", FG, 22, v -> { List<Rec> l = selected(); if (!l.isEmpty()) mutate(l, "trash", false, this::clearSel); }));
            selActions.addView(icon("delete_forever", DANGER, 22, v -> { final List<Rec> l = selected(); if (!l.isEmpty()) confirm("Permanently delete " + l.size() + " files? This also removes them from Cloudinary and cannot be undone.", () -> purge(l)); }));
        } else {
            selActions.addView(icon("star_border", FG, 22, v -> {
                List<Rec> l = selected(); if (l.isEmpty()) return;
                boolean to = false; for (Rec r : l) if (!r.starred) { to = true; break; }
                mutate(l, "starred", to, this::clearSel);
            }));
            selActions.addView(icon(tab == 5 ? "lock_open" : "lock", FG, 22, v -> { List<Rec> l = selected(); if (!l.isEmpty()) mutate(l, "locked", tab != 5, this::clearSel); }));
            selActions.addView(icon("folder_move", FG, 22, v -> moveToFolder(selected())));
            selActions.addView(icon("swap", FG, 22, v -> transferDialog(selected())));
            selActions.addView(icon("shield", FG, 22, v -> {
                List<Rec> l = selected(); if (l.isEmpty()) return;
                boolean to = false; for (Rec r : l) if (!r.duress) { to = true; break; }
                mutate(l, "duress", to, this::clearSel);
                toast(to ? "Added to decoy set" : "Removed from decoy set");
            }));
            selActions.addView(icon("download", FG, 22, v -> doSaveMany()));
            selActions.addView(icon("delete", DANGER, 22, v -> { final List<Rec> l = selected(); if (!l.isEmpty()) confirm("Move " + l.size() + " files to trash?", () -> mutate(l, "trash", true, this::clearSel)); }));
        }
    }

    private void doSaveMany() {
        final List<Rec> l = selected(); if (l.isEmpty()) return;
        toast("Saving " + l.size() + " files…");
        net.execute(() -> {
            int ok = 0;
            for (Rec r : l) { try { saveToDownloads(r); ok++; } catch (Exception ignored) { } }
            final int n = ok;
            ui.post(() -> { toast(n + "/" + l.size() + " saved to Downloads/CSM Drive"); clearSel(); });
        });
    }

    /* ═════════════ writes ═════════════ */
    private void mutate(final List<Rec> l, final String field, final boolean val, final Runnable after) {
        net.execute(() -> {
            int ok = 0; String err = null;
            try {
                JSONObject auth = BackupStore.getAuth(this);
                String idToken = Backend.refreshIdToken(this, auth);
                String dbUrl = auth.getString("dbUrl");
                for (Rec r : l) {
                    try {
                        Backend.fbSetField(dbUrl, idToken, r.id, field, val ? "true" : "false");
                        if ("starred".equals(field)) r.starred = val;
                        else if ("locked".equals(field)) r.locked = val;
                        else if ("trash".equals(field)) r.trash = val;
                        else if ("duress".equals(field)) r.duress = val;
                        ok++;
                    } catch (Exception e) { err = e.getMessage(); }
                }
            } catch (Exception e) { err = e.getMessage(); }
            final int n = ok; final String er = err;
            ui.post(() -> {
                if (er != null) toast("Some failed (" + n + "/" + l.size() + "): " + er);
                afterChange();
                if (after != null) after.run();
            });
        });
    }

    private void afterChange() {
        int keep = viewer.getVisibility() == View.VISIBLE ? pager.getCurrentItem() : 0;
        rebuild();
        if (viewer.getVisibility() == View.VISIBLE) {
            if (shown.isEmpty()) closeViewer();
            else { pagerAdapter.notifyDataSetChanged(); pager.setCurrentItem(Math.min(keep, shown.size() - 1), false); updateViewerBars(); }
        }
    }

    /** Permanent delete: Cloudinary (via Worker) + Firebase record + local caches. */
    private void purge(final List<Rec> l) {
        toast("Deleting…");
        net.execute(() -> {
            int ok = 0; String err = null;
            try {
                JSONObject auth = BackupStore.getAuth(this);
                String idToken = Backend.refreshIdToken(this, auth);
                String dbUrl = auth.getString("dbUrl"), wurl = auth.getString("workerUrl");
                for (Rec r : l) {
                    try {
                        String rt = r.resType.isEmpty() ? (r.isVideo() ? "video" : "image") : r.resType;
                        if (!r.publicId.isEmpty()) Backend.cloudinaryDelete(wurl, idToken, r.publicId, r.account, rt, r.sizeMb);
                        Backend.fbDelete(dbUrl, idToken, r.id);
                        //noinspection ResultOfMethodCallIgnored
                        new File(thumbDir, r.id + ".jpg").delete();
                        all.remove(r);
                        ok++;
                    } catch (Exception e) { err = e.getMessage(); }
                }
            } catch (Exception e) { err = e.getMessage(); }
            final int n = ok; final String er = err;
            ui.post(() -> { toast(n + "/" + l.size() + " deleted" + (er != null ? " (" + er + ")" : "")); clearSel(); afterChange(); });
        });
    }

    /* ═════════════ viewer (swipe left/right, pinch zoom) ═════════════ */
    private boolean viewerOpen = false;

    private GradientDrawable fade(boolean top) {
        return new GradientDrawable(top ? GradientDrawable.Orientation.TOP_BOTTOM : GradientDrawable.Orientation.BOTTOM_TOP,
                new int[]{0xCC000000, 0x00000000});
    }

    private void buildViewer() {
        viewer = new FrameLayout(this);
        viewer.setBackgroundColor(Color.BLACK);
        viewer.setVisibility(View.GONE);

        pager = new ViewPager(this);
        pager.setPageMargin(dp(14));
        pager.setOffscreenPageLimit(1);
        pager.setPageTransformer(true, (page, pos) -> {
            float a = Math.min(1f, Math.abs(pos));
            page.setAlpha(1f - 0.45f * a);
            float sc = 1f - 0.08f * a;
            page.setScaleX(sc); page.setScaleY(sc);
        });
        pagerAdapter = new PagerAdapter() {
            @Override public int getCount() { return viewerOpen ? shown.size() : 0; }
            @Override public boolean isViewFromObject(View v, Object o) { return v == o; }
            @Override public int getItemPosition(Object o) { return POSITION_NONE; }
            @Override public Object instantiateItem(ViewGroup c, int pos) { View v = makePage(pos); c.addView(v); return v; }
            @Override public void destroyItem(ViewGroup c, int pos, Object o) {
                View v = (View) o;
                Object t = v.getTag();
                if (t instanceof String) { VideoView vv = videos.remove(t); if (vv != null) { try { vv.stopPlayback(); } catch (Exception ignored) { } } }
                c.removeView(v);
            }
        };
        pager.setAdapter(pagerAdapter);
        pager.addOnPageChangeListener(new ViewPager.SimpleOnPageChangeListener() {
            @Override public void onPageSelected(int p) { updateViewerBars(); playOnly(); }
        });
        viewer.addView(pager, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        vTop = new LinearLayout(this);
        vTop.setOrientation(LinearLayout.HORIZONTAL);
        vTop.setGravity(Gravity.CENTER_VERTICAL);
        vTop.setBackground(fade(true));
        vTop.setPadding(dp(4), dp(8), dp(12), dp(24));
        vTop.addView(icon("arrow_back", Color.WHITE, 22, v -> closeViewer()));
        LinearLayout tt = new LinearLayout(this);
        tt.setOrientation(LinearLayout.VERTICAL);
        vTitle = text("", 15, Color.WHITE, true); vTitle.setSingleLine(true);
        vSub = text("", 12, 0xCCFFFFFF, false); vSub.setSingleLine(true);
        tt.addView(vTitle); tt.addView(vSub);
        vTop.addView(tt, weight());
        viewer.addView(vTop, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP));

        vBottom = new LinearLayout(this);
        vBottom.setOrientation(LinearLayout.HORIZONTAL);
        vBottom.setGravity(Gravity.CENTER);
        vBottom.setBackground(fade(false));
        vBottom.setPadding(dp(8), dp(28), dp(8), dp(14));
        viewer.addView(vBottom, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM));

        root.addView(viewer, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    private Rec current() {
        int p = pager.getCurrentItem();
        return p >= 0 && p < shown.size() ? shown.get(p) : null;
    }

    private void openViewer(int idx) {
        if (idx < 0 || idx >= shown.size()) return;
        viewerOpen = true;
        barsOn = true;
        pagerAdapter.notifyDataSetChanged();
        pager.setCurrentItem(idx, false);
        Anim.fadeIn(viewer, 220);
        pager.setScaleX(0.92f); pager.setScaleY(0.92f);
        pager.animate().scaleX(1f).scaleY(1f).setDuration(300).start();
        vTop.setVisibility(View.VISIBLE); vBottom.setVisibility(View.VISIBLE);
        updateViewerBars();
        updateBars();
    }

    private void closeViewer() {
        pauseVideos(null);
        viewerOpen = false;
        pagerAdapter.notifyDataSetChanged();
        videos.clear();
        Anim.fadeOut(viewer, 180, null);
        updateBars();
        adapter.notifyDataSetChanged();
    }

    private void openById(String id) {
        for (int i = 0; i < shown.size(); i++) if (shown.get(i).id.equals(id)) { openViewer(i); return; }
    }

    private void toggleBars() {
        barsOn = !barsOn;
        int vis = barsOn ? View.VISIBLE : View.GONE;
        float ty = barsOn ? 0 : -dp(40), by = barsOn ? 0 : dp(40);
        for (View b : new View[]{vTop, vBottom}) {
            if (barsOn) { b.setVisibility(View.VISIBLE); b.animate().alpha(1f).translationY(0).setDuration(200).start(); }
            else { final View bb = b; b.animate().alpha(0f).translationY(b == vTop ? ty : by).setDuration(200).withEndAction(() -> bb.setVisibility(View.GONE)).start(); }
        }
    }

    private void pauseVideos(String exceptId) {
        for (java.util.Map.Entry<String, VideoView> e : videos.entrySet()) {
            if (e.getKey().equals(exceptId)) continue;
            try { if (e.getValue().isPlaying()) e.getValue().pause(); } catch (Exception ignored) { }
        }
    }

    private void playOnly() {
        Rec r = current();
        if (r == null) return;
        pauseVideos(r.id);
        VideoView vv = videos.get(r.id);
        if (vv != null) { try { vv.start(); } catch (Exception ignored) { } }
    }

    private void updateViewerBars() {
        final Rec r = current();
        if (r == null) return;
        vTitle.setText(r.fullName());
        String when = r.time > 0 ? new SimpleDateFormat("d MMM yyyy, h:mm a", Locale.ENGLISH).format(new Date(r.time)) : "";
        vSub.setText((when.isEmpty() ? "" : when + "  |  ") + fmtMb(r.sizeMb < 0.1 && r.bytes > 0 ? r.bytes / 1048576.0 : r.sizeMb).replace(".00", "")
                + "  |  " + (pager.getCurrentItem() + 1) + " of " + shown.size());
        vBottom.removeAllViews();
        if (dur()) return;
        int w = Color.WHITE;
        vBottom.addView(vbtn(icon("share", w, 22, v -> shareCurrent())));
        if (r.trash) {
            vBottom.addView(vbtn(icon("restore", w, 22, v -> mutate(one(), "trash", false, null))));
            vBottom.addView(vbtn(icon("info", w, 22, v -> showInfo(r))));
            vBottom.addView(vbtn(icon("download", w, 22, v -> saveCurrent())));
            vBottom.addView(vbtn(icon("delete_forever", DANGER, 22, v -> confirm("Permanently delete this file? It cannot be undone.", () -> purge(one())))));
        } else {
            vBottom.addView(vbtn(icon(r.starred ? "star" : "star_border", r.starred ? STAR : w, 22, v -> mutate(one(), "starred", !r.starred, null))));
            vBottom.addView(vbtn(icon(r.locked ? "lock_open" : "lock", w, 22, v -> mutate(one(), "locked", !r.locked, null))));
            vBottom.addView(vbtn(icon("info", w, 22, v -> showInfo(r))));
            if (r.isImage()) vBottom.addView(vbtn(icon("text", w, 22, v -> showOcr(r))));
            vBottom.addView(vbtn(icon("download", w, 22, v -> saveCurrent())));
            vBottom.addView(vbtn(icon("delete", w, 22, v -> confirm("Move this file to trash?", () -> mutate(one(), "trash", true, null)))));
        }
    }

    private View vbtn(View v) {
        v.setLayoutParams(new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        return v;
    }

    private List<Rec> one() { List<Rec> l = new ArrayList<>(); Rec r = current(); if (r != null) l.add(r); return l; }

    private View makePage(int pos) {
        final Rec r = shown.get(pos);
        final FrameLayout f = new FrameLayout(this);
        f.setTag(r.id);
        final ZoomImageView z = new ZoomImageView(this);
        z.setVisibility(View.INVISIBLE);
        z.setListener(new ZoomImageView.Listener() {
            @Override public void onNext() { }
            @Override public void onPrev() { }
            @Override public void onTap() { toggleBars(); }
        });
        f.addView(z, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        final VideoView vv = new VideoView(this);
        vv.setVisibility(View.GONE);
        f.addView(vv, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT, Gravity.CENTER));
        final TextView msg = text("Decrypting…", 14, FG, false);
        msg.setGravity(Gravity.CENTER);
        msg.setPadding(dp(24), 0, dp(24), 0);
        f.addView(msg, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
        final LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setVisibility(View.GONE);
        f.addView(box, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER));

        net.execute(() -> {
            try {
                final File file = decrypted(r);
                if (r.isVideo()) {
                    saveVideoThumb(file, r);
                    ui.post(() -> {
                        msg.setVisibility(View.GONE);
                        vv.setVisibility(View.VISIBLE);
                        MediaController mc = new MediaController(this);
                        mc.setAnchorView(vv);
                        vv.setMediaController(mc);
                        videos.put(r.id, vv);
                        vv.setVideoURI(Uri.fromFile(file));
                        vv.setOnPreparedListener(mp -> { Rec c = current(); if (c != null && c.id.equals(r.id)) mp.start(); });
                        vv.setOnErrorListener((mp, w, e) -> { vv.setVisibility(View.GONE); msg.setVisibility(View.VISIBLE); msg.setText("Cannot play this video"); return true; });
                    });
                } else if (r.isImage()) {
                    final Bitmap b = decodeSampled(file, 2048);
                    ui.post(() -> {
                        if (b == null) { msg.setText("Cannot read this image"); return; }
                        msg.setVisibility(View.GONE);
                        z.setVisibility(View.VISIBLE);
                        z.setBitmap(b);
                    });
                } else {
                    ui.post(() -> {
                        msg.setVisibility(View.GONE);
                        box.setVisibility(View.VISIBLE);
                        ImageView fi = new ImageView(this);
                        fi.setImageDrawable(Icons.get(this, "file", 0xFF7AA2FF, 72));
                        box.addView(fi, new LinearLayout.LayoutParams(dp(72), dp(72)));
                        TextView n = text(r.fullName(), 16, FG, true);
                        n.setGravity(Gravity.CENTER); n.setPadding(dp(24), dp(14), dp(24), dp(4));
                        box.addView(n);
                        TextView o = text("Open", 14, 0xFF05221A, true);
                        o.setBackground(shape(ACC, 22)); o.setGravity(Gravity.CENTER);
                        o.setPadding(dp(34), dp(11), dp(34), dp(11));
                        o.setOnClickListener(v -> openExternally(r));
                        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                        lp.topMargin = dp(18);
                        box.addView(o, lp);
                    });
                }
            } catch (Exception e) {
                final String m = e instanceof javax.crypto.AEADBadTagException || String.valueOf(e).contains("Tag mismatch")
                        ? "Encrypted with a different key — cannot be opened"
                        : "Failed: " + e.getMessage();
                ui.post(() -> msg.setText(m));
            }
        });
        return f;
    }

    private void saveVideoThumb(File f, Rec r) {
        File tf = new File(thumbDir, r.id + ".jpg");
        if (tf.exists()) return;
        try {
            MediaMetadataRetriever mr = new MediaMetadataRetriever();
            mr.setDataSource(f.getPath());
            Bitmap b = mr.getFrameAtTime(0);
            mr.release();
            if (b != null) {
                Bitmap s = Bitmap.createScaledBitmap(b, 320, Math.max(1, 320 * b.getHeight() / Math.max(1, b.getWidth())), true);
                try (OutputStream o = new FileOutputStream(tf)) { s.compress(Bitmap.CompressFormat.JPEG, 80, o); }
                thumbs.put(r.id, s);
            }
        } catch (Throwable ignored) { }
    }

    /* ═════════════ share / open / save / info ═════════════ */
    private Uri exportUri(Rec r) throws Exception {
        File f = decrypted(r);
        File dir = new File(getCacheDir(), "out");
        //noinspection ResultOfMethodCallIgnored
        dir.mkdirs();
        File out = new File(dir, r.fullName().replaceAll("[\\\\/:*?\"<>|]", "_"));
        try (InputStream in = new FileInputStream(f); OutputStream o = new FileOutputStream(out)) {
            byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) o.write(b, 0, n);
        }
        return FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", out);
    }

    private void shareCurrent() {
        final Rec r = current(); if (r == null) return;
        toast("Preparing…");
        net.execute(() -> {
            try {
                final Uri u = exportUri(r);
                ui.post(() -> {
                    Intent i = new Intent(Intent.ACTION_SEND);
                    i.setType(r.mime); i.putExtra(Intent.EXTRA_STREAM, u);
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(i, "Share"));
                });
            } catch (Exception e) { ui.post(() -> toast("Share failed: " + e.getMessage())); }
        });
    }

    private void openExternally(final Rec r) {
        net.execute(() -> {
            try {
                final Uri u = exportUri(r);
                ui.post(() -> {
                    try {
                        Intent i = new Intent(Intent.ACTION_VIEW);
                        i.setDataAndType(u, r.mime);
                        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivity(i);
                    } catch (Exception e) { toast("No app can open this file type"); }
                });
            } catch (Exception e) { ui.post(() -> toast("Failed: " + e.getMessage())); }
        });
    }

    private void showInfo(Rec r) {
        String fn = "";
        for (Folder f : folders) if (f.id.equals(r.folder)) fn = f.name;
        String msg = "Name: " + r.fullName()
                + "\nType: " + r.mime
                + "\nSize: " + fmtMb(r.bytes / 1048576.0)
                + "\nDate: " + (r.time > 0 ? new SimpleDateFormat("d MMM yyyy, h:mm a", Locale.ENGLISH).format(new Date(r.time)) : "unknown")
                + "\nFolder: " + (fn.isEmpty() ? "none" : fn)
                + "\nStored on: " + (r.account == null || r.account.isEmpty() ? "unknown" : r.account)
                + "\nEncryption: " + (r.encrypted ? "AES-256-GCM" : "none")
                + "\nText read (OCR): " + (r.ocrDone ? (r.ocrText.isEmpty() ? "no text found" : "done") : "not yet");
        new AlertDialog.Builder(this).setTitle("Details").setMessage(msg).setPositiveButton("Close", null).show();
    }

    private void saveToDownloads(Rec r) throws Exception {
        File f = decrypted(r);
        if (Build.VERSION.SDK_INT < 29) throw new Exception("Android 10+ required");
        ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.DISPLAY_NAME, r.fullName());
        v.put(MediaStore.MediaColumns.MIME_TYPE, r.mime);
        v.put(MediaStore.MediaColumns.RELATIVE_PATH, "Download/CSM Drive");
        Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
        if (u == null) throw new Exception("insert failed");
        try (InputStream in = new FileInputStream(f); OutputStream o = getContentResolver().openOutputStream(u)) {
            byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) o.write(b, 0, n);
        }
    }

    private void saveCurrent() {
        final Rec r = current(); if (r == null) return;
        toast("Saving…");
        net.execute(() -> {
            try { saveToDownloads(r); ui.post(() -> toast("Saved to Downloads/CSM Drive")); }
            catch (Exception e) { ui.post(() -> toast("Save failed: " + e.getMessage())); }
        });
    }

    /* ═════════════ OCR (offline) ═════════════ */
    private String ocrRecord(Rec r, String idToken, String dbUrl) throws Exception {
        File f = decrypted(r);
        String text = OcrEngine.fromFile(this, f);
        Backend.fbSetField(dbUrl, idToken, r.id, "ocrText", JSONObject.quote(text));
        Backend.fbSetField(dbUrl, idToken, r.id, "ocrDone", "true");
        r.ocrText = text; r.ocrDone = true;
        return text;
    }

    private void showOcr(final Rec r) {
        if (!r.isImage()) { toast("OCR works on photos only"); return; }
        if (r.ocrDone) { showOcrDialog(r.ocrText); return; }
        toast("Reading text…");
        net.execute(() -> {
            try {
                JSONObject auth = BackupStore.getAuth(this);
                String t = ocrRecord(r, Backend.refreshIdToken(this, auth), auth.getString("dbUrl"));
                ui.post(() -> showOcrDialog(t));
            } catch (Throwable e) { ui.post(() -> toast("OCR failed: " + e.getMessage())); }
        });
    }

    private void showOcrDialog(final String t) {
        final String txt = t == null || t.isEmpty() ? "(No text found in this image)" : t;
        new AlertDialog.Builder(this).setTitle("Text in image").setMessage(txt)
                .setPositiveButton("Copy", (d, w) -> {
                    ((ClipboardManager) getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("ocr", txt));
                    toast("Copied");
                }).setNegativeButton("Close", null).show();
    }

    /** Settings / menu: read text in every photo that has not been processed yet. */
    void ocrAll() {
        final List<Rec> l = new ArrayList<>();
        for (Rec r : all) if (r.isImage() && !r.ocrDone && !r.trash && !r.isLocked()) l.add(r);
        if (l.isEmpty()) { toast("All photos are already processed"); return; }
        if (ocrRunning) { ocrRunning = false; toast("Stopping OCR…"); return; }
        ocrRunning = true;
        toast("OCR started for " + l.size() + " photos. Run it again to stop.");
        final ExecutorService one = Executors.newSingleThreadExecutor();
        one.execute(() -> {
            int done = 0, withText = 0;
            try {
                JSONObject auth = BackupStore.getAuth(this);
                String dbUrl = auth.getString("dbUrl");
                String tok = Backend.refreshIdToken(this, auth);
                for (Rec r : l) {
                    if (!ocrRunning) break;
                    try {
                        if (done > 0 && done % 25 == 0) tok = Backend.refreshIdToken(this, auth);
                        String t = ocrRecord(r, tok, dbUrl);
                        if (!t.isEmpty()) withText++;
                        //noinspection ResultOfMethodCallIgnored
                        new File(decDir, r.id + (r.ext.isEmpty() ? "" : "." + r.ext)).delete();
                    } catch (Throwable e) { /* skip this file */ }
                    done++;
                    final int d = done, tot = l.size();
                    ui.post(() -> { statusView.setVisibility(View.VISIBLE); statusView.setText("Reading text  " + d + " / " + tot); });
                }
            } catch (Throwable e) {
                final String m = e.getMessage();
                ui.post(() -> toast("OCR failed: " + m));
            }
            ocrRunning = false;
            final int d = done, w = withText;
            ui.post(() -> { statusView.setVisibility(View.GONE); toast("OCR done: " + d + " photos, text found in " + w); rebuild(); });
            one.shutdown();
        });
    }

    /* ═════════════ decrypt / thumbnails ═════════════ */
    private static Object lockFor(String id) {
        Object n = new Object();
        Object o = LOCKS.putIfAbsent(id, n);
        return o != null ? o : n;
    }

    /** Decrypted copy of a record (cached in cacheDir/dec). */
    private File decrypted(Rec r) throws Exception {
        File out = new File(decDir, r.id + (r.ext.isEmpty() ? "" : "." + r.ext));
        synchronized (lockFor(r.id)) {
            if (out.exists() && out.length() > 0) { out.setLastModified(System.currentTimeMillis()); return out; }
            File tmp = new File(getCacheDir(), "dl_" + r.id + ".tmp");
            try {
                if (r.encrypted) ensureKey();
                Backend.download(r.url, tmp);
                if (r.encrypted) Backend.decryptFile(tmp, key, r.iv, out);
                else { try (InputStream in = new FileInputStream(tmp); OutputStream o = new FileOutputStream(out)) {
                    byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) o.write(b, 0, n); } }
            } finally { //noinspection ResultOfMethodCallIgnored
                tmp.delete(); }
        }
        return out;
    }

    private static Bitmap decodeSampled(File f, int maxDim) {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        BitmapFactory.decodeFile(f.getPath(), o);
        int s = 1;
        while (o.outWidth / s > maxDim * 1.5 || o.outHeight / s > maxDim * 1.5) s *= 2;
        BitmapFactory.Options d = new BitmapFactory.Options();
        d.inSampleSize = s;
        Bitmap b = BitmapFactory.decodeFile(f.getPath(), d);
        if (b == null) return null;
        try {
            int ori = new ExifInterface(f.getPath()).getAttributeInt(ExifInterface.TAG_ORIENTATION, 1);
            int deg = ori == 6 ? 90 : ori == 3 ? 180 : ori == 8 ? 270 : 0;
            if (deg != 0) {
                Matrix m = new Matrix(); m.postRotate(deg);
                b = Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), m, true);
            }
        } catch (Exception ignored) { }
        return b;
    }

    private void loadVideoThumbIfCached(final Rec r, final ImageView iv) {
        net.execute(() -> {
            File tf = new File(thumbDir, r.id + ".jpg");
            if (!tf.exists()) return;
            final Bitmap b = BitmapFactory.decodeFile(tf.getPath());
            if (b == null) return;
            thumbs.put(r.id, b);
            ui.post(() -> { if (r.id.equals(iv.getTag())) iv.setImageBitmap(b); });
        });
    }

    private void loadThumb(final Rec r, final ImageView iv) {
        net.execute(() -> {
            Bitmap b = thumbs.get(r.id);
            try {
                if (b == null) {
                    File tf = new File(thumbDir, r.id + ".jpg");
                    if (tf.exists()) b = BitmapFactory.decodeFile(tf.getPath());
                    if (b == null) {
                        File dec = decrypted(r);
                        b = decodeSampled(dec, 320);
                        boolean inView = false;
                        try { Rec c = current(); inView = viewerOpen && c != null && c.id.equals(r.id); } catch (Throwable ignored) { }
                        //noinspection ResultOfMethodCallIgnored
                        if (!inView) dec.delete();
                        if (b != null) {
                            try (OutputStream o = new FileOutputStream(tf)) { b.compress(Bitmap.CompressFormat.JPEG, 82, o); }
                        }
                    }
                    if (b != null) thumbs.put(r.id, b);
                }
            } catch (Exception ignored) { }
            final Bitmap fb = b;
            ui.post(() -> { if (fb != null && r.id.equals(iv.getTag())) iv.setImageBitmap(fb); });
        });
    }

    private static void trim(File dir, long max) {
        File[] fs = dir.listFiles();
        if (fs == null) return;
        long total = 0;
        for (File f : fs) total += f.length();
        if (total <= max) return;
        Arrays.sort(fs, (a, b) -> Long.compare(a.lastModified(), b.lastModified()));
        for (File f : fs) { if (total <= max) break; total -= f.length(); //noinspection ResultOfMethodCallIgnored
            f.delete(); }
    }
}
