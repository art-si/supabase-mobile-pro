package uts.sdk.modules.mobileProGlass;

import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Picture;
import android.graphics.RadialGradient;
import android.graphics.Shader;
import android.graphics.drawable.PictureDrawable;
import android.os.Build;
import android.os.Looper;
import android.view.TextureView;
import android.view.View;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Records the shared rim painter's vector layers for a dedicated background
 * view. No SurfaceTexture, GL thread, editor contents or screen capture.
 */
public final class GlassRimSurface {
    private GlassRimSurface() {}

    public static int update(View host, float width, float height, String layers) {
        if (Build.VERSION.SDK_INT < 28 || host instanceof TextureView || layers.length() > 65536) return -1;
        int w = host.getWidth(), h = host.getHeight();
        if (!host.isAttachedToWindow() || w <= 0 || h <= 0 || !(width > 0 && height > 0)) return 0;
        try {
            JSONArray list = new JSONArray(layers);
            if (list.length() == 0 || list.length() > 96) return -1;
            Picture picture = new Picture();
            Canvas canvas = picture.beginRecording(w, h);
            try {
                canvas.scale(w / width, h / height);
                Paint paint = new Paint();
                for (int i = 0; i < list.length(); i++) drawLayer(canvas, paint, list.getJSONObject(i));
            } finally {
                picture.endRecording();
            }
            Runnable attach = () -> {
                if (host.isAttachedToWindow() && host.getWidth() == w && host.getHeight() == h) {
                    host.setForeground(new PictureDrawable(picture));
                }
            };
            if (Looper.myLooper() == Looper.getMainLooper()) attach.run();
            else if (!host.post(attach)) return 0;
            return 1;
        } catch (JSONException | RuntimeException unsupported) {
            return -1;
        }
    }

    private static float value(JSONArray a, int i) throws JSONException {
        return (float) a.getDouble(i);
    }

    private static Shader light(JSONObject fill) throws JSONException {
        JSONArray axis = fill.getJSONArray("axis");
        JSONArray stops = fill.getJSONArray("stops"), colors = fill.getJSONArray("colors");
        int[] ink = new int[colors.length()];
        float[] offsets = new float[ink.length];
        for (int i = 0; i < ink.length; i++) {
            ink[i] = colors.getInt(i);
            offsets[i] = value(stops, i);
        }
        if (axis.length() == 3) {
            return new RadialGradient(value(axis, 0), value(axis, 1), value(axis, 2), ink, offsets, Shader.TileMode.CLAMP);
        }
        return new LinearGradient(value(axis, 0), value(axis, 1), value(axis, 2), value(axis, 3),
                ink, offsets, Shader.TileMode.CLAMP);
    }

    private static void drawLayer(Canvas canvas, Paint paint, JSONObject layer) throws JSONException {
        paint.reset();
        JSONObject fill = layer.optJSONObject("fill");
        if (fill == null) paint.setColor(layer.getInt("fill"));
        else paint.setShader(light(fill));

        JSONArray rect = layer.optJSONArray("rect");
        if (rect != null) {
            // Each band already ends on a physical row. Avoid double blending.
            paint.setAntiAlias(false);
            canvas.drawRect(value(rect, 0), value(rect, 1), value(rect, 2), value(rect, 3), paint);
            return;
        }
        paint.setAntiAlias(true);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth((float) layer.getDouble("weight"));
        paint.setAlpha((int) Math.round(paint.getAlpha() * layer.getDouble("alpha")));
        JSONArray segments = layer.getJSONArray("path");
        Path path = new Path();
        for (int i = 0; i < segments.length(); i++) {
            JSONArray part = segments.getJSONArray(i);
            if (part.length() == 0) path.close();
            else if (part.length() == 2) path.lineTo(value(part, 0), value(part, 1));
            else {
                float x = value(part, 0), y = value(part, 1), r = value(part, 2);
                path.arcTo(x - r, y - r, x + r, y + r, value(part, 3), value(part, 4), i == 0);
            }
        }
        canvas.drawPath(path, paint);
    }
}
