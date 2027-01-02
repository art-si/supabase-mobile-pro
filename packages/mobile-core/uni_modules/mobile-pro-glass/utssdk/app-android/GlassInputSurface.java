package uts.sdk.modules.mobileProGlass;

import android.annotation.TargetApi;
import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.RuntimeShader;
import android.graphics.drawable.Drawable;
import android.view.View;

/** A transparent, non-interactive layer behind the editor. Receives geometry only. */
public final class GlassInputSurface {
    private GlassInputSurface() {}

    public static int update(View host, float pull, float softness, float cross, int style, boolean dark) {
        int status = GlassEffect.foregroundStatus(host);
        if (status != 1) return status;
        return Lens.update(host, pull, softness, cross, style, dark);
    }

    @TargetApi(33)
    private static final class Lens extends Drawable {
        // GlassLayer's rounded body and smooth union with one stationary droplet.
        // Insets in dp are shared with MobileGlassInputLayer. No screen buffer or
        // editor texture is sampled, including when the field contains a password.
        private static final String PROGRAM =
            "uniform float2 extent; uniform float density; uniform float3 shape;\n" +
            "uniform float dark; uniform float style;\n" +
            "float body(float2 p, float halfSpan, float r) {\n" +
            "  float h=2.0*r; float end=halfSpan-h*shape.x;\n" +
            "  float a=length(float2(p.x-clamp(p.x,-halfSpan,end),p.y))-r;\n" +
            "  if (shape.x<0.001) return a;\n" +
            "  float b=length(p-float2(halfSpan,0.0))-r;\n" +
            "  float k=max(0.001,shape.y*h);\n" +
            "  float t=clamp(0.5+0.5*(b-a)/k,0.0,1.0);\n" +
            "  return mix(b,a,t)-k*t*(1.0-t);\n" +
            "}\n" +
            "half4 over(half4 a, half3 color, float alpha) {\n" +
            "  half opacity=half(clamp(alpha,0.0,1.0));\n" +
            "  return a*(1.0-opacity)+half4(color*opacity,opacity);\n" +
            "}\n" +
            "half4 main(float2 pixel) {\n" +
            "  float2 p=(pixel-extent*0.5)/density+float2(0.0,4.0);\n" +
            "  float r=max(1.0,extent.y*0.5/density-16.0);\n" +
            "  float span=max(0.0,extent.x*0.5/density-12.0-r);\n" +
            "  float a=body(p,span,r); float aa=0.65/density;\n" +
            "  float raised=step(0.5,style);\n" +
            "  float sd=max(0.0,body(p-float2(0.0,4.2),span,r));\n" +
            "  float shadow=exp(-sd*sd/38.0)*mix(0.031,0.052,raised)*smoothstep(-1.0,1.0,a);\n" +
            "  half4 ink=over(half4(0.0),half3(0.045,0.058,0.12),shadow);\n" +
            "  float fill=1.0-smoothstep(-aa,aa,a);\n" +
            "  half3 paper=mix(half3(1.0),half3(0.17,0.17,0.19),half(dark));\n" +
            "  ink=over(ink,paper,fill*mix(mix(0.22,0.46,raised),0.88,dark));\n" +
            "  float edge=exp(-abs(a)*0.32);\n" +
            "  float light=0.5-0.5*clamp(p.y/r,-1.0,1.0);\n" +
            "  ink=over(ink,half3(1.0),edge*fill*(0.08+0.26*raised)*(1.0-0.64*dark));\n" +
            "  float recess=exp(-abs(a+2.8)*0.32)*fill*light*raised*(1.0-dark);\n" +
            "  ink=over(ink,half3(0.07,0.09,0.13),0.025*recess);\n" +
            "  float rim=1.0-smoothstep(0.26,0.46+aa,abs(a-0.36));\n" +
            "  ink=over(ink,half3(0.05,0.07,0.11),rim*(1.0-raised)*(0.057+light*0.012));\n" +
            // The visible highlight sits just inside the 48dp hit area.
            "  float glint=1.0-smoothstep(0.32,0.84+aa,abs(a+1.84));\n" +
            "  ink=over(ink,half3(1.0),glint*raised*(0.88-0.33*light)*(1.0-0.76*dark));\n" +
            "  if (shape.z>0.001) {\n" +
            "    float2 d=abs(p-float2(span,0.0));\n" +
            "    float s=0.4+0.6*shape.z; float blur=6.0*(1.0-shape.z);\n" +
            // The web close glyph has two flat-ended strokes, each 1.4dp thick.
            "    float dist=max(abs(d.x-d.y)*0.70710678-0.70*s,(d.x+d.y-10.4*s)*0.70710678);\n" +
            "    float line=1.0-smoothstep(-aa,aa+blur,dist);\n" +
            "    ink=over(ink,mix(half3(0.08,0.11,0.17),half3(1.0),half(dark)),line*0.70*shape.z/(1.0+blur));\n" +
            "  }\n" +
            "  return ink;\n" +
            "}";

        private final RuntimeShader shader = new RuntimeShader(PROGRAM);
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);

        private Lens() { paint.setShader(shader); }

        static int update(View host, float pull, float softness, float cross, int style, boolean dark) {
            // The UTS call may originate off the main thread. Compile before
            // accepting the first frame so unsupported GPUs retain the fallback.
            final Lens lens;
            final boolean attached;
            try {
                // Vapor owns the background and can replace it after the first layout.
                // This empty, non-interactive view reserves its foreground for the lens.
                Drawable surface = host.getForeground();
                attached = surface instanceof Lens;
                lens = attached ? (Lens) surface : new Lens();
            } catch (RuntimeException unavailable) {
                return -1;
            }
            boolean scheduled = host.post(() -> {
                if (!host.isAttachedToWindow()) return;
                lens.shader.setFloatUniform("density", host.getResources().getDisplayMetrics().density);
                lens.shader.setFloatUniform("shape", pull, softness, cross);
                lens.shader.setFloatUniform("style", (float) style);
                lens.shader.setFloatUniform("dark", dark ? 1f : 0f);
                if (host.getForeground() != lens) host.setForeground(lens);
                lens.invalidateSelf();
            });
            // The caller retains the ordinary control until the UI thread has installed the lens.
            return scheduled ? (attached ? 1 : 0) : -1;
        }

        @Override public void draw(Canvas canvas) {
            if (getBounds().isEmpty() || !canvas.isHardwareAccelerated()) return;
            shader.setFloatUniform("extent", (float) getBounds().width(), (float) getBounds().height());
            canvas.drawRect(getBounds(), paint);
        }
        @Override public void setAlpha(int alpha) { paint.setAlpha(alpha); }
        @Override public void setColorFilter(ColorFilter filter) { paint.setColorFilter(filter); }
        @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
    }
}
