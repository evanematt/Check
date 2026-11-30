// Headless checks for the DSP chain and the text assistant.
// Build with -DVOX_BUILD_TESTS=ON and run VoxChainTests [snapshot.png].
#include "../Source/Assistant.h"
#include "../Source/PluginProcessor.h"

#include <juce_gui_basics/juce_gui_basics.h>

using namespace vox;

static int failures = 0;
#define CHECK(cond, msg)                                                       \
    do {                                                                       \
        if (cond) std::cout << "  ok   " << msg << "\n";                       \
        else { std::cout << "  FAIL " << msg << "\n"; ++failures; }            \
    } while (0)

static float plain (VoxChainProcessor& p, const juce::String& id)
{
    auto* param = p.apvts.getParameter (id);
    return param->convertFrom0to1 (param->getValue());
}

static juce::String u (const char* s) { return juce::String::fromUTF8 (s); }

// Estimates the frequency of the last half of a signal from zero crossings.
static double estimateFreq (const float* x, int n, double sr)
{
    int first = -1, last = -1, count = 0;
    for (int i = n / 2 + 1; i < n; ++i)
        if (x[i - 1] < 0.0f && x[i] >= 0.0f)
        {
            if (first < 0) first = i;
            last = i;
            ++count;
        }
    return count > 1 ? (count - 1) * sr / (last - first) : 0.0;
}

static void render (VoxChainProcessor& p, juce::AudioBuffer<float>& signal, int block = 512)
{
    juce::MidiBuffer midi;
    for (int pos = 0; pos < signal.getNumSamples(); pos += block)
    {
        const int n = std::min (block, signal.getNumSamples() - pos);
        juce::AudioBuffer<float> view (signal.getArrayOfWritePointers(), 2, pos, n);
        p.processBlock (view, midi);
    }
}

int main (int argc, char** argv)
{
    juce::ScopedJuceInitialiser_GUI juceInit;
    const double sr = 48000.0;

    std::cout << "Assistant\n";
    {
        VoxChainProcessor p;
        auto r = runCommand (u ("додай автотюн"), p.apvts);
        CHECK (plain (p, "tune_on") > 0.5f, "«додай автотюн» enables Tune");

        runCommand (u ("додай ревер і ділей"), p.apvts);
        r = runCommand (u ("убери ревер и дилей"), p.apvts);
        CHECK (plain (p, "reverb_on") < 0.5f && plain (p, "delay_on") < 0.5f, "«убери ревер и дилей» disables both");
        std::cout << "       -> " << r.title << "\n";

        r = runCommand (u ("зроби як темний трап, але без ділею"), p.apvts);
        CHECK (plain (p, "tune_on") > 0.5f && plain (p, "reverb_on") > 0.5f && plain (p, "delay_on") < 0.5f,
               "«як темний трап, але без ділею» = preset minus delay");
        std::cout << "       -> " << r.title << "\n";

        const float before = plain (p, "comp_thresh");
        runCommand ("more compression", p.apvts);
        CHECK (plain (p, "comp_thresh") < before, "«more compression» lowers the threshold");

        runCommand (u ("автотюн в ля мінор"), p.apvts);
        CHECK ((int) plain (p, "tune_key") == 9 && (int) plain (p, "tune_scale") == 2, "«автотюн в ля мінор» sets A minor");

        runCommand (u ("прибери шум"), p.apvts);
        CHECK (plain (p, "gate_on") > 0.5f, "«прибери шум» keeps the gate on (more gating)");

        runCommand (u ("сухий"), p.apvts);
        CHECK (plain (p, "processed") < 0.5f, "«сухий» switches A/B to dry");
        runCommand (u ("скинь"), p.apvts);
        CHECK (plain (p, "processed") > 0.5f && plain (p, "tune_on") < 0.5f, "«скинь» restores the natural chain");

        r = runCommand ("blah blah", p.apvts);
        CHECK (! r.understood, "nonsense is reported as not understood");
    }

    std::cout << "Pitch correction\n";
    {
        VoxChainProcessor p;
        p.setPlayConfigDetails (2, 2, sr, 512);
        p.prepareToPlay (sr, 512);
        applyPreset (0, p.apvts);
        for (auto* id : { "gate_on", "lowcut_on", "eq_on", "deess_on", "comp_on", "sat_on", "air_on", "limit_on" })
            p.apvts.getParameter (id)->setValueNotifyingHost (0.0f);
        p.apvts.getParameter ("tune_on")->setValueNotifyingHost (1.0f);
        p.apvts.getParameter ("tune_speed")->setValueNotifyingHost (1.0f);

        const double inFreq = 220.0 * std::pow (2.0, 0.4 / 12.0); // 40 cents sharp of A3
        juce::AudioBuffer<float> sig (2, (int) sr);
        for (int i = 0; i < sig.getNumSamples(); ++i)
            sig.setSample (0, i, 0.3f * (float) std::sin (2.0 * kPi * inFreq * i / sr)), sig.setSample (1, i, sig.getSample (0, i));
        render (p, sig);
        const double out = estimateFreq (sig.getReadPointer (0), sig.getNumSamples(), sr);
        std::cout << "       in " << inFreq << " Hz -> out " << out << " Hz\n";
        CHECK (std::abs (out - 220.0) < 1.5, "a sharp A3 is pulled to 220 Hz");
    }

    std::cout << "Every preset: finite output under the limiter ceiling\n";
    for (int preset = 0; preset < presetNames().size(); ++preset)
    {
        VoxChainProcessor p;
        p.setPlayConfigDetails (2, 2, sr, 512);
        p.prepareToPlay (sr, 512);
        applyPreset (preset, p.apvts);
        juce::Random rng (42);
        juce::AudioBuffer<float> sig (2, (int) sr * 2);
        for (int i = 0; i < sig.getNumSamples(); ++i)
        {
            const float s = 0.6f * (float) std::sin (2.0 * kPi * 180.0 * i / sr) + 0.4f * (rng.nextFloat() * 2.0f - 1.0f);
            sig.setSample (0, i, s);
            sig.setSample (1, i, s * 0.9f);
        }
        render (p, sig, 333);
        bool finite = true;
        for (int ch = 0; ch < 2; ++ch)
            for (int i = 0; i < sig.getNumSamples(); ++i) finite = finite && std::isfinite (sig.getSample (ch, i));
        const float ceiling = dbToGain (plain (p, "limit_ceiling")) * dbToGain (plain (p, "out_gain")) + 1.0e-4f;
        const float peak = sig.getMagnitude (0, sig.getNumSamples());
        CHECK (finite && peak <= ceiling, presetNames()[preset] + " (peak " + juce::String (peak, 3) + ")");
    }

    if (argc > 1)
    {
        VoxChainProcessor p;
        applyPreset (1, p.apvts);
        std::unique_ptr<juce::AudioProcessorEditor> editor (p.createEditor());
        auto image = editor->createComponentSnapshot (editor->getLocalBounds(), true, 1.0f);
        juce::File out (juce::File::getCurrentWorkingDirectory().getChildFile (argv[1]));
        out.deleteFile();
        juce::FileOutputStream stream (out);
        juce::PNGImageFormat().writeImageToStream (image, stream);
        std::cout << "Snapshot written to " << out.getFullPathName() << "\n";
    }

    std::cout << (failures == 0 ? "All checks passed\n" : "Some checks failed\n");
    return failures == 0 ? 0 : 1;
}
