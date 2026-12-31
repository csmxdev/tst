package com.csm.drive;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;

/** Full-screen lock: 4-digit keypad or pattern, plus a way to use the phone's fingerprint/face/PIN. */
public class LockScreen extends FrameLayout {
    interface Callback { void unlocked(boolean duress); void useSystem(); }

    private static final int BG = 0xFF0A0E17, ACC = 0xFF19E3A5, FG = 0xFFE8EEF7, MUTED = 0xFF8A97AB, KEY = 0xFF1B2436, BAD = 0xFFFF5D6C;
    private final Activity a;
    private final Callback cb;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final StringBuilder code = new StringBuilder();
    private final View[] dots = new View[4];
    private LinearLayout padBox, patBox;
    private TextView msg, switchLink;
    private PatternView pv;
    private boolean patternMode;

    LockScreen(Activity a, Callback cb) {
        super(a);
        this.a = a; this.cb = cb;
        setBackgroundColor(BG);
        setClickable(true);
        patternMode = !Security.hasPass(a) && Security.hasPattern(a);
        build();
        show();
    }

    private int dp(int v) { return (int) (v * a.getResources().getDisplayMetrics().density + 0.5f); }

    private TextView t(String s, int sp, int c, boolean bold) {
        TextView x = new TextView(a);
        x.setText(s); x.setTextSize(sp); x.setTextColor(c); x.setGravity(Gravity.CENTER);
        if (bold) x.setTypeface(Typeface.DEFAULT_BOLD);
        return x;
    }

    private GradientDrawable circle(int c) {
        GradientDrawable g = new GradientDrawable();
        g.setShape(GradientDrawable.OVAL); g.setColor(c);
        return g;
    }

    private void build() {
        LinearLayout col = new LinearLayout(a);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER_HORIZONTAL);
        col.setPadding(dp(24), dp(48), dp(24), dp(24));

        ImageView lk = new ImageView(a);
        lk.setImageDrawable(Icons.get(a, "lock", ACC, 40));
        col.addView(lk, new LinearLayout.LayoutParams(dp(40), dp(40)));
        TextView title = t("CSM Drive", 22, FG, true);
        title.setPadding(0, dp(12), 0, dp(4));
        col.addView(title);
        msg = t("", 14, MUTED, false);
        msg.setPadding(0, 0, 0, dp(20));
        col.addView(msg);

        // keypad
        padBox = new LinearLayout(a);
        padBox.setOrientation(LinearLayout.VERTICAL);
        padBox.setGravity(Gravity.CENTER_HORIZONTAL);
        LinearLayout dr = new LinearLayout(a);
        dr.setGravity(Gravity.CENTER);
        for (int i = 0; i < 4; i++) {
            View d = new View(a);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(14), dp(14));
            lp.setMargins(dp(8), 0, dp(8), 0);
            dr.addView(d, lp);
            dots[i] = d;
        }
        padBox.addView(dr, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(40)));
        String[][] rows = {{"1", "2", "3"}, {"4", "5", "6"}, {"7", "8", "9"}, {"", "0", "<"}};
        for (String[] r : rows) {
            LinearLayout row = new LinearLayout(a);
            row.setGravity(Gravity.CENTER);
            for (final String k : r) {
                View key;
                if (k.isEmpty()) key = new View(a);
                else if (k.equals("<")) {
                    ImageView bi = new ImageView(a);
                    bi.setImageDrawable(Icons.get(a, "backspace", FG, 26));
                    bi.setScaleType(ImageView.ScaleType.CENTER);
                    bi.setOnClickListener(v -> { if (code.length() > 0) { code.setLength(code.length() - 1); dots(); } });
                    key = bi;
                } else {
                    TextView tv = t(k, 24, FG, false);
                    tv.setBackground(circle(KEY));
                    tv.setOnClickListener(v -> press(k));
                    key = tv;
                }
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(72), dp(72));
                lp.setMargins(dp(10), dp(6), dp(10), dp(6));
                row.addView(key, lp);
            }
            padBox.addView(row);
        }
        col.addView(padBox);

        // pattern
        patBox = new LinearLayout(a);
        patBox.setGravity(Gravity.CENTER);
        pv = new PatternView(a);
        pv.setListener(p -> checkPattern(p));
        patBox.addView(pv, new LinearLayout.LayoutParams(dp(280), dp(280)));
        col.addView(patBox);

        switchLink = t("", 14, ACC, false);
        switchLink.setPadding(0, dp(18), 0, dp(8));
        switchLink.setOnClickListener(v -> { patternMode = !patternMode; code.setLength(0); show(); });
        col.addView(switchLink);
        TextView sys = t("Use fingerprint / face / phone lock", 14, ACC, false);
        sys.setPadding(0, dp(8), 0, dp(8));
        sys.setOnClickListener(v -> cb.useSystem());
        col.addView(sys);

        addView(col, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    private void show() {
        boolean canBoth = Security.hasPass(a) && Security.hasPattern(a);
        if (patternMode && !Security.hasPattern(a)) patternMode = false;
        if (!patternMode && !Security.hasPass(a)) patternMode = true;
        padBox.setVisibility(patternMode ? View.GONE : View.VISIBLE);
        patBox.setVisibility(patternMode ? View.VISIBLE : View.GONE);
        msg.setTextColor(MUTED);
        msg.setText(patternMode ? "Draw your unlock pattern" : "Enter your 4-digit access code");
        switchLink.setVisibility(canBoth ? View.VISIBLE : View.GONE);
        switchLink.setText(patternMode ? "Use passcode instead" : "Use pattern instead");
        pv.reset();
        dots();
    }

    private void dots() {
        for (int i = 0; i < 4; i++) dots[i].setBackground(circle(i < code.length() ? ACC : 0xFF3A4660));
    }

    private void press(String k) {
        if (code.length() >= 4) return;
        code.append(k);
        dots();
        if (code.length() == 4) {
            int r = Security.checkPass(a, code.toString());
            if (r > 0) { cb.unlocked(r == 2); return; }
            msg.setTextColor(BAD); msg.setText("Wrong code, try again");
            Anim.shake((View) dots[0].getParent());
            ui.postDelayed(() -> { code.setLength(0); dots(); msg.setTextColor(MUTED); msg.setText("Enter your 4-digit access code"); }, 600);
        }
    }

    private void checkPattern(List<Integer> p) {
        int r = Security.checkPattern(a, p);
        if (r > 0) { cb.unlocked(r == 2); return; }
        pv.showWrong(); Anim.shake(pv);
        msg.setTextColor(BAD); msg.setText("Wrong pattern, try again");
        ui.postDelayed(() -> { pv.reset(); msg.setTextColor(MUTED); msg.setText("Draw your unlock pattern"); }, 700);
    }
}
