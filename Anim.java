package com.csm.drive;

import android.animation.LayoutTransition;
import android.animation.ObjectAnimator;
import android.animation.ValueAnimator;
import android.annotation.SuppressLint;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.animation.AccelerateInterpolator;
import android.view.animation.DecelerateInterpolator;
import android.view.animation.OvershootInterpolator;

/** Small animation toolkit: press feedback, pop-in, slide-up, stagger, shake, pulse, layout transitions. */
public class Anim {
    private static final DecelerateInterpolator DECEL = new DecelerateInterpolator(1.6f);

    /** Soft "squish" while pressed, springy release. Does not consume the touch, so clicks still work. */
    @SuppressLint("ClickableViewAccessibility")
    static void press(final View v) {
        if (v == null || v.getTag(0x7f0f0001) != null) return;
        v.setTag(0x7f0f0001, Boolean.TRUE);
        v.setOnTouchListener((x, e) -> {
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    x.animate().cancel();
                    x.animate().scaleX(0.92f).scaleY(0.92f).setDuration(90).setInterpolator(DECEL).start();
                    break;
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    x.animate().scaleX(1f).scaleY(1f).setDuration(260).setInterpolator(new OvershootInterpolator(3f)).start();
                    break;
                default: break;
            }
            return false;
        });
    }

    /** Add press feedback to every clickable view below (call after the screen is built). */
    static void deepPress(View v) {
        if (v == null) return;
        if (v.hasOnClickListeners() && !(v instanceof android.widget.CompoundButton && false)) press(v);
        if (v instanceof ViewGroup) {
            ViewGroup g = (ViewGroup) v;
            for (int i = 0; i < g.getChildCount(); i++) deepPress(g.getChildAt(i));
        }
    }

    static void popIn(View v) {
        if (v == null) return;
        v.setAlpha(0f); v.setScaleX(0.9f); v.setScaleY(0.9f); v.setTranslationY(dp(v, 24));
        v.animate().alpha(1f).scaleX(1f).scaleY(1f).translationY(0f).setDuration(320).setInterpolator(new OvershootInterpolator(1.1f)).start();
    }

    static void slideUp(View v) {
        if (v == null) return;
        v.setAlpha(0f); v.setTranslationY(dp(v, 60));
        v.animate().alpha(1f).translationY(0f).setDuration(340).setInterpolator(DECEL).start();
    }

    static void fadeIn(final View v, long ms) {
        if (v == null) return;
        v.animate().cancel();
        v.setAlpha(0f); v.setVisibility(View.VISIBLE);
        v.animate().alpha(1f).setDuration(ms).setInterpolator(DECEL).start();
    }

    static void fadeOut(final View v, long ms, final Runnable end) {
        if (v == null) return;
        v.animate().cancel();
        v.animate().alpha(0f).setDuration(ms).setInterpolator(new AccelerateInterpolator()).withEndAction(() -> {
            v.setVisibility(View.GONE); v.setAlpha(1f);
            if (end != null) end.run();
        }).start();
    }

    /** Grid cell entrance: rises + fades in with a tiny delay by column/row. */
    static void stagger(View v, int index) {
        v.animate().cancel();
        v.setAlpha(0f); v.setScaleX(0.86f); v.setScaleY(0.86f); v.setTranslationY(dp(v, 18));
        v.animate().alpha(1f).scaleX(1f).scaleY(1f).translationY(0f)
                .setStartDelay(Math.min(index % 12, 11) * 22L).setDuration(300).setInterpolator(DECEL).start();
    }

    static void resetView(View v) {
        v.animate().cancel();
        v.setAlpha(1f); v.setScaleX(1f); v.setScaleY(1f); v.setTranslationY(0f);
    }

    static void bounce(View v) {
        if (v == null) return;
        v.animate().cancel();
        v.setScaleX(0.6f); v.setScaleY(0.6f);
        v.animate().scaleX(1f).scaleY(1f).setDuration(380).setInterpolator(new OvershootInterpolator(3.5f)).start();
    }

    static void shake(View v) {
        if (v == null) return;
        ObjectAnimator a = ObjectAnimator.ofFloat(v, "translationX", 0, -dp(v, 14), dp(v, 14), -dp(v, 10), dp(v, 10), -dp(v, 5), dp(v, 5), 0);
        a.setDuration(420);
        a.start();
    }

    static ValueAnimator pulse(final View v) {
        ValueAnimator a = ValueAnimator.ofFloat(1f, 0.35f);
        a.setDuration(800); a.setRepeatMode(ValueAnimator.REVERSE); a.setRepeatCount(ValueAnimator.INFINITE);
        a.addUpdateListener(x -> v.setAlpha((float) x.getAnimatedValue()));
        a.start();
        return a;
    }

    /** Children appearing/disappearing/resizing animate by themselves. */
    static void layout(ViewGroup g) {
        LayoutTransition t = new LayoutTransition();
        t.setDuration(220);
        t.enableTransitionType(LayoutTransition.CHANGING);
        g.setLayoutTransition(t);
    }

    private static float dp(View v, float d) { return d * v.getResources().getDisplayMetrics().density; }
}
