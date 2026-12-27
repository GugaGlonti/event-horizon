import { surveyDeckY } from '@/engine/characters/surveyWorkshop';
import { lobbyZ, surveyBerth, surveyHall } from '@/engine/stations/solara';
import { solaraSpan } from './solaraFrames';
import { component, type PortBatch } from './terminalGeometry';

const floor = surveyBerth[1] + surveyDeckY;

// The retained pressurised gallery terminates at the new lounge entrance.
// Everything behind the liner belongs to the passenger lounge itself.
export function solaraHall(m: PortBatch, l: PortBatch, g: PortBatch) {
  const end = surveyBerth[2] + surveyHall.mouth;
  const { gate } = surveyHall;
  solaraSpan(m, l, g, [gate, floor, (lobbyZ + end) / 2], '01');
  if (import.meta.env.DEV) component('solaraHall/Lounge support', m);
  m.box('#29323d', 17.5, floor - 2.36, 65.4, 9, 4.5, 9.3);
  if (import.meta.env.DEV) component('solaraHall/Concourse', m, l);
  const z = lobbyZ;
  m.box('#393e48', 0, 15, z - 1, 170, 75, 2);
  m.box('#13313b', 0, -15, z + 0.45, 108, 7, 1);
  m.box('#65676b', 0, -27.5, z - 1, 170, 10, 2);
  m.box('#323239', 0, -38.5, z - 1, 170, 5, 2);
  for (const s of [-1, 1]) {
    const edge = gate + s * 2.85;
    m.box('#65676b', (s * 85 + edge) / 2, -34, z - 1, Math.abs(s * 85 - edge), 4, 2);
    m.box('#ca8e5e', gate + s * 3, -33.5, z + 0.1, 0.33, 4, 0.27);
    l.box('#ffc470', gate + s * 2.88, -33.5, z + 0.21, 0.13, 4, 0.15);
  }
  for (const y of [-25.5, -4]) {
    const h = y < -10 ? 10 : 14;
    m.box('#352b26', 0, y, z + 0.2, 105, h, 0.4);
    for (let i = -13; i <= 13; i++) {
      const x = 3.82 * i;
      m.box('#ac7b50', x - 1.9, y, z + 0.5, 0.24, h, 0.28);
      for (const row of [-1, 1]) {
        const warm = (i * 17 + row * 13) % 5;
        l.pane(
          warm > 0 ? '#faab5b' : warm < 0 ? '#d58843' : '#955a39',
          x,
          y + row * h * 0.22,
          z + 0.45,
          3.54,
          h * 0.42,
        );
        m.box('#68422b', x, y + row * h * 0.14, z + 0.5, 3.7, 0.18, 0.27);
        m.box('#503328', x, y + row * h * 0.22, z + 0.5, 0.084, h * 0.47, 0.25);
      }
    }
    for (const k of [-1, 1]) l.box('#ffb050', 0, y + k * h * 0.49, z + 0.5, 102, 0.22, 0.38);
  }
}
