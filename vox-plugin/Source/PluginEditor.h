#pragma once

#include <juce_audio_processors/juce_audio_processors.h>

#include "PluginProcessor.h"

namespace vox
{
namespace colours
{
const juce::Colour bg { 0xff0e0e10 };
const juce::Colour panel { 0xff18181c };
const juce::Colour panelHi { 0xff222228 };
const juce::Colour accent { 0xffff6a13 };
const juce::Colour accentDim { 0xff7a3410 };
const juce::Colour text { 0xfff2f2f2 };
const juce::Colour textDim { 0xff8a8a92 };
} // namespace colours

class LookAndFeel : public juce::LookAndFeel_V4
{
public:
    LookAndFeel();
    void drawRotarySlider (juce::Graphics&, int x, int y, int w, int h, float pos, float start, float end,
                           juce::Slider&) override;
    void drawToggleButton (juce::Graphics&, juce::ToggleButton&, bool highlighted, bool down) override;
    void drawButtonBackground (juce::Graphics&, juce::Button&, const juce::Colour&, bool highlighted, bool down) override;
    void drawComboBox (juce::Graphics&, int w, int h, bool down, int bx, int by, int bw, int bh, juce::ComboBox&) override;
    juce::Font getComboBoxFont (juce::ComboBox&) override { return juce::FontOptions (12.0f); }
    juce::Font getTextButtonFont (juce::TextButton&, int) override { return juce::FontOptions (13.0f, juce::Font::bold); }
};

// One module of the chain: name, power switch and its controls.
class ModuleCard : public juce::Component
{
public:
    ModuleCard (VoxChainProcessor&, int moduleIndex);
    void paint (juce::Graphics&) override;
    void resized() override;

    void flash() { flashAmount = 1.0f; }
    bool tick(); // returns true if it needs a repaint

private:
    VoxChainProcessor& processor;
    const int index;
    juce::ToggleButton power;
    std::unique_ptr<juce::AudioProcessorValueTreeState::ButtonAttachment> powerAttachment;
    juce::OwnedArray<juce::Slider> knobs;
    juce::OwnedArray<juce::Label> knobLabels;
    juce::OwnedArray<juce::ComboBox> combos;
    juce::OwnedArray<juce::AudioProcessorValueTreeState::SliderAttachment> sliderAttachments;
    juce::OwnedArray<juce::AudioProcessorValueTreeState::ComboBoxAttachment> comboAttachments;
    float flashAmount = 0.0f;
    bool lastOn = false;
};
} // namespace vox

class VoxChainEditor : public juce::AudioProcessorEditor, private juce::Timer
{
public:
    explicit VoxChainEditor (VoxChainProcessor&);
    ~VoxChainEditor() override;

    void paint (juce::Graphics&) override;
    void resized() override;

private:
    void timerCallback() override;
    void sendCommand();

    VoxChainProcessor& processor;
    vox::LookAndFeel lnf;

    juce::ComboBox presetBox;
    juce::TextButton dryButton { juce::String::fromUTF8 ("Сухий") }, wetButton { juce::String::fromUTF8 ("Оброблений") };
    juce::Slider mixKnob;
    juce::Label mixLabel;
    std::unique_ptr<juce::AudioProcessorValueTreeState::SliderAttachment> mixAttachment;

    juce::TextEditor commandBox;
    juce::TextButton sendButton { juce::String::fromUTF8 ("Виконати") };
    juce::String statusTitle, statusDetail;
    float statusFlash = 0.0f;

    juce::OwnedArray<vox::ModuleCard> cards;

    std::array<float, 48> levelHistory {};
    float level = 0.0f, phase = 0.0f;
    juce::Rectangle<int> commandArea, waveArea, statusArea, gridArea;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (VoxChainEditor)
};
