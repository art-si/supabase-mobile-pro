// Host-only binary adapter. The test supplies the same 19 doubles and
// premultiplied row as HarmonyDock, and compares the premultiplied output.
#include "DockLens.h"
#include <stdio.h>
#include <string.h>

static_assert(sizeof(double) == 8 && sizeof(int64_t) == 8);
constexpr size_t limit = 4 * 512000;
static uint8_t ink[limit], tile[limit + 32];

#ifdef DOCK_SDK_HOST
extern "C" { int _fltused = 0; }
extern "C"
#endif
int main() {
    auto input = fopen("frames.bin", "rb");
    auto output = fopen("tiles.bin", "wb");
    if (!input || !output) return 1;
    double args[19];
    while (fread(args, sizeof(args), 1, input)) {
        const size_t bytes = static_cast<size_t>(4 * args[0] * args[1]);
        const size_t size = static_cast<size_t>(4 * args[8] * args[9]);
        if (bytes > limit || size > limit || fread(ink, 1, bytes, input) != bytes) return 2;
        memset(tile, 0xa5, size + 32);
        PaintDock(ink, args, tile + 16);
        for (size_t i = 0; i < 16; ++i)
            if (tile[i] != 0xa5 || tile[16 + size + i] != 0xa5) return 3;
        if (fwrite(tile + 16, 1, size, output) != size) return 4;
    }
    return fclose(input) || fclose(output);
}
