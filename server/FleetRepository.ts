import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import { STARTER_MODEL } from '@/engine/fleet/definitions';
import { applyFleetRequest, createFleet, type FleetContext } from '@/engine/fleet/fleetOperations';
import {
  type FleetProfile,
  type FleetReply,
  type FleetRequest,
  fleetProfileSchema,
  fleetReplySchema,
} from '@/engine/fleet/fleetTypes';
import type { SocialAction } from '@/engine/network/social';
import type { StarSystemDefinition } from '@/engine/world/worldTypes';
import { SquadronService, socialMigration } from './SquadronService';

const LEASE_MS = 30_000;
const RECEIPTS = 128;

export interface FleetSeat {
  owner: string;
  session: string;
  /** Only a newly created browser profile needs the credential sent back. */
  token?: string;
}
const fingerprint = (token: string) => createHash('sha256').update(token).digest('hex');

/** SQLite is the durable write boundary. One active deployment is leased per profile. */
export class FleetRepository {
  readonly social: SquadronService;
  private readonly db: DatabaseSync;
  private readonly held = new Map<string, FleetSeat>();
  private readonly read: StatementSync;
  private readonly save: StatementSync;
  private readonly readLease: StatementSync;
  private readonly writeLease: StatementSync;
  private readonly dropLease: StatementSync;
  private readonly readReceipt: StatementSync;
  private readonly writeReceipt: StatementSync;
  private readonly trimReceipts: StatementSync;

  private readonly clock: () => number;
  private readonly testOnly: boolean;

  constructor(location: string, clock = Date.now, testOnly = false) {
    this.testOnly = testOnly;
    this.clock = clock;
    if (location !== ':memory:') mkdirSync(dirname(location), { recursive: true });
    this.db = new DatabaseSync(location);
    this.db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=2000;');
    this.atomic(() => {
      const row = this.db.prepare('PRAGMA user_version').get();
      if (row?.user_version === 0)
        this.db.exec(`
        CREATE TABLE fleet_profiles (
          owner TEXT PRIMARY KEY NOT NULL,
          revision INTEGER NOT NULL CHECK (revision >= 0),
          data TEXT NOT NULL CHECK (json_valid(data))
        ) STRICT;
        CREATE TABLE fleet_leases (
          owner TEXT PRIMARY KEY REFERENCES fleet_profiles(owner) ON DELETE CASCADE,
          session TEXT NOT NULL UNIQUE,
          expires INTEGER NOT NULL
        ) STRICT;
        CREATE TABLE fleet_receipts (
          owner TEXT NOT NULL REFERENCES fleet_profiles(owner) ON DELETE CASCADE,
          request TEXT NOT NULL,
          revision INTEGER NOT NULL,
          response TEXT NOT NULL CHECK (json_valid(response)),
          PRIMARY KEY (owner, request)
        ) STRICT;
        CREATE INDEX fleet_receipts_revision ON fleet_receipts(owner, revision);
        PRAGMA user_version=1;
      `);
      if (row?.user_version === 0 || row?.user_version === 1) this.db.exec(socialMigration);
      else if (row?.user_version !== 2) throw new Error('Unsupported fleet database schema.');
    });
    this.social = new SquadronService(this.db);
    this.read = this.db.prepare('SELECT data FROM fleet_profiles WHERE owner = ?');
    this.save = this.db.prepare(
      'UPDATE fleet_profiles SET revision = ?, data = ? WHERE owner = ? AND revision = ?',
    );
    this.readLease = this.db.prepare('SELECT session, expires FROM fleet_leases WHERE owner = ?');
    this.writeLease = this.db.prepare(`
      INSERT INTO fleet_leases(owner, session, expires) VALUES (?, ?, ?)
      ON CONFLICT(owner) DO UPDATE SET session = excluded.session, expires = excluded.expires
    `);
    this.dropLease = this.db.prepare('DELETE FROM fleet_leases WHERE owner = ? AND session = ?');
    this.readReceipt = this.db.prepare(
      'SELECT response FROM fleet_receipts WHERE owner = ? AND request = ?',
    );
    this.writeReceipt = this.db.prepare('INSERT INTO fleet_receipts VALUES (?, ?, ?, ?)');
    this.trimReceipts = this.db.prepare(
      'DELETE FROM fleet_receipts WHERE owner = ? AND revision < ?',
    );
  }

  private atomic<T>(run: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = run();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  private record(owner: string): FleetProfile | null {
    const row = this.read.get(owner);
    return typeof row?.data === 'string' ? fleetProfileSchema.parse(JSON.parse(row.data)) : null;
  }

  open(session: string, token?: string) {
    const raw = token ?? randomBytes(32).toString('hex');
    const owner = fingerprint(raw);
    if ([...this.held.values()].some((seat) => seat.owner === owner))
      throw new Error('This fleet is already deployed. Close the other flight session first.');
    const seat: FleetSeat = { owner, session, ...(token ? {} : { token: raw }) };
    const profile = this.atomic(() => {
      let profile = this.record(owner);
      if (!profile) {
        if (token) throw new Error('Fleet credential was not found on this server.');
        profile = createFleet(randomUUID, STARTER_MODEL, this.testOnly ? 250_000 : undefined);
        this.db
          .prepare('INSERT INTO fleet_profiles VALUES (?, 0, ?)')
          .run(owner, JSON.stringify(profile));
      }
      const lease = this.readLease.get(owner);
      if (typeof lease?.expires === 'number' && lease.expires > this.clock())
        throw new Error('This fleet is already deployed. Close the other flight session first.');
      this.writeLease.run(owner, session, this.clock() + LEASE_MS);
      return profile;
    });
    this.held.set(session, seat);
    return { seat, profile };
  }

  private active(seat: FleetSeat) {
    const lease = this.readLease.get(seat.owner);
    if (
      lease?.session !== seat.session ||
      typeof lease.expires !== 'number' ||
      lease.expires <= this.clock()
    )
      throw new Error('Fleet deployment lease expired.');
    const profile = this.record(seat.owner);
    if (!profile) throw new Error('Fleet profile is unavailable.');
    return profile;
  }

  private store(seat: FleetSeat, profile: FleetProfile, expected: number) {
    fleetProfileSchema.parse(profile);
    const result = this.save.run(profile.revision, JSON.stringify(profile), seat.owner, expected);
    if (!result.changes) throw new Error('Fleet changed. Retry from the latest profile.');
  }

  snapshot(seat: FleetSeat) {
    return this.active(seat);
  }

  checkpoint(seat: FleetSeat, update: (profile: FleetProfile) => void) {
    return this.atomic(() => {
      const profile = this.active(seat);
      const expected = profile.revision;
      update(profile);
      this.store(seat, profile, expected);
      this.writeLease.run(seat.owner, seat.session, this.clock() + LEASE_MS);
      return profile;
    });
  }

  transact(
    seat: FleetSeat,
    request: FleetRequest,
    context: FleetContext,
    sample: (profile: FleetProfile) => void,
  ): { reply: FleetReply; applied: boolean; sampled: boolean } {
    return this.atomic(() => {
      const profile = this.active(seat);
      const receipt = this.readReceipt.get(seat.owner, request.requestId)?.response;
      if (typeof receipt === 'string') {
        return {
          reply: { ...fleetReplySchema.parse(JSON.parse(receipt)), profile },
          applied: false,
          sampled: false,
        };
      }
      sample(profile);
      const result = applyFleetRequest(profile, request, context, randomUUID);
      const response = { ...result, requestId: request.requestId };
      this.store(seat, response.profile, profile.revision);
      // A stale request cannot become valid later. Only successful mutations require a durable receipt.
      if (response.ok) {
        this.writeReceipt.run(
          seat.owner,
          request.requestId,
          response.profile.revision,
          JSON.stringify({
            requestId: request.requestId,
            ok: true,
            message: response.message,
            profile: response.profile,
          }),
        );
        this.trimReceipts.run(seat.owner, response.profile.revision - RECEIPTS + 1);
      }
      this.writeLease.run(seat.owner, seat.session, this.clock() + LEASE_MS);
      return { reply: response, applied: response.ok, sampled: true };
    });
  }

  coordinate(
    seat: FleetSeat,
    id: string,
    action: SocialAction,
    systems: readonly StarSystemDefinition[],
  ) {
    this.atomic(() => {
      const profile = this.active(seat);
      if (this.db.prepare('SELECT id FROM directory WHERE owner=?').get(seat.owner)?.id !== id)
        throw new Error('Pilot mismatch.');
      this.social.handle(id, action, profile.career, systems);
    });
    if (action.request.op !== 'send') this.social.publish(id);
  }

  release(seat: FleetSeat) {
    this.dropLease.run(seat.owner, seat.session);
    this.held.delete(seat.session);
    if (this.testOnly)
      this.db.prepare('DELETE FROM fleet_profiles WHERE owner = ?').run(seat.owner);
  }

  close() {
    this.atomic(() => {
      for (const seat of this.held.values()) this.release(seat);
    });
    this.db.close();
  }
}
