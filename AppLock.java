package com.csm.drive;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

/**
 * App lock. If a 4-digit passcode / pattern exists (shared with the web app's settings) the app shows its own lock
 * screen (with duress support) and also offers fingerprint / face / phone PIN. Without them it uses the phone's
 * own prompt. It only asks again after the app has been away longer than the chosen time.
 */
public class AppLock {
    private static final String P = "csm_lock";
    private static View cover;
    private static Activity coverOwner;
    private static boolean prompting = false;

    private static SharedPreferences sp(Context c) { return c.getSharedPreferences(P, Context.MODE_PRIVATE); }

    static boolean enabled(Context c) { return sp(c).getBoolean("enabled", false); }
    static long timeoutMs(Context c) { return sp(c).getLong("timeout", 5 * 60 * 1000L); }
    static boolean locked() { return cover != null; }

    static void set(Context c, boolean on, long ms) {
        boolean was = enabled(c);
        SharedPreferences.Editor e = sp(c).edit().putBoolean("enabled", on).putLong("timeout", ms);
        if (on && !was) e.putLong("last", System.currentTimeMillis()); // don't lock instantly after enabling
        e.apply();
        if (!on) Security.duress = false;
    }

    /** Call from onPause of every screen. */
    static void markLeft(Context c) {
        if (cover != null) return; // still locked: don't reset the clock
        sp(c).edit().putLong("last", System.currentTimeMillis()).apply();
    }

    private static boolean needs(Context c) {
        if (!enabled(c)) return false;
        long last = sp(c).getLong("last", 0);
        long limit = Math.max(timeoutMs(c), 3000L); // 3s grace so moving between our own screens never prompts
        return last == 0 || System.currentTimeMillis() - last > limit;
    }

    /** Call from onResume of every screen. */
    static void guard(final Activity a) {
        if (Build.VERSION.SDK_INT < 28 && !Security.hasLock(a)) return;
        if (cover != null && coverOwner != a) removeCover();
        if (cover == null) {
            if (!needs(a)) { Security.duress = sp(a).getBoolean("duressOn", false); return; }
            showCover(a);
        }
        if (!Security.hasLock(a)) prompt(a, false);
    }

    private static void finishUnlock(Activity a, boolean duress) {
        prompting = false;
        sp(a).edit().putLong("last", System.currentTimeMillis()).apply();
        Security.duress = duress;
        sp(a).edit().putBoolean("duressOn", duress).apply(); // survives the app being killed in the background
        removeCover();
        Runnable l = Security.listener;
        if (l != null) l.run();
    }

    private static void showCover(final Activity a) {
        View f;
        if (Security.hasLock(a)) {
            f = new LockScreen(a, new LockScreen.Callback() {
                @Override public void unlocked(boolean duress) { finishUnlock(a, duress); }
                @Override public void useSystem() { prompt(a, false); }
            });
        } else {
            FrameLayout c = new FrameLayout(a);
            c.setBackgroundColor(Color.parseColor("#0A0E17"));
            c.setClickable(true);
            LinearLayout box = new LinearLayout(a);
            box.setOrientation(LinearLayout.VERTICAL);
            box.setGravity(Gravity.CENTER);
            TextView t = new TextView(a);
            t.setText("CSM Drive");
            t.setTextColor(Color.parseColor("#19E3A5"));
            t.setTextSize(24);
            t.setGravity(Gravity.CENTER);
            Button b = new Button(a);
            b.setText("Unlock");
            b.setAllCaps(false);
            b.setOnClickListener(v -> prompt(a, false));
            box.addView(t);
            box.addView(b);
            c.addView(box, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            f = c;
        }
        f.setElevation(1000f);
        a.addContentView(f, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        Anim.fadeIn(f, 220);
        Runnable h = Security.onLock;
        if (h != null) h.run(); // close dialogs/panels that would otherwise sit above the cover
        cover = f;
        coverOwner = a;
        Security.duress = false;
    }

    private static void removeCover() {
        if (cover != null && cover.getParent() instanceof ViewGroup) ((ViewGroup) cover.getParent()).removeView(cover);
        cover = null;
        coverOwner = null;
    }

    /** Shows the system prompt (face/fingerprint, or PIN/pattern). */
    static void prompt(final Activity a, final boolean testOnly) {
        if (Build.VERSION.SDK_INT < 28 || prompting) return;
        prompting = true;
        try {
            BiometricPrompt.Builder b = new BiometricPrompt.Builder(a)
                    .setTitle("Unlock CSM Drive")
                    .setSubtitle("Face / fingerprint, or your phone PIN / pattern");
            if (Build.VERSION.SDK_INT >= 30) {
                b.setAllowedAuthenticators(0x00FF /* BIOMETRIC_WEAK */ | 0x8000 /* DEVICE_CREDENTIAL */);
            } else if (Build.VERSION.SDK_INT >= 29) {
                b.setDeviceCredentialAllowed(true);
            } else {
                b.setNegativeButton("Cancel", a.getMainExecutor(), (d, w) -> prompting = false);
            }
            b.build().authenticate(new CancellationSignal(), a.getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) { finishUnlock(a, false); }

                @Override public void onAuthenticationError(int code, CharSequence msg) {
                    prompting = false;
                    if (code == 14 /* no PIN/pattern set on the phone */ && !Security.hasLock(a)) {
                        Toast.makeText(a, "Set a screen lock (PIN/pattern) on the phone, or the app lock cannot work", Toast.LENGTH_LONG).show();
                        finishUnlock(a, false);
                    }
                }
            });
        } catch (Exception e) {
            prompting = false;
            Toast.makeText(a, "Lock error: " + e.getMessage(), Toast.LENGTH_LONG).show();
        }
    }

    /** Settings: lock now so the lock screen can be tried. */
    static void test(Activity a) {
        sp(a).edit().putLong("last", 1L).apply();
        boolean was = enabled(a);
        if (!was) { Toast.makeText(a, "Turn on App lock first", Toast.LENGTH_SHORT).show(); return; }
        guard(a);
    }

    /** One-off check (Locked tab): phone fingerprint/face/PIN. */
    static void authenticate(final Activity a, final Runnable ok) {
        if (Build.VERSION.SDK_INT < 28) { ok.run(); return; }
        try {
            BiometricPrompt.Builder b = new BiometricPrompt.Builder(a)
                    .setTitle("Locked files")
                    .setSubtitle("Face / fingerprint, or your phone PIN / pattern");
            if (Build.VERSION.SDK_INT >= 30) b.setAllowedAuthenticators(0x00FF | 0x8000);
            else if (Build.VERSION.SDK_INT >= 29) b.setDeviceCredentialAllowed(true);
            else b.setNegativeButton("Cancel", a.getMainExecutor(), (d, w) -> { });
            b.build().authenticate(new CancellationSignal(), a.getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) { ok.run(); }
                @Override public void onAuthenticationError(int code, CharSequence msg) {
                    if (code == 14) {
                        Toast.makeText(a, "No screen lock set on the phone", Toast.LENGTH_LONG).show();
                        ok.run();
                    }
                }
            });
        } catch (Exception e) { Toast.makeText(a, "Lock error: " + e.getMessage(), Toast.LENGTH_LONG).show(); }
    }
}
