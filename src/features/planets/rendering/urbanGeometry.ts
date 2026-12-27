import type { UrbanPlan } from '@/engine/planetary/urbanPlan';
import { havenDistrict } from './havenDistrict';
import { drawHavenWater } from './havenWater';
import { heliosDistrict } from './heliosDistrict';
import { drawGardens } from './northGardens';
import { rimeDistrict } from './rimeDistrict';
import { UrbanKit } from './urbanKit';

export function urbanGeometry(plan: UrbanPlan, near: boolean, landmark = true) {
  const street = new UrbanKit(),
    city = new UrbanKit();
  if (plan.profile === 'haven') drawHavenWater(city, plan.pad, near, plan.ocean);
  for (const deck of plan.decks) {
    if (
      !['port', 'street', 'platform', 'apron', 'square', 'gardens'].includes(deck.id) &&
      !deck.id.startsWith('arch-')
    )
      continue;
    city.source(`urban/Public walk#${deck.id}`);
    const [x, y, z] = deck.center;
    if (deck.id.startsWith('arch-')) {
      for (const side of [-1, 1]) {
        const xx = x + 4.4 * side;
        city.m.box('#dbccaa', xx, 0.62, z, 0.24, 0.45, 30);
        city.m.box('#674426', xx, 1.49, z, 0.13, 0.12, 30);
        for (let i = -15; i <= 15; i += 3) city.m.box('#776857', xx, 0.93, i, 0.16, 1.1, 0.16);
        for (let i = -15; i < 15; i += 3)
          city.m.beam(
            '#c9b69a',
            [xx, -0.009 * i * i, i],
            [xx, -0.009 * (i + 3) ** 2, i + 3],
            0.3,
            0.4,
          );
      }
    }

    city.m.yawBox(
      plan.profile === 'rime' ? '#41515b' : '#b0a694',
      [x, y - 0.233, z],
      deck.width,
      0.46,
      deck.depth,
      deck.yaw,
    );
  }
  for (const sign of plan.solids) {
    if (!sign.id.startsWith('public-sign-')) continue;
    const [x, y, z] = sign.center;
    city.source(`urban/Street map#${sign.id}`);
    city.m.box('#243440', x, y, z, 0.27, 2.82, 3.54);
    for (const side of [-1, 1]) {
      const angle = (Math.PI * side) / 2;
      const front = x + 0.142 * side;
      city.light.box('#f8c575', front, 3.05, z, 0.02, 0.055, 3.27);
      city.sign(side > 0 ? plan.name : 'SPACEPORT', front, 2.56, z, 3.04, 0.34, angle);
      city.sign(
        side > 0 ? plan.line.name : 'ARRIVALS',
        front,
        1.98,
        z,
        2.88,
        0.21,
        angle,
        '#9bfcf3',
      );
      for (const row of [-1, 0, 1])
        city.m.box('#8f704a', front, 1.13 + row * 0.16, z, 0.04, 0.055, 2.6);
    }
  }
  const route = plan.decks.find((d) => d.id === 'port');
  if (route) {
    const [x, y, z] = route.center;
    city.source('urban/Platform guide#route');
    const ink = plan.profile === 'rime' ? '#9aeefa' : '#1f5354';
    for (let i = 0; i < route.width - 9; i += 6) {
      const u = x + route.width / 2 - i - 6;
      for (const side of [-1, 1]) {
        city.m.beam(ink, [u, y + 0.005, z], [u + 0.76, y + 0.005, z + side * 0.77], 0.012, 0.145);
        city.light.box('#94e4ec', u, y + 0.012, z + side * 3.44, 4.93, 0.014, 0.07);
      }
    }
  }
  drawGardens(city, plan);
  const build = { helios: heliosDistrict, haven: havenDistrict, rime: rimeDistrict }[plan.profile];
  build(street, city, plan, near, landmark);
  const local = street.build();
  for (const g of local) g.rotateY(plan.yaw).translate(...plan.street);
  return [...local, ...city.build()];
}
