#pragma once

static int renderRaster();

#ifdef RASTER_SDK_HOST
// No CRT startup is linked when compiling with only the DevEco SDK.
extern "C" { int _fltused = 0; }
extern "C" [[noreturn]] void exit(int);
extern "C" void rasterEntry() { exit(renderRaster()); }
#else
int main() { return renderRaster(); }
#endif
