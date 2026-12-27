import { BufferGeometry, CanvasTexture, Float32BufferAttribute, SRGBColorSpace } from 'three';
import { foundryRoom } from '@/engine/stations/foundry';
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
  c.fillText('07', 512, 262, 961);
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
  ) {
    sources.push({ id, start: indices.length });
    const base = xyz.length / 3;
    for (const j of [0, 1])
      for (const i of [0, 1]) {
        const u = (i - 0.5) * w;
        xyz.push(x + u * Math.cos(turn), y + h * (j - 0.5), z - u * Math.sin(turn));
        uv.push(i, 1 - (v + dh * (1 - j)) / 1024);
      }
    indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
  }
  plate('foundrySigns/Bay 07', -11.4, 33, 51.57, 46, 52, 0, 500);
  plate('foundrySigns/Refinery', 83, 83, 50.4, 102, 12, 696, 126);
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
