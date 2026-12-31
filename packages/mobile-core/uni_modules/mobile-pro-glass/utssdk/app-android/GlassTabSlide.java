package uts.sdk.modules.mobileProGlass;

import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewTreeObserver;
import android.view.animation.PathInterpolator;

import java.lang.ref.WeakReference;
import java.util.WeakHashMap;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Move the two live tab panels and their headings on the same Android draw.
 * The shells exist before navigation. Their children, focus, scroll and
 * lifetimes remain owned by Vapor. No readback or additional surface.
 */
public final class GlassTabSlide implements ViewTreeObserver.OnPreDrawListener,
        View.OnAttachStateChangeListener {
    private static final PathInterpolator EASE_OUT = new PathInterpolator(0f, 0f, .58f, 1f);
    private static final WeakHashMap<View, WeakReference<GlassTabSlide>> running = new WeakHashMap<>();
    private static final ConcurrentHashMap<Integer, GlassTabSlide> tickets = new ConcurrentHashMap<>();
    private final View host, oldPanel, nextPanel, heading, oldHeading, retired;
    private final int direction;
    private final long requested;
    private long started, laidOut;
    private volatile float fraction;
    private final float from, duration;
    private final int ticket;
    private boolean leaving, finished;
    private boolean revealed, restoredOutgoing;
    private ViewTreeObserver observer;

    private GlassTabSlide(View host, View oldPanel, View nextPanel, View heading, View oldHeading, View retired,
            int direction, float from, float duration, int elapsed, int ticket) {
        this.host = host;
        this.oldPanel = oldPanel;
        this.nextPanel = nextPanel;
        this.heading = heading;
        this.oldHeading = oldHeading;
        this.retired = retired == nextPanel || retired == oldPanel ? null : retired;
        this.direction = direction;
        this.from = from;
        this.duration = duration;
        this.requested = clock() - elapsed;
        this.ticket = ticket;
    }

    public static long clock() { return SystemClock.uptimeMillis(); }

    public static int start(View host, View oldPanel, View nextPanel, View heading, View oldHeading, View retired,
            int direction, float from, float duration, int elapsed, int ticket, long lookup) {
        elapsed += (int) (clock() - lookup);
        Handler handler = host.getHandler();
        if (handler == null || oldPanel == nextPanel || heading == oldHeading ||
                duration <= 0 || elapsed < 0 || Math.abs(direction) != 1) return -1;
        GlassTabSlide slide = new GlassTabSlide(host, oldPanel, nextPanel, heading, oldHeading, retired,
                direction, from, duration, elapsed, ticket);
        tickets.put(ticket, slide);
        if (handler.getLooper().isCurrentThread()) slide.attach();
        else if (!handler.post(slide::attach)) {
            tickets.remove(ticket, slide);
            return -1;
        }
        return 1;
    }

    // A late teardown from A -> B may run after B -> A is already attached.
    public static void finish(int ticket, boolean cancel) {
        // onHide may already have switched the page that resolves element IDs.
        // Resolve the original ticket on the UI thread, including pending starts.
        new Handler(Looper.getMainLooper()).post(() -> {
            GlassTabSlide active = tickets.get(ticket);
            if (active == null) return;
            if (cancel) active.dispose();
            else {
                active.finished = true;
                active.host.invalidate();
            }
        });
    }

    // Read only when interrupted or at the JS deadline, never on every tick.
    public static float fraction(int ticket) {
        GlassTabSlide active = tickets.get(ticket);
        return active == null ? -1 : active.fraction;
    }

    private static GlassTabSlide current(View host) {
        WeakReference<GlassTabSlide> ref = running.get(host);
        return ref == null ? null : ref.get();
    }

    private void attach() {
        if (!host.isAttachedToWindow()) {
            tickets.remove(ticket, this);
            return;
        }
        GlassTabSlide previous = current(host);
        if (previous != null) previous.dispose();
        running.put(host, new WeakReference<>(this));
        // A second tap can reuse the incoming panel before Vapor paired
        // its title. The cancelled slide has just restored its idle alpha.
        if (oldPanel.isShown() && oldPanel.getAlpha() == 0f) {
            oldPanel.setAlpha(1f);
            restoredOutgoing = true;
        }
        host.addOnAttachStateChangeListener(this);
        observer = host.getViewTreeObserver();
        observer.addOnPreDrawListener(this);
        host.invalidate();
        // Safety net for a hidden page which stops drawing mid-animation.
        host.postDelayed(this::dispose, (long) duration + 1500);
    }

    private boolean hasContent() {
        if (!nextPanel.isShown() ||
                nextPanel.getWidth() == 0 || nextPanel.getHeight() == 0) return false;
        // minHeight reserves the departing viewport, so the shell alone
        // can look laid out one draw before Vapor has inserted its body.
        if (!(nextPanel instanceof ViewGroup)) return true;
        ViewGroup panel = (ViewGroup) nextPanel;
        for (int i = 0; i < panel.getChildCount(); i++) {
            View child = panel.getChildAt(i);
            if (child.getVisibility() == View.VISIBLE && child.getAlpha() > 0f &&
                    child.getWidth() > 0 && child.getHeight() > 0) return true;
        }
        return false;
    }

    private boolean alignedAtTop() {
        if (oldPanel.getTop() != nextPanel.getTop() ||
                oldPanel.getWidth() != nextPanel.getWidth()) return false;
        // The host is a layout container inside the actual page scroller.
        for (View view = host; view != null;
                view = view.getParent() instanceof View ? (View) view.getParent() : null) {
            if (view.getScrollY() != 0) return false;
        }
        return true;
    }

    @Override public boolean onPreDraw() {
        long now = clock();
        // The heading that was already on screen remains the outgoing title
        // until Vapor has switched its text and made the second copy visible.
        boolean paired = oldHeading.getAlpha() > 0f && oldHeading.isShown();
        if (finished && (!paired || started == 0 || now - started > duration + 100)) {
            dispose();
            return true;
        }
        leaving |= paired;
        // H5 starts its transition when the new live body has committed.
        // Leave the old frame in place during layout. Don't consume the
        // entire slide on a slow first mount, or block the dock's draws.
        if (started == 0 && hasContent()) {
            // A prepared body is transparent but already laid out. Reveal
            // it in the same pre-draw that positions it off the leading edge.
            // Waiting for the title's text update here can freeze both panels
            // through the first shader draw. Cold or scrolled-in bodies still
            // need the layout handoff before their first translation.
            if (laidOut == 0) laidOut = Math.max(requested, now - 16);
            // On reversal the returning panel can already be opaque.
            boolean ready = alignedAtTop();
            if (ready && nextPanel.getAlpha() == 0f) {
                nextPanel.setAlpha(1f);
                revealed = true;
            }
            if ((paired || ready) && nextPanel.getAlpha() > 0f) {
                started = Math.max(laidOut, now - 2 * 1000 / 60);
            }
        }
        // Publish the position actually painted. A delayed title must still
        // commit before the JS side can retire the two live shells.
        if (started != 0) fraction = Math.min(leaving ? 1f : 1f - Math.ulp(1f), (now - started) / duration);
        float progress = from + (1f - from) * EASE_OUT.getInterpolation(fraction);
        float span = direction * host.getRootView().getWidth();
        float out = -span * progress, in = span * (1f - progress);
        if (retired != null) retired.setTranslationX(-span);
        oldPanel.setTranslationX(out);
        nextPanel.setTranslationX(in);
        oldHeading.setTranslationX(out);
        // Before the first title commit, reversing A → B → A still has
        // A's title on screen. Keep it attached to A through the handoff.
        boolean returning = restoredOutgoing && from > 0f;
        heading.setTranslationX(leaving || returning ? in : out);
        if ((started != 0 && now - started < duration) || finished) host.postInvalidateOnAnimation();
        return true;
    }

    private void dispose() {
        tickets.remove(ticket, this);
        if (current(host) != this) return;
        running.remove(host);
        if (observer.isAlive()) observer.removeOnPreDrawListener(this);
        host.removeOnAttachStateChangeListener(this);
        // An interruption before Vapor's commit must not expose a prepared
        // panel at the origin. Once paired, visibility belongs to Vapor.
        if (!leaving && !finished && oldHeading.getAlpha() == 0f) {
            if (revealed) nextPanel.setAlpha(0f);
            if (restoredOutgoing) oldPanel.setAlpha(0f);
        }
        if (retired != null) retired.setTranslationX(0f);
        oldPanel.setTranslationX(0f);
        nextPanel.setTranslationX(0f);
        heading.setTranslationX(0f);
        oldHeading.setTranslationX(0f);
    }

    @Override public void onViewAttachedToWindow(View view) {}
    @Override public void onViewDetachedFromWindow(View view) { dispose(); }
}
