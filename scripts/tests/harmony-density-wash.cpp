// Host adapter for the same 36 doubles as the Harmony module. Guard both
// sides of each output, including partial rows at fractional densities.
#include "WorkspaceWash.h"
#include <stdio.h>
#include <string.h>

constexpr size_t limit = 4 * 4 * 1024 * 1024;
static uint8_t pixels[limit + 32];

#ifdef WASH_SDK_HOST
extern "C" { int _fltused = 0; }
extern "C"
#endif
int main() {
    auto input = fopen("plan.bin", "rb");
    auto output = fopen("wash.bin", "wb");
    if (!input || !output) return 1;
    double args[36];
    if (!fread(args, sizeof(args), 1, input)) return 2;
    const size_t size = static_cast<size_t>(4 * args[0] * args[1]);
    if (!size || size > limit) return 3;
    memset(pixels, 0xa5, size + 32);
    PaintWorkspaceWash(args, pixels + 16);
    for (size_t i = 0; i < 16; ++i)
        if (pixels[i] != 0xa5 || pixels[size + 16 + i] != 0xa5) return 4;
    if (fwrite(pixels + 16, 1, size, output) != size) return 5;
    return fclose(input) || fclose(output);
}
