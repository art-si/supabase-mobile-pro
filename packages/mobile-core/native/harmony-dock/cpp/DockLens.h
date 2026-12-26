// GlassTabBar, bilalgursen/liquid-glass 38ed8b9 (tabProfile through tabFace).
// C++17 translation of mobile-pro-harmony/utssdk/app-harmony/DockLens.ets.
// MIT License, see also packages/mobile-core/src/vendor/liquid-glass/LICENSE.
//
// Copyright (c) 2026 Bilal Abdullah Gürşen
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.

#ifndef MOBILE_PRO_DOCK_LENS_H
#define MOBILE_PRO_DOCK_LENS_H

#include <math.h>
#include <stdint.h>

// Match ArkTS binary64 evaluation order. Build with -ffp-contract=off and
// without -ffast-math. The caller owns both buffers and validates args[0..18].
namespace mobile_pro::dock_detail {

inline double smaller(double a, double b) { return a < b ? a : b; }
inline double larger(double a, double b) { return a > b ? a : b; }

// ECMAScript ToUint8Clamp rounds half-way values to the even integer.
inline uint8_t byte(double value) {
    if (!(value > 0)) return 0;
    if (value >= 255) return 255;
    const int lo = static_cast<int>(value);
    const double mid = lo + .5;
    return static_cast<uint8_t>(lo + (value > mid || (value == mid && (lo & 1))));
}

inline double smooth(double a, double b, double value) {
    if (value <= a) return 0;
    if (value >= b) return 1;
    const double t = (value - a) / (b - a);
    return t * t * (3 - 2 * t);
}

inline double profile(double depth, double band) {
    const double t = depth / larger(.0001, band);
    return t >= 1 ? 0 : 1 - sqrt(t * (2 - t));
}

inline double edge(double value) {
    const double a = fabs(value) * .70710678;
    const double t = 1 + a * (.278393 + a * (.230389 + a * (.000972 + a * .078108)));
    const double sign = (value > 0) - (value < 0);
    return .5 * (1 + sign * (1 - 1 / (t * t * t * t)));
}

inline double line(double d, double width, double aa) {
    const double first = smooth(-aa, aa, width * .173 - d);
    const double last = smooth(-aa, aa, width * .827 - d);
    return larger(0, (7 * (first + last) + 16 * smooth(-aa, aa, width * .5 - d)) / 30 - smooth(-aa, aa, -d));
}

inline double lit(double color, double shade, double sheen, double rim, double trim, double weight) {
    const double finish = smaller(255, color * (1 - shade) * (1 - sheen) + 255 * (sheen + rim)) * (1 - trim);
    return color + (finish - color) * weight;
}

class DockLens {
    const uint8_t* ink;
    int stride, rows;
    double fx, fy, px, offset, rail, halfSpan, r, dx, dy, up, size, zoom;
    bool dark;
    double red, green, blue, dr, dg, db;
    double sr = 0, sg = 0, sb = 0;

    void backdrop(double x, double y) {
        const double span = larger(fabs(offset + x) - halfSpan, 0);
        const double within = rail - sqrt(span * span + y * y);
        const double t = smooth(-.5 * px, .5 * px, within);
        sr = red + dr * t;
        sg = green + dg * t;
        sb = blue + db * t;
    }

    // tabSeen samples the matte and the premultiplied foreground separately.
    void seen(double x, double y) {
        const double vx = x - smaller(dx, larger(-dx, x));
        const double vy = y - smaller(dy, larger(-dy, y));
        const double len = sqrt(vx * vx + vy * vy);
        const double depth = r - len;
        if (depth <= 0) {
            backdrop(x, y);
            return;
        }
        const double nx = len > .0001 ? vx / len : 0, ny = len > .0001 ? vy / len : -1;
        const double inner = smaller(60, .3 * r) * up * profile(depth, smaller(.2 * r, 20) * up);
        const double below = 9 * size * profile(depth + inner, 36);
        const double ground = below * up - inner;
        backdrop(x + nx * ground, y + ny * ground);
        const double material = .4 * r * up * profile(depth, .32 * r);
        const double shift = material + 17.5 * up * profile(depth + material, 11.2);
        const double u = (offset + (x - nx * shift) / zoom) * fx + stride / 2.0 - .5;
        const double v = (y - ny * shift) / zoom * fy + rows / 2.0 - .5;
        if (u <= -1 || v <= -1 || u >= stride || v >= rows) return;

        // In (-1,0) floor is -1. Out-of-range taps carry zero weight.
        const int i = u < 0 ? -1 : static_cast<int>(u);
        const int j = v < 0 ? -1 : static_cast<int>(v);
        const int left = i < 0 ? 0 : i, top = j < 0 ? 0 : j;
        const int right = i == stride - 1 ? i : i + 1, bottom = j == rows - 1 ? j : j + 1;
        const int a = (left + top * stride) * 4, b = (right + top * stride) * 4;
        const int c = (left + bottom * stride) * 4, d = (right + bottom * stride) * 4;
        if (!(ink[a + 3] | ink[b + 3] | ink[c + 3] | ink[d + 3])) return;
        const double du = u - i, dv = v - j;
        const double west = i < 0 ? 0 : 1 - du, east = i == stride - 1 ? 0 : du;
        const double north = j < 0 ? 0 : 1 - dv, south = j == rows - 1 ? 0 : dv;
        const double wa = west * north, wb = east * north, wc = west * south, wd = east * south;
        const auto channel = [&](int k) {
            return wa * ink[a + k] + wb * ink[b + k] + wc * ink[c + k] + wd * ink[d + k];
        };
        const double alpha = channel(3);
        double cr = channel(0), cg = channel(1), cb = channel(2);
        if (dark) {
            const double glow = alpha * .62 / 255;
            cr = smaller(alpha, cr + glow * larger(0, sr - 15.3));
            cg = smaller(alpha, cg + glow * larger(0, sg - 15.3));
            cb = smaller(alpha, cb + glow * larger(0, sb - 15.3));
        }
        const double rest = 1 - alpha / 255;
        sr = cr + sr * rest;
        sg = cg + sg * rest;
        sb = cb + sb * rest;
    }

    void tabLens(double x, double y, double nx, double ny, double depth) {
        seen(x, y);
        if (depth <= 0 || depth >= 14) return;
        const double step = 2 * r * up / 57;
        const double sx = (-.258819 * nx + .965926 * ny) * step;
        const double sy = (.965926 * nx + .258819 * ny) * step;
        const double cr = sr, cg = sg, cb = sb;
        double warm = 0, middle = 3 * cg, cool = 0;
        for (int k = 1; k <= 3; ++k) {
            seen(x + k * sx, y + k * sy);
            warm += k * sr;
            middle += (3 - k) * sg;
            seen(x - k * sx, y - k * sy);
            cool += k * sb;
            middle += (3 - k) * sg;
        }
        const double split = (1 - depth / 14) * smooth(0, px, depth) * up;
        sr = cr + (warm / 6 - cr) * split;
        sg = cg + (middle / 9 - cg) * split;
        sb = cb + (cool / 6 - cb) * split;
    }

public:
    DockLens(const uint8_t* buffer, const double* args) : ink(buffer) {
        stride = static_cast<int>(args[0]);
        rows = static_cast<int>(args[1]);
        const double width = args[2], height = args[3];
        fx = stride / (width - 16);
        fy = rows / (height - 10);
        px = 1 / args[4];
        offset = args[10] + 1 - width / 2;
        rail = height / 2 - 1;
        halfSpan = (width - height) / 2;
        r = smaller(args[11], args[12]) / 2;
        dx = args[11] / 2 - r;
        dy = args[12] / 2 - r;
        up = args[13];
        size = args[14];
        zoom = larger(.001, args[15]);
        dark = args[18] != 0;
        const auto page = static_cast<uint32_t>(static_cast<int64_t>(args[16]));
        const auto track = static_cast<uint32_t>(static_cast<int64_t>(args[17]));
        red = (page >> 16) & 255;
        green = (page >> 8) & 255;
        blue = page & 255;
        dr = ((track >> 16) & 255) - red;
        dg = ((track >> 8) & 255) - green;
        db = (track & 255) - blue;
    }

    void paint(const double* args, uint8_t* out) {
        const int width = static_cast<int>(args[8]), height = static_cast<int>(args[9]);
        const double cx = args[10] + 13, cy = args[3] / 2 + 16;
        const double aa = .8 * px, sigma = 1 + 2 * up;
        for (int j = 0; j < height; ++j) {
            const double y = (args[7] + j + .5) / args[5] - cy;
            const double vy = y - smaller(dy, larger(-dy, y));
            const double dropY = larger(0, fabs(y - 8) - dy);
            for (int i = 0; i < width; ++i) {
                const double x = (args[6] + i + .5) / args[4] - cx;
                const double vx = x - smaller(dx, larger(-dx, x));
                const double len = sqrt(vx * vx + vy * vy);
                const double depth = r - len;
                const double nx = len > .0001 ? vx / len : 0, ny = len > .0001 ? vy / len : -1;
                const double vertical = fabs(ny);
                const double cover = smooth(-aa, aa, depth);
                const int pos = 4 * (j * width + i);
                double alpha = cover;
                if (cover < 1) {
                    const double drop = sqrt(vx * vx + dropY * dropY) - r;
                    double shadow = .1 * up * (edge((drop + 4) / sigma) - edge(drop / sigma));
                    if (depth > -.85 - aa) {
                        backdrop(x, y);
                        const double luma = (.2126 * sr + .7152 * sg + .0722 * sb) / 255;
                        const double amount = (dark ? .46 : .38) * (1 - (dark ? 1 : .7) * vertical) / larger(.35, luma);
                        const double hair = line(-depth, .85, aa) * smaller(amount, .9);
                        shadow += smaller(.95, (1.45 + .6 * vertical) * hair) * up * (1 - shadow);
                    }
                    alpha += shadow * (1 - cover);
                }
                out[pos + 3] = byte(255 * alpha);
                if (cover <= 0) {
                    // ArkTS starts with a zero-filled ArrayBuffer. The caller
                    // may instead reuse a buffer containing a previous frame.
                    out[pos] = out[pos + 1] = out[pos + 2] = 0;
                    continue;
                }
                tabLens(x, y, nx, ny, depth);
                const double weight = up * (1 - smooth(.16, .4, depth / r));
                if (weight > 0) {
                    const double z = larger(0, depth);
                    const double bump = z < 7 ? smooth(0, 7, z) : 1 - smooth(7, 18, z);
                    const double shade = .019 * (larger(-ny, 0) * bump + (1 - vertical) * (1 - smooth(5, 17, z)));
                    const double shine = vertical * vertical * vertical;
                    const double sheen = (dark ? .0825 : .099) * shine * larger(0, 1 - z / 6);
                    const double divisor = larger(.0001, cover);
                    const double rim = (dark ? .275 : .198) * shine * line(depth, 1.02, aa) / divisor;
                    const double trim = smaller(1, line(depth, .9 * px, aa) / divisor) * (dark ? .07 * (1 - vertical) : .16);
                    sr = lit(sr, shade, sheen, rim, trim, weight);
                    sg = lit(sg, shade, sheen, rim, trim, weight);
                    sb = lit(sb, shade, sheen, rim, trim, weight);
                }
                // The ArkUI canvas accepts premultiplied colour. Only the face
                // contributes RGB, while both the face and shadow add opacity.
                out[pos] = byte(smaller(255, sr) * cover);
                out[pos + 1] = byte(smaller(255, sg) * cover);
                out[pos + 2] = byte(smaller(255, sb) * cover);
            }
        }
    }
};

} // namespace mobile_pro::dock_detail

inline void PaintDock(const uint8_t* ink, const double* args, uint8_t* rgba) {
    mobile_pro::dock_detail::DockLens(ink, args).paint(args, rgba);
}

#endif
