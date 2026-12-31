import {
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  LinearFilter,
  type Object3D,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { navigationContacts } from '@/engine/navigation/contacts';
import type { StarSystemDefinition } from '@/engine/world/worldTypes';
import { WEAPON_CHOICES } from '@/features/combat/config';
import { formatBearing, formatDistance } from '@/features/exploration/components/LocalSystemMap';
import { hyperspaceLaneProgress } from '@/features/exploration/hyperspaceLane';
import type { FlightSession } from '@/features/flight/FlightSession';
import {
  cockpitBrakePlot,
  formatBrakeTime,
  formatRouteTime,
  throttleFraction,
} from '@/features/flight/flightInstruments';
import { formatVerticalSpeed } from '@/features/planets/descentTape';
import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';
import { usePlanetaryStore } from '@/stores/planetaryStore';
import { useStationStore } from '@/stores/stationStore';
import { type Deck, decks, velocityScale } from './deck';
import { deckChart } from './deckChart';
import { fittings, LocalHorizon, speedArc } from './flightReference';
import { cargoPanel, liftPanel, sciencePanel, type WorkPanel } from './workPanels';

const width = 1296;
const white = '#edffff',
  gold = '#ffc76b',
  red = '#ff7060';
const dials = new Set(['attitude', 'velocity', 'radar', 'armor']);
const percent = (n: number) => `${Math.round(n * 100)}%`;

function drawHorizon(c: CanvasRenderingContext2D) {
  const sky = c.createLinearGradient(0, -90, 0, 0);
  sky.addColorStop(0, '#0c3451');
  sky.addColorStop(1, '#4187a6');
  c.fillStyle = sky;
  c.fillRect(-90, -210, 180, 210);
  const ground = c.createLinearGradient(0, 0, 0, 90);
  ground.addColorStop(0, '#936343');
  ground.addColorStop(1, '#472d22');
  c.fillStyle = ground;
  c.fillRect(-90, 0, 180, 210);
  c.fillStyle = white;
  c.font = 'bold 11px Menlo, monospace';
  c.textAlign = 'center';
  for (let i = -9; i <= 9; i++) {
    if (!i) continue;
    const y = i * 13.5;
    const w = i % 2 === 0 ? 36 : 20;
    c.fillRect(-w / 2, y - 0.8, w, 1.6);
    if (i % 2 === 0) c.fillText(String(Math.abs(i) * 10), 33, y);
    c.fillRect(-4, y + 6.75, 8, 1);
  }
}

/** One draw for all the glass faces. The Blender apertures are transforms in the Interior frame. */
export function instrumentFaces(interior: Object3D) {
  const positions: number[] = [],
    uv: number[] = [],
    lens: number[] = [],
    indices: number[] = [];
  const panels: { name: string; x: number; y: number; w: number; h: number }[] = [];
  const point = new Vector3();
  // The two matte switch legends share the existing atlas and draw call.
  const height = interior.getObjectByName('Display_port') ? 408 : 336;
  let column = 0,
    ribbon = 0;
  for (const mount of interior.children) {
    if (!mount.name.startsWith('Display_')) continue;
    const name = mount.name.slice(8);
    const round = dials.has(name);
    const strip = ['ident', 'fuel', 'hull'].includes(name);
    const plate = name === 'port' || name === 'starboard';
    const slot = plate ? Number(name === 'starboard') : strip ? ribbon++ : column++;
    const x = slot * 432 + 2,
      y = plate ? 338 : strip ? 250 : 2;
    const w = round ? 244 : 428,
      h = plate ? 66 : strip ? 82 : 244;
    panels.push({ name, x, y, w, h });
    const first = positions.length / 3;
    function vertex(a: number, b: number) {
      point
        .set(a - 0.5, 0.5 - b, 0)
        .multiply(mount.scale)
        .applyQuaternion(mount.quaternion)
        .add(mount.position)
        // The Nomad's entire station is translated to port.
        .applyMatrix4(interior.matrix);
      positions.push(point.x, point.y, point.z);
      // Glass coordinates are independent of the canvas packing. Positive Z
      // identifies a circular lens, negative Z encodes the flat panel aspect.
      lens.push(2 * a - 1, 1 - 2 * b, round ? 1 : plate ? -8 : -w / h);
      uv.push((x + a * w) / width, 1 - (y + b * h) / height);
    }
    if (round) {
      vertex(0.5, 0.5);
      for (let j = 0; j <= 64; j++) {
        const a = (j * Math.PI) / 32;
        vertex(0.5 + 0.5 * Math.cos(a), 0.5 - 0.5 * Math.sin(a));
        if (j) indices.push(first, first + j, first + j + 1);
      }
    } else {
      vertex(0, 0);
      vertex(0, 1);
      vertex(1, 1);
      vertex(1, 0);
      indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setAttribute('lens', new Float32BufferAttribute(lens, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return { panels, geometry, height };
}

export function createInstrumentAtlas(interior: Object3D, deck: Deck) {
  const { panels, geometry, height } = instrumentFaces(interior);
  const plates = fittings[deck];
  const horizon = new LocalHorizon();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Cockpit displays require a canvas context');
  const c = ctx;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  const { ink, shade } = decks[deck];
  const dim = `${ink}49`;
  const bg = c.createLinearGradient(0, 0, 40, 204);
  bg.addColorStop(0, shade);
  bg.addColorStop(1, '#02080d');
  c.textBaseline = 'middle';
  function text(
    s: string,
    x: number,
    y: number,
    size = 18,
    color = white,
    align: CanvasTextAlign = 'left',
    max = 330,
  ) {
    c.fillStyle = color;
    c.font = `bold ${size}px Menlo, monospace`;
    c.textAlign = align;
    c.fillText(s.toUpperCase(), x, y, max);
  }
  function bar(x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function ring(x: number, y: number, r: number, color: string, weight = 1.5) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.strokeStyle = color;
    c.lineWidth = weight;
    c.stroke();
  }
  function gauge(label: string, n: number | null, y: number, w: number) {
    const color = n !== null && (label === 'Heat' ? n > 0.85 : n < 0.18) ? red : ink;
    text(label, 14, y, 18);
    text(n === null ? 'OFF' : percent(n), 14 + w, y, 20, color, 'right');
    for (let i = 0; i < 20; i++)
      bar(14 + (i * w) / 20, y + 14, w / 20 - 2, 8, i < (n ?? 0) * 20 ? color : dim);
  }
  function workstation({ title, subtitle, rows }: WorkPanel) {
    text(title, 14, 21, 19, ink);
    text(subtitle, 346, 21, 18, white, 'right', 186);
    bar(14, 37, 332, 2, dim);
    rows.forEach(([label, value, fill], i) => {
      const y = 63 + i * 51;
      text(label, 14, y, 18, ink);
      text(value, 346, y, 23, white, 'right', 195);
      bar(14, y + 20, 332, fill === undefined ? 1 : 6, dim);
      if (fill !== undefined) bar(14, y + 20, 332 * fill, 6, ink);
    });
  }
  const drawChart = deckChart(c, ink);
  let catalogue: StarSystemDefinition | undefined;
  let contacts: ReturnType<typeof navigationContacts> = [];
  function paint(session: FlightSession) {
    if (catalogue !== session.renderWorld.definition) {
      catalogue = session.renderWorld.definition;
      contacts = navigationContacts(catalogue);
    }
    const {
      telemetry: t,
      contextAction,
      collisionWarning,
      planetBraking,
    } = useFlightStore.getState();
    const combat = useCombatStore.getState().readout;
    const exploration = useExplorationStore.getState();
    const { navigation, departure, jump } = exploration;
    const planet = usePlanetaryStore.getState().readout;
    const station = useStationStore.getState().readout;
    const transit = jump.phase !== 'IDLE' && jump.phase !== 'COOLDOWN';
    const pad = station?.portId && station.phase !== 'none' ? station : null;
    const surface = planet?.bodyId && planet.altitude < 3000 ? planet : null;
    const chart =
      transit ||
      (!pad &&
        !collisionWarning &&
        !departure &&
        !session.shipLock &&
        !combat.hostiles &&
        !combat.target &&
        combat.radar.contacts.length === 0 &&
        catalogue.bodies.length > 0);
    const speed = pad?.speed ?? (planet?.phase === 'landed' ? planet.groundSpeed : t.speed);
    const max = session.controller.travelMaxSpeed;
    const fit = session.combat.simulation.player.config.fit;
    const fraction = throttleFraction(
      t.selectedThrottle,
      max,
      session.combat.simulation.player.config.flight.reverseMaxSpeed,
    );
    const mode =
      contextAction?.kind === 'resume-autopilot'
        ? 'HOLD'
        : session.autopilotActive
          ? 'AUTO'
          : 'MANUAL';
    const target = transit
      ? session.exploration.systems.find((s) => s.id === jump.destinationId)?.name
      : pad?.portName || contacts.find((n) => n.id === navigation.targetId)?.name;
    const shield = combat.shieldsEnabled ? combat.shields : null;
    const range =
      pad?.captureDistance ??
      surface?.clearance ??
      (planetBraking?.bodyId === navigation.targetId
        ? planetBraking.surfaceDistance
        : navigation.targetId
          ? navigation.surfaceDistance
          : null);
    const local = plates && planet && horizon.update(session, planet, station);
    const heading = formatBearing(local ? planet.heading : t.heading);
    const pitch = local ? horizon.pitch : t.pitch;
    const route = session.autopilotRoute;
    const eta = route?.phase === 'flying' ? formatRouteTime(route.seconds) : null;
    const forecast =
      planetBraking?.bodyId === navigation.targetId && !departure && !session.shipLock
        ? planetBraking
        : null;
    const systems = combat.systems;
    const weapon =
      combat.weapon === 1 && systems
        ? systems.primary
        : WEAPON_CHOICES.find((w) => w.slot === combat.weapon)?.label;
    const armament =
      transit || !combat.weaponsEnabled
        ? 'Standby'
        : systems?.ammunitionEmpty
          ? 'Empty'
          : systems?.heatLimited
            ? 'Cooling'
            : combat.weaponCooldown > 0
              ? `${combat.weaponCooldown.toFixed(1)} s`
              : 'Ready';
    // Use the physical overhead annunciator for changes of state. The navigation
    // panel below retains the selected route, even when a warning takes priority.
    function annunciator() {
      if (transit) return 'L / Lane display';
      if (session.automaticGear) return 'Gear down';
      if (route) return route.stage;
      if (pad) return pad.stationName;
      if (combat.hostiles || combat.target || combat.weapon !== 1 || systems?.heat)
        return `${combat.weapon} / ${weapon ?? 'Weapon'}`;
      if (surface?.travelMode === 'surface') return 'Surface coast';
      if (surface) return `GND ${surface.groundSpeed.toFixed(1)} M/S`;
      if (forecast?.path === 'approach' && !cockpitBrakePlot(forecast) && deck !== 'meridian-swift')
        return `Stop ${formatDistance(forecast.stopDistance)}`;
      return session.currentModel?.name ?? 'Flight';
    }
    function flightCaption() {
      if (transit) return 'Hyperdrive';
      if (eta && mode === 'AUTO') return `ETA ${eta}`;
      if (pad) return 'Docking';
      if (
        planet &&
        ((surface && deck !== 'foundry-gantry') ||
          (forecast && forecast.bodyId === planet.bodyId && cockpitBrakePlot(forecast)))
      )
        return `V/S ${formatVerticalSpeed(planet.verticalSpeed)} M/S`;
      if (forecast?.path === 'approach' && forecast.brakeIn !== null && !cockpitBrakePlot(forecast))
        return `Brake in ${formatBrakeTime(forecast.brakeIn)}`;
      return surface ? 'Approach' : 'Flight';
    }
    function radar(x: number, y: number, r: number) {
      c.save();
      c.translate(x, y);
      if (chart) {
        drawChart(r, exploration, contacts, t.heading, session.exploration.systems, transit);
        c.restore();
        return;
      }
      for (let j = 1; j <= 3; j++) ring(0, 0, (j * r) / 3, j === 3 ? ink : dim);
      bar(-r, 0, 2 * r, 1.5, dim);
      bar(0, -r, 1.5, 2 * r, dim);
      c.beginPath();
      c.moveTo(0, 0);
      c.arc(0, 0, r, -2.16, -0.98);
      c.fillStyle = `${ink}26`;
      c.fill();
      text('▲', 0, 0, 19, white, 'center');
      for (const contact of combat.radar.contacts) {
        const u = contact.right * r * 0.91,
          v = contact.aft * r * 0.79,
          h = -contact.elevation * r * 0.38;
        const color = contact.hostile ? red : ink;
        bar(u, v, 1.8, h, color);
        text(contact.hostile ? '▲' : '●', u, v + h, 15, color, 'center');
        if (contact.id === combat.target?.id) ring(u, v + h, 10, white);
      }
      const bearing = departure?.waypoint ? departure : navigation.targetId ? navigation : null;
      if (bearing)
        text(
          bearing.behind ? '∨' : '◇',
          bearing.bearingX * r * 0.7,
          bearing.bearingY * r * 0.7,
          25,
          gold,
          'center',
        );
      c.restore();
    }
    function dial(name: string) {
      c.translate(100, 100);
      ring(0, 0, 97, ink, 2);
      if (name === 'radar') {
        radar(0, -6, 74);
        text(
          transit ? 'Lane' : chart ? 'Map' : formatDistance(combat.radar.range),
          0,
          78,
          13,
          ink,
          'center',
        );
        return;
      }
      if (name === 'armor') {
        // Independent concentric arcs keep the hull readable when shields drop.
        const arc = (r: number, value: number | null, color: string) => {
          c.beginPath();
          c.arc(0, 0, r, 0.75 * Math.PI, 2.25 * Math.PI);
          c.lineWidth = 9;
          c.strokeStyle = dim;
          c.stroke();
          if (!value) return;
          c.beginPath();
          c.arc(0, 0, r, 0.75 * Math.PI, (0.75 + 1.5 * value) * Math.PI);
          c.strokeStyle = value < 0.18 ? red : color;
          c.stroke();
        };
        arc(85, shield, ink);
        arc(69, combat.hull, gold);
        text('Shield', 0, -40, 14, ink, 'center');
        text(shield === null ? 'OFF' : percent(shield), 0, -15, 25, white, 'center');
        text('Hull', 0, 13, 14, gold, 'center');
        text(percent(combat.hull), 0, 40, 25, white, 'center');
        return;
      }
      if (name === 'attitude') {
        const { x, y, z, w } = session.orientation;
        c.save();
        ring(0, 0, 79, dim);
        c.clip();
        c.rotate(local ? horizon.roll : Math.atan2(2 * (w * z + x * y), 1 - 2 * (x * x + z * z)));
        c.translate(0, pitch * (plates ? 1.35 : 0.9));
        if (plates) drawHorizon(c);
        else {
          bar(-120, -180, 240, 180, '#17506b');
          bar(-120, 0, 240, 180, '#623d26');
          for (let i = -5; i <= 5; i++) bar(-14, i * 14, 28, 2, white);
        }
        bar(-110, 0, 220, 2, white);
        c.restore();
        bar(-60, -2, 44, 4, gold);
        bar(16, -2, 44, 4, gold);
        ring(0, 0, 5, gold, 3);
      } else {
        const { limit, fraction: needle } =
          deck === 'foundry-mule'
            ? { limit: max, fraction: speedArc(speed, max) }
            : velocityScale(speed, max);
        text(Math.round(speed).toString(), 0, 0, 35, white, 'center', 136);
        text(pad ? 'm/s rel' : 'm/s', 0, 33, 16, ink, 'center');
        if (deck === 'foundry-mule') {
          for (const mark of [0, 100, 1000, 10000, max]) {
            if (mark > max) continue;
            const angle = (speedArc(mark, max) - 0.5) * Math.PI * 1.5;
            const label = mark < 1000 ? String(mark) : `${Math.round(mark / 1000)}k`;
            text(label, Math.sin(angle) * 64, -Math.cos(angle) * 64, 13, ink, 'center');
            c.save();
            c.rotate(angle);
            bar(-1, -93, 2, 17, white);
            c.restore();
          }
        } else text(`0 – ${Math.round(limit)}`, 0, 70, 15, white, 'center');
        c.save();
        c.rotate((needle - 0.5) * Math.PI * 1.5);
        bar(-2, -95, 5, plates ? 20 : 28, red);
        c.restore();
      }
      for (let j = 0; j < 72; j++) {
        if (name === 'attitude' || j <= 27 || j >= 45)
          bar(-1, -93, 2, j % 3 ? 5 : 12, j % 3 ? ink : white);
        c.rotate(Math.PI / 36);
      }
    }
    function panel(name: string) {
      if (dials.has(name)) return dial(name);
      if (plates && (name === 'port' || name === 'starboard')) {
        const port = name === 'port';
        const engaged = port ? session.autopilotActive : session.automaticGear;
        bar(0, 0, 360, 58, '#172026');
        bar(port ? 3 : 350, 9, 7, 40, port ? ink : gold);
        text(plates[port ? 0 : 1], port ? 20 : 106, 30, 31, '#ebece6', 'left', 232);
        text(
          port ? 'AP' : 'GEAR',
          port ? 344 : 7,
          30,
          27,
          engaged ? '#87ffab' : '#899599',
          port ? 'right' : 'left',
          90,
        );
        return;
      }
      if (name === 'freight' && fit) return workstation(cargoPanel(fit));
      if (name === 'lift' && fit)
        return workstation(transit ? cargoPanel(fit) : liftPanel(pad, surface, fit));
      if (name === 'science') {
        if (transit)
          return workstation({
            title: 'Transit',
            subtitle: target ?? 'Lane',
            rows: [
              ['Distance', `${jump.distance.toFixed(1)} ly`],
              ['Travelled', `${jump.distanceTraveled.toFixed(1)} ly`],
              ['Status', jump.phase],
            ],
          });
        return workstation(sciencePanel(planet, combat));
      }
      if (name === 'ident') {
        const alert = collisionWarning ? 'COLLISION' : combat.damage > 0 ? 'DAMAGE' : null;
        text(
          alert ?? annunciator(),
          180,
          29,
          36,
          alert ? red : session.automaticGear ? '#85ff98' : ink,
          'center',
          320,
        );
        return;
      }
      if (name === 'fuel' || name === 'hull') {
        text(
          name === 'fuel'
            ? `Fuel   ${percent(t.fuel)}`
            : `Hull ${percent(combat.hull)}   SH ${shield === null ? 'OFF' : percent(shield)}`,
          180,
          29,
          28,
          ink,
          'center',
        );
        return;
      }
      const scope = name === 'systems' && deck.startsWith('meridian-');
      const caption =
        name === 'nav'
          ? flightCaption()
          : name === 'defense'
            ? 'Defense'
            : name === 'tactical'
              ? 'Tactical'
              : name === 'survey'
                ? 'Survey'
                : 'Systems';
      text(caption, 14, 21, plates ? 21 : 19, ink, 'left', plates ? 193 : 212);
      text(
        name === 'nav'
          ? range !== null && !transit
            ? `${Math.round(pitch)}° / ${heading}`
            : heading
          : transit
            ? 'Lane'
            : (name === 'systems' && !scope) || name === 'defense'
              ? (systems?.power ?? mode)
              : chart
                ? (catalogue?.name ?? 'Map')
                : formatDistance(combat.radar.range),
        346,
        21,
        plates ? 21 : 18,
        white,
        'right',
        plates ? 134 : 330,
      );
      bar(14, 37, 332, 2, dim);
      if (name === 'nav') {
        const closing = deck === 'foundry-mule' && pad && !transit;
        const stopping = (deck === 'meridian-swift' || deck === 'foundry-mule') && !pad && !transit;
        text(
          transit
            ? jump.waiting || jump.suspended
              ? 'Hold'
              : (formatRouteTime(jump.remainingSeconds) ?? '—')
            : closing
              ? pad.closingSpeed.toFixed(1)
              : stopping
                ? formatDistance(planetBraking?.stopDistance ?? t.brakingDistance)
                : Math.round(speed).toString(),
          14,
          85,
          stopping ? 34 : 58,
          white,
          'left',
          166,
        );
        text(
          transit
            ? 'ETA'
            : closing
              ? 'Closing m/s'
              : stopping
                ? 'Stop distance'
                : pad
                  ? 'M/S REL'
                  : 'M/S',
          15,
          125,
          17,
          ink,
        );
        text(
          transit ? 'Drive' : pad ? 'Berth' : surface ? 'AGL' : range === null ? 'Pitch' : 'Range',
          204,
          65,
          17,
          ink,
        );
        text(
          transit ? jump.phase : range === null ? `${Math.round(pitch)}°` : formatDistance(range),
          204,
          99,
          plates ? 34 : 26,
          white,
          'left',
          143,
        );
        if (
          !transit &&
          systems &&
          (combat.hostiles || combat.target || combat.weapon !== 1 || systems.heat)
        ) {
          const load =
            combat.weapon === 2 ? systems.missiles : combat.weapon === 4 ? systems.flak : null;
          const state =
            armament === 'Ready'
              ? load === null
                ? `Heat ${Math.ceil(systems.heat)}%`
                : `${load} left`
              : armament;
          text(
            `W${combat.weapon} ${state}`,
            346,
            126,
            16,
            systems.heatLimited || systems.ammunitionEmpty ? red : gold,
            'right',
            143,
          );
        }
        text(target || surface?.bodyName || 'Free flight', 14, 151, 19, gold, 'left', 207);
        text(transit ? 'Transit' : mode, 346, 151, 18, ink, 'right');
        const fill = transit
          ? hyperspaceLaneProgress(jump.distanceTraveled, jump.distance)
          : fraction;
        for (let j = 0; j < 32; j++) bar(15 + j * 6, 174, 4, 13, j < fill * 32 ? ink : dim);
        text(
          (transit ? '' : t.selectedThrottle < 0 ? 'REV ' : 'THR ') +
            (fill > 0 && fill < 0.001
              ? '<0.1%'
              : fill > 0 && fill < 0.1
                ? `${(fill * 100).toFixed(1)}%`
                : percent(fill)),
          346,
          181,
          18,
          ink,
          'right',
        );
      } else if (name === 'survey') {
        radar(89, 121, 70);
        text(
          transit ? (target ?? 'Transit') : planet?.bodyName || 'Deep space',
          180,
          67,
          22,
          gold,
          'left',
          166,
        );
        text(
          surface?.weather?.kind ??
            (transit
              ? jump.phase
              : deck === 'aster-wayfarer'
                ? `${combat.radar.contacts.length} contacts`
                : `Heading ${heading}`),
          180,
          104,
          17,
          ink,
          'left',
          164,
        );
        text(
          surface && deck === 'aster-finch'
            ? `Ground ${Math.round(surface.groundSpeed)} m/s`
            : surface?.weather
              ? `Vis ${formatDistance(surface.weather.visibility)}`
              : deck === 'aster-wayfarer'
                ? formatDistance(combat.radar.range)
                : `Pitch ${Math.round(pitch)}°`,
          180,
          138,
          17,
        );
        text(
          deck === 'aster-wayfarer'
            ? planet?.bodyId && planet.solarElevation !== null
              ? `Sun ${Math.round(planet.solarElevation)}°`
              : 'Deep space'
            : surface
              ? `V/S ${surface.verticalSpeed.toFixed(1)}`
              : `Contacts ${combat.radar.contacts.length}`,
          180,
          172,
          17,
        );
      } else if (name === 'tactical') {
        radar(267, 121, 70);
        text(weapon ?? 'Weapon', 14, 65, 19, white, 'left', 176);
        text(armament, 14, 99, 25, ink);
        if (systems) {
          text(`MSL  ${systems.missiles}`, 14, 132, 18, gold);
          gauge('Heat', systems.heat / 100, 160, 156);
        }
      } else {
        if (name === 'defense') {
          gauge('Shield', shield, 61, 190);
          gauge('Hull', combat.hull, 112, 190);
          gauge('Fuel', t.fuel, 163, 190);
          text('Hostiles', 280, 62, 16, ink, 'center');
          text(String(combat.hostiles), 280, 91, 29, combat.hostiles ? red : white, 'center');
          text('Flak', 280, 134, 16, ink, 'center');
          text(String(systems?.flak ?? '—'), 280, 163, 29, white, 'center');
          return;
        }
        gauge('Shield', shield, 61, scope ? 152 : 319);
        gauge('Hull', combat.hull, 112, scope ? 152 : 319);
        gauge('Fuel', t.fuel, 163, scope ? 152 : 319);
        if (scope) radar(260, 121, 71);
      }
    }
    for (const { name, x, y, w, h } of panels) {
      c.save();
      c.translate(x, y);
      c.scale(w / (w === h ? 200 : 360), h / (w === h ? 200 : h <= 82 ? 58 : 204));
      c.fillStyle = bg;
      c.fillRect(-1, -1, 362, 206);
      panel(name);
      c.restore();
    }
    texture.needsUpdate = true;
  }
  return {
    geometry,
    texture,
    paint,
    dispose() {
      geometry.dispose();
      texture.dispose();
    },
  };
}
