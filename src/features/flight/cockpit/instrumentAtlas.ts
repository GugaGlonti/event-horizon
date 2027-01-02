import {
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  LinearFilter,
  type Object3D,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { board, roster } from '@/engine/fleet/career';
import { navigationContacts } from '@/engine/navigation/contacts';
import { freeBerthApproach } from '@/engine/stations/telemetry';
import type { StarSystemDefinition } from '@/engine/world/worldTypes';
import { weaponReadout } from '@/features/combat/weaponReadout';
import { formatBearing, formatDistance } from '@/features/exploration/components/LocalSystemMap';
import { hyperspaceLaneProgress } from '@/features/exploration/hyperspaceLane';
import type { FlightSession } from '@/features/flight/FlightSession';
import {
  cockpitBrakePlot,
  driveIndication,
  formatBrakeTime,
  formatRouteTime,
  SHIFT_RATE_LABEL,
  throttleFraction,
  throttleLabel,
} from '@/features/flight/flightInstruments';
import { formatVerticalSpeed, instrumentHeight, signedRate } from '@/features/planets/descentTape';
import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';
import { usePlanetaryStore } from '@/stores/planetaryStore';
import { useStationStore } from '@/stores/stationStore';
import { warningSeverity } from '../collisionCue';
import { combatContact, displayPriorities } from '../displayPriorities';
import { distance, flightProfile, paintTrace } from '../flightProfile';
import { verticalGuidance } from '../flightScales';
import { instrumentEmphasis, instrumentMode, landingScale } from '../instrumentModes';
import { computerScreen, screenSheet, targetScreen, weaponLine } from './computer';
import { type Deck, decks } from './deck';
import { deckChart } from './deckChart';
import { fittings, LocalHorizon, speedArc } from './flightReference';
import { counter, faceplate, scopeFace } from './retroPanel';
import { dockingSwitch, drawTerminal, type TerminalPage, terminalKey } from './terminal';
import { cargoPanel, liftPanel, sciencePanel, type WorkPanel } from './workPanels';

const width = 1296;
const white = '#effff2',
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
  c.font = 'bold 11px "Share Tech Mono", monospace';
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

/** One draw for all instrument faces. The Blender apertures are transforms in the Interior frame. */
export function instrumentFaces(interior: Object3D) {
  const positions: number[] = [],
    uv: number[] = [],
    lens: number[] = [],
    indices: number[] = [];
  const panels: { name: string; x: number; y: number; w: number; h: number }[] = [];
  let navFirst = -1;
  const point = new Vector3();
  // The two matte switch legends share the existing atlas and draw call.
  const height = 408;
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
    if (name === 'nav') navFirst = first;
    function vertex(a: number, b: number) {
      point
        .set(a - 0.5, 0.5 - b, 0)
        .multiply(mount.scale)
        .applyQuaternion(mount.quaternion)
        .add(mount.position)
        // The Nomad's entire station is translated to port.
        .applyMatrix4(interior.matrix);
      positions.push(point.x, point.y, point.z);
      // Face coordinates are independent of the canvas packing. Positive Z
      // identifies a round gauge, negative Z encodes the flat panel aspect.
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
  return { panels, geometry, height, navFirst };
}

// Project the four authored screen corners through FlightDeck's fixed gate in CSS pixels.
// Use the shorter edges of a canted screen and leave room for seat motion.
export function navFits(
  geometry: BufferGeometry,
  first: number,
  eye: readonly [number, number, number],
  width: number,
  height: number,
) {
  if (first < 0) return false;
  const vertices = geometry.getAttribute('position');
  const horizontal = Math.min(height, (width * 9) / 16);
  const corners = [];
  for (let i = first; i < first + 4; i++) {
    const depth = eye[2] - vertices.getZ(i);
    if (!(depth > 0)) return false;
    const x = width / 2 + (horizontal * (vertices.getX(i) - eye[0])) / depth;
    const y = height / 2 - (height * (vertices.getY(i) - eye[1])) / depth;
    if (x < 12 || x > width - 12 || y < 12 || y > height - 12) return false;
    corners.push({ x, y });
  }
  const [tl, bl, br, tr] = corners;
  if (!tl || !bl || !br || !tr) return false;
  return Math.min(tr.x - tl.x, br.x - bl.x) >= 210 && Math.min(bl.y - tl.y, br.y - tr.y) >= 114;
}

export function createInstrumentAtlas(interior: Object3D, deck: Deck) {
  const { panels, geometry, height, navFirst } = instrumentFaces(interior);
  const plates = fittings[deck];
  const horizon = new LocalHorizon();
  const faces = panels.map(({ name }) => faceplate(deck, name));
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
  const { ink } = decks[deck];
  const dim = `${ink}49`;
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
    c.font = `bold ${size}px "Share Tech Mono", monospace`;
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
      text(label, 14, y, 18, ink, 'left', 120);
      text(value, 346, y, 23, white, 'right', 195);
      if (fill !== undefined) {
        for (let j = 0; j < 33; j++) bar(14 + j * 10, y + 19, 8, 7, j < fill * 33 ? ink : dim);
      } else bar(14, y + 20, 332, 1, dim);
    });
  }
  const drawChart = deckChart(c, ink);
  let previousSystem: StarSystemDefinition | undefined;
  let contacts: ReturnType<typeof navigationContacts> = [];
  let printed: TerminalPage | null = null;
  let hover: string | null = null;
  let nextSheet: { page: string; label: string; run: () => void } | null = null;
  let dock: string | null = null;
  let hold = false;
  const surveyDeck = deck === 'aster-wayfarer';
  const comX = surveyDeck ? 245 : 149;
  const portX = surveyDeck ? 109 : 20;
  const starboardX = surveyDeck ? 94 : 125;
  function dockLabel(session: FlightSession) {
    return dockingSwitch(
      useFlightStore.getState().contextAction,
      useStationStore.getState().readout?.stationId ?? null,
      !!session.autopilotStation,
    );
  }
  function hit(session: FlightSession, uv: { x: number; y: number }) {
    const x = uv.x * width,
      y = (1 - uv.y) * height;
    const slot = panels.find((p) => x >= p.x && y >= p.y && x < p.x + p.w && y < p.y + p.h);
    if (!slot) return;
    const flight = useFlightStore.getState();
    if (
      flight.phase !== 'flying' ||
      flight.pauseMenuOpen ||
      session.visit?.access.away ||
      session.exploration.jump.busy ||
      useExplorationStore.getState().overlay
    )
      return;
    const px = ((x - slot.x) * 360) / slot.w;
    if (slot.name === 'port') {
      if (px >= comX && px < comX + 96 && session.canUseRadio)
        return { label: 'Radio', run: session.toggleRadio };
      if (px >= portX && px < portX + 123 && hold && session.canHold && dock === dockLabel(session))
        return { label: 'Hold', run: () => session.setAutopilotHold(true) };
    }
    if (
      slot.name === 'starboard' &&
      px >= starboardX &&
      px < starboardX + (surveyDeck ? 129 : 218) &&
      dock &&
      dock === dockLabel(session)
    )
      return { label: dock, run: session.contextAction };
    const current = session.deckTerminal;
    if (slot.name === 'nav' && !current && nextSheet && nextSheet.page === flight.instrumentPage)
      return nextSheet;
    if (slot.name !== 'nav' || !printed || current?.id !== printed.id) return;
    const py = ((y - slot.y) * 204) / slot.h;
    const key = terminalKey(current, px, py);
    if (key && key.label === terminalKey(printed, px, py)?.label) return key;
  }
  function paint(session: FlightSession, readable: boolean) {
    const catalogue = session.renderWorld.definition;
    if (previousSystem !== catalogue) {
      previousSystem = catalogue;
      contacts = navigationContacts(catalogue);
    }
    const flight = useFlightStore.getState();
    const { telemetry: t, contextAction, collisionWarning, planetBraking } = flight;
    const combat = useCombatStore.getState().readout;
    const exploration = useExplorationStore.getState();
    const { navigation, departure, jump } = exploration;
    const { readout: planet, display } = usePlanetaryStore.getState();
    const station = useStationStore.getState().readout;
    const cues = displayPriorities(display, station, combatContact(combat), !!collisionWarning);
    const transit = jump.phase !== 'IDLE' && jump.phase !== 'COOLDOWN';
    printed = transit ? null : session.deckTerminal;
    nextSheet = null;
    dock = transit ? null : dockLabel(session);
    hold = !!dock && contextAction?.kind === 'release-autopilot' && session.canHold;
    const pad = station?.portId && station.phase !== 'none' ? station : null;
    const surface = planet?.bodyId && planet.altitude < 3000 ? planet : null;
    const chart =
      transit ||
      (!pad &&
        cues.priority === 'cruise' &&
        !departure &&
        !session.shipLock &&
        combat.radar.contacts.length === 0 &&
        catalogue.bodies.length > 0);
    const speed =
      station?.approach?.speed ??
      pad?.speed ??
      (planet?.phase === 'landed' ? planet.groundSpeed : t.speed);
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
          : station?.approach && !station.approach.manual
            ? 'AUTO LAND'
            : 'MANUAL';
    const contact = contacts.find((n) => n.id === navigation.targetId);
    const target = transit
      ? session.exploration.systems.find((s) => s.id === jump.destinationId)?.name
      : pad?.portName || contact?.name;
    const shield = combat.shieldsEnabled ? combat.shields : null;
    const local = planet && horizon.update(session, display.bodyId);
    const primary = local && planet.phase !== 'landed' && !transit ? planet : null;
    const range =
      pad?.captureDistance ??
      primary?.altitude ??
      surface?.altitude ??
      (planetBraking?.bodyId === navigation.targetId
        ? planetBraking.surfaceDistance
        : navigation.targetId
          ? navigation.surfaceDistance
          : null);
    const speedDial =
      deck === 'foundry-mule' || deck === 'foundry-tern' || deck === 'meridian-swift';
    const heading = formatBearing(local ? planet.heading : t.heading);
    const pitch = local ? horizon.pitch : t.pitch;
    const route = session.autopilotRoute;
    const eta = route?.phase === 'flying' ? formatRouteTime(route.seconds) : null;
    const forecast =
      planetBraking?.bodyId === navigation.targetId && !departure && !session.shipLock
        ? planetBraking
        : null;
    const systems = combat.systems;
    const { name: weapon, status: armament } = weaponReadout(combat, transit);
    const track = !departure && !pad && !session.shipLock ? navigation.groundTrack : null;
    const vertical = primary && verticalGuidance(primary, station);
    const projected = primary && track && cues.destination?.id === navigation.targetId;
    const suggestion =
      local && planet
        ? planet.density > 0
          ? `Air ${Math.round(session.controller.planetaryConfig.handlingSpeed)} m/s`
          : `Orbit ${Math.round(session.controller.orbitalSpeed)} m/s`
        : null;
    const weaponStatus = weaponLine(combat, armament);
    const screen = transit
      ? null
      : flight.instrumentPage
        ? computerScreen(
            flight.instrumentPage,
            session,
            flight,
            combat,
            exploration,
            planet,
            station,
            contact,
          )
        : cues.targetScreen && combat.target && !pad
          ? targetScreen(combat.target, weaponStatus, combat.hostiles)
          : null;
    const profile =
      readable &&
      !screen &&
      !printed &&
      !transit &&
      !departure &&
      planet?.phase !== 'landed' &&
      station?.phase !== 'landed' &&
      !session.inspection
        ? flightProfile(
            flight.terrainProfile,
            planetBraking,
            warningSeverity(collisionWarning, planetBraking),
            { recessed: true, expanded: false, orbital: station?.approach?.surface === false },
          )
        : null;
    const trend = driveIndication(
      flight.speedTrend,
      flight.phase === 'flying',
      session.automaticThrottle,
      session.fastThrottle,
    );
    const thrust = throttleLabel(t.selectedThrottle, fraction);
    const career = session.fleet.getSnapshot().profile?.career;
    const job = career?.contract;
    // Use the physical overhead annunciator for changes of state. The navigation
    // panel below retains the selected route, even when a warning takes priority.
    function annunciator() {
      if (transit) return 'L / Lane display';
      if (station?.approach) return `${station.approach.leg} / ${station.alignment.toFixed(1)}°`;
      if (pad && pad.phase !== 'landed') {
        if (pad.phase === 'taking-off') return 'Clearing berth';
        const stage = pad.phase === 'final' ? 'Landing' : pad.phase;
        return `${stage} / ${pad.alignment.toFixed(1)}°`;
      }
      const gearOnScale = primary && landingScale(display, primary);
      if (cues.priority === 'landing' && gearOnScale) return 'Landing';
      if (cues.priority === 'landing')
        return session.automaticGear ? 'Landing / Gear down' : 'Landing / Gear up';
      if (cues.priority === 'combat' && combat.hostiles)
        return `Hostile ×${combat.hostiles} / W${combat.weapon}`;
      const message = session.comms.notice();
      if (message?.kind === 'confirmation') return message.text;
      if (session.radioView || printed?.caption) return `${Math.round(speed)} M/S  ${thrust}`;
      if (
        station &&
        station.phase === 'none' &&
        station.distance < 5000 &&
        (station.stationId === session.autopilotStation?.id ||
          station.stationId === navigation.targetId) &&
        station.stationId
      ) {
        const { count } = freeBerthApproach(station.ports);
        return count ? `${count} free ${count === 1 ? 'berth' : 'berths'}` : 'No free berths';
      }
      if (session.automaticGear && !gearOnScale) return 'Gear down';
      if (route?.stage === 'Cruising' && route.brakeIn != null && route.brakeIn > 0)
        return `AP brake ${formatDistance(route.brakeIn)}`;
      if (route) return route.stage;
      if (pad) return pad.stationName;
      if (combat.target || combat.weapon !== 1 || systems?.heat)
        return `${combat.weapon} / ${weapon}`;
      if (primary && (display.landing || display.approach || instrumentEmphasis(display)))
        return instrumentMode(display);
      if (surface?.travelMode === 'surface') return 'Surface coast';
      if (surface && deck === 'foundry-gantry') return surface.approachStage;
      if (surface && deck === 'aster-finch') {
        return surface.weather ? `Vis ${formatDistance(surface.weather.visibility)}` : 'Recon';
      }
      // The profile footer already carries total speed and the open scale carries ground speed.
      if (primary && profile) return '';
      if (primary && !pad && !speedDial) return `TOTAL ${Math.round(t.speed)} M/S`;
      if (surface) return `GND ${surface.groundSpeed.toFixed(1)} M/S`;
      if (forecast?.path === 'approach' && !cockpitBrakePlot(forecast) && !speedDial)
        return `Stop ${formatDistance(forecast.stopDistance)}`;
      if (job) return `${board[job.job].title} ${job.progress}/${board[job.job].goal}`;
      if (career?.wing) return `${roster[career.wing].name} / ${career.order}`;
      if (!t.assistance) return 'Stab off';
      if (
        suggestion &&
        planet &&
        t.speed >
          (planet.density > 0
            ? session.controller.planetaryConfig.handlingSpeed
            : session.controller.orbitalSpeed) &&
        forecast?.path !== 'flyby' &&
        forecast?.path !== 'receding'
      )
        return `Ref ${suggestion}`;
      return session.currentModel?.name ?? 'Flight';
    }
    function flightCaption() {
      if (transit) return 'Hyperdrive';
      if (vertical) return `${vertical.pad ? 'PAD ' : ''}V/S ${signedRate(vertical.rate)} M/S`;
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
      return surface ? 'Approach' : instrumentMode(display);
    }
    function radar(x: number, y: number, r: number) {
      c.save();
      c.translate(x, y);
      scopeFace(c, r, ink);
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
        if (deck === 'aster-parallax' || deck === 'cinder-rampart') {
          // Fine bearing divisions for exploration, broad sectors for escort duty.
          const ticks = deck === 'aster-parallax' ? 72 : 24;
          c.save();
          for (let i = 0; i < ticks; i++) {
            bar(-1, -93, 2, i % (ticks / 4) === 0 ? 10 : 5, i % (ticks / 4) === 0 ? white : ink);
            c.rotate((Math.PI * 2) / ticks);
          }
          c.restore();
        }
        radar(0, -4, deck === 'foundry-mule' || deck === 'foundry-tern' ? 74 : 72);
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
        for (let i = 0; i <= 20; i++) {
          c.save();
          c.rotate((i / 20 - 0.5) * Math.PI * 1.5);
          bar(-1, -94, 2, i % 5 ? 4 : 7, white);
          c.restore();
        }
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
        c.translate(0, pitch * 1.35);
        drawHorizon(c);
        bar(-110, 0, 220, 2, white);
        c.restore();
        bar(-60, -2, 44, 4, gold);
        bar(16, -2, 44, 4, gold);
        ring(0, 0, 5, gold, 3);
      } else {
        const lane = transit;
        const limit = lane ? 100 : max;
        const needle = lane
          ? hyperspaceLaneProgress(jump.distanceTraveled, jump.distance)
          : speedArc(speed, max);
        const swift = deck === 'meridian-swift';
        if (swift) {
          // A rising tachometer band around the Swift's large center instrument.
          c.beginPath();
          c.arc(0, 0, 77, -1.25 * Math.PI, (-1.25 + 1.5 * needle) * Math.PI);
          c.lineWidth = 5;
          c.strokeStyle = ink;
          c.stroke();
        }
        for (const mark of lane ? [0, 25, 50, 75, 100] : [0, 100, 1000, 10000, max]) {
          if (mark > limit) continue;
          const angle = ((lane ? mark / 100 : speedArc(mark, max)) - 0.5) * Math.PI * 1.5;
          const label = lane
            ? `${mark}%`
            : mark < 1000
              ? String(mark)
              : `${Math.round(mark / 1000)}k`;
          // The low and high stops flank the mechanical counter.
          const end = mark === 0 || mark === limit;
          text(
            label,
            end ? Math.sign(angle) * 59 : Math.sin(angle) * 64,
            end ? 42 : -Math.cos(angle) * 64,
            13,
            ink,
            'center',
            end ? 21 : 46,
          );
          c.save();
          c.rotate(angle);
          bar(-1, -93, 2, 17, white);
          c.restore();
        }

        c.save();
        c.rotate((needle - 0.5) * Math.PI * 1.5);
        bar(-3, -93, 6, 104, swift ? white : '#fc5c25');
        bar(-1, -93, 2, 70, '#ffe5ab');
        ring(0, 0, 8, '#080b0c', 9);
        ring(0, 0, 9, '#b3b0a7', 2);

        c.restore();
        bar(-43, 24, 86, 32, '#050909');
        counter(
          c,
          lane ? jump.distanceTraveled.toFixed(1) : Math.round(speed).toString(),
          40,
          40,
          78,
          24,
          ink,
          6,
        );
        text(lane ? 'LY flown' : pad ? 'm/s rel' : 'm/s', 0, 70, 15, white, 'center');
      }
      for (let j = 0; j < 72; j++) {
        if (name === 'attitude' || j <= 27 || j >= 45)
          bar(-1, -93, 2, j % 3 ? 5 : 12, j % 3 ? ink : white);
        c.rotate(Math.PI / 36);
      }
    }
    function panel(name: string) {
      if (dials.has(name)) return dial(name);
      if (name === 'port' || name === 'starboard') {
        const port = name === 'port';
        const engaged = port ? session.autopilotActive : session.automaticGear;
        const survey = deck === 'aster-wayfarer';
        const lampRight = survey ? !port : port;
        const lamp = engaged ? '#87ffab' : '#899599';
        bar(0, 0, 360, 58, '#172026');
        bar(port ? 3 : 350, 9, 7, 40, port ? ink : gold);
        const com = port && !transit;
        if (com) {
          const x = comX;
          bar(x, 6, 96, 46, hover === 'Radio' ? ink : dim);
          text(
            'Y COM',
            x + 48,
            30,
            28,
            hover === 'Radio' ? '#021312' : session.canUseRadio ? white : '#889494',
            'center',
            90,
          );
        }
        const command = port ? (hold ? 'Hold' : null) : dock;
        const left = port ? portX : starboardX;
        const size = com ? 123 : survey ? 129 : 218;
        if (command) {
          bar(left, 6, size, 46, hover === command ? ink : dim);
          text(
            port ? 'SS HOLD' : `TAB ${command}`,
            left + size / 2,
            30,
            28,
            hover === command ? '#021312' : white,
            'center',
            size - 8,
          );
        } else text(plates[port ? 0 : 1], left, 30, 31, '#ebece6', 'left', size);
        bar(lampRight ? 320 : 19, 19, 21, 21, engaged ? lamp : '#48535a');
        text(
          port ? 'AP' : 'GEAR',
          lampRight ? 311 : 48,
          30,
          27,
          lamp,
          lampRight ? 'right' : 'left',
          70,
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
        const severity = warningSeverity(collisionWarning, planetBraking);
        const alert =
          severity === 'critical'
            ? 'NO ESCAPE'
            : severity === 'imminent'
              ? 'WARNING'
              : combat.damage > 0
                ? 'DAMAGE'
                : severity
                  ? 'CAUTION'
                  : null;
        text(
          alert ?? annunciator(),
          180,
          29,
          36,
          alert === 'CAUTION' ? gold : alert ? red : session.automaticGear ? '#85ff98' : ink,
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
      if (printed && name === 'nav') return drawTerminal(c, ink, printed, hover);
      if (screen && name === 'nav') {
        bar(5, 5, 350, 194, '#040e0e');
        bar(6, 6, 348, 28, dim);
        const sheet = screenSheet(screen, flight.instrumentSheet);
        const page = flight.instrumentPage;
        if (page && sheet.count > 1) {
          nextSheet = {
            page,
            label: `${page} · ${sheet.next + 1}/${sheet.count}`,
            run: session.turnInstrumentSheet,
          };
          text(
            `${sheet.index + 1}/${sheet.count} ›`,
            205,
            21,
            19,
            hover === nextSheet.label ? white : ink,
            'right',
            55,
          );
        }
        text(screen.title, 14, 21, 22, ink, 'left', nextSheet ? 135 : 193);
        text(screen.status, 346, 21, 20, gold, 'right', 134);
        sheet.lines.forEach(([label, value, fill], index) => {
          const y = 52 + 32 * index;
          text(label, 14, y, 20, ink, 'left', 121);
          text(value, 346, y, 22, white, 'right', 203);
          bar(14, y + 14, 332, 1, dim);
          if (fill !== undefined) bar(14, y + 12, 332 * fill, 3, gold);
        });
        const band = !flight.instrumentPage && combat.target?.turnBand;
        if (band && band.high > 0) {
          const scale = 332 / (band.high * 1.5);
          bar(14 + band.low * scale, 128, Math.max(2, (band.high - band.low) * scale), 3, ink);
          bar(14 + Math.min(330, speed * scale), 124, 3, 10, speed > band.high ? gold : white);
        }
        text(
          Math.round(speed) + (pad ? ' m/s rel' : ' m/s'),
          14,
          182,
          22,
          band && band.high > 0 && speed > band.high ? gold : ink,
        );
        text(thrust, 346, 182, 21, gold, 'right');
        return;
      }
      if (name === 'nav' && profile?.plot) {
        const { scan, closest, impact, axis, late, braking, stop, extent, unscanned } = profile;
        bar(5, 5, 350, 194, '#040b10');
        bar(6, 6, 348, 24, dim);
        const color = profile.danger ? red : impact !== null ? gold : ink;
        text(profile.reference, 14, 18, 21, color, 'left', 175);
        text(`0 – ${distance(axis.range)}`, 346, 18, 20, white, 'right', 150);
        c.save();
        c.translate(12, 30);
        c.scale(336 / 256, 77 / 72);
        paintTrace(c, profile, color, white, gold, red);
        c.restore();
        const limited = unscanned || scan?.coverage === 'limited';
        if (limited) text(`Unknown >${distance(extent)}`, 14, 119, 19, gold, 'left', 165);
        else if (closest)
          text(`Min ${instrumentHeight(closest.clearance)} m`, 14, 119, 20, color, 'left', 165);
        else if (!braking && profile.brakeIn != null && profile.brakeIn > 0)
          text(`Brake in ${formatBrakeTime(profile.brakeIn)}`, 14, 119, 20, gold, 'left', 165);
        if (impact !== null)
          text(
            `${scan?.impact?.water ? 'Water' : 'Impact'} ${distance(impact)}`,
            346,
            119,
            20,
            color,
            'right',
            160,
          );
        else if (limited && closest)
          text(`Min ${instrumentHeight(closest.clearance)} m`, 346, 119, 20, color, 'right', 160);
        text(
          stop === null
            ? scan?.coverage === 'unknown'
              ? 'Stop unknown'
              : 'No braking'
            : `Stop ≈ ${distance(stop)}`,
          14,
          146,
          20,
          white,
          'left',
          155,
        );
        if (axis.margin !== null)
          text(
            `${late ? 'Short' : '▼ Brake'} ${distance(Math.abs(axis.margin))}`,
            346,
            146,
            20,
            late ? red : gold,
            'right',
            168,
          );
        bar(14, 163, 332, 2, dim);
        text(`${pad ? 'Rel' : 'Total'} ${Math.round(speed)} m/s`, 14, 182, 20, ink, 'left', 200);
        text(thrust, 346, 182, 21, gold, 'right');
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
                ? deck === 'meridian-osprey'
                  ? 'Patrol'
                  : deck === 'aster-finch'
                    ? 'Recon'
                    : 'Survey'
                : 'Systems';
      const fastDescent = name === 'nav' && vertical?.unsafe;
      text(caption, 14, 21, 21, fastDescent ? gold : ink, 'left', 193);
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
        21,
        white,
        'right',
        134,
      );
      if (name === 'nav') {
        // The Gantry has a dedicated clearance meter in the lift console.
        const lifting = !primary && deck === 'foundry-gantry' && surface && !pad && !transit && fit;
        const closing = speedDial && pad && !transit;
        const stopping = !primary && speedDial && !pad && !transit;
        const value = transit
          ? jump.waiting || jump.suspended
            ? 'Hold'
            : (formatRouteTime(jump.remainingSeconds) ?? '—')
          : closing
            ? pad.closingSpeed.toFixed(1)
            : stopping
              ? formatDistance(planetBraking?.stopDistance ?? t.brakingDistance)
              : primary && !pad
                ? formatVerticalSpeed(primary.groundSpeed)
                : Math.round(speed).toString();
        if (/^[-0-9:.]+$/.test(value)) {
          counter(c, value, 180, 79, 161, 49, ink, transit ? 5 : 6);
        } else if (stopping) {
          const [distance, unit] = value.split(' ');
          if (distance && unit && /^[0-9.]+$/.test(distance)) {
            counter(c, distance, 136, 79, 120, 44, ink, 4);
            text(unit, 142, 88, 21, ink, 'left', 40);
          } else text(value, 14, 79, 34, ink, 'left', 166);
        } else text(value, 14, 79, stopping ? 34 : 58, white, 'left', 166);
        text(
          transit
            ? 'ETA'
            : closing
              ? 'Closing m/s'
              : stopping
                ? 'Stop distance'
                : pad
                  ? 'M/S REL'
                  : primary
                    ? 'Ground m/s'
                    : 'M/S',
          15,
          125,
          17,
          white,
        );
        text(
          transit
            ? 'Drive'
            : pad
              ? 'Berth'
              : lifting
                ? 'Stop'
                : primary || surface
                  ? 'AGL'
                  : range === null
                    ? 'Pitch'
                    : 'Range',
          204,
          65,
          17,
          ink,
        );
        text(
          transit
            ? jump.phase
            : primary && !pad
              ? `${instrumentHeight(Math.max(0, primary.altitude))} m`
              : lifting
                ? formatDistance(planetBraking?.stopDistance ?? t.brakingDistance)
                : range === null
                  ? `${Math.round(pitch)}°`
                  : formatDistance(range),
          204,
          99,
          34,
          white,
          'left',
          143,
        );
        if (!transit) {
          const armed =
            systems &&
            (cues.priority === 'combat' ||
              systems.heatLimited ||
              systems.ammunitionEmpty ||
              (cues.priority === 'cruise' && (combat.weapon !== 1 || systems.heat)));
          const indication = armed
            ? weaponStatus
            : projected
              ? `REF ${instrumentHeight(primary.referenceAltitude)} m`
              : track
                ? `${formatDistance(track.range)} / ${formatBearing(track.bearing)}`
                : primary && !pad && !departure && navigation.targetId
                  ? formatDistance(navigation.surfaceDistance)
                  : '';
          text(
            indication,
            346,
            125,
            17,
            armed && (systems.heatLimited || systems.ammunitionEmpty) ? red : gold,
            'right',
            206,
          );
        }
        text(
          projected ? primary.bodyName : target || surface?.bodyName || 'Free flight',
          14,
          151,
          19,
          gold,
          'left',
          207,
        );
        text(
          transit ? 'Transit' : primary && eta && mode === 'AUTO' ? `ETA ${eta}` : mode,
          346,
          151,
          18,
          ink,
          'right',
          120,
        );
        const fill = transit
          ? hyperspaceLaneProgress(jump.distanceTraveled, jump.distance)
          : fraction;
        const changing = !transit && trend.changing;
        const segments = changing ? 12 : 32;
        for (let j = 0; j < segments; j++)
          bar(15 + j * 6, 174, 4, 13, j < fill * segments ? ink : dim);
        if (changing) {
          const color = trend.faster || !trend.accelerating ? gold : ink;
          text(
            `${trend.accelerating ? '»' : '«'} ${trend.label}${trend.faster ? ` ${SHIFT_RATE_LABEL}` : ''}`,
            94,
            182,
            19,
            color,
            'left',
            142,
          );
        }
        text(transit ? percent(fill) : thrust, 346, 181, 19, ink, 'right', 105);
      } else if (name === 'survey') {
        radar(89, 121, 70);
        if (transit) {
          text(target ?? 'Transit', 180, 67, 22, gold, 'left', 166);
          text(`Lane ${jump.distance.toFixed(1)} ly`, 180, 104, 17);
          text(`Flown ${jump.distanceTraveled.toFixed(1)} ly`, 180, 138, 17);
          text(
            `Left ${Math.max(0, jump.distance - jump.distanceTraveled).toFixed(1)} ly`,
            180,
            172,
            17,
          );
          return;
        }
        const recon = deck === 'aster-finch';
        const patrol = deck === 'meridian-osprey';
        const weather = surface?.weather;
        const nearby = recon && surface?.zoneName ? surface : null;
        text(nearby?.zoneName || planet?.bodyName || 'Deep space', 180, 67, 22, gold, 'left', 166);
        text(
          weather?.kind ?? `${combat.radar.contacts.length} contacts`,
          180,
          104,
          17,
          ink,
          'left',
          164,
        );
        const visibility = weather ? `Vis ${formatDistance(weather.visibility)}` : null;
        const sensor = chart ? `Radar ${formatDistance(combat.radar.range)}` : catalogue.name;
        text(
          recon && surface ? `Gnd ${Math.round(surface.groundSpeed)} m/s` : (visibility ?? sensor),
          180,
          138,
          17,
          white,
          'left',
          165,
        );
        const sunlight =
          planet?.bodyId && planet.solarElevation !== null
            ? `Sun ${Math.round(planet.solarElevation)}°`
            : `${catalogue.bodies.length} bodies`;
        const detail = nearby
          ? `Zone ${formatDistance(nearby.zoneGroundDistance)}`
          : patrol && weather
            ? `Wind ${Math.hypot(weather.windEast, weather.windNorth).toFixed(1)} m/s`
            : patrol
              ? `${combat.hostiles} hostiles`
              : sunlight;
        text(detail, 180, 172, 17, white, 'left', 165);
      } else if (name === 'tactical') {
        radar(267, 121, 70);
        text(weapon, 14, 65, 19, white, 'left', 176);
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
          counter(c, String(combat.hostiles), 322, 91, 79, 31, combat.hostiles ? red : white, 3);
          text('Flak', 280, 134, 16, ink, 'center');
          if (systems)
            counter(c, String(systems.flak), 322, 165, 79, 31, systems.flak ? gold : red, 3);
          else text('—', 280, 165, 29, white, 'center');
          return;
        }
        gauge('Shield', shield, 61, scope ? 152 : 319);
        gauge('Hull', combat.hull, 112, scope ? 152 : 319);
        gauge('Fuel', t.fuel, 163, scope ? 152 : 319);
        if (scope) radar(260, 121, 71);
      }
    }
    for (const [index, { name, x, y, w, h }] of panels.entries()) {
      c.save();
      c.translate(x, y);
      c.scale(w / (w === h ? 200 : 360), h / (w === h ? 200 : h <= 82 ? 58 : 204));
      const face = faces[index];
      if (face) c.drawImage(face, 0, 0);
      panel(name);
      c.restore();
    }
    texture.needsUpdate = true;
    return !!profile?.plot;
  }
  return {
    geometry,
    navFirst,
    hit,
    highlight(label: string | null) {
      hover = label;
    },
    texture,
    paint,
    dispose() {
      geometry.dispose();
      texture.dispose();
    },
  };
}
