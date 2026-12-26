#ifndef MOBILE_PRO_WORKSPACE_WASH_H
#define MOBILE_PRO_WORKSPACE_WASH_H

#include <math.h>
#include <stddef.h>
#include <stdint.h>

// The caller validates width, height, density, base RGB and the four
// [x, y, rx, ry, alpha, r, g, b] rows from workspaceWashPlan.
inline void PaintWorkspaceWash(const double* args, uint8_t* out) {
    const int width = static_cast<int>(args[0]), height = static_cast<int>(args[1]);
    const double density = args[2];
    const uint32_t base = static_cast<uint32_t>(args[3]);
    const size_t bytes = static_cast<size_t>(width) * height * 4;
    for (size_t i = 0; i < bytes; i += 4) {
        out[i] = static_cast<uint8_t>(base >> 16);
        out[i + 1] = static_cast<uint8_t>(base >> 8);
        out[i + 2] = static_cast<uint8_t>(base);
        out[i + 3] = 255;
    }

    // Preserve the Float32Array noise and binary64 compositing in
    // native-workspace-wash.ts. Only premultiplied RGB receives noise.
    constexpr double rounding = .5 - 1.0 / 1024;
    double bias[64];
    for (int y = 0; y < 8; ++y) {
        for (int x = 0; x < 8; ++x) {
            const int index = (y & 1) * 32 + (x & 1) * 16 + (y & 2) * 4 +
                (x & 2) * 2 + (y & 4) / 2 + (x & 4) / 4;
            const int offset = 4 * index - 126;
            const float noise = static_cast<float>((offset + (offset < 0 ? .5 : -.5)) / 255);
            bias[y * 8 + x] = rounding + noise;
        }
    }

    // H5 tiles span the full width. Each vertical tile has two gutter rows.
    const int tile = 32 * static_cast<int>(ceil(ceil(height / density) * density / 128));
    const int period = (tile < 256 ? 256 : tile) - 2;
    const auto bound = [](double value, int limit) {
        return value <= 0 ? 0 : value >= limit ? limit : static_cast<int>(value);
    };
    for (const double* light = args + 4; light < args + 36; light += 8) {
        const double cx = light[0] * density, cy = light[1] * density;
        const double rx = light[2] * density, ry = light[3] * density;
        const int left = bound(cx - rx, width), right = bound(ceil(cx + rx), width);
        const int top = bound(cy - ry, height), bottom = bound(ceil(cy + ry), height);
        for (int y = top; y < bottom; ++y) {
            const double dy = (y + .5 - cy) / ry;
            const int row = ((1 + (y - 1) % period) & 7) * 8;
            uint8_t* pixel = out + (static_cast<size_t>(y) * width + left) * 4;
            for (int x = left; x < right; ++x, pixel += 4) {
                const double dx = (x + .5 - cx) / rx;
                const double strength = light[4] * (1 - sqrt(dx * dx + dy * dy));
                if (strength <= 0) continue;
                const int coverage = static_cast<int>(255 * strength + rounding);
                if (!coverage) continue;
                const double dither = bias[row + (x & 7)];
                for (int c = 0; c < 3; ++c) {
                    const int source = static_cast<int>(light[5 + c] * strength + dither);
                    const int background = (pixel[c] * (255 - coverage) + 127) / 255;
                    pixel[c] = static_cast<uint8_t>((source < coverage ? source : coverage) + background);
                }
            }
        }
    }
}

#endif
