package uts.sdk.modules.mobileProGlass;

import android.annotation.TargetApi;
import android.graphics.Bitmap;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ColorFilter;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.RuntimeShader;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.view.View;

/** A repeatable strip of the badge's own text. Its translucent paint composites
 * over the actual card. No screen, parent surface or editor is ever sampled. */
public final class GlassBadgeSurface {
    private GlassBadgeSurface() {}

    public static int update(View host, String label, int paint, int ink, int dot, float tint,
                             float phase, boolean still) {
        if (Build.VERSION.SDK_INT < 23 || label.isEmpty()) return -1;
        if (!host.isAttachedToWindow() || host.getWidth() <= 0 || host.getHeight() <= 0) return 0;
        Drawable prior = host.getForeground();
        final Tape tape = prior instanceof Tape ? (Tape) prior : new Tape(host);
        boolean posted = host.post(() -> {
            if (!host.isAttachedToWindow()) return;
            tape.prepare(label, paint, ink, dot, tint, still, host.getHeight());
            tape.phase = phase;
            if (host.getForeground() != tape) host.setForeground(tape);
            tape.invalidateSelf();
        });
        return posted ? (prior == tape ? 1 : 0) : -1;
    }

    private static final class Tape extends Drawable {
        final Paint brush = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        final Matrix matrix = new Matrix();
        final Lens lens;
        BitmapShader strip;
        String label;
        float phase;
        boolean still;
        int period, paint, ink, dot, height;

        Tape(View host) {
            Lens effect = null;
            if (GlassEffect.foregroundStatus(host) == 1) {
                try {
                    effect = new Lens();
                } catch (RuntimeException unsupported) {
                    // Some graphics drivers do not accept RuntimeShader. The
                    // same strip still scrolls inside a rounded clipping path.
                    android.util.Log.w("MobileProGlass", "Badge shader unavailable", unsupported);
                }
            }
            lens = effect;
        }

        void prepare(String text, int fill, int color, int mark, float opacity, boolean reduced, int h) {
            int base = (Math.round(Math.min(1f, Math.max(0f, opacity)) * 255) << 24) | fill;
            if (text.equals(label) && paint == base && color == ink && mark == dot
                    && still == reduced && height == h) return;
            float scale = h / 56f;
            Paint pen = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
            pen.setTextSize(12 * scale);
            Typeface sans = Typeface.create("sans-serif-medium", Typeface.NORMAL);
            pen.setTypeface(Build.VERSION.SDK_INT >= 28 ? Typeface.create(sans, 600, false) : sans);
            period = Math.min(4096, Math.max(1, Math.round(pen.measureText(text) + 12 * scale)));
            int size = Math.max(1, Math.round(22 * scale));
            Bitmap tile = Bitmap.createBitmap(period, size, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(tile);
            canvas.drawColor(base);
            pen.setColor(color | Color.BLACK);
            float mid = size * .5f + .5f * scale;
            canvas.drawText(text, 6 * scale, mid - (pen.ascent() + pen.descent()) * .5f, pen);
            if (!reduced) {
                pen.setColor(mark | Color.BLACK);
                float r = 2 * scale;
                canvas.drawRect(0, mid - r, r, mid + r, pen);
                canvas.drawRect(period - r, mid - r, period, mid + r, pen);
            }
            strip = new BitmapShader(tile, reduced ? Shader.TileMode.CLAMP : Shader.TileMode.REPEAT, Shader.TileMode.CLAMP);
            if (lens != null) lens.bind(brush, strip);
            else brush.setShader(strip);
            label = text; paint = base; ink = color; dot = mark; still = reduced; height = h;
        }

        @Override public void draw(Canvas canvas) {
            if (getBounds().isEmpty() || strip == null) return;
            float w = getBounds().width(), h = getBounds().height(), scale = h / 56f;
            float center = still ? period * .5f : w * .5f - 6 * scale + phase * period;
            if (lens != null && canvas.isHardwareAccelerated()) {
                lens.draw(canvas, brush, w, h, center);
            } else {
                matrix.setTranslate(w * .5f - center, 8 * scale);
                strip.setLocalMatrix(matrix);
                brush.setShader(strip);
                canvas.drawRoundRect(6 * scale, 8 * scale, w - 6 * scale, 30 * scale,
                        11 * scale, 11 * scale, brush);
            }
        }

        @Override public void setAlpha(int alpha) { brush.setAlpha(alpha); }
        @Override public void setColorFilter(ColorFilter filter) { brush.setColorFilter(filter); }
        @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
    }

    @TargetApi(33)
    private static final class Lens {
        private final RuntimeShader shader = new RuntimeShader(
            "// Badge lens from the shared glass-track-raster.ts model, MIT (eb79ea7).\n" +
            "uniform shader strip;\n" +
            "uniform float2 extent;\n" +
            "uniform float2 advance;\n" +
            "float capsule(float2 p, float width) {\n" +
            "    p.x -= clamp(p.x, 11.0-width, width-11.0);\n" +
            "    return length(p)-11.0;\n" +
            "}\n" +
            "half4 main(float2 pixel) {\n" +
            "    float s=extent.y/56.0;\n" +
            "    float halfWidth=max(11.0,extent.x/(s*2.0)-6.0);\n" +
            "    float2 p=pixel/s-float2(extent.x/(s*2.0),19.0);\n" +
            "    float d=capsule(p,halfWidth);\n" +
            "    float aa=0.72/s;\n" +
            "    float mask=1.0-smoothstep(-aa,aa,d);\n" +
            "    float ny=p.y/11.0;\n" +
            "    float nearShade=1.0-smoothstep(-1.65,7.425,capsule(p-float2(0.0,2.97),halfWidth));\n" +
            "    float farShade=1.0-smoothstep(-2.75,11.14,capsule(p-float2(0.0,4.75),halfWidth));\n" +
            "    float shade=(nearShade+farShade)*0.1*(0.08+0.92*smoothstep(-0.1,0.9,ny));\n" +
            "    shade*=smoothstep(-1.1,3.85,d)*smoothstep(0.0,3.85,halfWidth+6.0-abs(p.x));\n" +
            "    half4 shadowInk=half4(0.0,0.0,0.0,shade);\n" +
            "    if (mask<=0.0) return shadowInk;\n" +
            "    float2 normal=float2(p.x-clamp(p.x,11.0-halfWidth,halfWidth-11.0),p.y);\n" +
            "    normal/=max(0.001,length(normal));\n" +
            "    float height=1.0-pow(clamp(-d/9.24,0.0,1.0),1.0/1.4);\n" +
            "    float z=sqrt(max(0.0,1.0-height*height));\n" +
            "    float bend=5.445*pow(1.0-smoothstep(0.0,3.234,-d),1.6);\n" +
            "    float2 samplePoint=p/(1.0+0.1*z)-normal*bend;\n" +
            "    float2 uv=samplePoint*s+float2(advance.x,advance.y);\n" +
            "    half4 ink=strip.eval(uv);\n" +
            "    float blur=1.9*(1.0-z);\n" +
            "    half4 soft=strip.eval(uv+float2(blur,0.0))+strip.eval(uv-float2(blur,0.0));\n" +
            "    ink=mix(ink,soft*0.5,0.7*(1.0-z));\n" +
            "    float up=max(0.0,-normal.y),down=max(0.0,normal.y);\n" +
            "    float east=max(0.0,normal.x),west=max(0.0,-normal.x);\n" +
            "    float hollow=1.0-smoothstep(-1.76,-0.22,d)*(up+0.6*west+0.3*east+0.15*down)*0.22;\n" +
            "    hollow*=1.0-smoothstep(-6.745,-1.2,d)*west*0.2;\n" +
            "    float depth=(d+4.158)/2.402;\n" +
            "    hollow*=1.0-exp(-depth*depth)*(0.9*east+0.5*up+0.4*west+0.3*down)*0.15;\n" +
            "    float edge=1.0-smoothstep(0.0,0.605,abs(d+0.68));\n" +
            "    float shine=edge*(0.9*east*east*exp(-p.y*p.y/68.06)+0.2*down*down+0.55*west*west)*0.55;\n" +
            "    shine+=smoothstep(0.72,0.98,1.0-z)*down*0.08;\n" +
            "    float glare=((1.0-smoothstep(-0.05,0.75,ny))*0.18+0.02)*(1.0-z);\n" +
            "    float alpha=ink.a+(1.0-ink.a)*(shine+glare);\n" +
            "    float3 surface=ink.rgb*hollow+float3(shine+glare);\n" +
            "    return mix(shadowInk,half4(min(surface,float3(alpha)),alpha),mask);\n" +
            "}\n");

        void bind(Paint paint, BitmapShader strip) {
            strip.setFilterMode(BitmapShader.FILTER_MODE_LINEAR);
            shader.setInputShader("strip", strip);
            paint.setShader(shader);
        }

        void draw(Canvas canvas, Paint paint, float w, float h, float center) {
            shader.setFloatUniform("extent", w, h);
            shader.setFloatUniform("advance", center, 11 * h / 56);
            paint.setShader(shader);
            canvas.drawRect(0, 0, w, h, paint);
        }
    }
}
