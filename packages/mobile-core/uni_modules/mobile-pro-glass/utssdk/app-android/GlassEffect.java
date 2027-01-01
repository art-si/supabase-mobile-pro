package uts.sdk.modules.mobileProGlass;

import android.animation.ValueAnimator;
import android.annotation.TargetApi;
import android.graphics.RenderEffect;
import android.graphics.RuntimeShader;
import android.os.Build;
import android.os.Handler;
import android.util.Log;
import android.view.TextureView;
import android.view.View;
import android.view.ViewTreeObserver;
import java.lang.ref.WeakReference;
import java.util.WeakHashMap;
import java.util.concurrent.atomic.AtomicReference;

public final class GlassEffect {
    // The observer belongs to the views, never to a process-wide Activity.
    private static final WeakHashMap<View, WeakReference<Lens>> bindings = new WeakHashMap<>();

    public static int motionMode() {
        return Build.VERSION.SDK_INT >= 26 && !ValueAnimator.areAnimatorsEnabled() ? 0 : 1;
    }

    // Vapor can position a host with valid bounds without setting Android's
    // isLaidOut flag. Only a missing attachment or size needs another frame.
    static int foregroundStatus(View host) {
        if (Build.VERSION.SDK_INT < 33 || host instanceof TextureView) return -1;
        if (!host.isAttachedToWindow() || host.getWidth() <= 0 || host.getHeight() <= 0) return 0;
        return host.isHardwareAccelerated() ? 1 : -1;
    }

    public static int bind(View bar, View indicator, boolean enabled) {
        int mode = motionMode();
        if (Build.VERSION.SDK_INT >= 33) {
            bar.post(() -> {
                WeakReference<Lens> ref = bindings.remove(bar);
                Lens old = ref == null ? null : ref.get();
                if (old != null) old.dispose();
                if (!enabled || mode == 0 || !bar.isAttachedToWindow() || !bar.isHardwareAccelerated()) return;
                try {
                    Lens next = new Lens(bar, indicator);
                    bindings.put(bar, new WeakReference<>(next));
                } catch (RuntimeException e) {
                    Log.w("ProGlass", "Using the material fallback", e);
                }
            });
        }
        return mode;
    }

    // This view contains only the rail's ink and transparent padding. The
    // two background colours are resolved by the workspace, never sampled
    // from other views on the page.
    public static int dock(View ink, View bar, float width, float center, float w, float h,
            float up, float zoom, float dark, float size, float railHeight, int page, int track,
            int label, int labels, int count, float x, float y, float sx, float sy) {
        boolean reduced = motionMode() == 0;
        if (Build.VERSION.SDK_INT < 33) return reduced ? 0 : -1;
        return Dock.update(ink, bar, width, center, w, h, up, zoom, dark, size, railHeight, page, track,
            label, labels, count, x, y, sx, sy, reduced);
    }

    @TargetApi(33)
    private static final class Dock implements View.OnAttachStateChangeListener, ViewTreeObserver.OnPreDrawListener {
        // mobile-x-project inserts engine.ts's tabProfile through tabFace
        // from the same revision as H5. Coordinates are CSS px, top left.
        private static final String PROGRAM =
            "uniform shader source; uniform float density;" +
            "uniform float2 uCenter; uniform float2 uHalf; uniform float4 uTab;" +
            "uniform float4 uFaceLight; uniform float2 rail;" +
            "uniform float3 page; uniform float3 track;" +
            "uniform float3 labelColor; uniform float2 labelLayout;" +
            "float2 toUv(float2 p) { return p; }" +
            // paintDock draws border-box-relative art into a client-sized
            // texture inside the 1px rail border. Offset just the front ray.
            // H5 paintDock tints the refracted label, never the base row or
            // a standalone action. The 28px icon sits above the label band.
            "float4 inkAt(float2 p, float lod) {" +
            " float2 q=p-float2(1.0);" +
            " float4 pixel=float4(source.eval(q*density));" +
            " if (pixel.a>0.0 && q.y>=rail.y+5.0 && labelLayout.y>0.0) {" +
            "   float slotIndex=floor(max(0.0,q.x-20.0)*labelLayout.x);" +
            "   if (mod(floor(labelLayout.y*exp2(-slotIndex)+0.001),2.0)>0.5) pixel.rgb=labelColor*pixel.a;" +
            " }" +
            " return pixel;" +
            "}" +
            "float3 backdrop(float2 p, float lod) {" +
            " float2 d=abs(p-rail)-rail+float2(13.0,17.0);" +
            " float r=rail.y-17.0;" +
            " float dist=length(max(d+r,float2(0.0)))-r;" +
            " return mix(track,page,smoothstep(-0.5,0.5,dist*min(density,2.0)));" +
            "}" +
            "/* MOBILE_PRO_TAB_FACE */" +
            "half4 main(float2 at) {" +
            " float4 base=float4(source.eval(at));" +
            " float2 p=at/density-uCenter;" +
            " if (abs(p.x)>uHalf.x+12.0 || abs(p.y)>uHalf.y+18.0) return half4(base);" +
            " float4 lens=tabFace(p)*min(1.0,uTab.x/0.25);" +
            " return half4(lens+base*(1.0-lens.a));" +
            "}";

        private static void setColor(RuntimeShader shader, String name, int color) {
            shader.setFloatUniform(name, (color >> 16 & 255)/255f, (color >> 8 & 255)/255f, (color & 255)/255f);
        }

        private static final WeakHashMap<View, Dock> active = new WeakHashMap<>();
        private final AtomicReference<Runnable> pending = new AtomicReference<>();
        private RuntimeShader shader;
        private volatile boolean failed;
        private boolean applied, moved;
        private float start;

        private void drawLatest() {
            Runnable latest = pending.getAndSet(null);
            if (latest != null) latest.run();
        }

        // Vapor may post a frame during layout, after this traversal's
        // Handler callbacks. Consume it before drawing rather than waiting
        // a second refresh. The queued callback then sees an empty slot.
        @Override public boolean onPreDraw() {
            if (pending.get() != null) drawLatest();
            return true;
        }

        private WeakReference<View> rail;

        private void resetRail() {
            View bar = rail == null ? null : rail.get();
            rail = null;
            if (bar == null) return;
            bar.setTranslationX(0f);
            bar.setTranslationY(0f);
            bar.setScaleX(1f);
            bar.setScaleY(1f);
        }

        static int update(View ink, View bar, float width, float center, float w, float h,
                float up, float zoom, float dark, float size, float railHeight, int page, int track,
                int label, int labels, int count, float x, float y, float sx, float sy, boolean reduced) {
            Handler handler = ink.getHandler();
            if (handler == null) return reduced ? 0 : -1;
            Dock effect;
            synchronized (active) {
                effect = active.computeIfAbsent(ink, key -> new Dock());
            }
            Runnable apply = () -> {
                final boolean inactive = width <= 0 || reduced || !ink.isAttachedToWindow();
                // A new route can prepare this same host before the UI thread
                // drains a pending clear. An empty lens must clear old ink even
                // if its prepare operation superseded the explicit clear.
                if (inactive || w <= 0 || h <= 0) {
                    effect.resetRail();
                    if (effect.applied) ink.setRenderEffect(null);
                    effect.applied = false;
                    if (inactive) return;
                }
                if (effect.failed || ink.getWidth() <= 0) return;
                try {
                    if (effect.shader == null) {
                        ink.addOnAttachStateChangeListener(effect);
                        if (!ink.isHardwareAccelerated()) {
                            effect.failed = true;
                            return;
                        }
                        effect.shader = new RuntimeShader(PROGRAM);
                        ink.getViewTreeObserver().addOnPreDrawListener(effect);
                        Log.d("ProGlass", "Dock shader prepared");
                    }
                    // Prepare at mount without filtering or rasterizing any
                    // foreground until a gesture actually raises the lens.
                    if (w <= 0 || h <= 0) return;
                    // 20 px from the outer texture edge to the first slot.
                    // H5 paints inside the rail's 1 px border.
                    float density = ink.getWidth() / (width + 40);
                    float halfHeight = railHeight / 2 + 16;
                    effect.shader.setFloatUniform("density", density);
                    effect.shader.setFloatUniform("rail", width/2 + 20, halfHeight);
                    effect.shader.setFloatUniform("uCenter", center + 21, halfHeight);
                    effect.shader.setFloatUniform("uHalf", w/2, h/2);
                    effect.shader.setFloatUniform("uTab", up, size, zoom, dark);
                    if (dark == 1) effect.shader.setFloatUniform("uFaceLight", .275f, .0825f, .46f, 0f);
                    else effect.shader.setFloatUniform("uFaceLight", .198f, .099f, .38f, .3f);
                    setColor(effect.shader, "page", page);
                    setColor(effect.shader, "track", track);
                    setColor(effect.shader, "labelColor", label);
                    effect.shader.setFloatUniform("labelLayout", count / width, label < 0 ? 0f : (float) labels);
                    ink.setRenderEffect(RenderEffect.createRuntimeShaderEffect(effect.shader, "source"));
                    // Both transforms must reach the compositor together. A Vapor
                    // style commit can otherwise arrive after the release shader.
                    if (effect.rail == null || effect.rail.get() != bar) {
                        effect.resetRail();
                        effect.rail = new WeakReference<>(bar);
                    }
                    bar.setTranslationX(x * density);
                    bar.setTranslationY(y * density);
                    bar.setScaleX(sx);
                    bar.setScaleY(sy);
                    if (!effect.applied) {
                        effect.applied = true;
                        effect.start = center;
                        effect.moved = false;
                        Log.d("ProGlass", "Dock attached");
                    } else if (!effect.moved && Math.abs(center - effect.start) > 1) {
                        effect.moved = true;
                        Log.d("ProGlass", "Dock moved");
                    }
                } catch (RuntimeException error) {
                    effect.failed = true;
                    effect.resetRail();
                    effect.applied = false;
                    ink.setRenderEffect(null);
                    Log.w("ProGlass", "Using the dock transform fallback", error);
                }
            };
            // While JS is ahead of the UI thread, discarding stale callbacks
            // one by one can starve the display for an entire drag. Queue a
            // single draw and let it take the newest frame (including clear).
            boolean queued = effect.pending.getAndSet(apply) != null;
            if (handler.getLooper().isCurrentThread()) effect.drawLatest();
            else if (!queued && !handler.post(effect::drawLatest)) {
                effect.pending.set(null);
                return -1;
            }
            return reduced ? 0 : effect.failed ? -1 : 1;
        }

        @Override public void onViewDetachedFromWindow(View ink) {
            resetRail();
            ink.setRenderEffect(null);
            ViewTreeObserver observer = ink.getViewTreeObserver();
            if (observer.isAlive()) observer.removeOnPreDrawListener(this);
            ink.removeOnAttachStateChangeListener(this);
            pending.set(null);
            synchronized (active) { active.remove(ink); }
        }
        @Override public void onViewAttachedToWindow(View ink) {}
    }

    @TargetApi(33)
    private static final class Lens implements ViewTreeObserver.OnPreDrawListener, View.OnAttachStateChangeListener {
        // Signed distance to a capsule. The rim bends samples towards the
        // optical centre, fading to the untouched image on either side.
        private static final String AGSL =
            "uniform shader source; uniform float4 box; " +
            "half4 main(float2 p) {" +
            " float2 q=p-box.xy; float r=box.w;" +
            " float2 axis=float2(clamp(q.x, -box.z+r, box.z-r),0.0);" +
            " float2 n=(q-axis)/r; float t=length(n);" +
            " if(t>=1.0) return source.eval(p);" +
            " float edge=smoothstep(0.54,0.91,t)*(1.0-smoothstep(0.91,1.0,t));" +
            " float2 uv=p-n*r*0.16*edge-q*0.045*(1.0-smoothstep(0.45,1.0,t));" +
            " half4 c=source.eval(uv);" +
            " return half4(mix(c.rgb,half3(c.a),half(edge*max(0.0,-n.y)*0.22)),c.a);" +
            "}";
        final View bar, indicator;
        final RuntimeShader shader = new RuntimeShader(AGSL);
        final int[] origin = new int[2], point = new int[2];
        float x, y, w, h;

        Lens(View bar, View indicator) {
            this.bar = bar;
            this.indicator = indicator;
            bar.getViewTreeObserver().addOnPreDrawListener(this);
            indicator.addOnAttachStateChangeListener(this);
            bar.invalidate();
        }

        @Override public boolean onPreDraw() {
            if (indicator.getWidth() <= 0 || indicator.getHeight() <= 0) return true;
            bar.getLocationInWindow(origin);
            indicator.getLocationInWindow(point);
            float width = indicator.getWidth() * indicator.getScaleX();
            float height = indicator.getHeight() * indicator.getScaleY();
            float left = point[0] - origin[0], top = point[1] - origin[1];
            if (x == left && y == top && w == width && h == height) return true;
            if (w == 0) Log.d("ProGlass", "AGSL dock attached " + width + "x" + height);
            x = left; y = top; w = width; h = height;
            try {
                shader.setFloatUniform("box", x+w/2, y+h/2, w/2, Math.min(w,h)/2);
                bar.setRenderEffect(RenderEffect.createRuntimeShaderEffect(shader, "source"));
            } catch (RuntimeException e) {
                Log.w("ProGlass", "Disabled unsupported shader", e);
                dispose();
            }
            return true;
        }

        void dispose() {
            bar.getViewTreeObserver().removeOnPreDrawListener(this);
            indicator.removeOnAttachStateChangeListener(this);
            bar.setRenderEffect(null);
        }
        @Override public void onViewAttachedToWindow(View v) {}
        @Override public void onViewDetachedFromWindow(View v) { dispose(); }
    }
}
