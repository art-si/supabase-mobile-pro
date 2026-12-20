package uts.sdk.modules.mobileProGlass;

import android.animation.ValueAnimator;
import android.annotation.TargetApi;
import android.graphics.RenderEffect;
import android.graphics.RuntimeShader;
import android.os.Build;
import android.util.Log;
import android.view.View;
import android.view.ViewTreeObserver;
import java.lang.ref.WeakReference;
import java.util.WeakHashMap;

public final class GlassEffect {
    // The observer belongs to the views, never to a process-wide Activity.
    private static final WeakHashMap<View, WeakReference<Lens>> bindings = new WeakHashMap<>();

    public static int bind(View bar, View indicator, boolean enabled) {
        if (Build.VERSION.SDK_INT >= 33) {
            bar.post(() -> {
                WeakReference<Lens> ref = bindings.remove(bar);
                Lens old = ref == null ? null : ref.get();
                if (old != null) old.dispose();
                if (!enabled || !bar.isAttachedToWindow() || !bar.isHardwareAccelerated()) return;
                try {
                    Lens next = new Lens(bar, indicator);
                    bindings.put(bar, new WeakReference<>(next));
                } catch (RuntimeException e) {
                    Log.w("ProGlass", "Using the material fallback", e);
                }
            });
        }
        return Build.VERSION.SDK_INT >= 26 && !ValueAnimator.areAnimatorsEnabled() ? 0 : 1;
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
