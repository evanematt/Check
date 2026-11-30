#include "PluginProcessor.h"
#include "PluginEditor.h"

using namespace vox;

juce::AudioProcessorValueTreeState::ParameterLayout VoxChainProcessor::createLayout()
{
    juce::AudioProcessorValueTreeState::ParameterLayout layout;

    layout.add (std::make_unique<juce::AudioParameterBool> (juce::ParameterID { kProcessedId, 1 }, "Processed", true));
    layout.add (std::make_unique<juce::AudioParameterFloat> (juce::ParameterID { kMixId, 1 }, "Mix",
                                                             juce::NormalisableRange<float> (0.0f, 100.0f), 100.0f,
                                                             juce::AudioParameterFloatAttributes().withLabel ("%")));

    const auto& defs = moduleDefs();
    for (int m = 0; m < NumModules; ++m)
    {
        const auto& md = defs[(size_t) m];
        auto group = std::make_unique<juce::AudioProcessorParameterGroup> (md.id, md.name, " | ");
        group->addChild (std::make_unique<juce::AudioParameterBool> (juce::ParameterID { enableId (m), 1 },
                                                                     juce::String (md.name) + " On", md.defaultOn));

        for (int p = 0; p < (int) md.params.size(); ++p)
        {
            const auto& pd = md.params[(size_t) p];
            const auto id = juce::ParameterID { paramId (m, p), 1 };
            const auto name = juce::String (md.name) + " " + pd.label;

            if (! pd.choices.empty())
            {
                juce::StringArray choices;
                for (auto* c : pd.choices) choices.add (c);
                group->addChild (std::make_unique<juce::AudioParameterChoice> (id, name, choices, (int) pd.def));
            }
            else
            {
                juce::NormalisableRange<float> range (pd.min, pd.max);
                if (pd.skewCentre > 0.0f) range.setSkewForCentre (pd.skewCentre);
                group->addChild (std::make_unique<juce::AudioParameterFloat> (
                    id, name, range, pd.def, juce::AudioParameterFloatAttributes().withLabel (pd.unit)));
            }
        }
        layout.add (std::move (group));
    }
    return layout;
}

VoxChainProcessor::VoxChainProcessor()
    : AudioProcessor (BusesProperties()
                          .withInput ("Input", juce::AudioChannelSet::stereo(), true)
                          .withOutput ("Output", juce::AudioChannelSet::stereo(), true)),
      apvts (*this, nullptr, "VoxChain", createLayout())
{
    for (int m = 0; m < NumModules; ++m)
    {
        enabled[(size_t) m] = apvts.getRawParameterValue (enableId (m));
        const auto& md = moduleDefs()[(size_t) m];
        for (int p = 0; p < 3; ++p)
            values[(size_t) m][(size_t) p] = p < (int) md.params.size() ? apvts.getRawParameterValue (paramId (m, p))
                                                                        : nullptr;
    }
    processedParam = apvts.getRawParameterValue (kProcessedId);
    mixParam = apvts.getRawParameterValue (kMixId);
}

bool VoxChainProcessor::isBusesLayoutSupported (const BusesLayout& layouts) const
{
    const auto out = layouts.getMainOutputChannelSet();
    const auto in = layouts.getMainInputChannelSet();
    if (out != juce::AudioChannelSet::stereo()) return false;
    return in == juce::AudioChannelSet::stereo() || in == juce::AudioChannelSet::mono();
}

void VoxChainProcessor::prepareToPlay (double sampleRate, int samplesPerBlock)
{
    sr = sampleRate;
    const juce::dsp::ProcessSpec spec { sampleRate, (juce::uint32) samplesPerBlock, 2 };

    gate.prepare (spec);
    comp.prepare (spec);
    chorus.prepare (spec);
    reverb.prepare (spec);
    gate.reset(); comp.reset(); chorus.reset(); reverb.reset();

    tune.prepare (sampleRate);

    for (auto* b : { &lowCut1, &lowCut2, &eqLow, &eqMid, &eqHigh, &deEssDetect, &airShelf, &airExcite, &lofiHp, &lofiLp })
        b->reset();

    deEssEnv.setup (sampleRate, 0.5f, 60.0f);
    deEssEnv.v = 0.0f;
    deEssGain = 1.0f;

    doublerLine.prepare ((int) (0.05 * sampleRate));
    delayL.prepare ((int) (4.0 * sampleRate));
    delayR.prepare ((int) (4.0 * sampleRate));
    doublerPhase = 0.0f;
    delaySamples = 0.0f;
    delayLpL = delayLpR = 0.0f;

    limiterGain = 1.0f;
    limiterRelease = (float) std::exp (-1.0 / (0.08 * sampleRate));

    for (auto* s : { &makeupGain, &outGain, &wetAmount })
        s->reset (sampleRate, 0.03);
    makeupGain.setCurrentAndTargetValue (dbToGain (v (Comp, 2)));
    outGain.setCurrentAndTargetValue (dbToGain (v (Out, 0)));
    wetAmount.setCurrentAndTargetValue (processedParam->load() > 0.5f ? mixParam->load() * 0.01f : 0.0f);

    dryBuffer.setSize (2, samplesPerBlock, false, false, true);
}

void VoxChainProcessor::processBlock (juce::AudioBuffer<float>& buffer, juce::MidiBuffer&)
{
    juce::ScopedNoDenormals noDenormals;
    const int n = buffer.getNumSamples();
    if (n == 0) return;

    if (getTotalNumInputChannels() == 1) buffer.copyFrom (1, 0, buffer, 0, 0, n);
    else if (getTotalNumInputChannels() == 0) buffer.clear();

    if (dryBuffer.getNumSamples() < n) dryBuffer.setSize (2, n, false, false, true);
    for (int ch = 0; ch < 2; ++ch) dryBuffer.copyFrom (ch, 0, buffer, ch, 0, n);

    float* L = buffer.getWritePointer (0);
    float* R = buffer.getWritePointer (1);
    inputLevel.store (std::max (inputLevel.load(), buffer.getMagnitude (0, n)));

    juce::dsp::AudioBlock<float> block (buffer);
    auto stereo = block.getSubsetChannelBlock (0, 2).getSubBlock (0, (size_t) n);
    juce::dsp::ProcessContextReplacing<float> ctx (stereo);

    // 1. Gate
    if (on (Gate))
    {
        gate.setThreshold (v (Gate, 0));
        gate.setRatio (8.0f);
        gate.setAttack (1.0f);
        gate.setRelease (120.0f);
        gate.process (ctx);
    }

    // 2. Tune
    if (on (Tune))
    {
        tune.setParams (v (Tune, 0) * 0.01f, (int) v (Tune, 1), (int) v (Tune, 2));
        tune.process (L, R, n);
    }

    // 3. Low cut (12 dB/oct x2 = 24 dB/oct)
    if (on (LowCut))
    {
        lowCut1.highPass (sr, v (LowCut, 0), 0.54);
        lowCut2.highPass (sr, v (LowCut, 0), 1.31);
        for (int i = 0; i < n; ++i)
        {
            L[i] = lowCut2.process (lowCut1.process (L[i], 0), 0);
            R[i] = lowCut2.process (lowCut1.process (R[i], 1), 1);
        }
    }

    // 4. EQ
    if (on (Eq))
    {
        eqLow.lowShelf (sr, 180.0, v (Eq, 0));
        eqMid.peak (sr, 2800.0, 0.9, v (Eq, 1));
        eqHigh.highShelf (sr, 9000.0, v (Eq, 2));
        for (int i = 0; i < n; ++i)
        {
            L[i] = eqHigh.process (eqMid.process (eqLow.process (L[i], 0), 0), 0);
            R[i] = eqHigh.process (eqMid.process (eqLow.process (R[i], 1), 1), 1);
        }
    }

    // 5. De-esser (broadband, keyed from the sibilance band)
    if (on (DeEss))
    {
        deEssDetect.highPass (sr, v (DeEss, 1), 0.9);
        const float thresh = v (DeEss, 0);
        const float gainSmooth = (float) std::exp (-1.0 / (0.002 * sr));
        for (int i = 0; i < n; ++i)
        {
            const float key = deEssDetect.process (0.5f * (L[i] + R[i]), 0);
            const float env = deEssEnv.process (std::abs (key));
            const float over = gainToDb (env) - thresh;
            const float target = over > 0.0f ? dbToGain (-std::min (over * 0.75f, 12.0f)) : 1.0f;
            deEssGain = target + gainSmooth * (deEssGain - target);
            L[i] *= deEssGain;
            R[i] *= deEssGain;
        }
    }

    // 6. Compressor
    if (on (Comp))
    {
        comp.setThreshold (v (Comp, 0));
        comp.setRatio (v (Comp, 1));
        comp.setAttack (5.0f);
        comp.setRelease (90.0f);
        comp.process (ctx);
        makeupGain.setTargetValue (dbToGain (v (Comp, 2)));
        for (int i = 0; i < n; ++i)
        {
            const float g = makeupGain.getNextValue();
            L[i] *= g;
            R[i] *= g;
        }
    }

    // 7. Saturation
    if (on (Sat))
    {
        const float k = dbToGain (v (Sat, 0));
        const float norm = 1.0f / std::pow (k, 0.6f);
        const float mix = v (Sat, 1) * 0.01f;
        for (int i = 0; i < n; ++i)
        {
            L[i] += mix * (std::tanh (k * L[i]) * norm - L[i]);
            R[i] += mix * (std::tanh (k * R[i]) * norm - R[i]);
        }
    }

    // 8. Air: high shelf + a touch of harmonic excitement
    if (on (Air))
    {
        const float amount = v (Air, 0);
        airShelf.highShelf (sr, 11000.0, amount);
        airExcite.highPass (sr, 5000.0, 0.707);
        const float ex = amount / 12.0f * 0.15f;
        for (int i = 0; i < n; ++i)
        {
            L[i] = airShelf.process (L[i], 0) + ex * std::tanh (4.0f * airExcite.process (L[i], 0));
            R[i] = airShelf.process (R[i], 1) + ex * std::tanh (4.0f * airExcite.process (R[i], 1));
        }
    }

    // 9. Doubler: two short, slowly drifting delays panned hard L/R
    if (on (Doubler))
    {
        const float amt = v (Doubler, 0) * 0.01f * 0.7f;
        const float inc = (float) (2.0 * kPi * 0.35 / sr);
        const float ms = (float) (sr * 0.001);
        for (int i = 0; i < n; ++i)
        {
            doublerLine.push (0.5f * (L[i] + R[i]));
            const float dl = (13.0f + 1.5f * std::sin (doublerPhase)) * ms;
            const float dr = (19.0f + 1.5f * std::sin (doublerPhase + 1.7f)) * ms;
            L[i] += amt * doublerLine.read (dl);
            R[i] += amt * doublerLine.read (dr);
            doublerPhase += inc;
            if (doublerPhase > (float) (2.0 * kPi)) doublerPhase -= (float) (2.0 * kPi);
        }
    }

    // 10. Chorus
    if (on (Chorus))
    {
        chorus.setRate (0.9f);
        chorus.setDepth (v (Chorus, 0) * 0.006f);
        chorus.setCentreDelay (8.0f);
        chorus.setFeedback (0.1f);
        chorus.setMix (v (Chorus, 1) * 0.01f);
        chorus.process (ctx);
    }

    // 11. Ping-pong delay synced to the host tempo
    if (on (Delay))
    {
        double bpm = 120.0;
        if (auto* ph = getPlayHead())
            if (auto pos = ph->getPosition())
                if (auto b = pos->getBpm()) bpm = juce::jlimit (30.0, 300.0, *b);

        static const float beats[] = { 0.25f, 0.5f, 0.75f, 1.0f, 2.0f };
        const int idx = juce::jlimit (0, 4, (int) v (Delay, 0));
        const float target = (float) std::min (60.0 / bpm * beats[idx] * sr, 3.9 * sr);
        if (delaySamples <= 0.0f) delaySamples = target;

        const float fb = v (Delay, 1) * 0.01f, mix = v (Delay, 2) * 0.01f;
        const float lp = (float) std::exp (-2.0 * kPi * 4500.0 / sr);
        for (int i = 0; i < n; ++i)
        {
            delaySamples += 0.0005f * (target - delaySamples);
            const float rl = delayL.read (delaySamples), rr = delayR.read (delaySamples);
            delayLpL = rl + lp * (delayLpL - rl);
            delayLpR = rr + lp * (delayLpR - rr);
            delayL.push (0.5f * (L[i] + R[i]) + fb * delayLpR);
            delayR.push (fb * delayLpL);
            L[i] += mix * rl;
            R[i] += mix * rr;
        }
    }

    // 12. Reverb
    if (on (Reverb))
    {
        const float mix = v (Reverb, 2) * 0.01f;
        juce::dsp::Reverb::Parameters p;
        p.roomSize = 0.3f + v (Reverb, 0) * 0.0068f;
        p.damping = v (Reverb, 1) * 0.01f;
        p.wetLevel = mix * 0.7f;
        p.dryLevel = 1.0f - mix * 0.35f;
        p.width = 1.0f;
        p.freezeMode = 0.0f;
        reverb.setParameters (p);
        reverb.process (ctx);
    }

    // 13. Stereo width (mid/side)
    if (on (Width))
    {
        const float w = v (Width, 0) * 0.01f;
        for (int i = 0; i < n; ++i)
        {
            const float mid = 0.5f * (L[i] + R[i]), side = 0.5f * (L[i] - R[i]) * w;
            L[i] = mid + side;
            R[i] = mid - side;
        }
    }

    // 14. Lo-fi / telephone
    if (on (LoFi))
    {
        const float amt = v (LoFi, 0) * 0.01f;
        lofiHp.highPass (sr, 450.0, 0.8);
        lofiLp.lowPass (sr, 3200.0, 0.8);
        for (int i = 0; i < n; ++i)
        {
            const float tl = std::tanh (2.0f * lofiLp.process (lofiHp.process (L[i], 0), 0)) * 0.8f;
            const float tr = std::tanh (2.0f * lofiLp.process (lofiHp.process (R[i], 1), 1)) * 0.8f;
            L[i] += amt * (tl - L[i]);
            R[i] += amt * (tr - R[i]);
        }
    }

    // 15. Limiter: instant attack, smooth release, never exceeds the ceiling
    if (on (Limit))
    {
        const float ceiling = dbToGain (v (Limit, 0));
        for (int i = 0; i < n; ++i)
        {
            const float peak = std::max (std::abs (L[i]), std::abs (R[i]));
            const float needed = peak > ceiling ? ceiling / peak : 1.0f;
            limiterGain = needed < limiterGain ? needed : needed + limiterRelease * (limiterGain - needed);
            L[i] = juce::jlimit (-ceiling, ceiling, L[i] * limiterGain);
            R[i] = juce::jlimit (-ceiling, ceiling, R[i] * limiterGain);
        }
    }

    // 16. Output gain
    outGain.setTargetValue (on (Out) ? dbToGain (v (Out, 0)) : 1.0f);

    // Dry / processed blend (A/B switch and global mix)
    wetAmount.setTargetValue (processedParam->load() > 0.5f ? mixParam->load() * 0.01f : 0.0f);
    const float* dL = dryBuffer.getReadPointer (0);
    const float* dR = dryBuffer.getReadPointer (1);
    for (int i = 0; i < n; ++i)
    {
        const float g = outGain.getNextValue();
        const float w = wetAmount.getNextValue();
        L[i] = dL[i] + w * (L[i] * g - dL[i]);
        R[i] = dR[i] + w * (R[i] * g - dR[i]);
    }

    for (int ch = 2; ch < buffer.getNumChannels(); ++ch) buffer.clear (ch, 0, n);
    outputLevel.store (std::max (outputLevel.load(), buffer.getMagnitude (0, n)));
}

void VoxChainProcessor::getStateInformation (juce::MemoryBlock& destData)
{
    if (auto xml = apvts.copyState().createXml())
        copyXmlToBinary (*xml, destData);
}

void VoxChainProcessor::setStateInformation (const void* data, int sizeInBytes)
{
    if (auto xml = getXmlFromBinary (data, sizeInBytes))
        if (xml->hasTagName (apvts.state.getType()))
            apvts.replaceState (juce::ValueTree::fromXml (*xml));
}

juce::AudioProcessorEditor* VoxChainProcessor::createEditor()
{
    return new VoxChainEditor (*this);
}

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter()
{
    return new VoxChainProcessor();
}
