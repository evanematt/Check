cmake_minimum_required(VERSION 3.22)
cmake_policy(SET CMP0091 NEW)

project(VoxChain VERSION 1.0.0)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
# Link the MSVC runtime statically so the plugin needs no Visual C++ redistributable.
set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")
set(CMAKE_OSX_DEPLOYMENT_TARGET "10.13" CACHE STRING "Minimum macOS version")

# JUCE is fetched from GitHub. To use a local copy instead, configure with
#   -DFETCHCONTENT_SOURCE_DIR_JUCE=/path/to/JUCE
include(FetchContent)
FetchContent_Declare(
    JUCE
    GIT_REPOSITORY https://github.com/juce-framework/JUCE.git
    GIT_TAG 8.0.4
    GIT_SHALLOW TRUE)
FetchContent_MakeAvailable(JUCE)

if(APPLE)
    set(VOX_FORMATS VST3 AU Standalone)
else()
    set(VOX_FORMATS VST3 Standalone)
endif()

juce_add_plugin(VoxChain
    COMPANY_NAME "VoxChain"
    BUNDLE_ID "com.voxchain.voxchain"
    PLUGIN_MANUFACTURER_CODE Vxch
    PLUGIN_CODE Vxc1
    FORMATS ${VOX_FORMATS}
    PRODUCT_NAME "VoxChain"
    IS_SYNTH FALSE
    NEEDS_MIDI_INPUT FALSE
    NEEDS_MIDI_OUTPUT FALSE
    IS_MIDI_EFFECT FALSE
    EDITOR_WANTS_KEYBOARD_FOCUS TRUE
    VST3_CATEGORIES Fx Dynamics EQ Reverb
    AU_MAIN_TYPE kAudioUnitType_Effect
    COPY_PLUGIN_AFTER_BUILD FALSE)

target_sources(VoxChain PRIVATE
    Source/PluginProcessor.cpp
    Source/PluginEditor.cpp
    Source/Assistant.cpp)

target_compile_definitions(VoxChain PUBLIC
    JUCE_WEB_BROWSER=0
    JUCE_USE_CURL=0
    JUCE_VST3_CAN_REPLACE_VST2=0
    JUCE_DISPLAY_SPLASH_SCREEN=0)

# Source files contain Cyrillic text in UTF-8.
target_compile_options(VoxChain PRIVATE $<$<CXX_COMPILER_ID:MSVC>:/utf-8>)

target_link_libraries(VoxChain
    PRIVATE
        juce::juce_audio_utils
        juce::juce_dsp
    PUBLIC
        juce::juce_recommended_config_flags
        juce::juce_recommended_lto_flags
        juce::juce_recommended_warning_flags)

option(VOX_BUILD_TESTS "Build the headless test runner" OFF)
if(VOX_BUILD_TESTS)
    juce_add_console_app(VoxChainTests PRODUCT_NAME "VoxChainTests")
    target_sources(VoxChainTests PRIVATE
        Tests/Tests.cpp
        Source/PluginProcessor.cpp
        Source/PluginEditor.cpp
        Source/Assistant.cpp)
    target_compile_definitions(VoxChainTests PRIVATE
        JUCE_WEB_BROWSER=0 JUCE_USE_CURL=0 JucePlugin_Name="VoxChain")
    target_compile_options(VoxChainTests PRIVATE $<$<CXX_COMPILER_ID:MSVC>:/utf-8>)
    target_link_libraries(VoxChainTests PRIVATE
        juce::juce_audio_utils juce::juce_dsp juce::juce_recommended_config_flags)
endif()
