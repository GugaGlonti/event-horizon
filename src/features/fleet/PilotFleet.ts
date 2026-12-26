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
} from '@/engine/fleet/fleetTypes';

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

function offlineProfile(): FleetProfile | null {
  try {
    const parsed = fleetProfileSchema.safeParse(
      JSON.parse(readFleetStorage(offlineFleetKey) ?? 'null'),
    );
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export class PilotFleet {
  private view: FleetView;
  private local: FleetProfile | null;
  private readonly persist: boolean;
  private readonly listeners = new Set<() => void>();
  private requestId: string | null = null;
  private timeout: ReturnType<typeof setTimeout> | null = null;

  constructor(enable: boolean, persist: boolean, model?: ShipModelId) {
    this.persist = persist;
    this.local = enable
      ? ((persist ? offlineProfile() : null) ??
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
    if (this.persist && this.local) writeFleetStorage(offlineFleetKey, JSON.stringify(this.local));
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
