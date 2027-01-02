package uts.sdk.modules.uniMapAmap

import android.graphics.Point
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import com.amap.api.maps.CameraUpdateFactory
import com.amap.api.maps.Projection
import com.amap.api.maps.TextureMapView
import com.amap.api.maps.model.LatLng
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.tan

/** Use the current SDK projection, including tilt and fractional zoom.
 * The supplied view belongs to one map element, never the entire activity. */
object MobileMapProjection {
    private fun surface(view: View): TextureMapView? {
        if (view is TextureMapView) return view
        if (view is ViewGroup) {
            for (i in 0 until view.childCount) surface(view.getChildAt(i))?.let { return it }
        }
        return null
    }

    private fun read(root: View, inverse: Boolean, first: Double, second: Double): String {
        if (!root.isAttachedToWindow || !first.isFinite() || !second.isFinite()) return ""
        val view = surface(root) ?: return ""
        if (view.width <= 0 || view.height <= 0) return ""
        val density = view.resources.displayMetrics.density.toDouble()
        val projection = view.map?.projection ?: return ""
        if (inverse) {
            val pixel = Point((first * density).roundToInt(), (second * density).roundToInt() - view.top)
            val position = projection.fromScreenLocation(pixel) ?: return ""
            return "${position.longitude},${position.latitude}"
        }
        val target = LatLng(second, first)
        val origin = projection.toScreenLocation(target) ?: return ""
        val pixel = nearestPixel(projection, origin, target)
        return "${pixel.x / density},${(pixel.y + view.top) / density}"
    }

    // The SDK truncates a projected point. A pixel just released by the user
    // can come back one physical pixel above or to the left. Compare the four
    // corners with the actual inverse projection so repeated drags don't drift.
    private fun nearestPixel(projection: Projection, origin: Point, target: LatLng): Point {
        val scale = cos(Math.toRadians(target.latitude))
        var best = origin
        var distance = Double.POSITIVE_INFINITY
        for (dy in 0..1) for (dx in 0..1) {
            val pixel = Point(origin.x + dx, origin.y + dy)
            val position = projection.fromScreenLocation(pixel) ?: continue
            val x = (position.longitude - target.longitude) * scale
            val y = position.latitude - target.latitude
            val squared = x * x + y * y
            if (squared < distance) {
                best = pixel
                distance = squared
                if (distance == 0.0) return best
            }
        }
        return best
    }

    // Measure the horizontal span through the optical centre, which is
    // independent of pitch. AMap interpolates the visible distance between
    // successive zoom levels. Solve for that fraction in a single camera move.
    fun fitZoom(root: View, requested: Double, lng: Double, lat: Double) {
        if (requested !in 3.0..20.0 || !lng.isFinite() || !lat.isFinite()) return
        root.handler?.post {
            if (!root.isAttachedToWindow) return@post
            val view = surface(root) ?: return@post
            val map = view.map ?: return@post
            val current = map.cameraPosition ?: return@post
            if (abs(current.zoom - requested) > 0.01 || abs(current.bearing) > 0.01f ||
                abs(current.target.longitude - lng) > 0.00005 ||
                abs(current.target.latitude - lat) > 0.00005) return@post
            val projection = map.projection ?: return@post
            val row = view.height / 2
            val step = view.width / 4
            if (step == 0 || row == 0) return@post
            val west = projection.fromScreenLocation(Point(step, row)) ?: return@post
            val east = projection.fromScreenLocation(Point(3 * step, row)) ?: return@post
            val expected = 2 * step * 360.0 / (view.resources.displayMetrics.density * 256.0 * 2.0.pow(requested))
            val ratio = expected / (east.longitude - west.longitude)
            if (ratio !in 0.5..2.0 || abs(1 - ratio) < 0.001) return@post
            val fraction = (1 - ratio) * (if (ratio < 1) 2 else 1)
            val fit = (requested + fraction).coerceIn(3.0, 20.0)
            map.moveCamera(CameraUpdateFactory.zoomTo(fit.toFloat()))
        }
    }

    private val resize = View.OnLayoutChangeListener { host, _, top, _, bottom, _, oldTop, _, oldBottom ->
        if (bottom - top != oldBottom - oldTop) host.post {
            // The host can still be laying out the old surface in this pass.
            // Do not overwrite a reversal made while the resize was posted.
            if (!host.isAttachedToWindow) return@post
            val view = surface(host) ?: return@post
            val params = view.layoutParams as? FrameLayout.LayoutParams ?: return@post
            if (params.topMargin < 0) fitPerspective(view, true)
        }
    }

    // Setting pitch in the same frame as a texture resize lets AMap rescale
    // that angle against the previous height. Apply it after the new surface
    // has been laid out. A reversal removes the inset and invalidates the job.
    private val surfaceResize = View.OnLayoutChangeListener { surface, _, top, _, bottom, _, oldTop, _, oldBottom ->
        if (surface is TextureMapView && top < 0 && (top != oldTop || bottom != oldBottom)) {
            surface.postOnAnimation {
                val margin = (surface.layoutParams as? FrameLayout.LayoutParams)?.topMargin
                if (!surface.isAttachedToWindow || margin != top || surface.top != top) return@postOnAnimation
                val map = surface.map ?: return@postOnAnimation
                val position = map.cameraPosition ?: return@postOnAnimation
                if (abs(position.tilt - 40f) > 0.01f) map.moveCamera(CameraUpdateFactory.changeTilt(40f))
            }
        }
    }

    // Use the web map's 41 degree vertical field of view. Extend the native
    // surface symmetrically inside its clipped host, keeping SDK projection,
    // hit testing and attribution aligned with the visible viewport.
    private fun fitPerspective(view: TextureMapView, tilted: Boolean) {
        val host = view.parent as? FrameLayout ?: return
        val params = view.layoutParams as? FrameLayout.LayoutParams ?: return
        val map = view.map ?: return
        val height = host.height
        val inset = if (tilted) {
            if (height <= 0 || view.width <= 0) return
            val yScale = map.projectionMatrix?.getOrNull(5)?.toDouble() ?: return
            if (!yScale.isFinite() || yScale < 1) return
            val target = 1.0 / tan(Math.toRadians(20.5))
            val limit = minOf(height / 3, (4096 - height).coerceAtLeast(0) / 2)
            (height * (target / yScale - 1) / 2).roundToInt().coerceIn(0, limit)
        } else 0
        if (params.topMargin == -inset && params.bottomMargin == -inset) return
        params.topMargin = -inset
        params.bottomMargin = -inset
        view.layoutParams = params
        map.uiSettings?.setLogoBottomMargin(inset + (4 * view.resources.displayMetrics.density).roundToInt())
    }

    // The provider can ignore reactive skew updates after its initial camera.
    // Change only pitch. Reusing the bound center/zoom would rewind a pan or pinch.
    fun setPitch(root: View, tilted: Boolean) {
        root.handler?.post {
            if (!root.isAttachedToWindow) return@post
            val view = surface(root) ?: return@post
            val map = view.map ?: return@post
            val host = view.parent as? FrameLayout ?: return@post
            host.removeOnLayoutChangeListener(resize)
            view.removeOnLayoutChangeListener(surfaceResize)
            if (tilted) {
                host.addOnLayoutChangeListener(resize)
                view.addOnLayoutChangeListener(surfaceResize)
            }
            fitPerspective(view, tilted)
            if (tilted && (view.layoutParams as? FrameLayout.LayoutParams)?.topMargin != view.top) return@post
            // The web switch calls setPitch(angle, true) for an immediate change.
            map.moveCamera(CameraUpdateFactory.changeTilt(if (tilted) 40f else 0f))
        }
    }

    fun convert(root: View, inverse: Boolean, first: Double, second: Double, done: (String) -> Unit) {
        val handler = root.handler
        if (handler == null || !handler.post {
            // The page may have been dismissed while this read was queued.
            val result = try { read(root, inverse, first, second) } catch (_: RuntimeException) { "" }
            done(result)
        }) done("")
    }
}
