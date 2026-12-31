package com.csm.drive;

import android.app.AlertDialog;
import android.app.Dialog;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;

/** Storage page: growth chart + cloud account management (same as the web "Cloud accounts" + "Storage trend"). */
public class StorageSheet {
    private static final int BG = 0xFF0A0E17, SURF = 0xFF131A28, SURF2 = 0xFF1B2436, ACC = 0xFF19E3A5, FG = 0xFFE8EEF7, MUTED = 0xFF8A97AB, DANGER = 0xFFFF5D6C;
    private final GalleryActivity a;
    private Dialog dlg;
    private LinearLayout body;

    StorageSheet(GalleryActivity a) { this.a = a; }

    private int dp(int v) { return (int) (v * a.getResources().getDisplayMetrics().density + 0.5f); }

    private GradientDrawable shape(int c, int r) { GradientDrawable g = new GradientDrawable(); g.setColor(c); g.setCornerRadius(dp(r)); return g; }

    private TextView t(String s, int sp, int c, boolean bold) {
        TextView x = new TextView(a);
        x.setText(s); x.setTextSize(sp); x.setTextColor(c);
        if (bold) x.setTypeface(Typeface.DEFAULT_BOLD);
        return x;
    }

    private static String fmt(double mb) {
        return mb >= 1024 ? String.format(Locale.US, "%.2f GB", mb / 1024.0) : String.format(Locale.US, "%.0f MB", mb);
    }

    void show() {
        ScrollView sv = new ScrollView(a);
        sv.setBackgroundColor(BG);
        body = new LinearLayout(a);
        body.setOrientation(LinearLayout.VERTICAL);
        body.setPadding(dp(16), dp(8), dp(16), dp(32));
        sv.addView(body);
        dlg = new Dialog(a, android.R.style.Theme_DeviceDefault_NoActionBar);
        dlg.setContentView(sv);
        if (dlg.getWindow() != null) {
            dlg.getWindow().setBackgroundDrawable(new ColorDrawable(BG));
            dlg.getWindow().setStatusBarColor(BG);
        }
        dlg.show();
        Anim.slideUp(sv);
        render();
    }

    private void render() {
        body.removeAllViews();
        body.post(() -> Anim.deepPress(body));
        LinearLayout head = new LinearLayout(a);
        head.setGravity(Gravity.CENTER_VERTICAL);
        ImageView back = new ImageView(a);
        back.setImageDrawable(Icons.get(a, "arrow_back", FG, 22));
        back.setPadding(dp(8), dp(12), dp(12), dp(12));
        back.setOnClickListener(v -> dlg.dismiss());
        head.addView(back);
        head.addView(t("Storage", 22, FG, true));
        body.addView(head);

        // trend chart
        LinearLayout card = new LinearLayout(a);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackground(shape(SURF, 18));
        card.setPadding(dp(16), dp(14), dp(16), dp(12));
        card.addView(t("Storage growth", 15, FG, true));
        TextView sub = t("Total size of everything uploaded, by day", 12, MUTED, false);
        sub.setPadding(0, 0, 0, dp(6));
        card.addView(sub);
        TrendView tv = new TrendView(a);
        tv.setData(a.allRecs());
        card.addView(tv, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(170)));
        body.addView(card, lp(0));

        // totals
        double used = 0, limit = 0;
        for (GalleryActivity.Acct x : a.accountList()) { if (!x.enabled || x.hidden) continue; used += x.used; limit += x.limit; }
        body.addView(t("Cloud accounts", 17, FG, true), lp(18));
        TextView tot = t("Total  " + fmt(used) + " of " + fmt(limit) + " used", 13, MUTED, false);
        tot.setPadding(0, dp(2), 0, dp(6));
        body.addView(tot);

        for (final GalleryActivity.Acct x : a.accountList()) body.addView(accountCard(x), lp(8));

        body.addView(button("Add account", true, v -> addDialog()), lp(14));
        body.addView(button("Recalculate usage from Cloudinary", false, v -> {
            a.workerPost("/cloudinary/sync-usage", () -> { a.reload(); }, "Usage recalculated");
        }), lp(8));
        TextView hint = t("Add the same account ID to the Worker's CLOUDINARY_ACCOUNTS secret, otherwise uploads cannot use it.", 11, MUTED, false);
        hint.setPadding(0, dp(10), 0, 0);
        body.addView(hint);
    }

    private LinearLayout.LayoutParams lp(int top) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        p.topMargin = dp(top);
        return p;
    }

    private TextView button(String s, boolean primary, View.OnClickListener l) {
        TextView b = t(s, 14, primary ? 0xFF05221A : FG, true);
        b.setGravity(Gravity.CENTER);
        b.setPadding(dp(16), dp(13), dp(16), dp(13));
        b.setBackground(shape(primary ? ACC : SURF2, 14));
        b.setOnClickListener(l);
        return b;
    }

    private TextView pill(String s, boolean on, View.OnClickListener l) {
        TextView p = t(s, 12, on ? 0xFF05221A : FG, on);
        p.setPadding(dp(12), dp(6), dp(12), dp(6));
        p.setBackground(shape(on ? ACC : SURF2, 14));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.rightMargin = dp(8);
        p.setLayoutParams(lp);
        p.setOnClickListener(l);
        return p;
    }

    private View accountCard(final GalleryActivity.Acct x) {
        LinearLayout c = new LinearLayout(a);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setBackground(shape(SURF, 18));
        c.setPadding(dp(16), dp(14), dp(16), dp(14));
        LinearLayout top = new LinearLayout(a);
        top.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout names = new LinearLayout(a);
        names.setOrientation(LinearLayout.VERTICAL);
        names.addView(t(x.label.isEmpty() ? x.id : x.label, 15, FG, true));
        names.addView(t(x.id + (x.cloud.isEmpty() ? "" : "  |  " + x.cloud) + (x.isDefault ? "  |  default" : "") + (x.isShot ? "  |  screenshots" : ""), 11, MUTED, false));
        top.addView(names, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        top.addView(t(fmt(x.used) + " / " + fmt(x.limit), 12, FG, true));
        c.addView(top);

        FrameLayout track = new FrameLayout(a);
        track.setBackground(shape(SURF2, 4));
        final View fill = new View(a);
        fill.setBackground(shape(x.used / Math.max(1, x.limit) > 0.9 ? DANGER : ACC, 4));
        track.addView(fill, new FrameLayout.LayoutParams(0, dp(8)));
        final float frac = (float) Math.min(1.0, x.used / Math.max(1, x.limit));
        track.post(() -> { FrameLayout.LayoutParams p = (FrameLayout.LayoutParams) fill.getLayoutParams(); p.width = Math.max(dp(8), (int) (track.getWidth() * frac)); fill.setLayoutParams(p); });
        c.addView(track, lp(10));

        LinearLayout row = new LinearLayout(a);
        row.addView(pill("Enabled", x.enabled, v -> toggle(x, "enabled", !x.enabled)));
        row.addView(pill("Hidden", x.hidden, v -> toggle(x, "hidden", !x.hidden)));
        row.addView(pill("Locked", x.locked, v -> toggle(x, "locked", !x.locked)));
        c.addView(row, lp(12));

        LinearLayout row2 = new LinearLayout(a);
        row2.addView(pill(x.isDefault ? "Default account" : "Make default", x.isDefault, v -> exclusive("default", x)));
        row2.addView(pill(x.isShot ? "Screenshots here" : "For screenshots", x.isShot, v -> exclusive("isScreenshotTarget", x)));
        c.addView(row2, lp(8));
        TextView rm = t("Remove this account entry", 12, DANGER, false);
        rm.setPadding(0, dp(12), 0, 0);
        rm.setOnClickListener(v -> new AlertDialog.Builder(a)
                .setMessage("Stop tracking \"" + x.label + "\"? Files already stored there are NOT deleted, and it is not removed from the Worker secret.")
                .setPositiveButton("Remove", (d, w) -> a.fbAsync("DELETE", "cloudinary_accounts/" + x.id, null, () -> { a.accountList().remove(x); render(); a.reload(); }))
                .setNegativeButton("Cancel", null).show());
        c.addView(rm);
        return c;
    }

    private void toggle(final GalleryActivity.Acct x, final String field, final boolean val) {
        a.fbAsync("PUT", "cloudinary_accounts/" + x.id + "/" + field, String.valueOf(val), () -> {
            if ("enabled".equals(field)) x.enabled = val; else if ("hidden".equals(field)) x.hidden = val; else if ("locked".equals(field)) x.locked = val;
            render();
            a.reload();
        });
    }

    private void exclusive(final String field, final GalleryActivity.Acct chosen) {
        final boolean off = ("default".equals(field) && chosen.isDefault) || ("isScreenshotTarget".equals(field) && chosen.isShot);
        for (GalleryActivity.Acct x : a.accountList()) {
            final GalleryActivity.Acct y = x;
            final boolean val = !off && y == chosen;
            a.fbAsync("PUT", "cloudinary_accounts/" + y.id + "/" + field, String.valueOf(val), () -> {
                if ("default".equals(field)) y.isDefault = val; else y.isShot = val;
                render();
            });
        }
    }

    private void addDialog() {
        LinearLayout box = new LinearLayout(a);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(20), dp(8), dp(20), 0);
        final EditText id = field("Account ID (same as in the Worker secret, e.g. account3)", false);
        final EditText label = field("Display name (e.g. Backup Drive)", false);
        final EditText cloud = field("Cloudinary cloud name (display only)", false);
        final EditText limit = field("Limit in MB (e.g. 25000)", true);
        box.addView(id); box.addView(label); box.addView(cloud); box.addView(limit);
        new AlertDialog.Builder(a).setTitle("Add cloud account").setView(box)
                .setPositiveButton("Add", (d, w) -> {
                    final String aid = id.getText().toString().trim();
                    if (aid.isEmpty()) return;
                    for (GalleryActivity.Acct x : a.accountList()) if (x.id.equals(aid)) { return; }
                    double lim = 20000;
                    try { lim = Double.parseDouble(limit.getText().toString().trim()); } catch (Exception ignored) { }
                    final GalleryActivity.Acct n = new GalleryActivity.Acct();
                    n.id = aid; n.label = label.getText().toString().trim().isEmpty() ? aid : label.getText().toString().trim();
                    n.cloud = cloud.getText().toString().trim(); n.limit = lim; n.used = 0;
                    try {
                        JSONObject o = new JSONObject();
                        o.put("label", n.label); o.put("cloud_name", n.cloud); o.put("limit_mb", lim); o.put("used_mb", 0);
                        o.put("enabled", true); o.put("hidden", false); o.put("locked", false); o.put("default", false);
                        a.fbAsync("PUT", "cloudinary_accounts/" + aid, o.toString(), () -> { a.accountList().add(n); render(); });
                    } catch (Exception ignored) { }
                }).setNegativeButton("Cancel", null).show();
    }

    private EditText field(String hint, boolean number) {
        EditText e = new EditText(a);
        e.setHint(hint); e.setSingleLine(true);
        if (number) e.setInputType(InputType.TYPE_CLASS_NUMBER);
        return e;
    }

    /** Cumulative storage line chart. */
    static class TrendView extends View {
        private final Paint line = new Paint(Paint.ANTI_ALIAS_FLAG), fill = new Paint(Paint.ANTI_ALIAS_FLAG),
                grid = new Paint(), txt = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final List<String> days = new ArrayList<>();
        private final List<Double> totals = new ArrayList<>();

        TrendView(Context c) {
            super(c);
            float d = c.getResources().getDisplayMetrics().density;
            line.setStyle(Paint.Style.STROKE); line.setStrokeWidth(2.5f * d); line.setColor(0xFF19E3A5);
            line.setStrokeJoin(Paint.Join.ROUND); line.setStrokeCap(Paint.Cap.ROUND);
            fill.setStyle(Paint.Style.FILL); fill.setColor(0x2219E3A5);
            grid.setColor(0x22FFFFFF); grid.setStrokeWidth(1f);
            txt.setColor(0xFF8A97AB); txt.setTextSize(10f * d);
        }

        void setData(List<GalleryActivity.Rec> recs) {
            Map<String, Double> by = new TreeMap<>();
            SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
            for (GalleryActivity.Rec r : recs) {
                if (r.time <= 0 || r.sizeMb <= 0) continue;
                String k = f.format(new Date(r.time));
                Double o = by.get(k);
                by.put(k, (o == null ? 0 : o) + r.sizeMb);
            }
            days.clear(); totals.clear();
            double run = 0;
            for (Map.Entry<String, Double> e : by.entrySet()) { run += e.getValue(); days.add(e.getKey()); totals.add(run); }
            if (totals.size() == 1) { days.add(0, days.get(0)); totals.add(0, 0.0); }
            invalidate();
        }

        @Override protected void onDraw(Canvas c) {
            int w = getWidth(), h = getHeight();
            if (totals.isEmpty()) { txt.setTextAlign(Paint.Align.CENTER); c.drawText("No data yet", w / 2f, h / 2f, txt); return; }
            float padL = txt.getTextSize() * 4f, padB = txt.getTextSize() * 1.8f, padT = 6f;
            double max = Collections.max(totals);
            if (max <= 0) max = 1;
            int n = totals.size();
            txt.setTextAlign(Paint.Align.RIGHT);
            for (int i = 0; i <= 3; i++) {
                double v = max / 3 * i;
                float y = (float) (h - padB - v / max * (h - padB - padT));
                c.drawLine(padL, y, w, y, grid);
                c.drawText(v >= 1024 ? String.format(Locale.US, "%.1fGB", v / 1024) : String.format(Locale.US, "%.0fMB", v), padL - 8f, y + txt.getTextSize() / 3f, txt);
            }
            Path p = new Path(), a2 = new Path();
            for (int i = 0; i < n; i++) {
                float x = padL + (n == 1 ? 0 : i / (float) (n - 1) * (w - padL - 6f));
                float y = (float) (h - padB - totals.get(i) / max * (h - padB - padT));
                if (i == 0) { p.moveTo(x, y); a2.moveTo(x, h - padB); a2.lineTo(x, y); } else { p.lineTo(x, y); a2.lineTo(x, y); }
                if (i == n - 1) { a2.lineTo(x, h - padB); a2.close(); }
            }
            c.drawPath(a2, fill);
            c.drawPath(p, line);
            txt.setTextAlign(Paint.Align.LEFT);
            c.drawText(days.get(0).substring(5), padL, h - 4f, txt);
            txt.setTextAlign(Paint.Align.RIGHT);
            c.drawText(days.get(n - 1).substring(5), w, h - 4f, txt);
        }
    }
}
