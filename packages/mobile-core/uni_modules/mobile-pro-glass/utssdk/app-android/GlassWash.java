package uts.sdk.modules.mobileProGlass;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Picture;
import android.graphics.RadialGradient;
import android.graphics.Shader;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.PictureDrawable;
import android.os.Build;
import android.os.Handler;
import android.util.Log;
import android.view.SurfaceView;
import android.view.TextureView;
import android.view.View;
import android.view.WindowInsets;
import java.lang.ref.WeakReference;
import java.util.Arrays;
import java.util.WeakHashMap;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;

/** Paint both the first frame and the dithered material on one ordinary view. */
public final class GlassWash {
    private static final int MAX_PIXELS = 2 * 1024 * 1024;
    private static final Executor worker = Executors.newSingleThreadExecutor();
    private static final WeakHashMap<View, String> requests = new WeakHashMap<>();
    private static final WeakHashMap<View, GlassWash> mounted = new WeakHashMap<>();
    // Only accessed by the worker. A transition can briefly have two hosts.
    private static String lastKey;
    private static WeakReference<Bitmap> last = new WeakReference<>(null);

    // The runtime can include a default title row even on custom-title pages.
    // Measure the actual host window, using the same safe bounds as the wash.
    public static double systemTop(android.app.Activity activity) {
        if (activity == null || Build.VERSION.SDK_INT < 30) return -1;
        View root = activity.getWindow().peekDecorView();
        if (root == null) return -1;
        WindowInsets window = root.getRootWindowInsets();
        if (window == null) return -1;
        float density = root.getResources().getDisplayMetrics().density;
        int top = window.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()).top;
        return density > 0 && top > 0 ? top / (double) density : -1;
    }

    public static int update(View host, int width, int height, int base, String layers) {
        // Older consumers may still pass their canvas ID. A TextureView
        // cannot display an ordinary View foreground or background.
        if (host instanceof TextureView || host instanceof SurfaceView) return -1;
        if (host.getHandler() == null) return 0;
        if (width <= 0 || height <= 0 || (long) width * height > MAX_PIXELS ||
                layers == null || layers.length() > 2048) {
            synchronized (requests) { requests.remove(host); }
            publish(host, null, null, null);
            return -1;
        }
        String key = width + "/" + height + "/" + base + "/" + layers;
        synchronized (requests) { requests.put(host, key); }
        return host.post(() -> {
            if (!host.isAttachedToWindow() || !current(host, key)) return;
            Grid grid = measure(host, width, height);
            if (!mounted.containsKey(host)) {
                try {
                    preview(host, grid, new Raster(grid, base, layers, width, height));
                } catch (RuntimeException error) {
                    Log.w("ProGlass", "Using the page colour until the wash is ready", error);
                }
            }
            worker.execute(() -> paint(host, key, grid, width, height, base, layers));
        }) ? 1 : 0;
    }

    // Vector lights cost four gradients, independent of the size of the screen.
    // Keep them visible if the asynchronous bitmap cannot be installed.
    private static void preview(View host, Grid grid, Raster image) {
        int w = host.getWidth() + grid.dx, h = host.getHeight() + grid.dy;
        if (w <= 0 || h <= 0) return;
        Picture picture = new Picture();
        Canvas canvas = picture.beginRecording(w, h);
        try {
            canvas.scale((float) w / image.width, (float) h / image.height);
            Paint paint = new Paint();
            double[] a = image.lights;
            for (int i = 0; i < a.length; i += 8) {
                int color = Color.argb((int) Math.round(255 * a[i + 4]),
                        (int) a[i + 5], (int) a[i + 6], (int) a[i + 7]);
                paint.setShader(new RadialGradient(0, 0, 1, color, color & 0xffffff, Shader.TileMode.CLAMP));
                canvas.save();
                canvas.translate((float) a[i], (float) a[i + 1]);
                canvas.scale((float) a[i + 2], (float) a[i + 3]);
                canvas.drawRect(-1, -1, 1, 1, paint);
                canvas.restore();
            }
        } finally {
            picture.endRecording();
        }
        mount(host, new PictureDrawable(picture), grid);
    }

    // A rounded window height minus two separately rounded insets can be a
    // different number of logical rows from the visible viewport. Measure the
    // latter once, in physical pixels. Leave embedded views and IME resizes alone.
    static final class Grid {
        final int width, height, left, top, dx, dy;
        final int columns, rows;
        final float density;

        Grid(int width, int height, int left, int top, int dx, int dy) {
            this(width, height, left, top, dx, dy, width, height, 0);
        }

        private Grid(int width, int height, int left, int top, int dx, int dy,
                int columns, int rows, float density) {
            this.width = width;
            this.height = height;
            this.left = left;
            this.top = top;
            this.dx = dx;
            this.dy = dy;
            this.columns = columns;
            this.rows = rows;
            this.density = density;
        }

        String bitmapKey(String plan) {
            return plan + "/" + width + "/" + height + "/" + columns + "/" + rows + "/" + density;
        }

        static Grid align(int width, int height, int viewWidth, int viewHeight, int left, int top,
                int safeWidth, int safeHeight, float density) {
            int w = Math.round(safeWidth / density), h = Math.round(safeHeight / density);
            int dx = safeWidth - viewWidth, dy = safeHeight - viewHeight;
            int round = (int) Math.ceil(density);
            if (!(density > 0) || w <= 0 || h <= 0 || (long) w * h > MAX_PIXELS ||
                    Math.abs(left) > round || Math.abs(top) > round ||
                    Math.abs(dx) > round || Math.abs(dy) > 2 * round) {
                return new Grid(width, height, 0, 0, 0, 0);
            }
            return new Grid(w, h, left, top, dx, dy, safeWidth, safeHeight, density);
        }
    }

    private static Grid measure(View host, int width, int height) {
        if (Build.VERSION.SDK_INT >= 30) {
            try {
                WindowInsets window = host.getRootWindowInsets();
                if (window == null) return new Grid(width, height, 0, 0, 0, 0);
                android.graphics.Insets bars = window.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                int[] position = new int[2];
                host.getLocationInWindow(position);
                View root = host.getRootView();
                return Grid.align(width, height, host.getWidth(), host.getHeight(),
                        -position[0], bars.top - position[1], root.getWidth(),
                        root.getHeight() - bars.top - bars.bottom, host.getResources().getDisplayMetrics().density);
            } catch (RuntimeException error) {
                Log.w("ProGlass", "Using local wash bounds", error);
            }
        }
        return new Grid(width, height, 0, 0, 0, 0);
    }

    private static void paint(View host, String key, Grid grid, int width, int height, int base, String layers) {
        if (!current(host, key)) return;
        try {
            String bitmapKey = grid.bitmapKey(key);
            Bitmap bitmap = bitmapKey.equals(lastKey) ? last.get() : null;
            if (bitmap == null) {
                Raster image = new Raster(grid, base, layers, width, height);
                bitmap = Bitmap.createBitmap(image.width, image.height, Bitmap.Config.ARGB_8888);
                int[] strip = new int[image.width * image.stripRows];
                for (int y = 0; y < image.height; y += image.stripRows) {
                    if (!current(host, key)) return;
                    int rows = image.paint(strip, y);
                    bitmap.setPixels(strip, 0, image.width, 0, y, image.width, rows);
                }
            }
            last = new WeakReference<>(bitmap);
            lastKey = bitmapKey;
            publish(host, key, bitmap, grid);
        } catch (RuntimeException error) {
            Log.w("ProGlass", "Using the gradient wash", error);
            publish(host, key, null, null);
        }
    }

    private static boolean current(View host, String key) {
        // Each key instance represents a particular mount, even on a retry.
        synchronized (requests) { return requests.get(host) == key; }
    }

    private final Drawable material;
    private final View.OnLayoutChangeListener layout;
    private final View.OnAttachStateChangeListener attachment = new View.OnAttachStateChangeListener() {
        public void onViewAttachedToWindow(View view) {}
        public void onViewDetachedFromWindow(View view) {
            synchronized (requests) { requests.remove(view); }
            remove(view);
        }
    };

    private GlassWash(View host, Drawable drawable, Grid grid) {
        material = drawable;
        material.setBounds(grid.left, grid.top, grid.left + host.getWidth() + grid.dx, grid.top + host.getHeight() + grid.dy);
        layout = (v, l, t, r, b, ol, ot, or, ob) ->
                material.setBounds(grid.left, grid.top, grid.left + r - l + grid.dx, grid.top + b - t + grid.dy);
    }

    // Only touch ViewOverlay and listeners on the host's UI thread. Catch
    // renderer failures here as well as in the worker that computed the pixels.
    private static void publish(View host, String key, Bitmap bitmap, Grid grid) {
        Handler handler = host.getHandler();
        if (handler == null) return;
        handler.post(() -> {
            if (!current(host, key)) return;
            if (key == null || !host.isAttachedToWindow()) {
                remove(host);
                return;
            }
            if (bitmap == null) return;
            try {
                BitmapDrawable drawable = new BitmapDrawable(host.getResources(), bitmap);
                drawable.setFilterBitmap(false);
                mount(host, drawable, grid);
            } catch (RuntimeException error) {
                Log.w("ProGlass", "Using the gradient wash", error);
            }
        });
    }

    private static void mount(View host, Drawable drawable, Grid grid) {
        GlassWash next = new GlassWash(host, drawable, grid);
        host.getOverlay().add(next.material);
        remove(host);
        mounted.put(host, next);
        host.addOnAttachStateChangeListener(next.attachment);
        host.addOnLayoutChangeListener(next.layout);
    }

    private static void remove(View host) {
        GlassWash prior = mounted.remove(host);
        if (prior == null) return;
        host.removeOnAttachStateChangeListener(prior.attachment);
        host.removeOnLayoutChangeListener(prior.layout);
        try {
            host.getOverlay().remove(prior.material);
        } catch (RuntimeException error) {
            Log.w("ProGlass", "Wash overlay already unavailable", error);
        }
    }

    // Project the logical plan into the covering viewport, then sample only
    // the visible physical rectangle. The last CSS pixel may be partial.
    static final class Raster {
        final int width, height, stripRows, tile;
        private final int base;
        private final double[] lights = new double[32];

        Raster(Grid grid, int base, String layers, int planWidth, int planHeight) {
            boolean physical = grid.density > 0 && (long) grid.columns * grid.rows <= 4 * 1024 * 1024;
            width = physical ? grid.columns : grid.width;
            height = physical ? grid.rows : grid.height;
            // Reuse up to 128 KiB for ordinary display widths.
            stripRows = Math.min(height, Math.max(1, 32768 / width));
            this.base = base | 0xff000000;
            double density = grid.density;
            double extentX = physical ? Math.ceil(width / density) * density : width;
            double extentY = physical ? Math.ceil(height / density) * density : height;
            tile = physical ? Math.max(256, 32 * (int) Math.ceil(extentY / 128)) : 256;

            String[] fields = layers.split(",");
            if (fields.length != lights.length) throw new IllegalArgumentException("Expected four wash lights");
            for (int i = 0; i < fields.length; i += 8) {
                // [x, y, rx, ry, alpha, r, g, b] from workspaceWashPlan.
                for (int j = 0; j < 5; j++) lights[i + j] = Double.parseDouble(fields[i + j]);
                for (int j = 5; j < 8; j++) lights[i + j] = Integer.parseInt(fields[i + j]);
                lights[i] *= extentX / planWidth;
                lights[i + 1] *= extentY / planHeight;
                lights[i + 2] *= extentX / planWidth;
                lights[i + 3] *= extentY / planHeight;
            }
        }

        int paint(int[] pixels, int start) {
            int end = Math.min(height, start + stripRows);
            Arrays.fill(pixels, 0, (end - start) * width, base);
            for (int i = 0; i < lights.length; i += 8) {
                double cx = lights[i], cy = lights[i + 1], rx = lights[i + 2], ry = lights[i + 3];
                double alpha = lights[i + 4];
                int red = (int) lights[i + 5], green = (int) lights[i + 6], blue = (int) lights[i + 7];
                int left = Math.max(0, (int) Math.floor(cx - rx));
                int right = Math.min(width, (int) Math.ceil(cx + rx));
                int bottom = Math.min(end, (int) Math.ceil(cy + ry));
                for (int y = Math.max(start, (int) Math.floor(cy - ry)); y < bottom; y++) {
                    double dy = (y + .5 - cy) / ry;
                    // Dither in physical coordinates, including H5's one-pixel tile gutters.
                    int row = (1 + (y - 1) % (tile - 2)) & 7;
                    for (int x = left; x < right; x++) {
                        double dx = (x + .5 - cx) / rx;
                        double strength = alpha * (1 - Math.sqrt(dx * dx + dy * dy));
                        int coverage = (int) (255 * strength + .5 - 1.0 / 1024);
                        if (coverage <= 0) continue;
                        int index = (row & 1) * 32 + (x & 1) * 16 + (row & 2) * 4 + (x & 2) * 2
                                + (row & 4) / 2 + (x & 4) / 4;
                        int offset = index * 4 - 126;
                        float noise = (offset - Integer.signum(offset) * .5f) / 255;
                        double bias = noise + (.5 - 1.0 / 1024);
                        int at = (y - start) * width + x, color = pixels[at];
                        pixels[at] = 0xff000000
                                | channel(color >> 16, red, strength, coverage, bias) << 16
                                | channel(color >> 8, green, strength, coverage, bias) << 8
                                | channel(color, blue, strength, coverage, bias);
                    }
                }
            }
            return end - start;
        }
    }

    private static int channel(int dst, int src, double strength, int coverage, double bias) {
        return Math.min(coverage, (int) (src * strength + bias)) + ((dst & 255) * (255 - coverage) + 127) / 255;
    }
}
