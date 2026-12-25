import { type ComponentProps, createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { NavigationComputer } from '@/engine/navigation/NavigationComputer';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import type { FlightMode } from '@/engine/simulation/flightTypes';
import { DOCKING_CONFIG } from '@/engine/stations/config';
import { freeBerthApproach, stationTelemetry } from '@/engine/stations/telemetry';
import { ContextActionPrompt } from '@/features/flight/components/ContextActionControl';
import { suggestContextAction, suggestDockingAction } from '@/features/flight/contextAction';
import type { DepartureGuidance } from '@/stores/explorationStore';

function context() {
  const world = new MultiplayerWorld('solara');
  world.addPlayer('pilot', 'Pilot');
  return {
    mode: 'travel' as FlightMode,
    surfacePhase: 'flying' as const,
    docking: { ...stationTelemetry(world.simulation, 'pilot', null), stationId: null, ports: [] },
    contact: null,
    combatTarget: null,
  };
}

describe('contextual Tab suggestions', () => {
  it('acquires or cycles combat targets in Combat, and selects destinations in Travel', () => {
    const base = context();
    expect(suggestContextAction(base)).toBeNull();
    expect(suggestContextAction({ ...base, mode: 'combat' })).toBeNull();
    expect(
      suggestContextAction({
        ...base,
        mode: 'combat',
        combatTarget: { id: 'enemy', hasTarget: false },
      }),
    ).toMatchObject({
      kind: 'combat-target',
      label: 'Acquire combat target',
      targetId: 'enemy',
    });
    expect(
      suggestContextAction({
        ...base,
        mode: 'combat',
        combatTarget: { id: 'another', hasTarget: true },
      }),
    ).toMatchObject({
      label: 'Next combat target',
      targetId: 'another',
    });
    expect(
      suggestContextAction({ ...base, contact: { id: 'pelagos', name: 'Pelagos' } }),
    ).toMatchObject({ kind: 'target', targetId: 'pelagos' });
  });

  it('prioritizes a landed or docked ship before targeting', () => {
    const base = context();
    expect(suggestContextAction({ ...base, mode: 'combat', surfacePhase: 'landed' })).toMatchObject(
      {
        action: { kind: 'takeoff' },
      },
    );
    expect(
      suggestContextAction({ ...base, docking: { ...base.docking, phase: 'docked' } }),
    ).toMatchObject({ action: { kind: 'undock' } });
  });

  it('treats a landing zone as a navigation target', () => {
    const base = context();
    expect(
      suggestContextAction({ ...base, contact: { id: 'zone', name: 'Survey' } }),
    ).toMatchObject({ kind: 'target', targetId: 'zone' });
  });

  it('chooses the nearest free port in request range and never replaces an existing clearance', () => {
    const base = context();
    const ports = [
      {
        id: 'occupied',
        name: 'Occupied',
        kind: 'external' as const,
        occupant: 'other',
        approachDistance: 100,
        relativeSpeed: 0,
      },
      {
        id: 'far',
        name: 'Far',
        kind: 'external' as const,
        occupant: null,
        approachDistance: DOCKING_CONFIG.requestRange + 1,
        relativeSpeed: 0,
      },
      {
        id: 'near',
        name: 'Near',
        kind: 'external' as const,
        occupant: null,
        approachDistance: DOCKING_CONFIG.requestRange,
        relativeSpeed: DOCKING_CONFIG.requestMaxSpeed - 1,
      },
    ];
    const docking = { ...base.docking, stationId: 'station', ports };
    expect(freeBerthApproach(ports)).toEqual({
      count: 2,
      distance: DOCKING_CONFIG.requestRange,
      ready: true,
    });
    expect(freeBerthApproach(ports.slice(0, 2))).toEqual({
      count: 1,
      distance: DOCKING_CONFIG.requestRange + 1,
      ready: false,
    });
    expect(suggestContextAction({ ...base, docking })).toMatchObject({
      action: { kind: 'dock', stationId: 'station' },
    });
    const atSpeedLimit = {
      ...docking,
      ports: ports.map((port) =>
        port.id === 'near' ? { ...port, relativeSpeed: DOCKING_CONFIG.requestMaxSpeed } : port,
      ),
    };
    expect(suggestContextAction({ ...base, docking: atSpeedLimit })).toMatchObject({
      kind: 'guidance',
    });
    expect(
      suggestContextAction({
        ...base,
        docking: atSpeedLimit,
        contact: { id: 'pelagos', name: 'Pelagos' },
      }),
    ).toMatchObject({ kind: 'target', targetId: 'pelagos' });
    expect(
      suggestContextAction({ ...base, docking: { ...docking, phase: 'approaching' } }),
    ).toMatchObject({ action: { kind: 'cancel-docking' } });
    expect(
      suggestContextAction({
        ...base,
        docking: { ...docking, phase: 'aligning', captureDistance: 20, speed: 2, alignment: 4 },
      }),
    ).toMatchObject({ action: { kind: 'cancel-docking' } });
    expect(
      suggestContextAction({
        ...base,
        docking: { ...docking, phase: 'aligning', captureDistance: 20, speed: 5, alignment: 4 },
      }),
    ).toMatchObject({ action: { kind: 'cancel-docking' } });
  });

  it('waits for touchdown, takeoff and undocking to finish', () => {
    const base = context();
    expect(suggestDockingAction({ ...base, surfacePhase: 'landing' })).toMatchObject({
      kind: 'guidance',
      label: 'Touchdown',
    });
    expect(suggestDockingAction({ ...base, surfacePhase: 'taking-off' })).toMatchObject({
      kind: 'guidance',
      label: 'Taking off',
    });
    expect(
      suggestDockingAction({ ...base, docking: { ...base.docking, phase: 'undocking' } }),
    ).toMatchObject({ kind: 'guidance' });
  });

  it('prefers a forward navigation contact, skips the current target, and falls back when needed', () => {
    const world = new MultiplayerWorld('solara');
    const navigation = new NavigationComputer();
    const pelagos = world.system.positions.get('pelagos');
    if (!pelagos) throw new Error('Pelagos');
    const position = pelagos.clone().add(new Vector3(0, 0, 30000));
    const first = navigation.suggest(world.system, position, new Quaternion());
    expect(first).not.toBeNull();
    expect(first?.kind).not.toBe('star');
    navigation.targetId = first?.id ?? null;
    expect(navigation.suggest(world.system, position, new Quaternion())?.id).not.toBe(first?.id);
    expect(
      navigation.suggest(
        world.system,
        position,
        new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI),
      ),
    ).not.toBeNull();
  });
});

describe('Tab prompt display', () => {
  const activeTab = 'aria-keyshortcuts="Tab"';
  const renderPrompt = (overrides: Partial<ComponentProps<typeof ContextActionPrompt>>) =>
    renderToStaticMarkup(
      createElement(ContextActionPrompt, {
        action: null,
        departure: null,
        feedback: null,
        awaitingJumpClearance: false,
        onConfirm: () => {},
        onCancel: () => {},
        ...overrides,
      }),
    );

  it('advertises Tab for each available flight action and uses static text during transitions', () => {
    const base = context();
    const docking = {
      ...base.docking,
      stationId: 'solara-orbital',
      stationName: 'Solara Orbital',
      ports: [
        {
          id: 'berth',
          name: 'Berth',
          kind: 'external' as const,
          occupant: null,
          approachDistance: 500,
          relativeSpeed: 30,
        },
      ],
    };
    const cases = [
      { state: { ...base, docking }, label: 'Dock / Solara Orbital', available: true },
      {
        state: { ...base, docking: { ...docking, phase: 'requested' as const } },
        label: 'Cancel docking',
        available: true,
      },
      {
        state: { ...base, docking: { ...docking, phase: 'docked' as const } },
        label: 'Undock',
        available: true,
      },
      { state: { ...base, surfacePhase: 'landed' as const }, label: 'Take off', available: true },
      {
        state: { ...base, contact: { id: 'pelagos', name: 'Pelagos' } },
        label: 'Select Pelagos',
        available: true,
      },
      {
        state: {
          ...base,
          mode: 'combat' as const,
          combatTarget: { id: 'pilot', hasTarget: false },
        },
        label: 'Acquire combat target',
        available: true,
      },
      {
        state: { ...base, mode: 'combat' as const, combatTarget: { id: 'pilot', hasTarget: true } },
        label: 'Next combat target',
        available: true,
      },
      {
        state: {
          ...base,
          docking: {
            ...docking,
            ports: docking.ports.map((port) => ({
              ...port,
              relativeSpeed: DOCKING_CONFIG.requestMaxSpeed,
            })),
          },
        },
        label: 'Docking speed high',
        available: false,
      },
      {
        state: { ...base, surfacePhase: 'landing' as const },
        label: 'Touchdown',
        available: false,
      },
      {
        state: { ...base, surfacePhase: 'taking-off' as const },
        label: 'Taking off',
        available: false,
      },
      {
        state: { ...base, docking: { ...docking, phase: 'undocking' as const } },
        label: 'Undocking',
        available: false,
      },
    ];
    for (const { state, label, available } of cases) {
      const html = renderPrompt({ action: suggestContextAction(state) });
      expect(html).toContain(label);
      expect(html.includes(activeTab), label).toBe(available);
      expect(html.includes('<kbd'), label).toBe(available);
    }
    for (const mode of ['travel', 'combat'] as const) {
      expect(renderPrompt({ action: suggestContextAction({ ...base, mode }) })).toBe('');
    }
  });

  it('advertises Tab only for a clear launch lane with no outstanding request', () => {
    const lane: DepartureGuidance = {
      destinationId: 'vesper',
      blockedBy: 'Pelagos',
      waypoint: [0, 0, 800],
      distance: 800,
      bearingX: 0,
      bearingY: -1,
      behind: false,
      ready: false,
    };
    const blocked = renderPrompt({ departure: lane });
    expect(blocked).toContain('Follow launch waypoint');
    expect(blocked).toContain('800 m to waypoint');
    expect(blocked).toContain('Cancel departure guidance');
    expect(blocked).not.toContain(activeTab);
    const turn = renderPrompt({ departure: { ...lane, behind: true } });
    expect(turn).toContain('Turn toward launch lane');
    expect(turn).not.toContain(activeTab);
    const obstructed = renderPrompt({ departure: { ...lane, waypoint: null } });
    expect(obstructed).toContain('Launch lane blocked');
    expect(obstructed).not.toContain(activeTab);
    const clear = { ...lane, ready: true, blockedBy: null };
    expect(renderPrompt({ departure: clear })).toContain(activeTab);
    expect(renderPrompt({ departure: clear })).toContain('Engage hyperdrive');
    const pending = renderPrompt({ departure: clear, awaitingJumpClearance: true });
    expect(pending).toContain('Awaiting jump clearance');
    expect(pending).not.toContain(activeTab);
    expect(pending).not.toContain('Engage hyperdrive');
  });

  it('keeps confirmations and rejections separate from the next command', () => {
    const html = renderPrompt({
      action: { kind: 'target', label: 'Select Pelagos', targetId: 'pelagos' },
      feedback: { message: 'Docking berth obstructed.', status: 'blocked' },
    });
    expect(html).toContain('title="Select Pelagos"');
    expect(html).toMatch(/<p role="status"[^>]*>Docking berth obstructed\.<\/p>/);
    const confirmed = renderPrompt({
      feedback: { message: 'Target tracked', status: 'confirmed' },
    });
    expect(confirmed).toContain('Target tracked');
    expect(confirmed).not.toContain(activeTab);
  });
});
