import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { Position3 } from '@/engine/world/worldTypes';
import { SYSTEMS } from '@/features/exploration/data/systems';
import {
  LAUNCH_WAYPOINT_MARKER_ID,
  MARKER_EDGE_INSET,
  PLANET_MARKER_SIZE,
  PlanetMarkerProjector,
} from '@/features/exploration/planetMarkers';
import { GAME_CONFIG } from '@/features/flight/config';

function setup(width = 1440, height = 900, limit: number = GAME_CONFIG.planetMarkers.limit) {
  const definition = SYSTEMS.find((system) => system.id === 'solara');
  if (!definition) throw new Error('Missing fixture.');
  const world = new SystemRuntime({
    ...definition,
    stations: definition.stations?.filter((station) => station.type !== 'surface'),
    bodies: definition.bodies.map((body) => {
      const { atmosphere: _atmosphere, rivers: _rivers, ...rest } = body;
      return {
        ...rest,
        radius: body.radius / (body.kind === 'star' ? 800 : 300),
        landable: false,
        settlements: [],
        pointsOfInterest: [],
        civilization: 'UNINHABITED' as const,
      };
    }),
    spawns: definition.spawns.map((spawn) => ({ ...spawn, offset: [0, 0, 1900] })),
  } as typeof definition);
  for (const position of world.positions.values()) position.set(1e6, 0, -1e6);
  const camera = new PerspectiveCamera(62, width / height, 0.1, 65000);
  const ship = new Vector3();
  const origin = new Vector3();
  const viewport = { width, height };
  const projector = new PlanetMarkerProjector({ ...GAME_CONFIG.planetMarkers, limit });
  return {
    world,
    camera,
    ship,
    origin,
    place: (id: string, x: number, y: number, z: number) => {
      const position = world.positions.get(id);
      if (!position) throw new Error(`Missing fixture body ${id}.`);
      position.set(x, y, z);
    },
    sample: (
      selectedId: string | null = null,
      suggestedId: string | null = null,
      impactPoint: { x: number; y: number } | null = null,
      instrumentInset = 0,
    ) => {
      camera.updateMatrixWorld();
      return projector.sample(world, ship, camera, origin, viewport, {
        selectedId,
        suggestedId,
        showNearby: true,
        impactPoint,
        instrumentInset,
      });
    },
    target: (id = 'pelagos') => {
      camera.updateMatrixWorld();
      return projector.sample(world, ship, camera, origin, viewport, {
        selectedId: id,
        suggestedId: null,
        showNearby: false,
      })[0];
    },
    waypoint: (position: Position3, role: 'suggested' | 'selected', instrumentInset = 0) => {
      camera.updateMatrixWorld();
      return projector.sample(world, ship, camera, origin, viewport, {
        selectedId: 'pelagos',
        suggestedId: null,
        showNearby: true,
        instrumentInset,
        waypoint: { position, role },
      });
    },
  };
}

describe('nearby planet edge markers', () => {
  it('leaves visible planets to the scene and existing selected-target marker', () => {
    const view = setup();
    view.place('pelagos', 0, 0, -4000);
    expect(view.sample()).toEqual([]);
    view.place('pelagos', 0, 2300, -4000);
    expect(view.sample()).toEqual([]);
  });

  it('gives an impact marker room without hiding a locked navigation target', () => {
    const view = setup();
    view.place('pelagos', 0, 0, -4000);
    const impact = { x: 720, y: 450 };
    expect(view.sample(null, 'pelagos', impact)).toEqual([]);
    expect(view.sample('pelagos', 'pelagos', impact)[0]?.role).toBe('selected');
    expect(view.sample(null, 'pelagos', { x: 620, y: 450 })[0]?.role).toBe('suggested');
  });

  it.each([
    [-6000, 0, -1000, 'left', false],
    [6000, 0, -1000, 'right', false],
    [0, 6000, -1000, 'top', false],
    [0, -6000, -1000, 'bottom', false],
    [-6000, 0, 1000, 'left', true],
    [6000, 0, 1000, 'right', true],
    [0, 6000, 1000, 'top', true],
    [0, -6000, 1000, 'bottom', true],
  ] as const)(
    'projects (%s, %s, %s) to the %s edge without mirroring rear bearings',
    (x, y, z, edge, behind) => {
      const view = setup();
      view.place('pelagos', x, y, z);
      const marker = view.sample()[0];
      expect(marker).toMatchObject({ id: 'pelagos', name: 'Pelagos', edge, behind });
      expect(marker?.surfaceDistance).toBeCloseTo(Math.hypot(x, y, z) - 620);
      expect(Number.isFinite(marker?.x)).toBe(true);
      expect(Number.isFinite(marker?.y)).toBe(true);
      expect(Number.isFinite(marker?.angle)).toBe(true);
      const perimeter = {
        left: ['x', MARKER_EDGE_INSET.x],
        right: ['x', 1440 - MARKER_EDGE_INSET.x],
        top: ['y', MARKER_EDGE_INSET.y],
        bottom: ['y', 900 - MARKER_EDGE_INSET.y],
      } as const;
      const [axis, expected] = perimeter[edge];
      expect(marker?.[axis]).toBeCloseTo(expected);
    },
  );

  it('gives a finite, explicit aft bearing to a planet directly behind the camera', () => {
    const view = setup();
    view.place('pelagos', 0, 0, 4000);
    expect(view.sample()[0]).toMatchObject({ edge: 'bottom', behind: true, angle: 90, x: 720 });
  });

  it('uses a downward bearing cue when a visible target would sit on the instruments', () => {
    const view = setup(1024, 680);
    view.place('pelagos', 0, -1800, -4000);
    expect(view.sample('pelagos')[0]?.edge).toBeNull();
    const marker = view.sample('pelagos', null, null, 154)[0];
    expect(marker).toMatchObject({ edge: 'bottom', behind: false, angle: 90, x: 512, y: 504 });
  });

  it('uses the surface range limit and excludes stars and moons', () => {
    const view = setup();
    view.place('solara-star', 500, 0, 500);
    view.place('lyra', -500, 0, 500);
    view.place('pelagos', 0, 0, GAME_CONFIG.planetMarkers.range + 620);
    expect(view.sample().map((marker) => marker.id)).toEqual(['pelagos']);
    view.place('pelagos', 0, 0, GAME_CONFIG.planetMarkers.range + 621);
    expect(view.sample()).toEqual([]);
  });

  it('includes gas giants and retains the nearest contacts when the display limit is reached', () => {
    const view = setup(1440, 900, 2);
    view.place('pelagos', 5000, 0, -1000);
    view.place('aureole', 6000, 0, -1000);
    view.place('cairn', 9000, 0, -1000);
    expect(view.sample().map((marker) => marker.id)).toEqual(['pelagos', 'aureole']);
  });

  it('separates labels sharing an edge while preserving their pointing direction', () => {
    const view = setup();
    view.place('pelagos', 5000, 0, -1000);
    view.place('cairn', 7000, 0, -1000);
    view.place('aureole', 9000, 0, -1000);
    const markers = view.sample();
    expect(markers).toHaveLength(3);
    for (const marker of markers) {
      expect(marker.edge).toBe('right');
      expect(marker.angle).toBeCloseTo(0);
      for (const other of markers) {
        if (marker.id === other.id) continue;
        expect(Math.abs(marker.y - other.y)).toBeGreaterThanOrEqual(
          PLANET_MARKER_SIZE.height + PLANET_MARKER_SIZE.gap,
        );
      }
    }
  });

  it('keeps the arrows on the perimeter in a short desktop window', () => {
    const view = setup(1280, 704);
    view.place('pelagos', 5000, 0, -1000);
    view.place('cairn', 7000, 0, -1000);
    view.place('aureole', 9000, 0, -1000);
    const markers = view.sample();
    expect(markers.map((marker) => marker.id)).toEqual(['pelagos', 'cairn', 'aureole']);
    expect(markers.every((marker) => marker.x === 1280 - MARKER_EDGE_INSET.x)).toBe(true);
  });

  it('keeps the selected contact when a crowded edge cannot fit the other labels', () => {
    const view = setup(640, 280);
    view.place('pelagos', 5000, 0, -1000);
    view.place('cairn', 7000, 0, -1000);
    view.place('aureole', 9000, 0, -1000);
    expect(view.sample('aureole').map((marker) => marker.id)).toEqual(['aureole']);
  });

  it.each([
    [0, 0],
    [180, 900],
    [1280, 150],
    [NaN, 900],
    [1440, Infinity],
  ])('hides labels when viewport %s × %s has no usable flight area', (width, height) => {
    const view = setup(width, height);
    view.place('pelagos', 5000, 0, 1000);
    expect(view.sample()).toEqual([]);
  });

  it('follows the rendered camera orientation and FOV independently of the ship pose', () => {
    const view = setup();
    view.place('pelagos', 1500, 0, -4000);
    expect(view.sample()).toEqual([]);
    view.camera.fov = 20;
    view.camera.updateProjectionMatrix();
    expect(view.sample()[0]?.edge).toBe('right');
    view.camera.fov = 62;
    view.camera.updateProjectionMatrix();
    view.camera.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
    expect(view.sample()[0]?.edge).toBe('right');
    expect(view.ship.toArray()).toEqual([0, 0, 0]);
  });

  it('moves and rotates an off-screen arrow as the camera rolls around a stationary ship', () => {
    const view = setup();
    view.place('pelagos', 6000, 0, -1000);
    const before = { ...view.sample()[0] };
    view.camera.rotateZ(-0.02);
    const after = view.sample()[0];
    expect(after?.edge).toBe('right');
    expect(after?.x).toBe(before.x);
    expect(after?.y).toBeLessThan(before.y ?? 0);
    expect(after?.angle).toBeLessThan(before.angle ?? 0);
  });

  it('keeps marker positions and logical surface distances unchanged across render-origin rebases', () => {
    const view = setup();
    view.ship.set(1e12, 200, -1e12);
    view.camera.position.copy(view.ship).add(new Vector3(0, 3, 12));
    view.place('pelagos', view.ship.x + 6000, 200, view.ship.z - 1000);
    const before = { ...view.sample()[0] };
    view.origin.set(view.ship.x + 1024, 0, view.ship.z - 1024);
    view.camera.position.sub(view.origin);
    const after = view.sample()[0];
    expect(after).toEqual(before);
  });
});

describe('selected target marker', () => {
  it('tracks the visible body through camera movement and zoom', () => {
    const view = setup();
    view.place('pelagos', 400, 200, -4000);
    const point = new Vector3(400, 200, -4000).project(view.camera);
    const initial = { ...view.target() };
    expect(initial.behind).toBe(false);
    expect(initial.x).toBeCloseTo((1 + point.x) * 720);
    expect(initial.y).toBeCloseTo((1 - point.y) * 450);

    view.camera.rotateY(0.05);
    const turned = { ...view.target() };
    expect(turned.x).toBeGreaterThan(initial.x ?? 0);
    view.camera.fov = 40;
    view.camera.updateProjectionMatrix();
    expect(view.target()?.x).toBeGreaterThan(turned.x ?? 0);
  });

  it('preserves the turn direction when a target is behind the camera', () => {
    const view = setup();
    view.place('pelagos', 6000, 0, 4000);
    expect(view.target()).toMatchObject({
      name: 'Pelagos',
      behind: true,
      edge: 'right',
      x: 1440 - MARKER_EDGE_INSET.x,
      y: 450,
    });
    expect(view.target('unknown')).toBeUndefined();
  });

  it('projects selected and suggested navigation contacts with distinct roles and no duplicates', () => {
    const view = setup();
    view.place('solara-orbital', -1400, 0, -4000);
    view.place('pelagos', 6000, 0, -1000);
    const markers = view.sample('solara-orbital', 'pelagos');
    expect(markers).toMatchObject([
      { id: 'solara-orbital', role: 'selected', edge: null },
      { id: 'pelagos', role: 'suggested', edge: 'right', x: 1440 - MARKER_EDGE_INSET.x },
    ]);
    expect(view.sample('pelagos', 'pelagos').filter(({ id }) => id === 'pelagos')).toHaveLength(1);
  });

  it('keeps the selected target fixed on screen when the origin rebases', () => {
    const view = setup();
    view.camera.position.set(1e12, 200, -1e12);
    view.place('pelagos', 1e12 + 400, 0, -1e12 - 4000);
    const initial = { ...view.target() };
    view.origin.set(1e12, 0, -1e12);
    view.camera.position.sub(view.origin);
    expect(view.target()).toEqual(initial);
  });
});

describe('launch waypoint marker', () => {
  it('projects the transient waypoint in place of catalogue contacts and preserves its lock role', () => {
    const view = setup();
    view.place('pelagos', 0, 0, -2000);
    expect(view.waypoint([0, 0, -4000], 'suggested')).toMatchObject([
      {
        id: LAUNCH_WAYPOINT_MARKER_ID,
        name: 'Launch waypoint',
        surfaceDistance: 4000,
        x: 720,
        y: 450,
        edge: null,
        role: 'suggested',
      },
    ]);
    expect(view.waypoint([0, 0, -4000], 'selected')[0]?.role).toBe('selected');
    expect(view.target()?.id).toBe('pelagos');
  });

  it('keeps an aft waypoint cue above the instruments across render-origin rebases', () => {
    const view = setup(1024, 680);
    view.ship.set(1e12, 0, -1e12);
    view.camera.position.copy(view.ship);
    const position: Position3 = [1e12, 0, -1e12 + 4900];
    const before = { ...view.waypoint(position, 'selected', 154)[0] };
    expect(before).toMatchObject({
      surfaceDistance: 4900,
      x: 512,
      y: 504,
      edge: 'bottom',
      behind: true,
    });
    view.origin.set(1e12, 0, -1e12);
    view.camera.position.sub(view.origin);
    expect(view.waypoint(position, 'selected', 154)[0]).toEqual(before);
  });
});
