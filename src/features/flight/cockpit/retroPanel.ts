import { type Deck, decks } from './deck';

// Clockwise from the top, then the middle bar. Off segments remain faintly visible.
const digits = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f];
const strokes = [
  [2, 0, 20, 0],
  [22, 2, 22, 20],
  [22, 24, 22, 42],
  [20, 44, 2, 44],
  [0, 42, 0, 24],
  [0, 20, 0, 2],
  [2, 22, 20, 22],
] as const;

/** A physical, fixed-width bank of vacuum fluorescent digits. */
export function counter(
  c: CanvasRenderingContext2D,
  value: string,
  right: number,
  y: number,
  width: number,
  height: number,
  color: string,
  places: number,
) {
  const reading = value.padStart(places);
  const advance = (s: string) => (s === '.' || s === ':' ? 10 : 33);
  let length = 0;
  for (const s of reading) length += advance(s);
  c.save();
  c.translate(right, y);
  c.scale(Math.min(width / length, height / 48), height / 48);
  c.transform(1, 0, -0.07, 1, -length + 4, -22);
  c.lineWidth = 4.7;
  c.lineCap = 'butt';
  c.fillStyle = color;
  for (const s of reading) {
    if (s === ':' || s === '.') {
      if (s === ':') c.fillRect(0, 9, 5, 5);
      c.fillRect(0, s === ':' ? 29 : 39, 5, 5);
    } else {
      const mask = s === '-' ? 64 : s === ' ' ? 0 : (digits[Number(s)] ?? 0);
      for (const [i, [x1, y1, x2, y2]] of strokes.entries()) {
        c.strokeStyle = mask & (1 << i) ? color : `${color}19`;
        c.beginPath();
        c.moveTo(x1, y1);
        c.lineTo(x2, y2);
        c.stroke();
      }
    }
    c.translate(advance(s), 0);
  }
  c.restore();
}

// Paint the static backplate once. The live numbers and moving needles occupy the same atlas.
export function faceplate(deck: Deck, name: string) {
  const round = ['attitude', 'velocity', 'radar', 'armor'].includes(name);
  if (name === 'port' || name === 'starboard') return null;
  const strip = ['ident', 'fuel', 'hull'].includes(name);
  const canvas = document.createElement('canvas');
  canvas.width = round ? 200 : 360;
  canvas.height = round ? 200 : strip ? 58 : 204;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Missing instrument face context');
  const c = ctx;
  c.fillStyle = round ? '#161b1f' : decks[deck].paint;
  c.fillRect(0, 0, canvas.width, canvas.height);
  function well(x: number, y: number, w: number, h: number) {
    c.fillStyle = `${decks[deck].ink}69`;
    c.fillRect(x - 1, y, w + 2, h + 2);
    c.fillStyle = '#05090a';
    c.fillRect(x - 1, y - 2, w + 2, h + 2);
    c.fillStyle = '#030c0b';
    c.fillRect(x + 2, y + 2, w - 4, h - 4);
  }
  if (round) return canvas;
  if (strip) well(5, 5, 350, 48);
  else {
    well(6, 5, 348, 30);
    if (name === 'nav') {
      well(6, 44, 181, 70);
      well(194, 44, 160, 91);
      well(6, 139, 220, 25);
      well(231, 139, 123, 25);
      well(6, 169, 348, 29);
    } else if (name === 'lift' || name === 'freight' || name === 'science') {
      // Three replaceable numeric modules with a separate legend rail.
      for (let j = 0; j < 3; j++) well(139, 45 + j * 51, 215, 34);
    } else if (name === 'systems' || name === 'defense') {
      const w = name === 'defense' ? 202 : deck.startsWith('meridian-') ? 164 : 334;
      if (name === 'defense') {
        well(221, 44, 131, 72);
        well(221, 121, 131, 72);
      }
      for (let j = 0; j < 3; j++) {
        const y = 44 + j * 51;
        well(8 + w - 61, y, 70, 26);
        well(8, y + 28, w, 16);
      }
    } else {
      const x = name === 'survey' ? 174 : 6;
      well(x, 46, 178, 150);
    }
  }
  // The phosphor grid sits behind the figures, so small legends stay sharp.
  c.fillStyle = `${decks[deck].ink}0b`;
  for (let y = 4; y < canvas.height; y += 4) c.fillRect(4, y, 352, 1);
  c.fillStyle = decks[deck].ink;
  c.fillRect(6, 6, 3, strip ? 46 : 28);
  c.fillRect(351, 6, 3, strip ? 46 : 28);
  return canvas;
}

export function scopeFace(c: CanvasRenderingContext2D, r: number, ink: string) {
  c.save();
  c.beginPath();
  c.arc(0, 0, r + 6, 0, 2 * Math.PI);
  c.fillStyle = '#030708';
  c.fill();
  c.strokeStyle = '#7d8886';
  c.lineWidth = 2;
  c.stroke();
  c.beginPath();
  c.arc(0, 0, r + 1, 0, 2 * Math.PI);
  c.clip();
  c.fillStyle = `${ink}21`;
  c.fillRect(-r, -r, 2 * r, 2 * r);
  c.fillStyle = '#00000040';
  for (let y = -r; y <= r; y += 4) c.fillRect(-r, y, 2 * r, 1.3);
  c.restore();
}
