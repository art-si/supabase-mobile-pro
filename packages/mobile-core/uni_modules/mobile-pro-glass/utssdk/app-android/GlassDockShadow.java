package uts.sdk.modules.mobileProGlass;

import android.graphics.Bitmap;
import android.graphics.BlurMaskFilter;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.RectF;
import android.graphics.drawable.BitmapDrawable;
import android.os.Handler;
import android.util.Log;
import android.view.SurfaceView;
import android.view.TextureView;
import android.view.View;
import java.lang.ref.WeakReference;
import java.util.WeakHashMap;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;

/** CSS outer and inset shadows on a transparent, padded child of the filtered rail.
 * Vapor's hardware box-shadow also paints the inside of a translucent view. */
public final class GlassDockShadow implements View.OnAttachStateChangeListener, View.OnLayoutChangeListener {
    private static final WeakHashMap<View, GlassDockShadow> mounted = new WeakHashMap<>();
    private static final Executor worker = Executors.newSingleThreadExecutor();
    private final WeakReference<View> owner;
    private final WeakReference<View> rail;
    private BitmapDrawable drawable;
    private Grid grid;
    private boolean dark;
    private volatile int revision;

    private GlassDockShadow(View host, View rail) {
        this.owner = new WeakReference<>(host);
        this.rail = new WeakReference<>(rail);
    }

    public static int update(View host, View bar, boolean enabled, boolean dark) {
        Handler ui = host.getHandler();
        if (ui == null || host == bar || host instanceof SurfaceView || host instanceof TextureView) return -1;
        // All the overlay and listener operations run on the same View thread.
        return ui.post(() -> {
            GlassDockShadow prior = mounted.get(host);
            if (prior != null && (!enabled || prior.rail.get() != bar)) {
                prior.remove(host);
                prior = null;
            }
            if (!enabled || !host.isAttachedToWindow()) return;
            if (prior == null) {
                prior = new GlassDockShadow(host, bar);
                mounted.put(host, prior);
                host.addOnAttachStateChangeListener(prior);
                host.addOnLayoutChangeListener(prior);
                bar.addOnLayoutChangeListener(prior);
            }
            if (prior.dark != dark) {
                prior.dark = dark;
                prior.grid = null;
            }
            prior.refresh(host);
        }) ? 1 : -1;
    }

    static final class Grid {
        final int width, height, left, top, right, bottom;
        final float density;

        Grid(int width, int height, int x, int y, int barWidth, int barHeight, float density) {
            this.width = width;
            this.height = height;
            this.density = density;
            // A direct child starts at the negative shadow inset. If the
            // runtime inserts a wrapper, use the symmetric padded layout.
            left = x < 0 && -x + barWidth < width ? -x : (width - barWidth) / 2;
            top = y < 0 && -y + barHeight < height ? -y : (height - barHeight) / 2;
            right = left + barWidth;
            bottom = top + barHeight;
        }

        boolean valid() {
            return density > 0 && left > 0 && top > 0 && right < width && bottom < height &&
                    right > left && bottom > top && (long) width * height <= 2 * 1024 * 1024;
        }

        boolean same(Grid other) {
            return other != null && width == other.width && height == other.height && left == other.left &&
                    top == other.top && right == other.right && bottom == other.bottom && density == other.density;
        }
    }

    private void refresh(View host) {
        View bar = rail.get();
        if (bar == null || !host.isAttachedToWindow()) return;
        boolean direct = host.getParent() == bar;
        Grid next = new Grid(host.getWidth(), host.getHeight(), direct ? host.getLeft() : 0,
                direct ? host.getTop() : 0, bar.getWidth(), bar.getHeight(),
                host.getResources().getDisplayMetrics().density);
        if (next.same(grid)) return;
        grid = next;
        int key = ++revision;
        if (!next.valid()) {
            clear(host);
            return;
        }
        Handler ui = host.getHandler();
        if (ui == null) return;
        boolean night = dark;
        worker.execute(() -> {
            if (key != revision) return;
            try {
                Bitmap pixels = paint(next, night);
                ui.post(() -> {
                    if (key != revision || mounted.get(host) != this || !host.isAttachedToWindow()) return;
                    try {
                        clear(host);
                        drawable = new BitmapDrawable(host.getResources(), pixels);
                        drawable.setBounds(0, 0, next.width, next.height);
                        host.getOverlay().add(drawable);
                        Log.d("ProGlass", "Dock shadow " + next.width + "x" + next.height +
                                " rail " + next.left + "," + next.top + "-" + next.right + "," + next.bottom);
                    } catch (RuntimeException error) {
                        Log.w("ProGlass", "Dock overlay unavailable", error);
                    }
                });
            } catch (RuntimeException | OutOfMemoryError error) {
                Log.w("ProGlass", "Dock shadow unavailable", error);
            }
        });
    }

    // --lens-rim in glass-controls.scss, painted back to front. CSS inset
    // shadows use the padding edge, one logical pixel inside the border.
    static final class Rim {
        final int shade, light;
        final float inset;

        Rim(float density, boolean dark) {
            shade = dark ? 0x55000000 : 0x1a16173a;
            light = dark ? 0x24ffffff : 0xb0ffffff;
            inset = density;
        }

        static float blurRadius(float cssBlur, float density) {
            // CSS blur is twice sigma. Skia maps a positive mask radius to
            // sigma = radius / sqrt(3) + .5. Subpixel edges are already AA.
            return Math.max(0f, (cssBlur * .5f * density - .5f) * 1.7320508f);
        }
    }

    private static void blur(Paint paint, float cssBlur, float density) {
        float radius = Rim.blurRadius(cssBlur, density);
        paint.setMaskFilter(radius > 0f ? new BlurMaskFilter(radius, BlurMaskFilter.Blur.NORMAL) : null);
    }

    private static Bitmap paint(Grid grid, boolean dark) {
        // Software bitmap canvas at the host's actual physical size. Only
        // compute it on layout changes, never for a spring transform.
        Bitmap pixels = Bitmap.createBitmap(grid.width, grid.height, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(pixels);
        RectF box = new RectF(grid.left, grid.top, grid.right, grid.bottom);
        float radius = box.height() / 2f;
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        // workspace.scss: 0 4px 18px rgba(12,42,35,.12). CSS blur is 2 sigma.
        blur(paint, 18f, grid.density);
        paint.setARGB(31, 12, 42, 35);
        canvas.save();
        canvas.translate(0f, 4f * grid.density);
        canvas.drawRoundRect(box, radius, radius, paint);
        canvas.restore();
        paint.setMaskFilter(null);
        paint.setColor(0xff000000);
        paint.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.CLEAR));
        canvas.drawRoundRect(box, radius, radius, paint);
        paint.setXfermode(null);

        Rim rim = new Rim(grid.density, dark);
        box.inset(rim.inset, rim.inset);
        radius = box.height() / 2f;
        Path outside = new Path();
        outside.addRoundRect(box, radius, radius, Path.Direction.CW);
        canvas.save();
        canvas.clipPath(outside);
        // Blur the complement of the padding box and clip to the box. The
        // centre stays transparent over the real blurred page at every lift.
        outside.addRect(0, 0, grid.width, grid.height, Path.Direction.CCW);
        outside.setFillType(Path.FillType.EVEN_ODD);
        canvas.translate(0f, -rim.inset);
        paint.setColor(rim.shade);
        blur(paint, 2f, grid.density);
        canvas.drawPath(outside, paint);
        canvas.translate(0f, 2f * rim.inset);
        paint.setColor(rim.light);
        blur(paint, 1f, grid.density);
        canvas.drawPath(outside, paint);
        canvas.restore();
        return pixels;
    }

    private void clear(View host) {
        if (drawable == null) return;
        try {
            host.getOverlay().remove(drawable);
        } catch (RuntimeException error) {
            Log.w("ProGlass", "Dock overlay already detached", error);
        }
        drawable = null;
    }

    private void remove(View host) {
        ++revision;
        mounted.remove(host);
        host.removeOnLayoutChangeListener(this);
        host.removeOnAttachStateChangeListener(this);
        View bar = rail.get();
        if (bar != null) bar.removeOnLayoutChangeListener(this);
        clear(host);
    }

    @Override public void onViewAttachedToWindow(View host) {}
    @Override public void onViewDetachedFromWindow(View host) { remove(host); }
    @Override public void onLayoutChange(View view, int l, int t, int r, int b, int ol, int ot, int or, int ob) {
        View host = owner.get();
        if (host != null && mounted.get(host) == this) refresh(host);
    }
}
