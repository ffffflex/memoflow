// Deterministic flow-field paintings. The same seed always yields the same picture.

type Vortex = { x: number; y: number; radius: number; spin: number };
export type Stroke = { points: [number, number][]; width: number; color: string; bristles: number; seed: number };
export type Painting = { ground: string; under: Stroke[]; detail: Stroke[] };

type Pigments = { sky: string[]; land: string[]; light: string[] };

const pigments: Pigments[] = [
  { sky: ["#1f3a7a", "#3f66ad", "#86a9cf", "#c9d9e2"], land: ["#123f3d", "#2c6f63", "#7ba58a"], light: ["#f3c64f", "#f8e2a0", "#e98f3c"] },
  { sky: ["#5a4a86", "#9078ad", "#d3a3b5", "#f0cfc4"], land: ["#2b2f63", "#47528f", "#7c86b4"], light: ["#f6e3b4", "#f2a97c", "#fff4d8"] },
  { sky: ["#2d7f86", "#62aaa6", "#a9d0c2", "#e3ead2"], land: ["#274a35", "#5b7f3f", "#a9ac4e"], light: ["#e4572e", "#f08a4b", "#f7c59f"] },
  { sky: ["#b4485f", "#da7f7d", "#efb59a", "#f6dcc0"], land: ["#3b2350", "#64396f", "#93587f"], light: ["#fbeecb", "#f7cf6b", "#ffffff"] },
  { sky: ["#16264f", "#27457f", "#47719f", "#8fb0bd"], land: ["#0e1b33", "#1f3d57", "#34616d"], light: ["#f4efcf", "#f5d76e", "#cfe0dc"] },
  { sky: ["#c08a2b", "#dcae55", "#ecd08f", "#e9e2c4"], land: ["#39456f", "#5a6b94", "#8c9aae"], light: ["#b23a48", "#dd6e58", "#f5b895"] },
];

export function hashSeed(text: string) {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index++) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 16777619);
  }
  // Final avalanche, so consecutive dates do not produce similar pictures.
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
  return (hash ^ (hash >>> 16)) >>> 0;
}

export function random(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function createNoise(next: () => number) {
  const grid = Array.from({ length: 256 }, next);
  const at = (x: number, y: number) => grid[(((x * 57 + y * 131) % 256) + 256) % 256];
  const ease = (value: number) => value * value * (3 - 2 * value);
  return (x: number, y: number) => {
    const left = Math.floor(x), top = Math.floor(y);
    const u = ease(x - left), v = ease(y - top);
    const upper = at(left, top) * (1 - u) + at(left + 1, top) * u;
    const lower = at(left, top + 1) * (1 - u) + at(left + 1, top + 1) * u;
    return upper * (1 - v) + lower * v;
  };
}

export function createPainting(seedText: string, width: number, height: number): Painting {
  const seed = hashSeed(seedText);
  const next = random(seed);
  const noise = createNoise(next);
  const palette = pigments[seed % pigments.length];
  const unit = Math.min(height, width * 0.7);
  const horizon = 0.6 + next() * 0.16;
  const sun = { x: (0.2 + next() * 0.6) * width, y: (0.24 + next() * 0.14) * height, radius: unit * (0.1 + next() * 0.04) };
  const vortices: Vortex[] = [
    { x: sun.x, y: sun.y, radius: unit * 0.55, spin: next() > 0.5 ? 1 : -1 },
    { x: (sun.x / width > 0.5 ? 0.22 : 0.78) * width, y: (0.2 + next() * 0.25) * height, radius: unit * 0.38, spin: next() > 0.5 ? 1 : -1 },
  ];
  const ridge = (x: number) => (horizon + (noise(x / unit * 1.6 + 9, 3) - 0.5) * 0.3) * height;

  const angle = (x: number, y: number, land: boolean) => {
    const drift = (noise(x / unit * 1.9, y / unit * 1.9) - 0.5) * (land ? 1.1 : 1.7);
    if (land) return drift + (ridge(x + 8) - ridge(x - 8)) / 16;
    let dx = Math.cos(drift), dy = Math.sin(drift);
    for (const vortex of vortices) {
      const ox = x - vortex.x, oy = y - vortex.y;
      const distance = Math.hypot(ox, oy) || 1;
      const pull = Math.exp(-((distance / vortex.radius) ** 2)) * 3.2;
      dx += (-oy / distance) * vortex.spin * pull;
      dy += (ox / distance) * vortex.spin * pull;
    }
    return Math.atan2(dy, dx);
  };

  const pick = (colors: string[], position: number) =>
    colors[Math.max(0, Math.min(colors.length - 1, Math.floor(position * colors.length)))];

  const trace = (x: number, y: number, length: number, thickness: number, color?: string): Stroke => {
    const land = y > ridge(x);
    const points: [number, number][] = [[x, y]];
    const step = Math.max(3, unit * 0.018);
    for (let travelled = 0; travelled < length; travelled += step) {
      const direction = angle(x, y, land);
      x += Math.cos(direction) * step;
      y += Math.sin(direction) * step;
      // Sky strokes stop at the ridge, which keeps the silhouette legible.
      if (!land && y > ridge(x)) break;
      points.push([x, y]);
    }
    const [startX, startY] = points[0];
    const wobble = (noise(startX / unit * 3 + 40, startY / unit * 3) - 0.5) * 0.55 + (next() - 0.5) * 0.28;
    const depth = land
      ? (startY - ridge(startX)) / (height - ridge(startX) || 1)
      : startY / (horizon * height);
    const chosen = color ?? pick(land ? palette.land : palette.sky, (land ? 1 - depth : depth) + wobble);
    return { points, width: thickness, color: chosen, bristles: Math.max(3, Math.round(thickness / 1.5)), seed: Math.floor(next() * 1e9) };
  };

  const area = (width * height) / (unit * unit);
  const under: Stroke[] = [];
  for (let index = 0; index < 190 * area; index++) {
    under.push(trace(next() * width * 1.1 - width * 0.05, next() * height, unit * (0.2 + next() * 0.3), unit * (0.05 + next() * 0.035)));
  }
  const detail: Stroke[] = [];
  for (let index = 0; index < 620 * area; index++) {
    detail.push(trace(next() * width * 1.06 - width * 0.03, next() * height, unit * (0.08 + next() * 0.2), unit * (0.011 + next() * 0.018)));
  }
  // The light goes on last: a finished day earns its sun.
  for (let index = 0; index < 70; index++) {
    const turn = next() * Math.PI * 2, distance = Math.sqrt(next()) * sun.radius;
    detail.push(trace(
      sun.x + Math.cos(turn) * distance, sun.y + Math.sin(turn) * distance,
      sun.radius * (0.35 + next() * 0.7), unit * (0.018 + next() * 0.014),
      palette.light[Math.floor(next() * palette.light.length)],
    ));
  }
  return { ground: palette.sky[palette.sky.length - 1], under, detail };
}

export function visibleDetail(painting: Painting, progress: number) {
  // Unstarted days already carry a first pass, so the canvas never looks broken.
  const share = progress >= 1 ? 1 : 0.22 + Math.max(0, progress) * 0.66;
  return Math.round(painting.detail.length * share);
}

function shade(color: string, amount: number) {
  const channels = [1, 3, 5].map((offset) => parseInt(color.slice(offset, offset + 2), 16));
  return `rgb(${channels.map((channel) => Math.max(0, Math.min(255, Math.round(channel + amount)))).join(",")})`;
}

export function drawStroke(context: CanvasRenderingContext2D, stroke: Stroke) {
  const { points, width, bristles } = stroke;
  if (points.length < 2) return;
  const next = random(stroke.seed);
  context.lineCap = "round";
  context.lineJoin = "round";
  for (let bristle = 0; bristle < bristles; bristle++) {
    const offset = (bristle / (bristles - 1) - 0.5) * width;
    const start = Math.floor(next() * Math.min(3, points.length - 1));
    const end = points.length - Math.floor(next() * Math.min(3, points.length - start - 1));
    context.beginPath();
    for (let index = start; index < end; index++) {
      const before = points[Math.max(0, index - 1)], after = points[Math.min(points.length - 1, index + 1)];
      const dx = after[0] - before[0], dy = after[1] - before[1], length = Math.hypot(dx, dy) || 1;
      const x = points[index][0] - (dy / length) * offset, y = points[index][1] + (dx / length) * offset;
      if (index === start) context.moveTo(x, y); else context.lineTo(x, y);
    }
    context.globalAlpha = 0.62 + next() * 0.38;
    context.lineWidth = (width / bristles) * (1.1 + next() * 0.9);
    context.strokeStyle = shade(stroke.color, (next() - 0.5) * 44);
    context.stroke();
  }
  context.globalAlpha = 1;
}
