#pragma once

#include <juce_audio_processors/juce_audio_processors.h>

// The text assistant: turns a short command typed in Ukrainian, Russian or
// English ("прибери ревер і ділей", "додай автотюн", "як темний трап",
// "more compression") into parameter changes. Runs entirely offline.
namespace vox
{
struct AssistantReply
{
    juce::String title;  // what was done, one line
    juce::String detail; // smaller second line
    juce::Array<int> touchedModules;
    bool understood = false;
};

juce::StringArray presetNames();
void applyPreset (int presetIndex, juce::AudioProcessorValueTreeState& state);
AssistantReply runCommand (const juce::String& text, juce::AudioProcessorValueTreeState& state);
} // namespace vox
