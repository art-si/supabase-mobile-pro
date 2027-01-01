package uts.sdk.modules.mobileProGlass;

import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.RadialGradient;
import android.graphics.Shader;
import android.graphics.drawable.Drawable;
import android.os.Looper;
import android.view.SurfaceView;
import android.view.TextureView;
import android.view.View;

/** One static reflection on an ordinary, non-flattened card layer. Coordinates,
 * falloff and transmission come from the shared cardLightFrame in logical px. */
public final class GlassCardLight extends Drawable {
    private final Paint face;
    private final Paint edge;
    private final float scale, squash;
    private final int faceAlpha, edgeAlpha;

    public static int update(View host, int rgb, float x, float y, float radius, float squash,
            float stop, float alpha, float edgeX, float edgeY, float edgeRadius, float edgeStop, float edgeAlpha) {
        if (host instanceof TextureView || host instanceof SurfaceView) return -1;
        if (radius <= 0 || squash <= 0) return 0;
        float scale = host.getResources().getDisplayMetrics().density;
        GlassCardLight light = new GlassCardLight(scale, rgb, x, y, radius, squash, stop, alpha,
                edgeX, edgeY, edgeRadius, edgeStop, edgeAlpha);
        if (Looper.myLooper() == Looper.getMainLooper()) host.setForeground(light);
        else if (!host.post(() -> host.setForeground(light))) return 0;
        return 1;
    }

    private GlassCardLight(float scale, int rgb, float x, float y, float radius, float squash,
            float stop, float alpha, float edgeX, float edgeY, float edgeRadius, float edgeStop, float edgeAlpha) {
        this.scale = scale;
        this.squash = squash;
        face = gradient(rgb, x, y / squash, radius, stop);
        edge = edgeRadius > 0 ? gradient(rgb, edgeX, edgeY, edgeRadius, edgeStop) : null;
        faceAlpha = Math.round(alpha * 255);
        this.edgeAlpha = Math.round(edgeAlpha * 255);
        face.setAlpha(faceAlpha);
        if (edge != null) edge.setAlpha(this.edgeAlpha);
    }

    private static Paint gradient(int rgb, float x, float y, float radius, float stop) {
        int solid = Color.BLACK | rgb, clear = 0x00ffffff & rgb;
        Paint paint = new Paint(Paint.DITHER_FLAG);
        paint.setShader(stop > 0
                ? new RadialGradient(x, y, radius, new int[]{solid, solid, clear}, new float[]{0, stop, 1}, Shader.TileMode.CLAMP)
                : new RadialGradient(x, y, radius, solid, clear, Shader.TileMode.CLAMP));
        return paint;
    }

    @Override public void draw(Canvas canvas) {
        int state = canvas.save();
        canvas.translate(getBounds().left, getBounds().top);
        canvas.scale(scale, scale);
        float width = getBounds().width() / scale, height = getBounds().height() / scale;
        int lens = canvas.save();
        canvas.scale(1, squash);
        canvas.drawRect(0, 0, width, height / squash, face);
        canvas.restoreToCount(lens);
        if (edge != null) canvas.drawRect(0, 0, width, height, edge);
        canvas.restoreToCount(state);
    }

    @Override public void setAlpha(int alpha) {
        face.setAlpha(Math.round(faceAlpha * alpha / 255f));
        if (edge != null) edge.setAlpha(Math.round(edgeAlpha * alpha / 255f));
        invalidateSelf();
    }

    @Override public void setColorFilter(ColorFilter filter) {
        face.setColorFilter(filter);
        if (edge != null) edge.setColorFilter(filter);
        invalidateSelf();
    }

    @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
}
