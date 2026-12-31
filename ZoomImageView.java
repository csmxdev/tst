package com.csm.drive;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Matrix;
import android.graphics.RectF;
import android.view.GestureDetector;
import android.view.MotionEvent;
import android.view.ScaleGestureDetector;
import android.widget.ImageView;

/** Pinch-zoom, drag, double-tap zoom; swipe left/right (when not zoomed) goes to next/previous. */
public class ZoomImageView extends ImageView {
    interface Listener { void onNext(); void onPrev(); void onTap(); }

    private final Matrix m = new Matrix();
    private final float[] v = new float[9];
    private float minScale = 1f, maxScale = 6f;
    private Bitmap bmp;
    private Listener listener;
    private final ScaleGestureDetector sg;
    private final GestureDetector gd;
    private float lx, ly;
    private int lastPointers = 0;

    ZoomImageView(Context c) {
        super(c);
        setScaleType(ScaleType.MATRIX);
        sg = new ScaleGestureDetector(c, new ScaleGestureDetector.SimpleOnScaleGestureListener() {
            @Override public boolean onScale(ScaleGestureDetector d) {
                float cur = scale();
                float target = Math.max(minScale, Math.min(maxScale, cur * d.getScaleFactor()));
                float f = target / cur;
                m.postScale(f, f, d.getFocusX(), d.getFocusY());
                fix();
                setImageMatrix(m);
                return true;
            }
        });
        gd = new GestureDetector(c, new GestureDetector.SimpleOnGestureListener() {
            @Override public boolean onDown(MotionEvent e) { return true; }

            @Override public boolean onDoubleTap(MotionEvent e) {
                float cur = scale();
                float target = cur > minScale * 1.5f ? minScale : Math.min(maxScale, minScale * 3f);
                float f = target / cur;
                m.postScale(f, f, e.getX(), e.getY());
                fix();
                setImageMatrix(m);
                return true;
            }

            @Override public boolean onSingleTapConfirmed(MotionEvent e) {
                if (listener != null) listener.onTap();
                return true;
            }

            @Override public boolean onFling(MotionEvent a, MotionEvent b, float vx, float vy) {
                return false; // swiping between photos is handled by the ViewPager
            }
        });
    }

    void setListener(Listener l) { listener = l; }

    void setBitmap(Bitmap b) {
        bmp = b;
        setImageBitmap(b);
        fit();
    }

    private float scale() {
        m.getValues(v);
        return v[Matrix.MSCALE_X];
    }

    private void fit() {
        if (bmp == null || getWidth() == 0 || getHeight() == 0) return;
        float s = Math.min((float) getWidth() / bmp.getWidth(), (float) getHeight() / bmp.getHeight());
        minScale = s;
        maxScale = s * 6f;
        m.reset();
        m.postScale(s, s);
        m.postTranslate((getWidth() - bmp.getWidth() * s) / 2f, (getHeight() - bmp.getHeight() * s) / 2f);
        setImageMatrix(m);
    }

    @Override protected void onSizeChanged(int w, int h, int ow, int oh) {
        super.onSizeChanged(w, h, ow, oh);
        fit();
    }

    private void fix() {
        if (bmp == null) return;
        RectF r = new RectF(0, 0, bmp.getWidth(), bmp.getHeight());
        m.mapRect(r);
        float dx = 0, dy = 0;
        if (r.width() <= getWidth()) dx = (getWidth() - r.width()) / 2f - r.left;
        else if (r.left > 0) dx = -r.left;
        else if (r.right < getWidth()) dx = getWidth() - r.right;
        if (r.height() <= getHeight()) dy = (getHeight() - r.height()) / 2f - r.top;
        else if (r.top > 0) dy = -r.top;
        else if (r.bottom < getHeight()) dy = getHeight() - r.bottom;
        m.postTranslate(dx, dy);
    }

    @Override public boolean onTouchEvent(MotionEvent e) {
        sg.onTouchEvent(e);
        gd.onTouchEvent(e);
        int n = e.getPointerCount();
        if (e.getActionMasked() == MotionEvent.ACTION_DOWN || n != lastPointers) { lx = e.getX(); ly = e.getY(); }
        lastPointers = n;
        if (n > 1 && getParent() != null) getParent().requestDisallowInterceptTouchEvent(true);
        if (e.getActionMasked() == MotionEvent.ACTION_MOVE && n == 1 && !sg.isInProgress() && scale() > minScale * 1.02f) {
            float dx = e.getX() - lx;
            m.postTranslate(dx, e.getY() - ly);
            fix();
            setImageMatrix(m);
            if (getParent() != null && bmp != null) {
                RectF r = new RectF(0, 0, bmp.getWidth(), bmp.getHeight());
                m.mapRect(r);
                boolean atLeft = r.left >= -1, atRight = r.right <= getWidth() + 1;
                // at an edge and dragging outward -> let the pager swipe to the next photo
                boolean edge = (dx > 0 && atLeft) || (dx < 0 && atRight);
                getParent().requestDisallowInterceptTouchEvent(!edge);
            }
        }
        lx = e.getX();
        ly = e.getY();
        return true;
    }
}
