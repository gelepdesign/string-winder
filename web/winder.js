// String Art Winder – G-code core (browser + Node). A line-by-line port of the tested Python code:
// planner/kinematics.py (needle path), gcode/winding_gcode.py (winding section), gcode/bambu_packager.py.
// tools/check_js.mjs checks that it gives the same G-code as Python.

export const TIE_MARK = "tie position: needle just above the start pin";

// Python: f"{v:.3f}".rstrip("0").rstrip(".") with round-half-even on exact ties
export function fmt(v) {
  let s;
  const t = v * 2000;
  if (Number.isInteger(t) && Math.abs(t) % 2 === 1) {          // exact tie at the 4th decimal
    let n = Math.floor(Math.abs(v) * 1000);
    if (n % 2 === 1) n += 1;
    s = (Math.sign(v) * n / 1000).toFixed(3);
  } else s = v.toFixed(3);
  s = s.replace(/0+$/, "").replace(/\.$/, "");
  return (s === "-0" || s === "") ? "0" : s;
}

const mv = (x, y, z, f, comment = "") => ({ x, y, z, f, comment });

export function zWindow(cfg, layout) {
  const w = cfg.winding, th = cfg.toolhead;
  const top = layout.frame_top_z, pinTop = layout.pin_top_z, cap = layout.pin_cap_height;
  const zLow = top + w.z_above_frame;
  const zHigh = pinTop - cap - w.z_below_cap;
  const zSafe = pinTop + w.z_safe_above_pins;
  if (zHigh < zLow) throw new Error("pins too short");
  const nozzleLow = zLow - th.offset_z;
  if (nozzleLow < pinTop + th.nozzle_clearance) throw new Error("nozzle too close to the pins");
  return { z_low: zLow, z_high: zHigh, z_safe: zSafe };
}

export function pinHalfGap(layout) {
  const p = layout.pins, n = p.length;
  let m = Infinity;
  for (let i = 0; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n];
    m = Math.min(m, Math.hypot(a.x - b.x, a.y - b.y));
  }
  const half = m / 2;
  return Math.min(half, layout.max_half_gap ?? half);
}

function* outsideTurn(pin, side, half, reach, r1, segments) {
  const tx = -pin.ny, ty = pin.nx;
  const c = Math.max(0, reach - half);
  const pts = [];
  for (let s = 0; s <= segments; s++) {
    const a = Math.PI * s / segments;
    pts.push([side * half * Math.cos(a), c + Math.min(half, reach) * Math.sin(a)]);
  }
  pts.push([-side * half, r1]);
  for (const [lat, rad] of pts) yield [pin.x + lat * tx + rad * pin.nx, pin.y + lat * ty + rad * pin.ny];
}

function* innerTurn(pin, side, half, depth, segments) {
  const tx = -pin.ny, ty = pin.nx;
  for (let s = 1; s <= segments; s++) {
    const a = Math.PI * s / segments;
    const lat = side * half * Math.cos(a), rad = -depth * Math.sin(a);
    yield [pin.x + lat * tx + rad * pin.nx, pin.y + lat * ty + rad * pin.ny];
  }
}

export function gapPoint(pin, side, half, radial) {
  const tx = -pin.ny, ty = pin.nx;
  return [pin.x + side * half * tx + radial * pin.nx, pin.y + side * half * ty + radial * pin.ny];
}

export function sideOf(pin, other) {
  const d = (other.x - pin.x) * -pin.ny + (other.y - pin.y) * pin.nx;
  return d >= 0 ? 1 : -1;
}

const mod = (a, n) => ((a % n) + n) % n;
const pyFloorDiv = (a, b) => Math.floor(a / b);

function closingTurns(pin, entry, layout, cfg, z, zTravel, half) {
  const w = cfg.winding;
  half = half || pinHalfGap(layout);
  const start = pin.id, depth = w.finish_inner_depth;
  const rIn = w.enter_outwards, rOut = w.lift_outwards, seg = Math.max(4, pyFloorDiv(w.wrap_segments, 2));
  const reach = layout.pin_outer_reach + cfg.toolhead.needle_od / 2 + w.hook_clearance;
  const moves = [];
  const go = (pt, feed, c = "") => moves.push(mv(pt[0], pt[1], null, feed, c));
  const vertical = (h, c) => moves.push(mv(null, null, h, w.feed_z, c));
  for (let t = 1; t <= w.finish_turns; t++) {
    go(gapPoint(pin, -entry, half, -depth), w.feed_wrap, `finish: turn ${t} round pin ${start}`);
    go(gapPoint(pin, entry, half, -depth), w.feed_wrap);
    go(gapPoint(pin, entry, half, rIn), w.feed_wrap);
    vertical(z, "down in the gap");
    for (const pt of outsideTurn(pin, entry, half, reach, rOut, seg)) go(pt, w.feed_wrap);
    vertical(zTravel, "up in the other gap");
  }
  return moves;
}

function finishMoves(last, start, entry, layout, cfg, z, zTravel) {
  const w = cfg.winding, pins = layout.pins;
  const half = pinHalfGap(layout), n = pins.length;
  const seg = Math.max(4, pyFloorDiv(w.wrap_segments, 2));
  const rIn = w.enter_outwards, rOut = w.lift_outwards;
  const reach = layout.pin_outer_reach + cfg.toolhead.needle_od / 2 + w.hook_clearance;
  const pin = pins[start], moves = [];
  const go = (pt, feed, c = "") => moves.push(mv(pt[0], pt[1], null, feed, c));
  const vertical = (h, c) => moves.push(mv(null, null, h, w.feed_z, c));
  if (last !== start) {
    const a = pins[last];
    const dx = a.x - pin.x, dy = a.y - pin.y;
    const inward = -(dx * pin.nx + dy * pin.ny);
    const along = Math.abs(dy * pin.nx - dx * pin.ny);
    const room = half - layout.pin_width / 2;
    if (inward * room >= along * (layout.pin_diameter / 2 + rIn)) {
      entry = -sideOf(pin, a);
      go(gapPoint(pin, entry, half, rIn), w.feed_travel, `finish: back to start pin ${start}`);
      vertical(z, "down in the gap");
      for (const pt of outsideTurn(pin, entry, half, reach, rOut, seg)) go(pt, w.feed_wrap);
    } else {
      const step = mod(start - last, n) <= pyFloorDiv(n, 2) ? 1 : -1;
      const ahead = sideOf(a, pins[mod(last + step, n)]);
      vertical(z, `finish: round the outside of the frame to start pin ${start}`);
      go(gapPoint(a, -entry, half, reach), w.feed_wrap);
      if (-entry !== ahead) {
        go(gapPoint(a, 0, half, reach), w.feed_wrap);
        go(gapPoint(a, ahead, half, reach), w.feed_wrap);
      }
      let i = last;
      while (i !== start) {
        i = mod(i + step, n);
        go(gapPoint(pins[i], 0, half, reach), w.feed_wrap);
      }
      entry = sideOf(pin, pins[mod(start - step, n)]);
      go(gapPoint(pin, -entry, half, reach), w.feed_wrap);
      go(gapPoint(pin, -entry, half, rOut), w.feed_wrap);
    }
    vertical(zTravel, "up in the other gap");
  }
  return moves.concat(closingTurns(pin, entry, layout, cfg, z, zTravel));
}

export function needlePath(sequence, layout, cfg, zLift = 0) {
  const w = cfg.winding, zw = zWindow(cfg, layout), pins = layout.pins;
  const r = w.wrap_radius, seg = Math.max(4, pyFloorDiv(w.wrap_segments, 2));
  const rIn = w.enter_outwards, rOut = w.lift_outwards;
  const reach = layout.pin_outer_reach + cfg.toolhead.needle_od / 2 + w.hook_clearance;
  const half = pinHalfGap(layout), n = sequence.length, moves = [];
  const zs = k => zw.z_low + (zw.z_high - zw.z_low) * (k / Math.max(1, n - 1)) + zLift;
  const zInner = layout.pin_top_z + w.z_inner_above_pins + zLift;
  const zTravel = layout.pin_top_z + w.z_travel_above_pins + zLift;
  let side = 1;
  for (let k = 0; k < n; k++) {
    const pid = sequence[k], pin = pins[pid];
    if (k) side = -sideOf(pin, pins[sequence[k - 1]]);
    else side = n > 1 ? -sideOf(pin, pins[sequence[1]]) : 1;
    const [ix, iy] = gapPoint(pin, side, half, rIn);
    const tag = k ? `line ${k}/${n - 1} -> pin ${pid}` : `anchor wrap pin ${pid}`;
    moves.push(mv(ix, iy, null, w.feed_travel, tag));
    if (k === 0) moves.push(mv(null, null, layout.pin_top_z + w.tie_height_above_pins + zLift, w.feed_z, TIE_MARK));
    for (let p = 0; p < w.wrap_passes; p++) {
      const last = p === w.wrap_passes - 1;
      moves.push(mv(null, null, zs(k), w.feed_z, "down in the gap"));
      for (const [x, y] of outsideTurn(pin, side, half, reach, rOut, seg)) moves.push(mv(x, y, null, w.feed_wrap));
      moves.push(mv(null, null, last ? zTravel : zInner, w.feed_z, "up in the other gap"));
      if (!last) {
        for (const [x, y] of innerTurn(pin, -side, half, r, seg)) moves.push(mv(x, y, null, w.feed_wrap));
        moves.push(mv(ix, iy, null, w.feed_wrap));
      }
    }
  }
  if (w.finish_turns > 0 && n > 1) {
    const zMid = (zw.z_low + zw.z_high) / 2 + zLift;
    moves.push(...finishMoves(sequence[n - 1], sequence[0], side, layout, cfg, zMid, zTravel));
  }
  moves.push(mv(null, null, zw.z_safe + zLift, w.feed_z / 2, "retract above pin tips"));
  return moves;
}

export function toNozzle(moves, cfg) {
  const th = cfg.toolhead, bed = cfg.bed;
  const [xmin, ymin] = bed.safe_min, [xmax, ymax] = bed.safe_max;
  return moves.map(m => {
    const x = m.x === null ? null : m.x - th.offset_x;
    const y = m.y === null ? null : m.y - th.offset_y;
    const z = m.z === null ? null : m.z - th.offset_z;
    if ((x !== null && !(xmin <= x && x <= xmax)) || (y !== null && !(ymin <= y && y <= ymax)))
      throw new Error(`the nozzle would leave the safe area (X ${x?.toFixed(1)}, Y ${y?.toFixed(1)})`);
    if (z !== null && z > bed.max_z) throw new Error("Z above the maximum");
    return mv(x, y, z, m.f, m.comment);
  });
}

export function moveLine(m) {
  const words = ["G1"];
  for (const [axis, v] of [["X", m.x], ["Y", m.y], ["Z", m.z]]) if (v !== null) words.push(axis + fmt(v));
  words.push("F" + fmt(m.f));
  const line = words.join(" ");
  return m.comment ? `${line} ; ${m.comment}` : line;
}

function tieWait(z, seconds) {
  if (seconds <= 0) return [];
  const warn = 10;
  let left = Math.max(0, seconds - warn);
  const out = ["M400", `; >>> TIE THE THREAD TO PIN 0 NOW: the winding starts by itself in ${seconds} s`];
  while (left > 0) { const step = Math.min(10, left); out.push(`G4 S${step}`); left -= step; }
  out.push("; >>> HANDS OFF: the head nods twice, winding starts in 10 s");
  for (let i = 0; i < 2; i++) out.push(`G1 Z${fmt(z + 4)} F600`, `G1 Z${fmt(z)} F600`);
  out.push("M400", `G4 S${warn}`);
  return out;
}

export function windingSection(nozzleMoves, cfg, meta) {
  const w = cfg.winding, bed = cfg.bed, th = cfg.toolhead;
  const out = [
    "; ===== STRING MACHINE PHASE 2: WINDING =====",
    `; lines=${meta.lines} pins=${meta.pins} shape=${meta.shape}`,
    `; guide offset X${pyNum(th.offset_x)} Y${pyNum(th.offset_y)} Z${pyNum(th.offset_z)}`,
    "; WINDING_START",
    "M104 S0 ; nozzle stays cold",
    `M140 S${w.bed_temp} ; bed stays warm`,
    "M106 S0",
    "G90 ; absolute XYZ",
    `M204 S${w.accel} ; gentle acceleration for the thread`,
  ];
  const total = nozzleMoves.length;
  let lastPct = -1;
  nozzleMoves.forEach((m, i) => {
    const pct = total < 2 ? 99 : Math.min(99, Math.floor(100 * i / total));
    if (m.comment.startsWith("line") && pct !== lastPct && pct % 10 === 0) { out.push(`; progress ${pct}%`); lastPct = pct; }
    out.push(moveLine(m));
    if (m.comment === TIE_MARK) out.push(...tieWait(m.z, w.tie_wait_s));
  });
  out.push("M400", `G1 Z${fmt(bed.max_z)} F600 ; lift high: glue the thread on the start pin, let it set, then cut`, "; WINDING_END");
  return out;
}

// Python str() of a float (the offsets are floats in config.yaml: -13.0 -> "-13.0")
function pyNum(v) { return Number.isInteger(v) ? v.toFixed(1) : String(v); }

// whole job text = prefix (frame + pause + needle check) + winding + end
export function buildJob(data, prefix, sequence, shape = data.layout.shape || "circular") {
  const meta = { lines: sequence.length - 1, pins: data.layout.num_pins, shape };
  const nozzle = toNozzle(needlePath(sequence, data.layout, data.cfg), data.cfg);
  const lines = windingSection(nozzle, data.cfg, meta).concat(data.end);
  return { text: prefix + lines.join("\n") + "\n; EXECUTABLE_BLOCK_END\n", moves: nozzle };
}

// winding only: the same winding on the frame still on the plate (thread broke). data.winding_only = homing behind
// the frame + pause, made by Python; null on printers where homing with a frame on the plate is not worked out.
const CHECK_MARK = "; ===== STRING MACHINE: NEEDLE CHECK OVER THE CROSS =====";
export function buildWindingOnly(data, prefix, sequence, shape = data.layout.shape || "circular") {
  if (!data.winding_only) throw new Error("winding only is not available for this printer");
  const at = prefix.lastIndexOf(CHECK_MARK);
  if (at < 0) throw new Error("needle check missing");
  const meta = { lines: sequence.length - 1, pins: data.layout.num_pins, shape };
  const nozzle = toNozzle(needlePath(sequence, data.layout, data.cfg), data.cfg);
  const head = ["; HEADER_BLOCK_START", "; string machine: winding only", "; generated by bambu-string-machine", "; HEADER_BLOCK_END", "", "; EXECUTABLE_BLOCK_START"];
  return head.concat(data.winding_only).join("\n") + "\n" + prefix.slice(at)
    + windingSection(nozzle, data.cfg, meta).concat(data.end).join("\n") + "\n; EXECUTABLE_BLOCK_END\n";
}

export function windingSeconds(moves, cfg) {
  let t = 0, x = null, y = null, z = null;
  for (const m of moves) {
    const nx = m.x ?? x, ny = m.y ?? y, nz = m.z ?? z;
    if (x !== null) t += Math.hypot((nx - x) || 0, (ny - y) || 0, (nz - z) || 0) / (m.f / 60);
    x = nx; y = ny; z = nz;
    if (m.comment === TIE_MARK) t += cfg.winding.tie_wait_s + 4;
  }
  return t * 1.15;   // accelerations
}

// ---------- pin sequences: rules shared by all modes
export function chordOk(layout, i, j, minSkip = 6) {
  const n = layout.pins.length;
  const d = Math.abs(i - j);
  return i !== j && Math.min(d, n - d) >= minSkip;
}

export function checkSequence(layout, seq, minSkip = 6) {
  const n = layout.pins.length, used = new Set(), problems = [];
  seq.forEach((p, k) => { if (!Number.isInteger(p) || p < 0 || p >= n) problems.push(`#${k + 1}: pin ${p} does not exist (0..${n - 1})`); });
  if (problems.length) return problems;
  for (let k = 1; k < seq.length; k++) {
    const a = seq[k - 1], b = seq[k];
    if (!chordOk(layout, a, b, minSkip)) problems.push(`line ${k}: pins ${a} → ${b} are too close (need ${minSkip} pins apart)`);
    const key = Math.min(a, b) + "-" + Math.max(a, b);
    if (used.has(key)) problems.push(`line ${k}: ${a} → ${b} is used twice`);
    used.add(key);
  }
  return problems;
}

// ---------- md5 (RFC 1321) for plate_1.gcode.md5
export function md5Hex(bytes) {
  const K = new Uint32Array(64), S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0;
  const len = bytes.length, nBlocks = ((len + 8) >>> 6) + 1, words = new Uint32Array(nBlocks * 16);
  for (let i = 0; i < len; i++) words[i >> 2] |= bytes[i] << ((i % 4) * 8);
  words[len >> 2] |= 0x80 << ((len % 4) * 8);
  words[nBlocks * 16 - 2] = (len * 8) >>> 0;
  words[nBlocks * 16 - 1] = Math.floor(len / 0x20000000);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  for (let b = 0; b < nBlocks; b++) {
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      const s = S[(i >> 4) * 4 + (i % 4)];
      F = (F + A + K[i] + words[b * 16 + g]) >>> 0;
      A = D; D = C; C = B;
      B = (B + ((F << s) | (F >>> (32 - s)))) >>> 0;
    }
    a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
  }
  return [a0, b0, c0, d0].map(v => [0, 8, 16, 24].map(s => ((v >>> s) & 255).toString(16).padStart(2, "0")).join("")).join("");
}

// ---------- zip writer (stored or deflated) for the .gcode.3mf
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

async function deflateRaw(bytes) {
  if (typeof CompressionStream === "undefined") return null;
  const cs = new CompressionStream("deflate-raw");
  const out = new Response(new Blob([bytes]).stream().pipeThrough(cs)).arrayBuffer();
  return new Uint8Array(await out);
}

export async function makeZip(files) {   // files: [[name, Uint8Array]]
  const enc = new TextEncoder(), parts = [], central = [];
  let offset = 0;
  for (const [name, data] of files) {
    const nm = enc.encode(name), crc = crc32(data);
    const comp = await deflateRaw(data);
    const method = comp && comp.length < data.length ? 8 : 0, body = method ? comp : data;
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0, true); h.setUint16(8, method, true);
    h.setUint16(10, 0, true); h.setUint16(12, 0x21, true); h.setUint32(14, crc, true);
    h.setUint32(18, body.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nm.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), nm, body);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0, true); c.setUint16(10, method, true);
    c.setUint16(12, 0, true); c.setUint16(14, 0x21, true); c.setUint32(16, crc, true); c.setUint32(20, body.length, true); c.setUint32(24, data.length, true);
    c.setUint16(28, nm.length, true); c.setUint16(30, 0, true); c.setUint16(32, 0, true); c.setUint16(34, 0, true); c.setUint16(36, 0, true);
    c.setUint32(38, 0, true); c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), nm);
    offset += 30 + nm.length + body.length;
  }
  const cdSize = central.reduce((s, p) => s + p.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
  e.setUint32(12, cdSize, true); e.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: "application/octet-stream" });
}

export async function package3mf(data, gcodeText) {
  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const g = new TextEncoder().encode(gcodeText);
  const files = Object.entries(data.template).map(([n, s]) => [n, b64(s)]);
  files.push(["Metadata/plate_1.gcode", g], ["Metadata/plate_1.gcode.md5", new TextEncoder().encode(md5Hex(g))]);
  return makeZip(files);
}
