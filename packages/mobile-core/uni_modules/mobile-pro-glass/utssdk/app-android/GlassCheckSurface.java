package uts.sdk.modules.mobileProGlass;

import android.annotation.TargetApi;
import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.RuntimeShader;
import android.graphics.drawable.Drawable;
import android.view.View;

/**
 * Android backing for MobileCheckbox. The shared spring and checkLens provide
 * the shape at every frame. Only the check and its own well are refracted.
 * Optical model adapted from Liquid Glass (MIT, see vendor/liquid-glass/LICENSE).
 */
public final class GlassCheckSurface {
    private GlassCheckSurface() {}

    public static int update(View host, float progress, float size, float radius, float bevel, float refraction,
            float opacity, float softness, float offset, float x, float y, float strength, int brand, int ink, int well) {
        int status = GlassEffect.foregroundStatus(host);
        if (status != 1) return status;
        return Lens.update(host, progress, size, radius, bevel, refraction, opacity, softness, offset, x, y,
                strength, brand, ink, well);
    }

    @TargetApi(33)
    private static final class Lens extends Drawable {
        // The same 180 x 260 coordinate system, mark path, edge lighting and
        // directional shadow as glass-track-optics and glass-track-raster.
        private static final String PROGRAM =
                "uniform float2 extent;\n" +
                "uniform float4 lens;\n" +
                "uniform float3 shadow;\n" +
                "uniform float3 touch;\n" +
                "uniform float3 brand;\n" +
                "uniform float3 ink;\n" +
                "uniform float3 well;\n" +
                "uniform float progress;\n" +
                "\n" +
                "float sd(float2 p) {\n" +
                "    float2 q = abs(p) - lens.x + lens.y;\n" +
                "    return length(max(q,float2(0.0))) + min(max(q.x,q.y),0.0) - lens.y;\n" +
                "}\n" +
                "float segment(float2 p, float2 a, float2 b) {\n" +
                "    float2 v = b-a;\n" +
                "    return length(p-a-v*clamp(dot(p-a,v)/max(0.001,dot(v,v)),0.0,1.0));\n" +
                "}\n" +
                "float mark(float2 p, float aa) {\n" +
                "    float2 a=float2(-27.0,2.0), b=float2(-8.0,20.0), c=float2(29.0,-20.0);\n" +
                "    float shortLen=length(b-a);\n" +
                "    float t=(shortLen+length(c-b))*progress;\n" +
                "    float d=segment(p,a,mix(a,b,min(1.0,t/shortLen)));\n" +
                "    if(t>shortLen) d=min(d,segment(p,b,mix(b,c,(t-shortLen)/length(c-b))));\n" +
                "    return (1.0-smoothstep(6.5-aa,6.5+aa,d))*smoothstep(0.02,0.12,progress);\n" +
                "}\n" +
                "half4 main(float2 pixel) {\n" +
                "    float u=extent.x/180.0;\n" +
                "    float2 p=(pixel-extent*float2(0.5,90.0/260.0))/u;\n" +
                "    float d=sd(p);\n" +
                "    float aa=max(0.24,0.78/u);\n" +
                "    float mask=1.0-smoothstep(-aa,aa,d);\n" +
                "    float2 v=float2(sd(p+float2(1.25,0.0)),sd(p+float2(0.0,1.25)))-d;\n" +
                "    v=v/max(0.0001,length(v));\n" +
                "    float2 n=p/lens.x;\n" +
                "    float sh1=1.0-smoothstep(-6.0,shadow.y,sd(p-float2(0.0,shadow.z)));\n" +
                "    float sh2=1.0-smoothstep(-10.0,1.5*shadow.y,sd(p-float2(0.0,shadow.z*1.6)));\n" +
                "    float depth=(sh1+sh2)*shadow.x*(0.08+0.92*smoothstep(-0.1,0.9,n.y));\n" +
                "    float shadowAlpha=depth*smoothstep(-4.0,14.0,d)*smoothstep(0.0,14.0,90.0-abs(p.x));\n" +
                "    float up=max(0.0,-v.y), down=max(0.0,v.y), left=max(0.0,-v.x), right=max(0.0,v.x);\n" +
                "    float z=d/lens.z;\n" +
                "    float edge=smoothstep(-0.35,0.0,z);\n" +
                "    float band=(z+0.45)/0.26;\n" +
                "    float shade=(1.0-smoothstep(-0.19,-0.024,z)*(up+0.6*left+0.3*right+0.15*down)*0.22)\n" +
                "        *(1.0-smoothstep(-0.73,-0.13,z)*left*0.20)\n" +
                "        *(1.0-exp(-band*band)*(0.9*right+0.5*up+0.4*left+0.3*down)*0.15);\n" +
                "    float reflection=(1.0-smoothstep(-0.05,0.75,n.y))*(1.0-0.12*n.x)*0.18+0.02;\n" +
                "    float rw=max(1.0,1.1/u);\n" +
                "    float rim=(1.0-smoothstep(0.0,rw*1.6,abs(d+rw*1.8)))*\n" +
                "        (0.90*right*right*exp(-p.y*p.y/900.0)+0.20*down*down+0.55*left*left)*0.55;\n" +
                "    float3 rimColor=mix(float3(1.0),mix(float3(0.82,0.9,1.08),float3(1.2,0.95,0.78),\n" +
                "        1.0-smoothstep(-0.5,0.1,n.x)),down*0.6);\n" +
                "    rimColor=mix(rimColor,float3(0.12,0.6,1.2),left*0.85);\n" +
                "    float2 sampleAt=p-v*lens.w*pow(edge,1.6);\n" +
                "    float3 pigment=mix(well,brand,progress);\n" +
                "    pigment=mix(pigment,ink,progress*mark(sampleAt,aa+0.9));\n" +
                "    float3 color=pigment*pow(max(float3(0.0),shade*(1.0-reflection*float3(1.0,1.0,0.72))),float3(0.454545));\n" +
                "    color+=rimColor*rim+float3(1.0,0.92,0.86)*0.08*down*smoothstep(-0.045,0.0,z);\n" +
                "    color=mix(color,float3(1.0),touch.z*max(0.0,1.0-length(p-touch.xy)/(lens.x*1.8)));\n" +
                "    return half4(clamp(color,0.0,1.0)*mask,mask+(1.0-pow(1.0-shadowAlpha,0.454545))*(1.0-mask));\n" +
                "}\n";

        private final RuntimeShader shader = new RuntimeShader(PROGRAM);
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);

        private Lens() { paint.setShader(shader); }

        private void color(String name, int rgb) {
            shader.setFloatUniform(name, ((rgb >> 16) & 255) / 255f, ((rgb >> 8) & 255) / 255f, (rgb & 255) / 255f);
        }

        static int update(View host, float progress, float size, float radius, float bevel, float refraction,
                float opacity, float softness, float offset, float x, float y, float strength, int brand, int ink, int well) {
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
                lens.shader.setFloatUniform("lens", size, radius, bevel, refraction);
                lens.shader.setFloatUniform("shadow", opacity, softness, offset);
                lens.shader.setFloatUniform("touch", x, y, strength);
                lens.shader.setFloatUniform("progress", progress);
                lens.color("brand", brand);
                lens.color("ink", ink);
                lens.color("well", well);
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
