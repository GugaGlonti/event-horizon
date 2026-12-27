import { BufferGeometry, CanvasTexture, Float32BufferAttribute, SRGBColorSpace } from 'three';
import { foundryRoom, oreBay } from '@/engine/stations/foundry';
import { signCanvas } from './signCanvas';

export function foundrySigns() {
  const canvas = signCanvas();
  canvas.width = 1024;
  canvas.height = 1024;
  const c = canvas.getContext('2d');
  if (!c) throw Error('Missing foundry sign canvas');
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '900 506px sans-serif';
  c.fillStyle = '#efe1c5';
  // Keep the clean interior numerals on their own half of the atlas.
  c.save();
  c.scale(0.5, 1);
  c.fillText('07', 512, 262, 961);
  c.restore();
  c.save();
  c.translate(512, 0);
  c.fillStyle = '#dbc3a4';
  c.beginPath();
  c.moveTo(24, 104);
  c.lineTo(76, 51);
  c.lineTo(191, 51);
  c.lineTo(243, 104);
  c.lineTo(243, 397);
  c.lineTo(191, 449);
  c.lineTo(76, 449);
  c.lineTo(24, 397);
  c.closePath();
  c.rect(95, 119, 77, 262);
  c.fill('evenodd');
  c.beginPath();
  c.moveTo(270, 51);
  c.lineTo(490, 51);
  c.lineTo(490, 116);
  c.lineTo(365, 449);
  c.lineTo(283, 449);
  c.lineTo(413, 121);
  c.lineTo(270, 121);
  c.fill();
  c.globalCompositeOperation = 'destination-out';
  c.fillStyle = '#000';
  c.fillRect(131, 48, 5, 404);
  c.fillRect(340, 236, 132, 5);
  // Fixed chips and narrow streaks expose the actual paint underneath.
  let seed = 7;
  const sample = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 1800; i++) {
    c.globalAlpha = 0.16 + sample() * 0.69;
    c.fillRect(12 + sample() * 482, 45 + sample() * 407, 1 + sample() * 5, 1 + sample() ** 6 * 19);
  }
  c.restore();
  c.fillStyle = '#ffe0af';
  c.fillRect(0, 512, 1024, 180);
  c.fillStyle = '#81261b';
  c.font = '900 117px sans-serif';
  c.fillText('SHIFT CANTEEN', 512, 607, 844);
  for (const x of [18, 931]) for (let i = 0; i < 3; i++) c.fillRect(x, 565 + 28 * i, 74, 14);
  c.strokeStyle = '#6b3121';
  c.lineWidth = 7;
  c.strokeRect(4, 516, 1016, 172);
  c.fillStyle = '#ffc674';
  c.font = 'bold 80px monospace';
  c.fillText('KHARON  /  REFINERY', 512, 753, 970);
  c.fillStyle = '#ffd185';
  c.font = 'bold 95px monospace';
  c.fillText('07   FREIGHT YARD', 512, 887, 968);
  const xyz: number[] = [],
    uv: number[] = [],
    indices: number[] = [],
    sources: { id: string; start: number }[] = [];
  function plate(
    id: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    v: number,
    dh: number,
    turn = 0,
    uStart = 0,
    uWidth = 1,
  ) {
    sources.push({ id, start: indices.length });
    const base = xyz.length / 3;
    for (const j of [0, 1])
      for (const i of [0, 1]) {
        const u = (i - 0.5) * w;
        xyz.push(x + u * Math.cos(turn), y + h * (j - 0.5), z - u * Math.sin(turn));
        uv.push(uStart + i * uWidth, 1 - (v + dh * (1 - j)) / 1024);
      }
    indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
  }
  plate(
    'foundrySigns/Bay 07',
    oreBay.left - 32,
    48,
    oreBay.front - 0.92,
    48,
    42,
    0,
    500,
    0,
    0.5,
    0.5,
  );
  plate(
    'foundrySigns/Refinery',
    (oreBay.left + oreBay.right) / 2 - 26,
    oreBay.ceiling + 10,
    oreBay.front + 0.9,
    99,
    11,
    696,
    126,
  );
  const p = foundryRoom;
  plate(
    'foundryHall/Canteen sign',
    p.x - 2.423,
    p.y + 3.516,
    p.z + 1,
    5.46,
    0.799,
    515,
    173,
    Math.PI / 2,
  );
  plate('foundryHall/Arrivals sign', p.x - 4.178, p.y + 3.546, p.z + 4.709, 2.858, 0.544, 515, 173);
  plate('foundryHall/Catwalk sign', p.x - 0.47, p.y + 5, p.z - 20.86, 5, 0.768, 825, 135);
  for (let i = 0; i < 5; i++)
    plate(
      `foundryHall/Bay marker#${i}`,
      p.x + 4.534,
      p.y + 3.336,
      p.z + 6 - 12 * i + 0.32,
      0.486,
      0.716,
      0,
      500,
      0,
      0,
      0.5,
    );
  const geometry = new BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  if (import.meta.env.DEV) {
    geometry.userData.sources = sources;
    geometry.userData.sections = [
      { id: 'exterior', start: 0 },
      { id: 'hall', start: sources[2]?.start ?? indices.length },
    ];
  }
  const texture = new CanvasTexture(canvas as HTMLCanvasElement);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return { texture, geometry };
}
