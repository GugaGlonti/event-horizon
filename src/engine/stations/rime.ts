import { box } from '@/engine/characters/boardingLayout';
import { bridgeDecks } from '@/engine/characters/rimeLift';
import { surveyDeckY, type WorkshopTarget } from '@/engine/characters/surveyWorkshop';
import { walkingPorts } from '@/engine/characters/walkingPorts';
import { destination, instance, type SiteMark } from './destination';
import { plan as frontier } from './kits/frontier';
import { terminal } from './kits/infrastructure';
import { furnishRooms } from './rimeRooms';
import { orientedBox, place } from './structureFrame';
import { kitPlan, type Point, tread } from './structureKit';
import { gallery, padSpacing } from './terminalApron';

export const rime = {
  site: 'rime',
  name: walkingPorts.rime.name,
  id: walkingPorts.rime.station,
  front: -68,
  back: -88,
  halfWidth: 90,
  gate: gallery.gate,
  mouth: gallery.mouth,
  padX: [-padSpacing / 2, padSpacing / 2],
  towerX: -112,
  towerZ: -43,
  upper: 12,
  radius: 11,
  turn: (-3 * Math.PI) / 4,
  deck: 8 + surveyDeckY,
} as const;

export const radioFrame = { x: rime.towerX, y: rime.upper, z: rime.towerZ, turn: rime.turn };
export const radioView = {
  eye: place([-0.32, 2.34, -1.42], radioFrame),
  target: place([-0.26, 1.24, -5.9], radioFrame),
};
const linkDepth = rime.mouth - rime.front;
function link() {
  // Adapt the six-metre insulated end bay, preserving the paw and seal clearances.
  const bay = frontier();
  const width = bay.floor.find((f) => f.z === -1)?.width ?? 6;
  const p = kitPlan(bay.id, 'Boarding gallery', width, 5, linkDepth);
  p.floor.push(tread(0, 0, -linkDepth / 2, width, linkDepth));
  p.site = {
    environment: bay.site?.environment ?? 'ice',
    openings: [{ id: 'arrivals', at: [0, 0, -linkDepth], turn: Math.PI, span: width, height: 5 }],
    masses: [{ id: 'link', at: [0, 0.12, -linkDepth / 2], size: [width, 9.1, linkDepth] }],
    marks: [{ id: 'door', at: [0, 0, -1], kind: 'entrance' }],
  };
  for (const s of [-1, 1])
    p.obstacles.push(
      box(s * 2.85, 2, -linkDepth / 2, 0.27, 4, linkDepth),
      box(s * 2.25, 1.5, 0, 1.5, 3, 0.18),
    );
  return p;
}
function listeningPost() {
  const hall = kitPlan(terminal.id, rime.name, terminal.width, terminal.height, 20);
  const marks: SiteMark[] = [
    { id: 'night-shift', at: [-40.8, 0, -79.34], kind: 'conversation' },
    { id: 'arrivals', at: [-35, 0, -73.5], kind: 'route' },
    { id: 'steps', at: [-47, 0, -81], kind: 'route' },
    { id: 'landing', at: [-81, 12, -81], kind: 'route' },
  ];
  hall.site = {
    environment: 'ice',
    marks,
    ports: rime.padX.map((x, i) => ({
      id: `pad-${i + 1}`,
      name: `Pad ${i + 1}`,
      kind: 'surface',
      position: [x, 8 - rime.deck, 0],
      approach: [x, 180 - rime.deck, 380],
      orientation: [0, 0, 0, 1],
    })),
    masses: [
      { id: 'terminal', at: [0, 6, -78], size: [180, 21, 22] },
      { id: 'roof', at: [0, 19, -78], size: [170, 6, 20] },
      { id: 'garage', at: [115, 4, -76], size: [50, 17, 36] },
      { id: 'tower', at: [rime.towerX, 12, rime.towerZ], size: [22, 34, 22], landmark: true },
      {
        id: 'reflector',
        at: [rime.towerX + 6, 45, rime.towerZ + 3],
        size: [53, 46, 57],
        landmark: true,
      },
      { id: 'cargo', at: [117, -1, -15], size: [7, 6, 40] },
      { id: 'loading', at: [125, -1, -45], size: [30, 7, 26] },
    ],
    openings: rime.padX.map((x, i) => ({
      id: `gate${i}`,
      at: [x + rime.gate, 0, rime.front],
      turn: 0,
      span: 6,
      height: 5,
    })),
  };
  hall.floor.push(tread(0, 0, -78, 180, 20), tread(-84, 12, -81.75, 12, 11.5));
  hall.site.openings?.push({
    id: 'west-landing',
    at: [-90, 12, -81],
    turn: -Math.PI / 2,
    span: 5,
    height: 3.8,
  });
  const bridge = kitPlan('04', 'Listening bridge', 12, 4, 43);
  bridge.site = {
    environment: 'ice',
    openings: [
      { id: 'concourse', at: [-90, 0, -81], turn: Math.PI / 2, span: 5, height: 3.8 },
      { id: 'watch', at: [-102, 0, -43], turn: -Math.PI / 2, span: 5, height: 3.8 },
    ],
    masses: [],
  };
  for (const [i, { x, z, width, depth }] of bridgeDecks.entries()) {
    bridge.floor.push(tread(x, 0, z, width, depth));
    bridge.site.masses.push({ id: `span-${i}`, at: [x, 2, z], size: [width, 5, depth] });
  }
  const solid = (x: number, z: number, w: number, d: number, h = 6) =>
    hall.obstacles.push(box(x, h / 2, z, w, h, d));
  solid(0, -88, 180, 0.2);
  solid(-90, -78, 0.2, 20);
  solid(90, -65, 0.2, 14);
  solid(90, -85, 0.2, 18);
  solid(100, -58, 20, 0.2);
  solid(100, -94, 20, 0.2);
  solid(110, -76, 0.2, 36);
  let edge = -90;
  const rooms = [
    instance('west', link(), [rime.padX[0] + rime.gate, 0, rime.mouth]),
    instance('east', link(), [rime.padX[1] + rime.gate, 0, rime.mouth]),
  ];
  for (const [i, pad] of rime.padX.entries()) {
    const x = pad + rime.gate;
    solid((edge + x - 3) / 2, -68, x - 3 - edge, 0.22);
    edge = x + 3;
    hall.site.masses.push(
      { id: `vestibule${i}`, at: [pad + 17.5, 1.1, -4.6], size: [9.2, 4.1, 9.4] },
      { id: `lock${i}`, at: [pad + 10.75, 1, -4.6], size: [4.5, 4, 3.4] },

      { id: `shelter${i}`, at: [pad + 18, -0.9, 10], size: [4.1, 7.2, 20] },
      { id: `street${i}`, at: [pad + 30, -2.8, 39], size: [4.2, 3.2, 22] },
    );
  }
  solid((90 + edge) / 2, -68, 90 - edge, 0.22);
  for (let x = -80; x <= 80; x += 10) if (x !== -30 && x !== 70) solid(x, -69.55, 7.6, 1.54, 1.24);
  for (let x = -85; x <= 85; x += 10) solid(x, -69.48, 1.31, 1.32, 1.7);
  solid(-44.1, -79.34, 3.8, 1.05, 1.08);
  solid(-40.8, -79.34, 2.8, 1.05, 2.17);
  // Close the staff side and carry the camera over the espresso machine.
  solid(-45.843, -80.532, 0.304, 3.151, 4.14);
  solid(-42.503, -79.495, 0.973, 0.747, 1.88);
  solid(-42.7, -80.852, 6.12, 2.025, 2.4);
  solid(-41, -82, 10, 0.23, 5);
  solid(-37.8, -78.94, 3.8, 0.26, 4);
  solid(-39, -77.93, 2.1, 0.84, 1.12);
  for (const x of [-44.85, -43.67, -42.49]) solid(x, -78.14, 0.56, 0.56, 0.8);
  furnishRooms(hall);
  // The dish room has an oblique interior axis but opens due east.
  const radio = kitPlan('17', 'Night relay', 22, 5.5, 22);
  const jamb = -Math.SQRT1_2 * 10;
  radio.site = {
    openings: [
      { id: 'landing', at: [jamb, 0, jamb], turn: Math.PI / 2 - rime.turn, span: 5, height: 3.8 },
    ],
    masses: [],
    marks: [
      { id: 'juniper', kind: 'conversation', at: [0.78, 1.41, -5.9] },
      { id: 'receiver', kind: 'mission', at: [1.16, 1.2, -7.11] },
      { id: 'log', kind: 'mission', at: [1.16, 1, -4.58] },
      { id: 'view', kind: 'camera', at: [-0.32, 2.34, -1.42] },
      { id: 'watch', kind: 'route', at: [-0.73, 0, -5.9] },
    ],
  };
  radio.floor.push(tread(0, 0, 0, 21.4, 21.4));
  radio.obstacles.push(
    box(2.28, 0.49, -5.65, 2.1, 0.98, 5.5),
    box(1.32, 0.49, -7.9, 1.88, 0.98, 1.15),
    box(3.27, 1.98, -5.65, 0.85, 2.02, 5.5),
    box(0.77, 0.92, -5.9, 1.04, 1.84, 0.93),
  );
  for (let i = 0; i < 32; i++) {
    const a = ((i + 0.5) * Math.PI) / 16;
    if (
      Math.abs(
        Math.atan2(Math.sin(a + rime.turn - Math.PI / 2), Math.cos(a + rime.turn - Math.PI / 2)),
      ) < 0.24
    )
      continue;
    radio.obstacles.push(
      orientedBox(box(0, 2, 10.4, 2.08, 4, 0.32), { x: 0, y: 0, z: 0, turn: a }),
    );
  }
  return destination(rime.id, [
    instance('hall', hall),
    ...rooms,
    instance('bridge', bridge, [0, rime.upper, 0]),
    instance('relay', radio, [rime.towerX, rime.upper, rime.towerZ], rime.turn),
  ]);
}
export const rimeSite = listeningPost();
// Keep the externally persisted pad identifiers stable across the migration.
export function rimePorts(z: number) {
  const offset = { x: 0, y: rime.deck, z };
  return rimeSite.graph.ports.map((port) => ({
    ...port,
    id: port.id.slice('hall-'.length),
    position: place([...port.position], offset),
    approach: place([...port.approach], offset),
  }));
}
export function rimeFlight(z: number) {
  // The graph uses part keys internally. Only seeded, destructible city lots
  // have a buildingId in the station damage system.
  return rimeSite.graph.boxes.map(({ buildingId: _part, ...b }) => ({
    ...b,
    center: [b.center[0], b.center[1] + rime.deck, b.center[2] + z] as Point,
  }));
}
export function rimeDeck(padX: number) {
  const floor = [],
    obstacles = [];
  for (const room of rimeSite.sections) {
    const frame = { ...room, x: room.x - padX, y: room.y + surveyDeckY };
    for (const t of room.plan.floor) {
      const [x, height, z] = place([t.x, t.height, t.z], frame);
      floor.push({ ...t, x, z, height });
    }
    for (const b of room.plan.obstacles) obstacles.push(orientedBox(b, frame));
  }
  const other = (padX > 0 ? -padSpacing : padSpacing) + rime.gate;
  obstacles.push(box(other, surveyDeckY + 1.6, rime.mouth, 3, 3.2, 0.25));
  const contacts: WorkshopTarget[] = [];
  for (const mark of rimeSite.graph.marks) {
    const [x, y, z] = mark.at;
    const at = (h: number) =>
      box(
        x - padX,
        surveyDeckY + (mark.id.startsWith('relay/') ? rime.upper : 0) + h / 2,
        z,
        0.05,
        h,
        0.05,
      );
    if (mark.id === 'relay/juniper') {
      const body = obstacles.find(
        (b) => Math.abs(b.center.x - (x - padX)) < 0.035 && Math.abs(b.center.z - z) < 0.035,
      );
      if (!body) throw Error('Missing relay perch');
      contacts.push({
        id: 'juniper',
        verb: 'talk',
        label: 'Talk to Juniper',
        height: y - rime.upper,
        range: 2.55,
        body,
      });
    }
    if (mark.id === 'relay/receiver' || mark.id === 'relay/log') {
      const log = mark.id === 'relay/log';
      contacts.push({
        id: log ? 'log' : 'receiver',
        verb: 'read',
        label: log ? 'Read the watch log' : 'Listen to the receiver',
        height: y - rime.upper,
        range: 2.18,
        body: at(1),
      });
    }
    if (mark.id === 'hall/night-shift') {
      const body = obstacles.find(
        (b) => Math.abs(b.center.z - z) < 0.01 && Math.abs(b.center.x - x + padX) < 0.01,
      );
      if (!body) throw Error('Missing café counter');
      contacts.push({
        id: 'night-shift',
        verb: 'read',
        label: 'Night Shift Café',
        height: 1.04,
        range: 2.5,
        body,
      });
    }
  }
  return { floor, obstacles, contacts };
}
