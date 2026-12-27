import { z } from 'zod';
import { type Appearance, appearance, standard } from '@/engine/characters/appearance';
import { fullHealth, type SuitId, suitIds } from '@/engine/characters/surfacePilot';
import { walkingBerth } from '@/engine/characters/walkingPorts';
import { recordBalance } from '@/engine/fleet/commerce';
import { PATROL_REWARD, type ShipModelId } from '@/engine/fleet/definitions';
import { applyFleetRequest, createFleet, type FleetContext } from '@/engine/fleet/fleetOperations';
import {
  type FleetCommand,
  type FleetProfile,
  type FleetReply,
  type FleetRequest,
  fleetProfileSchema,
  fleetRequestSchema,
  MAX_CREDITS,
  modelSchema,
} from '@/engine/fleet/fleetTypes';
import { activeShip } from '@/engine/fleet/shipFit';
import { SYSTEMS } from '@/engine/world/systems';

interface FleetView {
  profile: FleetProfile | null;
  message: string;
  pending: boolean;
  online: boolean;
  previewModel?: ShipModelId | undefined;
  readyModel?: ShipModelId | undefined;
  unavailableModel?: ShipModelId | undefined;
}

export const offlineFleetKey = 'event-horizon:main:offline-fleet:v1';
export function fleetCredentialKey(endpoint: string) {
  return `event-horizon:pilot-fleet:${encodeURIComponent(endpoint)}`;
}

export function readFleetStorage(key: string) {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export function writeFleetStorage(key: string, value: string) {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    // Flight remains available with a session-only profile.
  }
}

// Local-only data shares one atomic write with the fleet and its service ledger.
// Strip this extension before parsing the unchanged wire profile.
const berthEndpoint = z.strictObject({
  version: z.literal(1),
  pilotHealth: z.number().positive().max(fullHealth).optional().catch(undefined),
  shipId: z.string(),
  model: modelSchema.optional(),
  station: z.string().min(1).max(128),
  port: z.string().min(1).max(80),
  destination: z.string().max(32).optional().catch(undefined),
  // Pre-roaming saves and pilots within the ship patch use the hull frame.
  walkingFrame: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
  // Select the same supported level where two city routes overlap.
  walkingY: z.number().optional(),
  anchor: z
    .strictObject({
      x: z.number(),
      z: z.number(),
      yaw: z.number(),
      orbit: z.number(),
      pitch: z.number(),
    })
    .nullable(),
});
const terrainEndpoint = berthEndpoint.extend({
  version: z.literal(2),
  station: z.null(),
  port: z.null(),
  system: z.string(),
  body: z.string(),
  direction: z.tuple([z.number(), z.number(), z.number()]),
  orientation: z.tuple([z.number(), z.number(), z.number(), z.number()]),
});
const endpoint = z.discriminatedUnion('version', [berthEndpoint, terrainEndpoint]);
export type ParkedPilot = z.infer<typeof endpoint>;

function matches(profile: FleetProfile, point: ParkedPilot) {
  const ship = activeShip(profile);
  if (
    ship.status !== 'deployed' ||
    (point.model !== undefined && point.model !== ship.model) ||
    ship.id !== point.shipId
  )
    return false;
  if (point.version === 2) return !ship.site;
  const berth = walkingBerth(
    point.station,
    point.port,
    SYSTEMS.find((s) => s.id === ship.site?.systemId),
  );
  return (
    !!berth && ship.site?.systemId === berth.site.system && ship.site.stationId === point.station
  );
}

function offlineProfile() {
  try {
    const { fitting, parked, surfaceSuit, ...raw } = JSON.parse(
      readFleetStorage(offlineFleetKey) ?? 'null',
    );
    const profile = fleetProfileSchema.parse(raw);
    const point = endpoint.safeParse(parked);
    return {
      profile,
      suit: z.enum(suitIds).safeParse(surfaceSuit).data,
      look: appearance.safeParse(fitting).data ?? standard,
      parked: point.success && matches(profile, point.data) ? point.data : null,
    };
  } catch {
    return null;
  }
}

export class PilotFleet {
  private view: FleetView;
  private local: FleetProfile | null;
  private readonly persist: boolean;
  parked: ParkedPilot | null;
  surfaceSuit: SuitId | undefined;
  private fitting: Appearance;
  storageAvailable = true;
  get offlineLook() {
    return this.persist && !this.view.online ? this.fitting : undefined;
  }
  fitPilot(value: Appearance) {
    const parsed = appearance.safeParse(value);
    if (!this.offlineLook || !parsed.success) return false;
    this.fitting = parsed.data;
    this.save();
    this.update({});
    return true;
  }
  private readonly listeners = new Set<() => void>();
  private requestId: string | null = null;
  private timeout: ReturnType<typeof setTimeout> | null = null;

  constructor(enable: boolean, persist: boolean, model?: ShipModelId, disposable?: FleetProfile) {
    this.persist = persist;
    const saved = enable && persist ? offlineProfile() : null;
    this.parked = saved?.parked ?? null;
    this.surfaceSuit = saved?.suit;
    this.fitting = saved?.look ?? standard;
    this.local = enable
      ? ((persist ? saved?.profile : disposable) ??
        createFleet(() => crypto.randomUUID(), model, persist ? undefined : 250_000))
      : null;
    this.view = { profile: this.local, online: false, pending: false, message: '' };
    this.save();
  }

  getSnapshot = () => this.view;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private update(patch: Partial<FleetView>) {
    this.view = { ...this.view, ...patch };
    for (const listener of this.listeners) listener();
  }

  preview(model: ShipModelId | undefined) {
    if (model !== this.view.previewModel)
      this.update({ previewModel: model, readyModel: undefined, unavailableModel: undefined });
  }

  assetReady(model: ShipModelId) {
    if (this.view.previewModel === model && this.view.readyModel !== model)
      this.update({ readyModel: model });
  }

  assetUnavailable(model: ShipModelId) {
    if (this.view.previewModel === model && this.view.unavailableModel !== model)
      this.update({ unavailableModel: model });
  }

  private save() {
    if (!this.persist || !this.local) return;
    if (this.parked && !matches(this.local, this.parked)) this.parked = null;
    try {
      localStorage.setItem(
        offlineFleetKey,
        JSON.stringify({
          ...this.local,
          fitting: this.fitting,
          parked: this.parked,
          surfaceSuit: this.surfaceSuit,
        }),
      );
      this.storageAvailable = true;
    } catch {
      this.storageAvailable = false;
    }
  }

  connect(persistent: boolean) {
    this.cancelPending();
    this.update({
      profile: null,
      online: true,
      message: persistent ? 'Loading the server fleet…' : 'Guest flight has no persistent fleet.',
    });
  }

  disconnect() {
    this.cancelPending();
    this.update({ profile: this.local, online: false, pending: false, message: '' });
  }

  private cancelPending() {
    if (this.timeout !== null) clearTimeout(this.timeout);
    this.timeout = null;
    this.requestId = null;
  }

  receive(reply: FleetReply) {
    if (!this.view.online) return;
    if (this.view.profile && reply.profile.revision < this.view.profile.revision) return;
    if (reply.requestId && this.requestId === reply.requestId) {
      this.cancelPending();
      this.update({ profile: reply.profile, pending: false, message: reply.message ?? '' });
    } else this.update({ profile: reply.profile, ...(!this.view.profile ? { message: '' } : {}) });
  }

  reject(message: string) {
    this.cancelPending();
    this.update({ pending: false, message });
  }

  command(command: FleetCommand, context: FleetContext, send: (request: FleetRequest) => void) {
    const { profile, online, pending } = this.view;
    if (!profile || pending) return false;
    const checked = fleetRequestSchema.safeParse({
      requestId: crypto.randomUUID(),
      revision: profile.revision,
      command,
    });
    if (!checked.success) {
      this.reject(
        command.kind === 'customize'
          ? 'Use 1–28 letters, numbers, spaces, periods, underscores or hyphens in the name. Use up to nine letters, numbers or hyphens in the registration.'
          : 'Invalid fleet request.',
      );
      return false;
    }
    const request = checked.data;
    if (online) {
      this.requestId = request.requestId;
      this.update({ pending: true, message: 'Sending request…' });
      this.timeout = setTimeout(
        () => this.reject('No reply received. Refresh fleet status before retrying.'),
        7000,
      );
      send(request);
      return false;
    }
    const result = applyFleetRequest(profile, request, context, () => crypto.randomUUID());
    // Retrieval swaps the seated hull in place. Persist the new owner and
    // model with the same berth in this transaction, never an old walking pose.
    if (
      result.ok &&
      command.kind === 'retrieve' &&
      this.parked?.version === 1 &&
      !this.parked.anchor &&
      matches(profile, this.parked)
    ) {
      const ship = activeShip(result.profile);
      this.parked = {
        version: 1,
        station: this.parked.station,
        port: this.parked.port,
        shipId: ship.id,
        model: ship.model,
        anchor: null,
      };
    }
    this.local = result.profile;
    this.save();
    this.update({ profile: result.profile, message: result.message });
    return result.ok;
  }

  checkpoint(write: (profile: FleetProfile) => void, reward = 0) {
    if (this.view.online || !this.local) return;
    const updated = structuredClone(this.local);
    write(updated);
    updated.credits = Math.min(MAX_CREDITS, updated.credits + reward * PATROL_REWARD);
    recordBalance(updated, updated.credits - this.local.credits, 'Combat award');
    this.local = updated;
    this.save();
    this.update({ profile: updated });
  }
}
