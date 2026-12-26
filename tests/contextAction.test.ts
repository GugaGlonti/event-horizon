import { type ComponentProps, createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import type { FlightMode } from '@/engine/simulation/flightTypes';
import { DOCKING_CONFIG } from '@/engine/stations/config';
import { freeBerthApproach, stationTelemetry } from '@/engine/stations/telemetry';
import { ContextActionPrompt } from '@/features/flight/components/ContextActionControl';
import { suggestContextAction, suggestLandingAction } from '@/features/flight/contextAction';
import type { DepartureGuidance } from '@/stores/explorationStore';

function context() {
  const world = new MultiplayerWorld('solara');
  world.addPlayer('pilot', 'Pilot');
  return {
    mode: 'travel' as FlightMode,
    surfacePhase: 'flying' as const,
    pad: { ...stationTelemetry(world.simulation, 'pilot', null), stationId: null, ports: [] },
    contact: null,
    combatTarget: null,
  };
}

describe('contextual Tab suggestions', () => {
  it('offers the reticle contact in both flight modes', () => {
    const base = context();
    expect(suggestContextAction(base)).toBeNull();
    expect(suggestContextAction({ ...base, mode: 'combat' })).toBeNull();
    expect(
      suggestContextAction({
        ...base,
        mode: 'combat',
        combatTarget: { id: 'enemy', name: 'Enemy' },
      }),
    ).toMatchObject({
      kind: 'combat-target',
      label: 'Lock Enemy',
      targetId: 'enemy',
    });
    expect(
      suggestContextAction({
        ...base,
        mode: 'combat',
        combatTarget: { id: 'another', name: 'Another pilot' },
      }),
    ).toMatchObject({
      label: 'Lock Another pilot',
      targetId: 'another',
    });
    expect(
      suggestContextAction({ ...base, contact: { id: 'pelagos', name: 'Pelagos' } }),
    ).toMatchObject({ kind: 'target', targetId: 'pelagos' });
  });

  it('prioritizes takeoff from terrain or a pad before targeting', () => {
    const base = context();
    expect(suggestContextAction({ ...base, mode: 'combat', surfacePhase: 'landed' })).toMatchObject(
      {
        action: { kind: 'takeoff' },
      },
    );
    expect(
      suggestContextAction({
        ...base,
        surfacePhase: 'landed',
        pad: { ...base.pad, phase: 'landed' },
      }),
    ).toMatchObject({ action: { kind: 'takeoff' } });
  });

  it('treats a landing zone as a navigation target', () => {
    const base = context();
    expect(
      suggestContextAction({ ...base, contact: { id: 'zone', name: 'Survey' } }),
    ).toMatchObject({ kind: 'target', targetId: 'zone' });
  });

  it('offers a nearby facility as a target and never replaces an existing clearance', () => {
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
    const pad = { ...base.pad, stationId: 'station', ports };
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
    expect(suggestContextAction({ ...base, pad })).toMatchObject({
      kind: 'target',
      targetId: 'station',
    });
    const atSpeedLimit = {
      ...pad,
      ports: ports.map((port) =>
        port.id === 'near' ? { ...port, relativeSpeed: DOCKING_CONFIG.requestMaxSpeed } : port,
      ),
    };
    expect(suggestContextAction({ ...base, pad: atSpeedLimit })).toMatchObject({
      kind: 'target',
      targetId: 'station',
    });
    expect(
      suggestContextAction({
        ...base,
        pad: atSpeedLimit,
        contact: { id: 'pelagos', name: 'Pelagos' },
      }),
    ).toMatchObject({ kind: 'target', targetId: 'pelagos' });
    expect(suggestContextAction({ ...base, pad: { ...pad, phase: 'approaching' } })).toMatchObject({
      action: { kind: 'cancel-landing' },
    });
    expect(
      suggestContextAction({
        ...base,
        pad: { ...pad, phase: 'aligning', captureDistance: 20, speed: 2, alignment: 4 },
      }),
    ).toMatchObject({ action: { kind: 'cancel-landing' } });
    expect(
      suggestContextAction({
        ...base,
        pad: { ...pad, phase: 'aligning', captureDistance: 20, speed: 5, alignment: 4 },
      }),
    ).toMatchObject({ action: { kind: 'cancel-landing' } });
  });

  it('waits for touchdown and takeoff to finish', () => {
    const base = context();
    expect(suggestLandingAction({ ...base, surfacePhase: 'landing' })).toMatchObject({
      kind: 'guidance',
      label: 'Touchdown',
    });
    expect(suggestLandingAction({ ...base, surfacePhase: 'taking-off' })).toMatchObject({
      kind: 'guidance',
      label: 'Taking off',
    });
    expect(
      suggestLandingAction({
        ...base,
        surfacePhase: 'taking-off',
        pad: { ...base.pad, phase: 'taking-off' },
      }),
    ).toMatchObject({ kind: 'guidance' });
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
    const pad = {
      ...base.pad,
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
      { state: { ...base, pad }, label: 'Lock Solara Orbital', available: true },
      {
        state: { ...base, pad: { ...pad, phase: 'requested' as const } },
        label: 'Cancel landing',
        available: true,
      },
      {
        state: {
          ...base,
          surfacePhase: 'landed' as const,
          pad: { ...pad, phase: 'landed' as const },
        },
        label: 'Take off',
        available: true,
      },
      { state: { ...base, surfacePhase: 'landed' as const }, label: 'Take off', available: true },
      {
        state: { ...base, contact: { id: 'pelagos', name: 'Pelagos' } },
        label: 'Lock Pelagos',
        available: true,
      },
      {
        state: {
          ...base,
          mode: 'combat' as const,
          combatTarget: { id: 'pilot', name: 'Pilot' },
        },
        label: 'Lock Pilot',
        available: true,
      },
      {
        state: { ...base, mode: 'combat' as const, combatTarget: { id: 'wing', name: 'Wing' } },
        label: 'Lock Wing',
        available: true,
      },
      {
        state: {
          ...base,
          pad: {
            ...pad,
            ports: pad.ports.map((port) => ({
              ...port,
              relativeSpeed: DOCKING_CONFIG.requestMaxSpeed,
            })),
          },
        },
        label: 'Lock Solara Orbital',
        available: true,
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
        state: {
          ...base,
          surfacePhase: 'taking-off' as const,
          pad: { ...pad, phase: 'taking-off' as const },
        },
        label: 'Taking off',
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
      contactName: null,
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
      action: { kind: 'target', label: 'Lock Pelagos', targetId: 'pelagos' },
      feedback: { message: 'Docking berth obstructed.', status: 'blocked' },
    });
    expect(html).toContain('title="Lock Pelagos"');
    expect(html).toMatch(/<p role="status"[^>]*>Docking berth obstructed\.<\/p>/);
    const confirmed = renderPrompt({
      feedback: { message: 'Target tracked', status: 'confirmed' },
    });
    expect(confirmed).toContain('Target tracked');
    expect(confirmed).not.toContain(activeTab);
  });
});
