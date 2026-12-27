import { BufferGeometry, CanvasTexture, Float32BufferAttribute, SRGBColorSpace } from 'three';
import { lobbyZ, surveyHall } from '@/engine/stations/solara';
import { signCanvas } from './signCanvas';

// One atlas for the exterior lintel, hall, maintenance gantry and deck paint.
export function solaraSigns() {
  const canvas = signCanvas();
  canvas.width = 1024;
  canvas.height = 512;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('Unable to paint Solara signage');
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.shadowBlur = 6;
  c.shadowColor = '#ff9817';
  c.fillStyle = '#ffcb65';
  c.font = '500 88px sans-serif';
  c.fillText('S O L A R A   O R B I T A L', 512, 69, 990);
  c.fillStyle = '#ffedcd';
  c.fillText('S U R V E Y   H A N G A R   1', 512, 197, 995);
  c.font = 'bold 65px sans-serif';
  c.fillText('W O R K S H O P', 344, 325, 640);
  c.font = 'bold 56px monospace';
  c.fillText('GATE 01', 340, 449, 482);
  c.font = 'italic 900 182px sans-serif';
  c.fillStyle = '#ffe18a';
  c.fillText('01', 852, 393, 296);
  const position: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  function label(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    left: number,
    top: number,
    width = 1024,
    height = 128,
    dir: 'floor' | 'side' | 'in' | 'out' = 'out',
  ) {
    const a = position.length / 3;
    for (const v of [0, 1])
      for (const u of [0, 1]) {
        const dx = w * (u - 0.5),
          dy = h * (v - 0.5);
        position.push(
          x + (dir === 'side' ? 0 : dir === 'in' ? -dx : dx),
          y + (dir === 'floor' ? 0 : dy),
          z + (dir === 'side' ? -dx : dir === 'floor' ? -dy : 0),
        );
        uv.push((left + u * width) / 1024, 1 - (top + (1 - v) * height) / 512);
      }
    indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  }
  label(0, 64.5, 244.1, 154, 16.8, 0, 0);
  label(0, -15, lobbyZ + 1.35, 77, 6.6, 0, 128);
  label(-62.85, -9, 58, 47, 8.35, 0, 256, 677, 128, 'side');
  label(surveyHall.gate, -31.85, lobbyZ - 0.31, 5.75, 1, 0, 384, 660, 128, 'in');
  label(surveyHall.gate, -32.52, 60.96, 2.95, 0.64, 0, 384, 660, 128);
  label(0, -39.79, 86, 16, 12, 692, 264, 332, 248, 'floor');
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  if (import.meta.env.DEV) geometry.userData.owner = 'solaraSigns/Hangar signage';
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return { texture, geometry };
}
