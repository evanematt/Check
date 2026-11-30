#pragma once

#include <string>
#include <vector>

// Static description of the 16 modules of the chain, their parameters and
// the words the assistant recognises for each one. Order here is the
// processing order.
namespace vox
{
enum ModuleIndex
{
    Gate, Tune, LowCut, Eq, DeEss, Comp, Sat, Air,
    Doubler, Chorus, Delay, Reverb, Width, LoFi, Limit, Out,
    NumModules
};

struct ParamDef
{
    const char* id;
    const char* label;
    float min, max, def;
    const char* unit;
    std::vector<const char*> choices = {}; // non-empty = choice parameter
    float skewCentre = 0.0f;          // 0 = linear
};

struct ModuleDef
{
    const char* id;
    const char* name;
    bool defaultOn;
    std::vector<ParamDef> params;
    int mainParam;     // the parameter "more"/"less" changes
    bool mainInverted; // "more" lowers the value (e.g. thresholds)
    std::vector<const char*> aliases; // lower-case, UTF-8
};

inline const std::vector<ModuleDef>& moduleDefs()
{
    static const std::vector<ModuleDef> defs = {
        { "gate", "Gate", true,
          { { "thresh", "Thresh", -80.0f, 0.0f, -55.0f, "dB" } }, 0, false,
          { "gate", "noise", "гейт", "шумодав", "шумоподав", "шум" } },

        { "tune", "Tune", false,
          { { "speed", "Speed", 0.0f, 100.0f, 70.0f, "%" },
            { "key", "Key", 0.0f, 11.0f, 0.0f, "", { "C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B" } },
            { "scale", "Scale", 0.0f, 2.0f, 0.0f, "", { "Chromatic", "Major", "Minor" } } }, 0, false,
          { "autotune", "auto-tune", "tune", "автотюн", "автотюнь", "тюн" } },

        { "lowcut", "Low Cut", true,
          { { "freq", "Freq", 20.0f, 400.0f, 90.0f, "Hz", {}, 100.0f } }, 0, false,
          { "lowcut", "low cut", "hpf", "highpass", "срез", "зріз", "обріз", "обрез", "гул" } },

        { "eq", "EQ", true,
          { { "low", "Low", -12.0f, 12.0f, 0.0f, "dB" },
            { "mid", "Mid", -12.0f, 12.0f, 0.0f, "dB" },
            { "high", "High", -12.0f, 12.0f, 1.5f, "dB" } }, 2, false,
          { "eq", "equal", "еквалайз", "эквалайз", "екв", "экв", "еку" } },

        { "deess", "De-Ess", true,
          { { "thresh", "Thresh", -50.0f, 0.0f, -28.0f, "dB" },
            { "freq", "Freq", 3000.0f, 10000.0f, 6500.0f, "Hz" } }, 0, true,
          { "deess", "de-ess", "деес", "деэс", "сибіл", "сибил", "шипіл", "шипящ", "свистя", "свистящ" } },

        { "comp", "Comp", true,
          { { "thresh", "Thresh", -40.0f, 0.0f, -18.0f, "dB" },
            { "ratio", "Ratio", 1.0f, 20.0f, 4.0f, ":1", {}, 4.0f },
            { "makeup", "Gain", 0.0f, 18.0f, 4.0f, "dB" } }, 0, true,
          { "comp", "компр", "компрес", "компресс", "стиск", "сжат" } },

        { "sat", "Saturate", true,
          { { "drive", "Drive", 0.0f, 24.0f, 4.0f, "dB" },
            { "mix", "Mix", 0.0f, 100.0f, 60.0f, "%" } }, 0, false,
          { "sat", "satur", "distort", "warm", "сатур", "дисторш", "перегруз", "тепл", "грязь", "бруд" } },

        { "air", "Air", true,
          { { "amount", "Amount", 0.0f, 12.0f, 3.0f, "dB" } }, 0, false,
          { "air", "bright", "повітр", "воздух", "яскрав", "ярк", "блиск", "блеск" } },

        { "double", "Doubler", false,
          { { "amount", "Amount", 0.0f, 100.0f, 50.0f, "%" } }, 0, false,
          { "double", "дабл", "дубл", "даблер" } },

        { "chorus", "Chorus", false,
          { { "depth", "Depth", 0.0f, 100.0f, 40.0f, "%" },
            { "mix", "Mix", 0.0f, 100.0f, 35.0f, "%" } }, 1, false,
          { "chorus", "хорус" } },

        { "delay", "Delay", false,
          { { "time", "Time", 0.0f, 4.0f, 3.0f, "", { "1/16", "1/8", "1/8 D", "1/4", "1/2" } },
            { "fb", "Feedback", 0.0f, 90.0f, 30.0f, "%" },
            { "mix", "Mix", 0.0f, 100.0f, 18.0f, "%" } }, 2, false,
          { "delay", "echo", "діле", "диле", "деле", "ділэ", "ехо", "эхо", "відлун" } },

        { "reverb", "Reverb", false,
          { { "size", "Size", 0.0f, 100.0f, 55.0f, "%" },
            { "damp", "Damp", 0.0f, 100.0f, 50.0f, "%" },
            { "mix", "Mix", 0.0f, 100.0f, 18.0f, "%" } }, 2, false,
          { "reverb", "verb", "space", "ревер", "реверб", "простір", "простор", "пространств" } },

        { "width", "Width", false,
          { { "width", "Width", 0.0f, 200.0f, 140.0f, "%" } }, 0, false,
          { "width", "wide", "stereo", "ширин", "широк", "ширш", "стерео" } },

        { "lofi", "Lo-Fi", false,
          { { "amount", "Amount", 0.0f, 100.0f, 70.0f, "%" } }, 0, false,
          { "lofi", "lo-fi", "phone", "radio", "лоуфай", "лофай", "телефон", "радіо", "радио" } },

        { "limit", "Limiter", true,
          { { "ceiling", "Ceiling", -12.0f, 0.0f, -1.0f, "dB" } }, 0, true,
          { "limit", "лімітер", "лимитер", "ліміт", "лимит" } },

        { "out", "Output", true,
          { { "gain", "Gain", -24.0f, 12.0f, 0.0f, "dB" } }, 0, false,
          { "output", "volume", "louder", "гучн", "громк", "вихід", "выход" } },
    };
    return defs;
}

inline std::string paramId (int module, int param)
{
    const auto& m = moduleDefs()[(size_t) module];
    return std::string (m.id) + "_" + m.params[(size_t) param].id;
}

inline std::string enableId (int module)
{
    return std::string (moduleDefs()[(size_t) module].id) + "_on";
}

static constexpr const char* kProcessedId = "processed"; // A/B: dry vs processed
static constexpr const char* kMixId = "mix";
} // namespace vox
