#pragma once

#include <algorithm>
#include <array>
#include <cmath>
#include <vector>

namespace vox
{
constexpr double kPi = 3.14159265358979323846;

inline float dbToGain (float db) { return std::pow (10.0f, db * 0.05f); }
inline float gainToDb (float g) { return 20.0f * std::log10 (std::max (g, 1.0e-6f)); }

// Stereo RBJ biquad.
struct Biquad
{
    float b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
    float z1[2] {}, z2[2] {};

    void reset() { z1[0] = z1[1] = z2[0] = z2[1] = 0.0f; }

    inline float process (float x, int ch)
    {
        const float y = b0 * x + z1[ch];
        z1[ch] = b1 * x - a1 * y + z2[ch];
        z2[ch] = b2 * x - a2 * y;
        return y;
    }

    void set (double B0, double B1, double B2, double A0, double A1, double A2)
    {
        b0 = (float) (B0 / A0); b1 = (float) (B1 / A0); b2 = (float) (B2 / A0);
        a1 = (float) (A1 / A0); a2 = (float) (A2 / A0);
    }

    static double w0 (double sr, double f) { return 2.0 * kPi * std::min (f, sr * 0.45) / sr; }

    void highPass (double sr, double f, double q = 0.707)
    {
        const double w = w0 (sr, f), c = std::cos (w), al = std::sin (w) / (2.0 * q);
        set ((1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + al, -2 * c, 1 - al);
    }

    void lowPass (double sr, double f, double q = 0.707)
    {
        const double w = w0 (sr, f), c = std::cos (w), al = std::sin (w) / (2.0 * q);
        set ((1 - c) / 2, 1 - c, (1 - c) / 2, 1 + al, -2 * c, 1 - al);
    }

    void peak (double sr, double f, double q, double db)
    {
        const double A = std::pow (10.0, db / 40.0), w = w0 (sr, f), c = std::cos (w), al = std::sin (w) / (2.0 * q);
        set (1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A);
    }

    void lowShelf (double sr, double f, double db)
    {
        const double A = std::pow (10.0, db / 40.0), w = w0 (sr, f), c = std::cos (w);
        const double al = std::sin (w) / 2.0 * std::sqrt (2.0), s = 2.0 * std::sqrt (A) * al;
        set (A * ((A + 1) - (A - 1) * c + s), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - s),
             (A + 1) + (A - 1) * c + s, -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - s);
    }

    void highShelf (double sr, double f, double db)
    {
        const double A = std::pow (10.0, db / 40.0), w = w0 (sr, f), c = std::cos (w);
        const double al = std::sin (w) / 2.0 * std::sqrt (2.0), s = 2.0 * std::sqrt (A) * al;
        set (A * ((A + 1) + (A - 1) * c + s), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - s),
             (A + 1) - (A - 1) * c + s, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - s);
    }
};

// Circular delay line with fractional (linear) reads.
struct DelayLine
{
    std::vector<float> buf;
    int mask = 0, w = 0;

    void prepare (int maxSamples)
    {
        int n = 1;
        while (n < maxSamples + 4) n <<= 1;
        buf.assign ((size_t) n, 0.0f);
        mask = n - 1;
        w = 0;
    }

    void reset() { std::fill (buf.begin(), buf.end(), 0.0f); w = 0; }

    inline void push (float x) { buf[(size_t) w] = x; w = (w + 1) & mask; }

    // d = samples behind the most recently pushed sample.
    inline float read (float d) const
    {
        float rp = (float) w - 1.0f - d;
        const float size = (float) (mask + 1);
        while (rp < 0.0f) rp += size;
        const int i0 = (int) rp;
        const float fr = rp - (float) i0;
        const float a = buf[(size_t) (i0 & mask)], b = buf[(size_t) ((i0 + 1) & mask)];
        return a + fr * (b - a);
    }
};

// Envelope follower: separate attack/release in ms.
struct Envelope
{
    float a = 0, r = 0, v = 0;
    void setup (double sr, float attackMs, float releaseMs)
    {
        a = (float) std::exp (-1.0 / (attackMs * 0.001 * sr));
        r = (float) std::exp (-1.0 / (releaseMs * 0.001 * sr));
    }
    inline float process (float x)
    {
        const float c = x > v ? a : r;
        v = x + c * (v - x);
        return v;
    }
};

// Pitch correction: YIN pitch detection on a decimated mono signal, then a
// two-tap crossfaded delay-line pitch shifter pulls the voice to the nearest
// note in the chosen key/scale. "Speed" sets the retune time.
class AutoTune
{
public:
    void prepare (double sampleRate)
    {
        fs = sampleRate;
        dec = std::max (1, (int) std::lround (fs / 24000.0));
        anaRate = fs / dec;
        tauMin = std::max (2, (int) (anaRate / 1000.0));
        tauMax = std::min (N / 2, (int) (anaRate / 70.0));
        win = (float) (0.025 * fs);
        for (auto& l : lines) l.prepare ((int) win * 2 + 8);
        reset();
    }

    void reset()
    {
        ana.fill (0.0f);
        anaPos = hop = decCount = 0;
        decAcc = 0.0f;
        phase = 0.0f;
        ratio = targetRatio = 1.0f;
        for (auto& l : lines) l.reset();
    }

    void setParams (float speed01, int key, int scale)
    {
        const double ms = 250.0 * std::pow (0.002, (double) speed01); // 250 ms .. 0.5 ms
        smooth = (float) std::exp (-1.0 / (ms * 0.001 * fs));
        keyRoot = key;
        scaleType = scale;
    }

    void process (float* L, float* R, int n)
    {
        for (int i = 0; i < n; ++i)
        {
            const float mono = 0.5f * (L[i] + R[i]);
            decAcc += mono;
            if (++decCount == dec)
            {
                ana[(size_t) anaPos] = decAcc / (float) dec;
                anaPos = (anaPos + 1) % N;
                decAcc = 0.0f;
                decCount = 0;
                if (++hop >= 256) { hop = 0; detect(); }
            }

            ratio = targetRatio + smooth * (ratio - targetRatio);

            phase += (1.0f - ratio) / win;
            if (phase >= 1.0f) phase -= 1.0f;
            if (phase < 0.0f) phase += 1.0f;
            float p2 = phase + 0.5f;
            if (p2 >= 1.0f) p2 -= 1.0f;

            const float s1 = (float) std::sin (kPi * phase), s2 = (float) std::sin (kPi * p2);
            const float g1 = s1 * s1, g2 = s2 * s2;
            const float d1 = 2.0f + phase * win, d2 = 2.0f + p2 * win;

            lines[0].push (L[i]);
            lines[1].push (R[i]);
            L[i] = g1 * lines[0].read (d1) + g2 * lines[0].read (d2);
            R[i] = g1 * lines[1].read (d1) + g2 * lines[1].read (d2);
        }
    }

private:
    static constexpr int N = 1024;

    void detect()
    {
        std::array<float, N> x;
        float energy = 0.0f;
        for (int i = 0; i < N; ++i)
        {
            x[(size_t) i] = ana[(size_t) ((anaPos + i) % N)];
            energy += x[(size_t) i] * x[(size_t) i];
        }

        if (std::sqrt (energy / N) < 0.004f) { targetRatio = 1.0f; return; } // silence

        const int len = N - tauMax;
        std::array<float, N / 2 + 1> d;
        d[0] = 1.0f;
        float running = 0.0f;
        for (int tau = 1; tau <= tauMax; ++tau)
        {
            float s = 0.0f;
            for (int j = 0; j < len; ++j)
            {
                const float diff = x[(size_t) j] - x[(size_t) (j + tau)];
                s += diff * diff;
            }
            running += s;
            d[(size_t) tau] = running > 0.0f ? s * (float) tau / running : 1.0f;
        }

        int tau = -1;
        for (int t = tauMin; t < tauMax; ++t)
        {
            if (d[(size_t) t] < 0.15f)
            {
                while (t + 1 < tauMax && d[(size_t) (t + 1)] < d[(size_t) t]) ++t;
                tau = t;
                break;
            }
        }
        if (tau < 0) { targetRatio = 1.0f; return; } // unvoiced

        float better = (float) tau;
        const float a = d[(size_t) (tau - 1)], b = d[(size_t) tau], c = d[(size_t) (tau + 1)];
        const float den = a - 2.0f * b + c;
        if (std::abs (den) > 1.0e-9f) better += 0.5f * (a - c) / den;

        const float freq = (float) anaRate / better;
        const float midi = 69.0f + 12.0f * std::log2 (freq / 440.0f);

        static const int masks[3][12] = { { 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1 },
                                          { 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1 },
                                          { 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0 } };
        const int* mask = masks[std::clamp (scaleType, 0, 2)];

        int best = (int) std::lround (midi);
        float bestDist = 1.0e9f;
        for (int note = (int) midi - 6; note <= (int) midi + 6; ++note)
        {
            const int degree = ((note - keyRoot) % 12 + 12) % 12;
            if (! mask[degree]) continue;
            const float dist = std::abs ((float) note - midi);
            if (dist < bestDist) { bestDist = dist; best = note; }
        }

        targetRatio = std::clamp (std::pow (2.0f, ((float) best - midi) / 12.0f), 0.5f, 2.0f);
    }

    double fs = 44100.0, anaRate = 22050.0;
    int dec = 2, tauMin = 22, tauMax = 315;
    std::array<float, N> ana {};
    int anaPos = 0, hop = 0, decCount = 0;
    float decAcc = 0.0f;

    std::array<DelayLine, 2> lines;
    float win = 1000.0f, phase = 0.0f, ratio = 1.0f, targetRatio = 1.0f, smooth = 0.99f;
    int keyRoot = 0, scaleType = 0;
};
} // namespace vox
