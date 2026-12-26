cmake_minimum_required(VERSION 3.16)
project(mobile_pro_dock LANGUAGES CXX)
add_library(mobile_pro_dock SHARED DockModule.cpp)
target_compile_features(mobile_pro_dock PRIVATE cxx_std_17)
# The ArkTS oracle uses double precision without fused multiply-add.
target_compile_options(mobile_pro_dock PRIVATE -O3 -fno-fast-math -ffp-contract=off -fno-math-errno -fvisibility=hidden -fno-exceptions -fno-rtti)
target_link_libraries(mobile_pro_dock PUBLIC libace_napi.z.so)
