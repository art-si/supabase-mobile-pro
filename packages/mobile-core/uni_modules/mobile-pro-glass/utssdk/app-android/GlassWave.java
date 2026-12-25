// AGSL adaptation of Distortion Waves 0.1.0 via liquid-glass.
// MIT License. Copyright (c) 2026 Jakub Antalik.
// Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
// associated documentation files (the "Software"), to deal in the Software without restriction,
// including without limitation the rights to use, copy, modify, merge, publish, distribute,
// sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions: The above copyright notice and this
// permission notice shall be included in all copies or substantial portions of the Software.
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT
// NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
// NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
// DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

package uts.sdk.modules.mobileProGlass;

import android.animation.ValueAnimator;
import android.annotation.TargetApi;
import android.graphics.RenderEffect;
import android.graphics.RuntimeShader;
import android.os.Build;
import android.util.Log;
import android.view.View;
import java.util.WeakHashMap;

/** Live refraction confined to the workspace RenderNode. No bitmap or screen capture. */
public final class GlassWave {
    private GlassWave() {}

    public static int update(View host, float width, float x, float y, float spine,
            float radius, float squash, float time, float swell, float tilt, float hold,
            float amplitude, float lensWidth, float gravity, float aberration, float blur) {
        boolean reduced = Build.VERSION.SDK_INT >= 26 && !ValueAnimator.areAnimatorsEnabled();
        if (Build.VERSION.SDK_INT < 33) return reduced ? 0 : -1;
        host.post(() -> {
            if (width <= 0 || reduced || !host.isAttachedToWindow()) {
                Wave.remove(host);
                return;
            }
            Wave.draw(host, width, x, y, spine, radius, squash, time, swell, tilt,
                    hold, amplitude, lensWidth, gravity, aberration, blur);
        });
        return reduced ? 0 : 1;
    }

    @TargetApi(33)
    private static final class Wave implements View.OnAttachStateChangeListener {
        // Accessed only by the host's UI thread. Values have no reference to their key.
        private static final WeakHashMap<View, Wave> active = new WeakHashMap<>();
        // Field and asymmetric lens adapted from liquid-glass/glass-wave-renderer.ts
        // (Distortion Waves, MIT notice above).
        private static final String PROGRAM =
            "uniform shader source; uniform float4 shape, lens, motion, axis;" +
            "half4 main(float2 p) {" +
            " float2 raw = p / axis.z - shape.xy;" +
            " float2 q = float2(dot(raw,axis.xy), dot(raw, float2(-axis.y,axis.x)));" +
            " float mx = q.x * motion.x;" +
            " float2 v = float2(max(abs(mx) - shape.z, 0.0), q.y);" +
            " float l = max(length(v), 0.001);" +
            " float2 grad = float2(v.x * sign(q.x) * motion.x,v.y) / l;" +
            " float g = max(length(grad),0.001);" +
            " float a = motion.w > 0.0 ? atan(q.y,q.x + 0.0001) : mx * 0.0058;" +
            " float2 phase = motion.w > 0.0 ? float2(2.0,3.0) : float2(1.0,2.1);" +
            " float bend = 0.62*sin(phase.x*a+motion.y*1.1) + 0.38*sin(phase.y*a-motion.y*1.5+1.7);" +
            " float d = (l - shape.w)/g + motion.z*bend;" +
            " float u = d / (lens.y * (d > 0.0 ? 0.85 : 1.5));" +
            " float lift = exp(-u*u);" +
            " float2 n = float2(axis.x*grad.x-axis.y*grad.y, dot(axis.yx,grad))/g;" +
            " float r = max(length(raw),1.0);" +
            " float held = motion.w > 0.0 ? smoothstep(motion.w*0.9,motion.w*1.8,r) : 1.0;" +
            " float2 swollen = n*lens.x*lift*held;" +
            " float2 pull = (raw/r)*lens.z*held;" +
            " float2 shift = (swollen - pull*exp(-r/900.0))*axis.z;" +
            " float2 at = p - shift;" +
            " float2 offset = (swollen-pull*exp(-r/240.0))*axis.z*lens.w*0.35;" +
            " half4 base = source.eval(at);" +
            " base.r = source.eval(at+offset).r; base.b = source.eval(at-offset).b;" +
            " float2 blur = n * axis.w * axis.z * lift * held * 0.36;" +
            " return base * 0.6 + (source.eval(at+blur) + source.eval(at-blur)) * 0.2;" +
            "}";
        private RuntimeShader shader;
        private boolean applied;

        static void draw(View host, float width, float x, float y, float spine, float radius,
                float squash, float time, float swell, float tilt, float hold, float amplitude,
                float lensWidth, float gravity, float aberration, float blur) {
            if (!host.isHardwareAccelerated() || host.getWidth() == 0) return;
            Wave wave = active.get(host);
            try {
                if (wave == null) {
                    wave = new Wave();
                    active.put(host, wave);
                    host.addOnAttachStateChangeListener(wave);
                    wave.shader = new RuntimeShader(PROGRAM);
                }
                RuntimeShader shader = wave.shader;
                if (shader == null) return;
                shader.setFloatUniform("shape", x, y, spine, radius);
                shader.setFloatUniform("motion", squash, time, swell, hold);
                shader.setFloatUniform("lens", amplitude, lensWidth, gravity, aberration);
                shader.setFloatUniform("axis", (float)Math.cos(tilt), (float)Math.sin(tilt), host.getWidth()/width, blur);
                host.setRenderEffect(RenderEffect.createRuntimeShaderEffect(shader, "source"));
                if (!wave.applied) Log.d("ProGlass", "Wave attached");
                wave.applied = true;
            } catch (RuntimeException error) {
                if (wave != null) {
                    wave.shader = null;
                    if (wave.applied) host.setRenderEffect(null);
                    wave.applied = false;
                }
                Log.w("ProGlass", "Using the material wave", error);
            }
        }

        static void remove(View host) {
            Wave wave = active.remove(host);
            if (wave == null) return;
            if (wave.applied) host.setRenderEffect(null);
            host.removeOnAttachStateChangeListener(wave);
        }
        @Override public void onViewDetachedFromWindow(View host) { remove(host); }
        @Override public void onViewAttachedToWindow(View host) {}
    }
}
