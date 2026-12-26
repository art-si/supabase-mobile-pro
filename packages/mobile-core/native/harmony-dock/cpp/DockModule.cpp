#include <napi/native_api.h>
#include <cmath>
#include <cstdint>
#include "DockLens.h"
#include "WorkspaceWash.h"

namespace {
constexpr unsigned kArguments = 19;
constexpr unsigned kPixelLimit = 512000;
constexpr unsigned kWashArguments = 4 + 4 * 8;
constexpr unsigned kWashPixels = 4 * 1024 * 1024;

napi_value Invalid(napi_env env)
{
    napi_throw_range_error(env, nullptr, "Invalid native material input");
    return nullptr;
}

bool PositiveInt(double value)
{
    return value > 0 && value <= kPixelLimit && std::floor(value) == value;
}

template<size_t N>
bool ReadNumbers(napi_env env, napi_value array, double (&args)[N])
{
    uint32_t length = 0;
    if (napi_get_array_length(env, array, &length) != napi_ok || length != N) return false;
    for (unsigned i = 0; i < N; ++i) {
        napi_value field;
        if (napi_get_element(env, array, i, &field) != napi_ok ||
            napi_get_value_double(env, field, &args[i]) != napi_ok ||
            !std::isfinite(args[i]) || std::abs(args[i]) > 4294967295.0) return false;
    }
    return true;
}

napi_value Paint(napi_env env, napi_callback_info info)
{
    napi_value input[2];
    size_t count = 2;
    double args[kArguments];
    if (napi_get_cb_info(env, info, &count, input, nullptr, nullptr) != napi_ok ||
        count != 2 || !ReadNumbers(env, input[1], args)) return Invalid(env);
    if (!PositiveInt(args[0]) || !PositiveInt(args[1]) || args[0] * args[1] > kPixelLimit ||
        !PositiveInt(args[8]) || !PositiveInt(args[9]) || args[8] * args[9] > kPixelLimit ||
        args[2] <= 16 || args[3] <= 10 || args[4] < .1 || args[5] < .1 ||
        args[4] > 4 || args[5] > 4 || args[11] <= 0 || args[12] <= 0 ||
        args[13] < 0 || args[13] > 1 || args[14] < -1 || args[14] > 2 ||
        args[15] <= 0 || args[16] < 0 || args[17] < 0 ||
        args[16] > 0xffffff || args[17] > 0xffffff) return Invalid(env);

    void* ink = nullptr;
    size_t bytes = 0;
    if (napi_get_arraybuffer_info(env, input[0], &ink, &bytes) != napi_ok ||
        !ink || bytes != static_cast<size_t>(args[0] * args[1]) * 4) return Invalid(env);

    void* tile = nullptr;
    napi_value result;
    const size_t size = static_cast<size_t>(args[8] * args[9]) * 4;
    if (napi_create_arraybuffer(env, size, &tile, &result) != napi_ok || !tile) return Invalid(env);
    PaintDock(static_cast<const uint8_t*>(ink), args, static_cast<uint8_t*>(tile));
    return result;
}

// A background is defined entirely by colours and geometry. No surface readback.
napi_value Wash(napi_env env, napi_callback_info info)
{
    napi_value input[1];
    size_t count = 1;
    double args[kWashArguments];
    if (napi_get_cb_info(env, info, &count, input, nullptr, nullptr) != napi_ok ||
        count != 1 || !ReadNumbers(env, input[0], args) ||
        !PositiveInt(args[0]) || !PositiveInt(args[1]) || args[0] * args[1] > kWashPixels ||
        args[2] < 1 || args[2] > 8 || args[3] < 0 || args[3] > 0xffffff ||
        args[3] != std::floor(args[3])) return Invalid(env);
    for (unsigned i = 4; i < kWashArguments; i += 8) {
        for (unsigned j = i; j < i + 4; ++j)
            if (std::abs(args[j]) > 65536) return Invalid(env);
        if (args[i + 2] <= 0 || args[i + 3] <= 0 || args[i + 4] < 0 || args[i + 4] > 1)
            return Invalid(env);
        for (unsigned j = i + 5; j < i + 8; ++j)
            if (args[j] < 0 || args[j] > 255 || std::floor(args[j]) != args[j]) return Invalid(env);
    }
    void* pixels = nullptr;
    napi_value result;
    const size_t size = static_cast<size_t>(args[0] * args[1]) * 4;
    if (napi_create_arraybuffer(env, size, &pixels, &result) != napi_ok || !pixels) return Invalid(env);
    PaintWorkspaceWash(args, static_cast<uint8_t*>(pixels));
    return result;
}

napi_value Init(napi_env env, napi_value exports)
{
    napi_value fn;
    if (napi_create_function(env, "paint", NAPI_AUTO_LENGTH, Paint, nullptr, &fn) != napi_ok ||
        napi_set_named_property(env, exports, "paint", fn) != napi_ok ||
        napi_create_function(env, "wash", NAPI_AUTO_LENGTH, Wash, nullptr, &fn) != napi_ok ||
        napi_set_named_property(env, exports, "wash", fn) != napi_ok) return nullptr;
    return exports;
}

napi_module module = {1, 0, nullptr, Init, "mobile_pro_dock", nullptr, {}};

__attribute__((constructor)) void Register()
{
    napi_module_register(&module);
}
}
