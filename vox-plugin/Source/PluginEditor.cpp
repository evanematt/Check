#include "PluginEditor.h"
#include "Assistant.h"

using namespace vox;

namespace
{
juce::String u (const char* utf8) { return juce::String::fromUTF8 (utf8); }
constexpr int kWidth = 1000, kHeight = 744;
} // namespace

// ===========================================================================
// LookAndFeel
vox::LookAndFeel::LookAndFeel()
{
    setColour (juce::ResizableWindow::backgroundColourId, colours::bg);
    setColour (juce::Label::textColourId, colours::textDim);
    setColour (juce::TextEditor::backgroundColourId, juce::Colours::transparentBlack);
    setColour (juce::TextEditor::outlineColourId, juce::Colours::transparentBlack);
    setColour (juce::TextEditor::focusedOutlineColourId, juce::Colours::transparentBlack);
    setColour (juce::TextEditor::textColourId, colours::text);
    setColour (juce::TextEditor::highlightColourId, colours::accent.withAlpha (0.35f));
    setColour (juce::CaretComponent::caretColourId, colours::accent);
    setColour (juce::ComboBox::backgroundColourId, colours::panelHi);
    setColour (juce::ComboBox::textColourId, colours::text);
    setColour (juce::ComboBox::outlineColourId, juce::Colours::transparentBlack);
    setColour (juce::ComboBox::arrowColourId, colours::accent);
    setColour (juce::PopupMenu::backgroundColourId, colours::panel);
    setColour (juce::PopupMenu::textColourId, colours::text);
    setColour (juce::PopupMenu::highlightedBackgroundColourId, colours::accent);
    setColour (juce::PopupMenu::highlightedTextColourId, juce::Colours::white);
    setColour (juce::TextButton::textColourOffId, colours::textDim);
    setColour (juce::TextButton::textColourOnId, juce::Colours::white);
    setColour (juce::BubbleComponent::backgroundColourId, colours::panelHi);
    setColour (juce::BubbleComponent::outlineColourId, colours::accent);
    setColour (juce::TooltipWindow::textColourId, colours::text);
}

void vox::LookAndFeel::drawRotarySlider (juce::Graphics& g, int x, int y, int w, int h, float pos, float start,
                                         float end, juce::Slider& slider)
{
    const auto bounds = juce::Rectangle<int> (x, y, w, h).toFloat().reduced (4.0f);
    const float radius = juce::jmin (bounds.getWidth(), bounds.getHeight()) * 0.5f;
    const auto centre = bounds.getCentre();
    const float angle = start + pos * (end - start);
    const float stroke = 3.5f;

    juce::Path track;
    track.addCentredArc (centre.x, centre.y, radius - stroke, radius - stroke, 0.0f, start, end, true);
    g.setColour (colours::panelHi.brighter (0.15f));
    g.strokePath (track, juce::PathStrokeType (stroke, juce::PathStrokeType::curved, juce::PathStrokeType::rounded));

    const auto accent = slider.isEnabled() ? colours::accent : colours::textDim;
    juce::Path value;
    value.addCentredArc (centre.x, centre.y, radius - stroke, radius - stroke, 0.0f, start, angle, true);
    g.setColour (accent);
    g.strokePath (value, juce::PathStrokeType (stroke, juce::PathStrokeType::curved, juce::PathStrokeType::rounded));

    const float inner = radius - stroke * 2.6f;
    g.setColour (colours::panelHi);
    g.fillEllipse (centre.x - inner, centre.y - inner, inner * 2.0f, inner * 2.0f);

    const auto tip = centre.getPointOnCircumference (inner * 0.62f, angle);
    g.setColour (colours::text);
    g.fillEllipse (tip.x - 2.2f, tip.y - 2.2f, 4.4f, 4.4f);
}

void vox::LookAndFeel::drawToggleButton (juce::Graphics& g, juce::ToggleButton& b, bool highlighted, bool)
{
    const auto r = b.getLocalBounds().toFloat().reduced (2.0f);
    const bool isOn = b.getToggleState();
    const auto c = isOn ? colours::accent : colours::textDim.withAlpha (highlighted ? 0.9f : 0.6f);

    if (isOn)
    {
        g.setColour (colours::accent.withAlpha (0.18f));
        g.fillEllipse (r);
    }

    const auto centre = r.getCentre();
    const float rad = r.getWidth() * 0.28f;
    juce::Path ring;
    ring.addCentredArc (centre.x, centre.y, rad, rad, 0.0f, 0.7f, juce::MathConstants<float>::twoPi - 0.7f, true);
    g.setColour (c);
    g.strokePath (ring, juce::PathStrokeType (1.8f, juce::PathStrokeType::curved, juce::PathStrokeType::rounded));
    g.drawLine (centre.x, centre.y - rad - 1.5f, centre.x, centre.y - rad * 0.2f, 1.8f);
}

void vox::LookAndFeel::drawButtonBackground (juce::Graphics& g, juce::Button& b, const juce::Colour&, bool highlighted,
                                             bool down)
{
    const auto r = b.getLocalBounds().toFloat().reduced (1.0f);
    auto c = b.getToggleState() ? colours::accent : colours::panelHi;
    if (highlighted) c = c.brighter (0.08f);
    if (down) c = c.darker (0.15f);
    g.setColour (c);
    g.fillRoundedRectangle (r, r.getHeight() * 0.5f);
}

void vox::LookAndFeel::drawComboBox (juce::Graphics& g, int w, int h, bool, int, int, int, int, juce::ComboBox& box)
{
    const auto r = juce::Rectangle<int> (0, 0, w, h).toFloat().reduced (0.5f);
    g.setColour (box.findColour (juce::ComboBox::backgroundColourId));
    g.fillRoundedRectangle (r, 6.0f);

    juce::Path arrow;
    const float ax = (float) w - 12.0f, ay = (float) h * 0.5f;
    arrow.addTriangle (ax - 3.5f, ay - 2.0f, ax + 3.5f, ay - 2.0f, ax, ay + 2.5f);
    g.setColour (box.findColour (juce::ComboBox::arrowColourId));
    g.fillPath (arrow);
}

// ===========================================================================
// ModuleCard
ModuleCard::ModuleCard (VoxChainProcessor& p, int moduleIndex) : processor (p), index (moduleIndex)
{
    const auto& md = moduleDefs()[(size_t) index];

    addAndMakeVisible (power);
    power.setTooltip (u ("Увімкнути / вимкнути модуль"));
    powerAttachment = std::make_unique<juce::AudioProcessorValueTreeState::ButtonAttachment> (
        processor.apvts, enableId (index), power);

    for (int i = 0; i < (int) md.params.size(); ++i)
    {
        const auto& pd = md.params[(size_t) i];
        const auto id = paramId (index, i);

        if (! pd.choices.empty())
        {
            auto* box = combos.add (new juce::ComboBox());
            juce::StringArray items;
            for (auto* c : pd.choices) items.add (c);
            box->addItemList (items, 1);
            box->setTooltip (pd.label);
            addAndMakeVisible (box);
            comboAttachments.add (new juce::AudioProcessorValueTreeState::ComboBoxAttachment (processor.apvts, id, *box));
        }
        else
        {
            auto* knob = knobs.add (new juce::Slider (juce::Slider::RotaryHorizontalVerticalDrag, juce::Slider::NoTextBox));
            knob->setPopupDisplayEnabled (true, true, nullptr);
            knob->setTextValueSuffix (juce::String (" ") + pd.unit);
            addAndMakeVisible (knob);
            sliderAttachments.add (new juce::AudioProcessorValueTreeState::SliderAttachment (processor.apvts, id, *knob));
            knob->setNumDecimalPlacesToDisplay (pd.max - pd.min > 50.0f ? 0 : 1);

            auto* label = knobLabels.add (new juce::Label ({}, pd.label));
            label->setJustificationType (juce::Justification::centred);
            label->setFont (juce::FontOptions (11.0f));
            label->setInterceptsMouseClicks (false, false);
            addAndMakeVisible (label);
        }
    }
    lastOn = ! power.getToggleState();
    tick();
}

bool ModuleCard::tick()
{
    bool dirty = false;
    const bool isOn = power.getToggleState();
    if (isOn != lastOn)
    {
        lastOn = isOn;
        for (auto* c : getChildren())
            if (c != &power) c->setAlpha (isOn ? 1.0f : 0.35f);
        dirty = true;
    }
    if (flashAmount > 0.0f)
    {
        flashAmount = juce::jmax (0.0f, flashAmount - 0.04f);
        dirty = true;
    }
    return dirty;
}

void ModuleCard::paint (juce::Graphics& g)
{
    const auto r = getLocalBounds().toFloat().reduced (0.5f);
    const bool isOn = power.getToggleState();

    g.setColour (isOn ? colours::panel : colours::panel.darker (0.3f));
    g.fillRoundedRectangle (r, 12.0f);

    if (flashAmount > 0.0f)
    {
        g.setColour (colours::accent.withAlpha (0.25f * flashAmount));
        g.fillRoundedRectangle (r, 12.0f);
    }

    g.setColour (isOn ? colours::accent.withAlpha (0.55f + 0.45f * flashAmount) : colours::panelHi);
    g.drawRoundedRectangle (r, 12.0f, isOn ? 1.4f : 1.0f);

    const auto& md = moduleDefs()[(size_t) index];
    g.setFont (juce::FontOptions (10.0f, juce::Font::bold));
    g.setColour (colours::textDim);
    g.drawText (juce::String (index + 1).paddedLeft ('0', 2), 12, 8, 22, 18, juce::Justification::centredLeft);

    g.setFont (juce::FontOptions (14.0f, juce::Font::bold));
    g.setColour (isOn ? colours::text : colours::textDim);
    g.drawText (juce::String (md.name).toUpperCase(), 34, 8, getWidth() - 70, 18, juce::Justification::centredLeft);
}

void ModuleCard::resized()
{
    auto r = getLocalBounds().reduced (10, 8);
    auto header = r.removeFromTop (22);
    power.setBounds (header.removeFromRight (24).withSizeKeepingCentre (24, 24));
    r.removeFromTop (6);

    if (! combos.isEmpty())
    {
        auto col = r.removeFromLeft (knobs.isEmpty() ? r.getWidth() : 80);
        const int ch = 22, gap = 6;
        const int total = combos.size() * ch + (combos.size() - 1) * gap;
        col = col.withSizeKeepingCentre (col.getWidth(), total);
        for (auto* c : combos)
        {
            c->setBounds (col.removeFromTop (ch));
            col.removeFromTop (gap);
        }
        r.removeFromLeft (6);
    }

    if (! knobs.isEmpty())
    {
        const int slots = juce::jmax (knobs.size(), combos.isEmpty() ? 3 : 2);
        const int slotW = r.getWidth() / slots;
        auto row = r.withSizeKeepingCentre (slotW * knobs.size(), r.getHeight());
        for (int i = 0; i < knobs.size(); ++i)
        {
            auto slot = row.removeFromLeft (slotW);
            knobLabels[i]->setBounds (slot.removeFromBottom (14));
            const int size = juce::jmin (slot.getWidth(), slot.getHeight());
            knobs[i]->setBounds (slot.withSizeKeepingCentre (size, size));
        }
    }
}

// ===========================================================================
// Editor
VoxChainEditor::VoxChainEditor (VoxChainProcessor& p) : AudioProcessorEditor (&p), processor (p)
{
    setLookAndFeel (&lnf);

    presetBox.addItemList (presetNames(), 1);
    presetBox.setTextWhenNothingSelected (u ("Пресет..."));
    presetBox.onChange = [this] {
        const int idx = presetBox.getSelectedItemIndex();
        if (idx < 0) return;
        applyPreset (idx, processor.apvts);
        statusTitle = u ("Пресет: ") + presetBox.getText();
        statusDetail = u ("Ланцюжок зібрано");
        statusFlash = 1.0f;
        for (auto* c : cards) c->flash();
    };
    addAndMakeVisible (presetBox);

    for (auto* b : { &dryButton, &wetButton })
    {
        addAndMakeVisible (b);
        b->setClickingTogglesState (false);
    }
    auto setProcessed = [this] (bool processed) {
        if (auto* param = processor.apvts.getParameter (kProcessedId))
        {
            param->beginChangeGesture();
            param->setValueNotifyingHost (processed ? 1.0f : 0.0f);
            param->endChangeGesture();
        }
    };
    dryButton.onClick = [setProcessed] { setProcessed (false); };
    wetButton.onClick = [setProcessed] { setProcessed (true); };

    mixKnob.setSliderStyle (juce::Slider::RotaryHorizontalVerticalDrag);
    mixKnob.setTextBoxStyle (juce::Slider::NoTextBox, false, 0, 0);
    mixKnob.setPopupDisplayEnabled (true, true, nullptr);
    mixKnob.setTextValueSuffix (" %");
    addAndMakeVisible (mixKnob);
    mixAttachment = std::make_unique<juce::AudioProcessorValueTreeState::SliderAttachment> (processor.apvts, kMixId, mixKnob);
    mixKnob.setNumDecimalPlacesToDisplay (0);
    mixLabel.setText ("Mix", juce::dontSendNotification);
    mixLabel.setJustificationType (juce::Justification::centred);
    mixLabel.setFont (juce::FontOptions (11.0f));
    addAndMakeVisible (mixLabel);

    commandBox.setFont (juce::FontOptions (15.0f));
    commandBox.setTextToShowWhenEmpty (u ("Напиши, що зробити: «додай автотюн», «прибери ревер і ділей», «як темний трап»"),
                                       colours::textDim);
    commandBox.setIndents (4, 9);
    commandBox.onReturnKey = [this] { sendCommand(); };
    addAndMakeVisible (commandBox);

    sendButton.setToggleState (true, juce::dontSendNotification);
    sendButton.onClick = [this] { sendCommand(); };
    addAndMakeVisible (sendButton);

    statusTitle = u ("Привіт! Я твій звукорежисер.");
    statusDetail = u ("Ти говориш — я зводжу. Пиши українською, російською чи англійською.");

    for (int m = 0; m < NumModules; ++m)
        addAndMakeVisible (cards.add (new ModuleCard (processor, m)));

    const bool processed = processor.apvts.getRawParameterValue (kProcessedId)->load() > 0.5f;
    wetButton.setToggleState (processed, juce::dontSendNotification);
    dryButton.setToggleState (! processed, juce::dontSendNotification);

    setSize (kWidth, kHeight);
    startTimerHz (30);
}

VoxChainEditor::~VoxChainEditor()
{
    stopTimer();
    setLookAndFeel (nullptr);
}

void VoxChainEditor::sendCommand()
{
    const auto text = commandBox.getText().trim();
    if (text.isEmpty()) return;

    const auto reply = runCommand (text, processor.apvts);
    statusTitle = reply.title;
    statusDetail = reply.detail;
    statusFlash = 1.0f;
    for (int m : reply.touchedModules)
        if (auto* c = cards[m]) c->flash();
    if (reply.understood)
    {
        commandBox.clear();
        presetBox.setSelectedId (0, juce::dontSendNotification);
    }
    repaint (statusArea);
}

void VoxChainEditor::timerCallback()
{
    const bool processed = processor.apvts.getRawParameterValue (kProcessedId)->load() > 0.5f;
    if (wetButton.getToggleState() != processed)
    {
        wetButton.setToggleState (processed, juce::dontSendNotification);
        dryButton.setToggleState (! processed, juce::dontSendNotification);
    }

    for (auto* c : cards)
        if (c->tick()) c->repaint();

    const float peak = processor.outputLevel.exchange (0.0f);
    processor.inputLevel.store (0.0f);
    level = juce::jmax (peak, level * 0.85f);
    std::rotate (levelHistory.begin(), levelHistory.begin() + 1, levelHistory.end());
    levelHistory.back() = juce::jlimit (0.0f, 1.0f, std::sqrt (level) * 1.2f);
    phase += 0.12f;
    repaint (waveArea);

    if (statusFlash > 0.0f)
    {
        statusFlash = juce::jmax (0.0f, statusFlash - 0.03f);
        repaint (statusArea);
    }
}

void VoxChainEditor::paint (juce::Graphics& g)
{
    g.setGradientFill (juce::ColourGradient (colours::bg.brighter (0.06f), (float) getWidth() * 0.5f, 0.0f,
                                             colours::bg, (float) getWidth() * 0.5f, (float) getHeight() * 0.7f, true));
    g.fillAll();

    // Title
    g.setFont (juce::FontOptions (30.0f, juce::Font::bold));
    g.setColour (colours::text);
    g.drawText ("VOX", 24, 14, 70, 36, juce::Justification::centredLeft);
    g.setColour (colours::accent);
    g.drawText ("CHAIN", 87, 14, 110, 36, juce::Justification::centredLeft);
    g.setFont (juce::FontOptions (12.0f));
    g.setColour (colours::textDim);
    g.drawText (u ("Вокальний ланцюжок · 16 модулів · пресети · асистент"), 24, 48, 420, 18,
                juce::Justification::centredLeft);

    // Command bar
    const auto bar = commandArea.toFloat();
    g.setColour (colours::panel);
    g.fillRoundedRectangle (bar, bar.getHeight() * 0.5f);
    g.setColour (colours::accent.withAlpha (commandBox.hasKeyboardFocus (true) ? 0.9f : 0.35f));
    g.drawRoundedRectangle (bar.reduced (0.5f), bar.getHeight() * 0.5f, 1.2f);

    // Mic dot + live level bars
    const auto wave = waveArea.toFloat();
    const float dot = 22.0f;
    const auto dotRect = juce::Rectangle<float> (wave.getX(), wave.getCentreY() - dot * 0.5f, dot, dot);
    g.setColour (colours::accent);
    g.fillEllipse (dotRect);
    g.setColour (colours::bg);
    g.fillRoundedRectangle (dotRect.withSizeKeepingCentre (5.0f, 9.0f), 2.5f);

    const int bars = 18;
    const float bx0 = wave.getX() + dot + 8.0f, bw = (wave.getRight() - bx0) / (float) bars;
    for (int i = 0; i < bars; ++i)
    {
        const float lv = levelHistory[(size_t) (levelHistory.size() - (size_t) bars + (size_t) i)];
        const float idle = 0.12f + 0.06f * std::sin (phase + (float) i * 0.7f);
        const float hgt = juce::jmax (idle, lv) * (wave.getHeight() - 8.0f);
        g.setColour (colours::accent.withAlpha (0.5f + 0.5f * juce::jmin (1.0f, lv * 2.0f)));
        g.fillRoundedRectangle (bx0 + (float) i * bw + bw * 0.2f, wave.getCentreY() - hgt * 0.5f, bw * 0.6f, hgt, 1.5f);
    }

    // Assistant reply
    g.setFont (juce::FontOptions (15.0f, juce::Font::bold));
    g.setColour (colours::text.interpolatedWith (colours::accent, statusFlash));
    g.drawFittedText (statusTitle, statusArea.withHeight (20), juce::Justification::centred, 1);
    g.setFont (juce::FontOptions (12.0f));
    g.setColour (colours::textDim);
    g.drawFittedText (statusDetail, statusArea.withTrimmedTop (20), juce::Justification::centred, 1);

    // Corner brackets around the chain
    const auto ga = gridArea.toFloat().expanded (8.0f);
    const float len = 14.0f;
    g.setColour (colours::accent.withAlpha (0.8f));
    for (auto [cx, cy, dx, dy] : { std::array<float, 4> { ga.getX(), ga.getY(), 1.0f, 1.0f },
                                   std::array<float, 4> { ga.getRight(), ga.getY(), -1.0f, 1.0f },
                                   std::array<float, 4> { ga.getX(), ga.getBottom(), 1.0f, -1.0f },
                                   std::array<float, 4> { ga.getRight(), ga.getBottom(), -1.0f, -1.0f } })
    {
        g.drawLine (cx, cy, cx + dx * len, cy, 1.5f);
        g.drawLine (cx, cy, cx, cy + dy * len, 1.5f);
    }
}

void VoxChainEditor::resized()
{
    auto r = getLocalBounds().reduced (24, 0);

    auto header = r.removeFromTop (80).withTrimmedTop (14).withTrimmedBottom (10);
    auto mixArea = header.removeFromRight (56);
    mixLabel.setBounds (mixArea.removeFromBottom (14));
    mixKnob.setBounds (mixArea);
    header.removeFromRight (12);
    auto buttons = header.removeFromRight (230).withSizeKeepingCentre (230, 32);
    dryButton.setBounds (buttons.removeFromLeft (100));
    buttons.removeFromLeft (8);
    wetButton.setBounds (buttons);
    header.removeFromRight (14);
    presetBox.setBounds (header.removeFromRight (170).withSizeKeepingCentre (170, 32));

    commandArea = r.removeFromTop (56);
    auto bar = commandArea.reduced (16, 9);
    waveArea = bar.removeFromLeft (120);
    bar.removeFromLeft (12);
    sendButton.setBounds (bar.removeFromRight (110));
    bar.removeFromRight (8);
    commandBox.setBounds (bar);

    statusArea = r.removeFromTop (52).reduced (0, 6);

    gridArea = r.withTrimmedTop (8).withTrimmedBottom (24);
    const int gap = 10, cols = 4, rows = 4;
    const int cw = (gridArea.getWidth() - gap * (cols - 1)) / cols;
    const int chh = (gridArea.getHeight() - gap * (rows - 1)) / rows;
    for (int i = 0; i < cards.size(); ++i)
        cards[i]->setBounds (gridArea.getX() + (i % cols) * (cw + gap), gridArea.getY() + (i / cols) * (chh + gap), cw, chh);
}
