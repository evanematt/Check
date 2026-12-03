import { LUMA, HASH } from './lib.js';

// Old camcorder / VCR look with an on-screen display you can edit (camera name, status, timecode,
// tape label, device, clock and date). The text is drawn with Canvas 2D (see `overlay` below),
// then the tape distortion is applied to picture and text together.

const pad2 = (n) => String(n).padStart(2, '0');
const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

function parseTimecode(text) {
  const m = /^\s*(\d+):(\d{1,2}):(\d{1,2})\s*$/.exec(text);
  return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : null;
}
function formatTimecode(t) {
  t = Math.max(0, Math.floor(t));
  return `${pad2(Math.floor(t / 3600))}:${pad2(Math.floor(t / 60) % 60)}:${pad2(t % 60)}`;
}

export default {
  id: 'vhs-camcorder',
  name: 'VHS Camcorder',
  category: 'Camera & Tape',
  tags: ['vhs', 'vcr', 'camcorder', 'cctv', 'timecode', 'date', 'overlay', 'text', 'retro', 'tape', 'osd', 'animated'],
  animated: true,
  params: [
    { id: 'showText', label: 'Show Overlay Text', type: 'toggle', default: true, section: 'Text' },
    { id: 'cam', label: 'Camera', type: 'text', default: 'CAMERA1', maxlength: 24, section: 'Text' },
    { id: 'status', label: 'Status', type: 'text', default: 'PLAY', maxlength: 16, section: 'Text' },
    { id: 'arrow', label: 'Play Arrow After Status', type: 'toggle', default: true, section: 'Text' },
    { id: 'timecode', label: 'Timecode (hh:mm:ss)', type: 'text', default: '00:02:20', maxlength: 12, section: 'Text' },
    { id: 'runTimecode', label: 'Running Timecode', type: 'toggle', default: false, section: 'Text' },
    { id: 'tape', label: 'Tape Label', type: 'text', default: 'VCR TAPE', maxlength: 24, section: 'Text' },
    { id: 'device', label: 'Device', type: 'text', default: 'IPHONE', maxlength: 24, section: 'Text' },
    { id: 'clock', label: 'Clock', type: 'text', default: '11:20', maxlength: 12, section: 'Date' },
    { id: 'date', label: 'Date', type: 'text', default: '14.09.1997 SAT', maxlength: 24, section: 'Date' },
    { id: 'autoDate', label: 'Use Current Date & Time', type: 'toggle', default: false, section: 'Date' },
    { id: 'upper', label: 'Uppercase', type: 'toggle', default: true, section: 'Text Style' },
    { id: 'size', label: 'Text Size', type: 'range', min: 0.5, max: 2, step: 0.01, default: 1, section: 'Text Style' },
    { id: 'safe', label: 'Side Margin', type: 'range', min: 0.03, max: 0.3, step: 0.005, default: 0.19, section: 'Text Style' },
    { id: 'glow', label: 'Text Glow', type: 'range', min: 0, max: 1.5, step: 0.01, default: 0.5, section: 'Text Style' },
    { id: 'color', label: 'Text Color', type: 'color', default: '#f1efe3', section: 'Text Style' },
    { id: 'jitter', label: 'Line Jitter', type: 'range', min: 0, max: 6, step: 0.05, default: 0.8, unit: 'px', section: 'Tape' },
    { id: 'tracking', label: 'Tracking Errors', type: 'range', min: 0, max: 1, step: 0.01, default: 0.35, section: 'Tape' },
    { id: 'bleed', label: 'Color Bleed', type: 'range', min: 0, max: 8, step: 0.1, default: 1.6, unit: 'px', section: 'Tape' },
    { id: 'blur', label: 'Softness', type: 'range', min: 0, max: 4, step: 0.1, default: 0.8, unit: 'px', section: 'Tape' },
    { id: 'scan', label: 'Scanlines', type: 'range', min: 0, max: 1, step: 0.01, default: 0.45, section: 'Tape' },
    { id: 'noise', label: 'Noise', type: 'range', min: 0, max: 1, step: 0.01, default: 0.4, section: 'Tape' },
    { id: 'fade', label: 'Faded Tape', type: 'range', min: 0, max: 1, step: 0.01, default: 0.3, section: 'Tape' },
    { id: 'sat', label: 'Color', type: 'range', min: 0, max: 1.5, step: 0.01, default: 0.85, section: 'Tape' },
    { id: 'vig', label: 'Vignette', type: 'range', min: 0, max: 1, step: 0.01, default: 0.35, section: 'Tape' },
  ],

  // The timecode ticks and the auto clock moves, so they add to the overlay's cache key.
  overlayKey: (v, t) => [
    v.runTimecode ? Math.floor(t) : '',
    v.autoDate ? Math.floor(Date.now() / 60000) : '',
    document.fonts?.check('20px VT323') ? 'font' : 'nofont',
  ].join('|'),

  overlay(ctx, { values: v, time, width: W, height: H }) {
    if (!v.showText) return;
    const unit = Math.min(W, H) / 724; // the design reference was 724 px
    const px = 31 * unit * v.size;
    const lineH = px * 0.92;
    const caps = (s) => (v.upper ? String(s).toUpperCase() : String(s));
    ctx.font = `${px}px "VT323", "Courier New", monospace`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${Math.max(0.5, px * 0.04)}px`;
    ctx.textBaseline = 'top';
    ctx.fillStyle = v.color;

    const left = W * v.safe;
    const right = W * (1 - v.safe);
    const vm = H * v.safe * 0.4;

    // timecode: typed value, optionally counting up with the clock (video time for videos)
    let tc = v.timecode;
    if (v.runTimecode) {
      const start = parseTimecode(v.timecode);
      if (start != null) tc = formatTimecode(start + time);
    }

    // top left
    ctx.textAlign = 'left';
    let y = vm;
    ctx.fillText(caps(v.cam), left, y);
    y += lineH;
    ctx.fillText(caps(v.status), left, y);
    if (v.arrow) {
      const x = left + ctx.measureText(caps(v.status)).width + px * 0.35;
      const cy = y + px * 0.42, s = px * 0.34;
      ctx.beginPath();
      ctx.moveTo(x, cy - s);
      ctx.lineTo(x + s * 1.05, cy);
      ctx.lineTo(x, cy + s);
      ctx.closePath();
      ctx.fill();
    }
    y += lineH;
    ctx.fillText(caps(tc), left, y);

    // top right
    ctx.textAlign = 'right';
    ctx.fillText(caps(v.tape), right, vm);
    ctx.fillText(caps(v.device), right, vm + lineH);

    // bottom left
    let clock = v.clock, date = v.date;
    if (v.autoDate) {
      const d = new Date();
      clock = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
      date = `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()} ${DAYS[d.getDay()]}`;
    }
    ctx.textAlign = 'left';
    const bottom = H - vm - lineH;
    ctx.fillText(caps(clock), left, bottom - lineH);
    ctx.fillText(caps(date), left, bottom);
  },

  fragment: /* glsl */ `
uniform sampler2D u_overlay;
uniform bool u_showText;
uniform float u_glow, u_jitter, u_tracking, u_bleed, u_blur, u_scan, u_noise, u_fade, u_sat, u_vig;
${LUMA}${HASH}
float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }

void main() {
  vec2 res = u_resolution;
  float pxs = u_pxScale;
  vec2 px = v_uv * res;
  float t = u_time;
  float row = floor(px.y / (2.0 * pxs));

  // horizontal line wobble, a rolling tracking band, and head-switching noise at the bottom
  float jit = (h1(row * 1.7 + floor(t * 30.0)) - 0.5) * u_jitter * pxs * 2.0;
  jit += sin(v_uv.y * 6.0 + t * 1.3) * u_jitter * 0.35 * pxs;
  float band = smoothstep(0.06, 0.0, abs(v_uv.y - fract(t * 0.07 + 0.2))) * u_tracking;
  jit += band * ((h1(row + floor(t * 20.0)) * 2.0 - 1.0) * 22.0 + sin(px.y * 0.3) * 10.0) * pxs;
  float bottom = smoothstep(0.045, 0.0, v_uv.y) * u_tracking;
  jit += bottom * (h1(row + floor(t * 25.0)) - 0.2) * 60.0 * pxs;
  vec2 uv = vec2(v_uv.x + jit / res.x, v_uv.y);

  // soft horizontal blur with the colour channels pulled apart (chroma bleed)
  float bl = u_blur * pxs / res.x;
  float bd = u_bleed * pxs / res.x;
  vec3 c = vec3(0.0);
  for (int i = -2; i <= 2; i++) {
    float o = float(i) * bl;
    c += vec3(texture(u_image, uv + vec2(o + bd, 0.0)).r, texture(u_image, uv + vec2(o, 0.0)).g, texture(u_image, uv + vec2(o - bd, 0.0)).b);
  }
  c /= 5.0;
  if (u_showText) {
    // the on-screen text is burned in by the camera: it only gets a little of the tape wobble and fringing
    vec2 tuv = vec2(v_uv.x + jit * 0.3 / res.x, v_uv.y);
    float tb = bd * 0.55;
    vec3 a = vec3(texture(u_overlay, tuv + vec2(tb, 0.0)).a, texture(u_overlay, tuv).a, texture(u_overlay, tuv - vec2(tb, 0.0)).a);
    vec3 oc = texture(u_overlay, tuv).rgb;
    float halo = 0.0;
    for (int i = 1; i <= 4; i++) {
      float o = float(i) * 2.5 * pxs / res.x;
      halo += texture(u_overlay, tuv + vec2(o, 0.0)).a + texture(u_overlay, tuv - vec2(o, 0.0)).a;
    }
    c = mix(c, oc, clamp(a * 1.1, 0.0, 1.0));
    c += oc * halo * 0.08 * u_glow;
  }

  // tape colour: washed out, lifted blacks
  c = mix(vec3(luma(c)), c, u_sat);
  c = c * (1.0 - u_fade * 0.35) + u_fade * 0.07;

  // scanlines, grain, speckle streaks, noisy tracking band
  float sl = 0.5 + 0.5 * cos(px.y / pxs * 3.14159265);
  c *= mix(1.0, 0.72 + 0.28 * sl, u_scan);
  c += (hash(px / pxs + fract(t) * 37.0) - 0.5) * u_noise * 0.22;
  float streak = step(0.995, h1(row * 0.37 + floor(t * 20.0))) * step(h1(floor(px.x / (30.0 * pxs)) + row), 0.5);
  c += streak * u_noise * 0.5;
  c += band * (hash(px / pxs + t) - 0.3) * 0.35;

  c *= 1.0 - u_vig * smoothstep(0.45, 0.95, distance(v_uv, vec2(0.5)) * 1.25);
  outColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`,
};
