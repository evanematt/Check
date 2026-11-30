#pragma once

#include <juce_audio_processors/juce_audio_processors.h>
#include <juce_dsp/juce_dsp.h>

#include "DSP.h"
#include "ModuleDefs.h"

class VoxChainProcessor : public juce::AudioProcessor
{
public:
    VoxChainProcessor();
    ~VoxChainProcessor() override = default;

    void prepareToPlay (double sampleRate, int samplesPerBlock) override;
    void releaseResources() override {}
    bool isBusesLayoutSupported (const BusesLayout& layouts) const override;
    void processBlock (juce::AudioBuffer<float>&, juce::MidiBuffer&) override;
    using AudioProcessor::processBlock;

    juce::AudioProcessorEditor* createEditor() override;
    bool hasEditor() const override { return true; }

    const juce::String getName() const override { return "VoxChain"; }
    bool acceptsMidi() const override { return false; }
    bool producesMidi() const override { return false; }
    bool isMidiEffect() const override { return false; }
    double getTailLengthSeconds() const override { return 4.0; }

    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram (int) override {}
    const juce::String getProgramName (int) override { return {}; }
    void changeProgramName (int, const juce::String&) override {}

    void getStateInformation (juce::MemoryBlock& destData) override;
    void setStateInformation (const void* data, int sizeInBytes) override;

    juce::AudioProcessorValueTreeState apvts;

    // Levels for the editor's visualiser (linear peak, decays in the editor).
    std::atomic<float> inputLevel { 0.0f }, outputLevel { 0.0f };

private:
    static juce::AudioProcessorValueTreeState::ParameterLayout createLayout();

    float v (int module, int param) const { return values[(size_t) module][(size_t) param]->load(); }
    bool on (int module) const { return enabled[(size_t) module]->load() > 0.5f; }

    std::array<std::atomic<float>*, vox::NumModules> enabled {};
    std::array<std::array<std::atomic<float>*, 3>, vox::NumModules> values {};
    std::atomic<float>* processedParam = nullptr;
    std::atomic<float>* mixParam = nullptr;

    double sr = 44100.0;
    juce::AudioBuffer<float> dryBuffer;

    juce::dsp::NoiseGate<float> gate;
    vox::AutoTune tune;
    vox::Biquad lowCut1, lowCut2, eqLow, eqMid, eqHigh, deEssDetect, airShelf, airExcite, lofiHp, lofiLp;
    vox::Envelope deEssEnv;
    float deEssGain = 1.0f;
    juce::dsp::Compressor<float> comp;
    vox::DelayLine doublerLine, delayL, delayR;
    float doublerPhase = 0.0f, delaySamples = 0.0f, delayLpL = 0.0f, delayLpR = 0.0f;
    juce::dsp::Chorus<float> chorus;
    juce::dsp::Reverb reverb;
    float limiterGain = 1.0f, limiterRelease = 0.999f;

    juce::LinearSmoothedValue<float> makeupGain, outGain, wetAmount;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (VoxChainProcessor)
};
