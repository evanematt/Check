#include "Assistant.h"
#include "ModuleDefs.h"

#include <utility>

namespace vox
{
namespace
{
juce::String u (const char* utf8) { return juce::String::fromUTF8 (utf8); }

// ---------------------------------------------------------------------------
// Presets
struct Preset
{
    const char* name;
    std::vector<const char*> keywords;
    std::vector<std::pair<const char*, float>> values;
};

const std::vector<Preset>& presets()
{
    static const std::vector<Preset> list = {
        { "Natural", { "natural", "натур", "default", "дефолт", "basic", "базов", "reset", "скин", "скид", "сброс" }, {} },

        { "Dark Trap", { "dark", "темн", "trap", "трап", "мрачн", "похмур" },
          { { "tune_on", 1 }, { "tune_speed", 92 }, { "tune_scale", 2 },
            { "eq_low", 2 }, { "eq_mid", -2 }, { "eq_high", 1 },
            { "comp_thresh", -22 }, { "comp_ratio", 5 }, { "sat_drive", 7 }, { "air_amount", 2 },
            { "double_on", 1 }, { "double_amount", 35 },
            { "delay_on", 1 }, { "delay_time", 3 }, { "delay_fb", 35 }, { "delay_mix", 20 },
            { "reverb_on", 1 }, { "reverb_size", 75 }, { "reverb_damp", 65 }, { "reverb_mix", 22 },
            { "width_on", 1 }, { "width_width", 150 } } },

        { "Melodic Rap", { "melod", "мелод", "співуч", "спевн" },
          { { "tune_on", 1 }, { "tune_speed", 75 }, { "air_amount", 4 },
            { "chorus_on", 1 }, { "chorus_depth", 30 }, { "chorus_mix", 25 },
            { "delay_on", 1 }, { "delay_time", 2 }, { "delay_fb", 30 }, { "delay_mix", 18 },
            { "reverb_on", 1 }, { "reverb_size", 60 }, { "reverb_mix", 18 },
            { "width_on", 1 } } },

        { "Hard Rap", { "hard", "drill", "дрил", "rap", "реп", "рэп", "жорст", "жестк", "агрес", "aggress" },
          { { "comp_thresh", -26 }, { "comp_ratio", 8 }, { "comp_makeup", 7 },
            { "sat_drive", 10 }, { "sat_mix", 70 }, { "eq_mid", 3 }, { "eq_high", 3 }, { "deess_thresh", -30 },
            { "double_on", 1 }, { "double_amount", 45 },
            { "delay_on", 1 }, { "delay_time", 1 }, { "delay_fb", 15 }, { "delay_mix", 10 } } },

        { "Clean Pop", { "pop", "поп", "clean", "чист" },
          { { "tune_on", 1 }, { "tune_speed", 45 }, { "tune_scale", 1 },
            { "comp_thresh", -20 }, { "comp_ratio", 3 }, { "air_amount", 5 }, { "eq_high", 3 },
            { "delay_on", 1 }, { "delay_time", 3 }, { "delay_fb", 25 }, { "delay_mix", 12 },
            { "reverb_on", 1 }, { "reverb_size", 50 }, { "reverb_mix", 16 },
            { "width_on", 1 }, { "width_width", 130 } } },

        { "Podcast", { "podcast", "подкаст", "голос", "voice", "speech", "розмов", "разговор", "мовлен", "речь" },
          { { "gate_thresh", -50 }, { "lowcut_freq", 100 }, { "eq_low", 1 }, { "eq_mid", 1 }, { "eq_high", 2 },
            { "comp_thresh", -24 }, { "comp_ratio", 4 }, { "comp_makeup", 6 },
            { "sat_on", 0 }, { "deess_thresh", -32 }, { "air_amount", 2 } } },

        { "Lo-Fi Phone", { "lofi", "lo-fi", "лоуфай", "лофай", "phone", "телефон", "radio", "радіо", "радио" },
          { { "lofi_on", 1 }, { "lofi_amount", 85 }, { "sat_drive", 12 }, { "air_on", 0 },
            { "delay_on", 1 }, { "delay_time", 1 }, { "delay_fb", 25 }, { "delay_mix", 15 },
            { "reverb_on", 1 }, { "reverb_size", 30 }, { "reverb_mix", 12 } } },

        { "Ambient Dream", { "ambient", "ембієнт", "эмбиент", "dream", "мрі", "мечт", "косм" },
          { { "tune_on", 1 }, { "tune_speed", 60 },
            { "chorus_on", 1 }, { "chorus_depth", 50 }, { "chorus_mix", 35 },
            { "delay_on", 1 }, { "delay_time", 2 }, { "delay_fb", 55 }, { "delay_mix", 28 },
            { "reverb_on", 1 }, { "reverb_size", 95 }, { "reverb_damp", 40 }, { "reverb_mix", 40 },
            { "width_on", 1 }, { "width_width", 180 } } },
    };
    return list;
}

// ---------------------------------------------------------------------------
// Parameter helpers
void setPlain (juce::AudioProcessorValueTreeState& s, const juce::String& id, float value)
{
    if (auto* p = s.getParameter (id))
    {
        p->beginChangeGesture();
        p->setValueNotifyingHost (p->convertTo0to1 (value));
        p->endChangeGesture();
    }
}

float getPlain (juce::AudioProcessorValueTreeState& s, const juce::String& id)
{
    if (auto* p = s.getParameter (id)) return p->convertFrom0to1 (p->getValue());
    return 0.0f;
}

// ---------------------------------------------------------------------------
// Text handling
juce::juce_wchar lower (juce::juce_wchar c)
{
    if (c >= 'A' && c <= 'Z') return c + 32;
    if (c >= 0x410 && c <= 0x42F) return c + 0x20; // А-Я
    if (c >= 0x400 && c <= 0x40F) return c + 0x50; // Ѐ-Џ (Ё, Є, І, Ї ...)
    if (c == 0x490) return 0x491;                  // Ґ
    if (c == 0x2019 || c == 0x2BC) return '\'';    // typographic apostrophes
    return c;
}

bool isWordChar (juce::juce_wchar c)
{
    return juce::CharacterFunctions::isLetterOrDigit (c) || c >= 0x400 || c == '#' || c == '-' || c == '\'';
}

using Clause = juce::StringArray;

std::vector<Clause> splitClauses (const juce::String& text)
{
    juce::String norm;
    for (auto p = text.getCharPointer(); ! p.isEmpty(); ++p)
    {
        const auto c = lower (*p);
        if (c == ',' || c == ';' || c == '.' || c == '!' || c == '?' || c == '\n') norm << " | ";
        else if (isWordChar (c)) norm << juce::String::charToString (c);
        else norm << " ";
    }

    static const juce::StringArray breakers { "|", "but", "then", u ("але"), u ("но"), u ("потім"), u ("потом"),
                                              u ("однак"), u ("однако") };

    std::vector<Clause> clauses (1);
    for (auto& tok : juce::StringArray::fromTokens (norm, " ", ""))
    {
        if (tok.isEmpty()) continue;
        if (breakers.contains (tok))
        {
            if (! clauses.back().isEmpty()) clauses.emplace_back();
            continue;
        }
        clauses.back().add (tok);
    }
    if (clauses.back().isEmpty() && clauses.size() > 1) clauses.pop_back();
    return clauses;
}

// Stems of 3+ characters match the start of a word, shorter ones (or ones
// written as "=word") the whole word; stems with a space match anywhere.
bool matches (const Clause& c, const juce::String& stem)
{
    if (stem.startsWithChar ('=')) return c.contains (stem.substring (1));
    if (stem.containsChar (' ')) return c.joinIntoString (" ").contains (stem);
    for (auto& t : c)
        if (stem.length() >= 3 ? t.startsWith (stem) : t == stem) return true;
    return false;
}

bool matchesAny (const Clause& c, std::initializer_list<const char*> stems)
{
    for (auto* s : stems)
        if (matches (c, u (s))) return true;
    return false;
}

enum class Action { None, Add, Remove, More, Less };

Action detectAction (const Clause& c)
{
    if (matchesAny (c, { "менш", "меньш", "less", "слабш", "тихіш", "тише", "quiet", "поменш", "уменьш", "зменш",
                         "reduce", "lower", "softer" }))
        return Action::Less;
    if (matchesAny (c, { "більш", "больш", "more", "сильн", "посил", "підсил", "усил", "boost", "increase", "збільш",
                         "увелич", "гучніш", "громч", "louder", "ширш", "шире", "wider" }))
        return Action::More;
    if (matchesAny (c, { "прибер", "убер", "убра", "вимк", "выкл", "видал", "удал", "remove", "disable", "delete",
                         "kill", "bypass", "без", "off", "no", "нет", "ні", "не треба", "не нужн", "не потр" }))
        return Action::Remove;
    if (matchesAny (c, { "дода", "добав", "увімк", "вкл", "включ", "add", "enable", "постав", "став", "встав",
                         "накин", "turn on", "put" }))
        return Action::Add;
    return Action::None;
}

// Words that name a problem the module fixes: "remove noise" means more gate.
bool isProblemWord (const juce::String& alias)
{
    for (auto* s : { "шум", "noise", "гул", "сибіл", "сибил", "шипі", "шипя", "свист" })
        if (alias == u (s)) return true;
    return false;
}

int findPreset (const Clause& c)
{
    const auto& list = presets();
    for (int i = 0; i < (int) list.size(); ++i)
        for (auto* k : list[(size_t) i].keywords)
            if (matches (c, u (k))) return i;
    return -1;
}

int parseKey (const Clause& c)
{
    static const char* names[] = { "c", "c#", "d", "d#", "e", "f", "f#", "g", "g#", "a", "a#", "b" };
    static const std::pair<const char*, int> extra[] = { { "db", 1 }, { "eb", 3 }, { "gb", 6 }, { "ab", 8 },
                                                         { "bb", 10 }, { "h", 11 }, { "до", 0 }, { "ре", 2 },
                                                         { "мі", 4 }, { "ми", 4 }, { "фа", 5 }, { "соль", 7 },
                                                         { "сол", 7 }, { "ля", 9 }, { "сі", 11 }, { "си", 11 } };
    for (auto t : c)
    {
        if (t.length() >= 2 && t.endsWithChar ('m') && t.length() <= 3) t = t.dropLastCharacters (1);
        for (int i = 0; i < 12; ++i)
            if (t == names[i]) return i;
        for (auto& e : extra)
            if (t == u (e.first)) return e.second;
    }
    return -1;
}

juce::String percentText (float v, float min, float max)
{
    return juce::String (juce::roundToInt ((v - min) / (max - min) * 100.0f)) + "%";
}
} // namespace

// ---------------------------------------------------------------------------
juce::StringArray presetNames()
{
    juce::StringArray names;
    for (auto& p : presets()) names.add (p.name);
    return names;
}

void applyPreset (int presetIndex, juce::AudioProcessorValueTreeState& state)
{
    const auto& list = presets();
    if (presetIndex < 0 || presetIndex >= (int) list.size()) return;

    for (int m = 0; m < NumModules; ++m)
    {
        const auto& md = moduleDefs()[(size_t) m];
        setPlain (state, enableId (m), md.defaultOn ? 1.0f : 0.0f);
        for (int p = 0; p < (int) md.params.size(); ++p)
            setPlain (state, paramId (m, p), md.params[(size_t) p].def);
    }
    for (auto& [id, value] : list[(size_t) presetIndex].values)
        setPlain (state, id, value);
    setPlain (state, kProcessedId, 1.0f);
}

AssistantReply runCommand (const juce::String& text, juce::AudioProcessorValueTreeState& state)
{
    AssistantReply reply;
    juce::StringArray done;
    const auto& defs = moduleDefs();

    auto touch = [&reply] (int m) { reply.touchedModules.addIfNotAlreadyThere (m); };

    for (auto& clause : splitClauses (text))
    {
        if (clause.isEmpty()) continue;

        // Which modules does this clause talk about?
        juce::Array<int> mods;
        bool problemWord = false;
        for (int m = 0; m < NumModules; ++m)
            for (auto* a : defs[(size_t) m].aliases)
                if (matches (clause, u (a)))
                {
                    mods.addIfNotAlreadyThere (m);
                    problemWord = problemWord || isProblemWord (u (a));
                }

        const bool styleTrigger = matchesAny (clause, { "=як", "=как", "like", "=під", "=под", "стил", "style", "пресет",
                                                        "preset", "звук", "sound", "vibe", "вайб" });
        const bool resetWord = matchesAny (clause, { "скин", "скид", "сброс", "reset" });

        // 1. Style presets ("як темний трап", "make it sound like pop", "скинь")
        const int preset = findPreset (clause);
        if (preset >= 0 && (styleTrigger || resetWord || mods.isEmpty()))
        {
            applyPreset (preset, state);
            for (int m = 0; m < NumModules; ++m) touch (m);
            int active = 0;
            for (int m = 0; m < NumModules; ++m) active += getPlain (state, enableId (m)) > 0.5f ? 1 : 0;
            done.add (u ("пресет ") + presets()[(size_t) preset].name);
            reply.detail = juce::String (active) + u (" модулів у ланцюжку");
            continue;
        }

        auto action = detectAction (clause);

        // 2. Dry / processed switch
        if (mods.isEmpty())
        {
            if (matchesAny (clause, { "dry", "сух", "оригінал", "оригинал", "original" })
                || (action == Action::Remove && matchesAny (clause, { "все", "всё", "all", "everything" })))
            {
                setPlain (state, kProcessedId, 0.0f);
                done.add (u ("сухий сигнал (A/B)"));
                continue;
            }
            if (matchesAny (clause, { "processed", "оброб", "wet", "punch", "мокр" }))
            {
                setPlain (state, kProcessedId, 1.0f);
                done.add (u ("оброблений сигнал (A/B)"));
                continue;
            }
        }

        // "make it louder / quieter" without naming a module → output
        if (mods.isEmpty() && (action == Action::More || action == Action::Less)
            && matchesAny (clause, { "гучн", "громк", "тихіш", "тише", "louder", "quiet", "volume" }))
            mods.add (Out);

        // 3. Key / scale for the tuner ("автотюн в ля мінор", "key F#m")
        const bool keyContext = mods.contains (Tune) || matchesAny (clause, { "тональн", "key", "лад", "гамм", "scale" });
        if (keyContext)
        {
            const int key = parseKey (clause);
            int scale = -1;
            if (matchesAny (clause, { "мінор", "минор", "minor", "мол" })) scale = 2;
            else if (matchesAny (clause, { "мажор", "major", "дур" })) scale = 1;
            else if (matchesAny (clause, { "хромат", "chromatic" })) scale = 0;
            if (key < 0 && scale < 0)
                for (auto t : clause)
                    if (t.length() >= 2 && t.length() <= 3 && t.endsWithChar ('m') && parseKey (juce::StringArray (t)) >= 0) scale = 2;

            if (key >= 0 || scale >= 0)
            {
                setPlain (state, enableId (Tune), 1.0f);
                if (key >= 0) setPlain (state, paramId (Tune, 1), (float) key);
                if (scale >= 0) setPlain (state, paramId (Tune, 2), (float) scale);
                const auto& td = defs[Tune];
                done.add ("Tune: " + juce::String (td.params[1].choices[(size_t) getPlain (state, paramId (Tune, 1))]) + " "
                          + td.params[2].choices[(size_t) getPlain (state, paramId (Tune, 2))]);
                touch (Tune);
                if (action == Action::None || action == Action::Add) mods.removeFirstMatchingValue (Tune);
            }

            if (mods.contains (Tune))
            {
                if (matchesAny (clause, { "жорст", "жестк", "hard", "робот", "robot", "швидк", "быстр", "fast" }))
                {
                    setPlain (state, paramId (Tune, 0), 100.0f);
                    setPlain (state, enableId (Tune), 1.0f);
                    done.add (u ("Tune: жорсткий"));
                    touch (Tune);
                    mods.removeFirstMatchingValue (Tune);
                }
                else if (matchesAny (clause, { "м'як", "мягк", "soft", "природ", "естеств", "natural", "легк", "трох" }))
                {
                    setPlain (state, paramId (Tune, 0), 40.0f);
                    setPlain (state, enableId (Tune), 1.0f);
                    done.add (u ("Tune: м'який"));
                    touch (Tune);
                    mods.removeFirstMatchingValue (Tune);
                }
            }
        }

        if (problemWord && action == Action::Remove) action = Action::More;
        if (action == Action::None) action = Action::Add;

        // 4. Module actions
        for (int m : mods)
        {
            const auto& md = defs[(size_t) m];
            touch (m);

            if (action == Action::Remove)
            {
                setPlain (state, enableId (m), 0.0f);
                done.add (u ("вимкнув ") + md.name);
            }
            else if (action == Action::Add)
            {
                setPlain (state, enableId (m), 1.0f);
                done.add (u ("додав ") + md.name);
            }
            else
            {
                const auto& pd = md.params[(size_t) md.mainParam];
                const auto id = paramId (m, md.mainParam);
                float dir = action == Action::More ? 1.0f : -1.0f;
                if (md.mainInverted) dir = -dir;
                const float value = juce::jlimit (pd.min, pd.max, getPlain (state, id) + dir * 0.2f * (pd.max - pd.min));
                setPlain (state, id, value);
                setPlain (state, enableId (m), 1.0f);
                done.add (juce::String (md.name) + (action == Action::More ? u (" більше") : u (" менше")) + " ("
                          + pd.label + " " + percentText (value, pd.min, pd.max) + ")");
            }
        }
    }

    reply.understood = ! done.isEmpty();
    if (reply.understood)
    {
        reply.title = u ("Готово: ") + done.joinIntoString (", ");
        if (reply.detail.isEmpty())
        {
            int active = 0;
            for (int m = 0; m < NumModules; ++m) active += getPlain (state, enableId (m)) > 0.5f ? 1 : 0;
            reply.detail = u ("Оновив ланцюжок: ") + juce::String (active) + u (" модулів активні");
        }
    }
    else
    {
        reply.title = u ("Не зрозумів команду");
        reply.detail = u ("Спробуй: «додай автотюн», «прибери ревер і ділей», «більше компресії», «як темний трап»");
    }
    return reply;
}
} // namespace vox
