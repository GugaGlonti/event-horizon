import { PortBatch } from '@/features/stations/terminalGeometry';

// Five-column phosphor matrix. Use indexed quads so names survive worker baking and filtering.
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-.';
const glyphs = [
  '7e0909097e',
  '7f49494936',
  '3e41414122',
  '7f4141221c',
  '7f49494941',
  '7f09090901',
  '3e41495172',
  '7f0808087f',
  '00417f4100',
  '2040413f01',
  '7f08142241',
  '7f40404040',
  '7f020c027f',
  '7f0408107f',
  '3e4141413e',
  '7f09090906',
  '3e4151215e',
  '7f09192946',
  '2649494932',
  '01017f0101',
  '3f4040403f',
  '1f2040201f',
  '7f2018207f',
  '6314081463',
  '0304780403',
  '6151494543',
  '3e5149453e',
  '00427f4000',
  '4261514946',
  '2141454b31',
  '1814127f10',
  '2745454539',
  '3c4a494930',
  '0171090503',
  '3649494936',
  '064949291e',
  '0808080808',
  '0060600000',
];

export class UrbanKit {
  m = new PortBatch(undefined, 'drums');
  light = new PortBatch(undefined, 'drums');
  glass = new PortBatch();
  water = new PortBatch();
  source(id: string) {
    for (const b of [this.m, this.light, this.glass, this.water]) b.source(id);
  }
  sign(
    text: string,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    yaw = 0,
    color = '#ffdf99',
  ) {
    const letters = text.toUpperCase(),
      dx = width / (6 * letters.length - 1),
      dy = height / 7;
    const point = (u: number, v: number): [number, number, number] => [
      x + (u * dx - width / 2) * Math.cos(yaw),
      y + height / 2 - v * dy,
      z - (u * dx - width / 2) * Math.sin(yaw),
    ];
    for (let i = 0; i < letters.length; i++) {
      const glyph = glyphs[alphabet.indexOf(letters.charAt(i))];
      if (!glyph) continue;
      for (let j = 0; j < 5; j++) {
        const column = parseInt(glyph.slice(2 * j, 2 * j + 2), 16),
          l = i * 6 + j;
        for (let k = 0; k < 7; k++) {
          if (!(column & (1 << k))) continue;
          const top = k;
          while (k < 6 && column & (2 << k)) k++;
          this.light.face(
            color,
            point(l, k + 1),
            point(l + 1, k + 1),
            point(l + 1, top),
            point(l, top),
          );
        }
      }
    }
  }
  build() {
    return [this.m, this.light, this.glass, this.water].flatMap((b, i) => {
      const g = b.build(true);
      if (!g.index?.count) {
        g.dispose();
        return [];
      }
      g.userData.urbanMaterial = i;
      return [g];
    });
  }
}
