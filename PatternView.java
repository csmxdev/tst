package com.csm.drive;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.view.MotionEvent;
import android.view.View;

import java.util.ArrayList;
import java.util.List;

/** 3x3 unlock-pattern grid. Dot index = row * 3 + column (0..8). */
public class PatternView extends View {
    interface Listener { void onPattern(List<Integer> p); }

    private final float[] cx = new float[9], cy = new float[9];
    private final List<Integer> path = new ArrayList<>();
    private final Paint dot = new Paint(Paint.ANTI_ALIAS_FLAG), ring = new Paint(Paint.ANTI_ALIAS_FLAG), line = new Paint(Paint.ANTI_ALIAS_FLAG);
    private float fx, fy, cell;
    private boolean drawing, wrong;
    private Listener listener;

    PatternView(Context c) {
        super(c);
        ring.setStyle(Paint.Style.STROKE);
        ring.setStrokeWidth(3f * c.getResources().getDisplayMetrics().density);
        line.setStyle(Paint.Style.STROKE);
        line.setStrokeCap(Paint.Cap.ROUND);
        line.setStrokeWidth(5f * c.getResources().getDisplayMetrics().density);
    }

    void setListener(Listener l) { listener = l; }

    void reset() { path.clear(); drawing = false; wrong = false; invalidate(); }

    void showWrong() { wrong = true; invalidate(); }

    @Override protected void onMeasure(int w, int h) {
        int s = Math.min(MeasureSpec.getSize(w), (int) (getResources().getDisplayMetrics().density * 300));
        setMeasuredDimension(s, s);
    }

    @Override protected void onSizeChanged(int w, int h, int ow, int oh) {
        cell = Math.min(w, h) / 3f;
        for (int i = 0; i < 9; i++) { cx[i] = (i % 3 + 0.5f) * cell; cy[i] = (i / 3 + 0.5f) * cell; }
    }

    @Override public boolean onTouchEvent(MotionEvent e) {
        int a = e.getActionMasked();
        if (a == MotionEvent.ACTION_DOWN) { reset(); drawing = true; if (getParent() != null) getParent().requestDisallowInterceptTouchEvent(true); }
        if (a == MotionEvent.ACTION_DOWN || a == MotionEvent.ACTION_MOVE) {
            fx = e.getX(); fy = e.getY();
            for (int i = 0; i < 9; i++) {
                if (!path.contains(i) && Math.hypot(fx - cx[i], fy - cy[i]) < cell * 0.3f) path.add(i);
            }
            invalidate();
        } else if (a == MotionEvent.ACTION_UP || a == MotionEvent.ACTION_CANCEL) {
            drawing = false;
            invalidate();
            if (a == MotionEvent.ACTION_UP && !path.isEmpty() && listener != null) listener.onPattern(new ArrayList<>(path));
        }
        return true;
    }

    @Override protected void onDraw(Canvas c) {
        int col = wrong ? 0xFFFF5D6C : 0xFF19E3A5;
        line.setColor(col);
        for (int i = 1; i < path.size(); i++) c.drawLine(cx[path.get(i - 1)], cy[path.get(i - 1)], cx[path.get(i)], cy[path.get(i)], line);
        if (drawing && !path.isEmpty()) { int l = path.get(path.size() - 1); c.drawLine(cx[l], cy[l], fx, fy, line); }
        for (int i = 0; i < 9; i++) {
            boolean on = path.contains(i);
            ring.setColor(on ? col : 0xFF3A4660);
            c.drawCircle(cx[i], cy[i], cell * 0.2f, ring);
            dot.setColor(on ? col : 0xFF8A97AB);
            c.drawCircle(cx[i], cy[i], cell * (on ? 0.1f : 0.06f), dot);
        }
    }
}
