import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { Career } from '@/engine/fleet/career';
import {
  type Directory,
  directorySchema,
  type Radio,
  ranks,
  type SocialAction,
} from '@/engine/network/social';
import type { StarSystemDefinition } from '@/engine/world/worldTypes';

export const socialMigration = `
CREATE TABLE squadrons (
 id TEXT PRIMARY KEY, scope TEXT NOT NULL, name TEXT NOT NULL, tag TEXT NOT NULL,
 system TEXT, station TEXT, mission TEXT, UNIQUE(scope,tag)
) STRICT;
CREATE TABLE directory (
 id TEXT PRIMARY KEY, owner TEXT UNIQUE NOT NULL REFERENCES fleet_profiles(owner) ON DELETE CASCADE,
 scope TEXT NOT NULL, name TEXT NOT NULL, face TEXT NOT NULL, policy TEXT NOT NULL DEFAULT 'open',
 revision INTEGER NOT NULL DEFAULT 0, squad TEXT REFERENCES squadrons(id) ON DELETE SET NULL, role TEXT
) STRICT;
CREATE INDEX directory_group ON directory(squad);
CREATE TABLE invitations (
 pilot TEXT REFERENCES directory(id) ON DELETE CASCADE, squad TEXT REFERENCES squadrons(id) ON DELETE CASCADE,
 PRIMARY KEY(pilot,squad)
) STRICT;
CREATE TABLE contacts (
 pilot TEXT REFERENCES directory(id) ON DELETE CASCADE, contact TEXT REFERENCES directory(id) ON DELETE CASCADE,
 PRIMARY KEY(pilot,contact)
) STRICT;
PRAGMA user_version=2;`;

interface Presence {
  scope: string;
  system: string;
  ship: string;
  send: (message: Directory | Radio) => void;
}
function requireThat(value: unknown, reason: string): asserts value {
  if (!value) throw new Error(reason);
}

/** Presence is ephemeral. Public pilot IDs are unrelated to the fleet credential or its digest. */
export class SquadronService {
  private readonly live = new Map<string, Presence>();
  private readonly db: DatabaseSync;
  private readonly queries;
  constructor(db: DatabaseSync) {
    this.db = db;
    // A directory change fans out to each pilot. Reuse plans, never permission results.
    this.queries = {
      me: db.prepare('SELECT revision,policy,squad FROM directory WHERE id=?'),
      contacts: db.prepare('SELECT contact FROM contacts WHERE pilot=?'),
      squad: db.prepare('SELECT id,name,tag,system,station,mission FROM squadrons WHERE id=?'),
      invites: db.prepare(
        'SELECT id,name,tag FROM squadrons JOIN invitations ON squad=id WHERE pilot=?',
      ),
      members: db.prepare('SELECT id FROM directory WHERE squad=?'),
      pilots: db.prepare(`SELECT id,name,face,role,squad FROM directory
        WHERE scope=? AND id IN (SELECT value FROM json_each(?))`),
      policy: db.prepare('SELECT policy FROM directory WHERE id=?'),
      contact: db.prepare('SELECT 1 FROM contacts WHERE pilot=? AND contact=?'),
    };
  }
  membership(owner: string) {
    const squad = this.db.prepare('SELECT squad FROM directory WHERE owner=?').get(owner)?.squad;
    return typeof squad === 'string' ? squad : null;
  }
  private list(id: string) {
    const q = this.queries;
    const me = q.me.get(id);
    const live = this.live.get(id);
    requireThat(me && live, 'Pilot offline.');
    const contacts = q.contacts.all(id).map((r) => String(r.contact));
    const squad = me.squad ? q.squad.get(me.squad) : null;
    const invites = q.invites.all(id);
    // Members and contacts take priority over the bounded public list.
    const ids = new Set([id, ...contacts]);
    if (me.squad) for (const row of q.members.all(me.squad)) ids.add(String(row.id));
    for (const [key, p] of this.live) if (p.scope === live.scope && ids.size < 128) ids.add(key);
    const pilots = q.pilots.all(live.scope, JSON.stringify([...ids])).map((p) => {
      const presence = this.live.get(String(p.id));
      return {
        id: p.id,
        name: p.name,
        face: p.face,
        role: squad && p.squad === me.squad ? p.role : null,
        system: presence?.system ?? null,
        ship: presence?.ship ?? null,
      };
    });
    return directorySchema.parse({
      me: id,
      revision: me.revision,
      pilots,
      contacts,
      policy: me.policy,
      invites,
      squad,
    });
  }
  private broadcast(scope: string) {
    for (const [id, p] of this.live) if (p.scope === scope) p.send(this.list(id));
  }
  connect(owner: string, career: Career, presence: Presence) {
    const { scope } = presence;
    const record = this.db
      .prepare(`INSERT INTO directory(id,owner,scope,name,face) VALUES(?,?,?,?,?)
     ON CONFLICT(owner) DO UPDATE SET name=excluded.name,face=excluded.face WHERE directory.scope=excluded.scope
     RETURNING id`)
      .get(randomUUID(), owner, scope, career.name, career.face);
    requireThat(record, 'Wrong pilot scope.');
    const id = String(record.id);
    this.live.set(id, presence);
    this.broadcast(scope);
    return id;
  }
  disconnect(id: string, ship: string, temporary = false) {
    const current = this.live.get(id);
    if (current ? current.ship !== ship : !temporary) return;
    const scope =
      current?.scope ?? this.db.prepare('SELECT scope FROM directory WHERE id=?').get(id)?.scope;
    this.live.delete(id);
    if (temporary) {
      const row = this.db
        .prepare("SELECT squad FROM directory WHERE id=? AND role='commander'")
        .get(id);
      if (row?.squad) this.dissolve(String(row.squad));
      this.db.prepare('DELETE FROM directory WHERE id=?').run(id);
    }
    if (typeof scope === 'string') this.broadcast(scope);
  }
  private dissolve(id: string) {
    this.db.prepare('UPDATE directory SET role=NULL WHERE squad=?').run(id);
    this.db.prepare('DELETE FROM squadrons WHERE id=?').run(id);
  }
  private permits(recipient: string, sender: string) {
    const row = this.queries.policy.get(recipient);
    return (
      row?.policy === 'open' ||
      (row?.policy === 'contacts' && !!this.queries.contact.get(recipient, sender))
    );
  }
  handle(
    id: string,
    action: SocialAction,
    career: Career,
    systems: readonly Pick<StarSystemDefinition, 'id' | 'stations'>[],
  ) {
    const state = this.list(id),
      me = state.pilots.find((p) => p.id === id),
      live = this.live.get(id);
    requireThat(me && live, 'No active pilot.');
    const { squad } = state;
    const cmd = action.request;
    const person =
      'target' in cmd ? state.pilots.find((p) => p.id === cmd.target && p.id !== id) : null;
    if (cmd.op === 'send') {
      requireThat(state.policy !== 'quiet', 'Enable radio first.');
      if (cmd.channel === 'direct')
        requireThat(person?.system && this.permits(person.id, id), 'Pilot unavailable.');
      if (cmd.channel === 'squad') requireThat(squad, 'No squadron.');
      const packet = {
        id: randomUUID(),
        from: id,
        name: me.name,
        face: me.face,
        channel: cmd.channel,
        text: cmd.text,
      };
      for (const [key, p] of this.live) {
        if (p.scope !== live.scope) continue;
        if (key !== id) {
          if (cmd.channel === 'system' && live.system !== p.system) continue;
          if (cmd.channel === 'squad' && !state.pilots.some((v) => v.id === key && v.role))
            continue;
          if (cmd.channel === 'direct' && key !== person?.id) continue;
          if (!this.permits(key, id)) continue;
        }
        p.send(packet);
      }
      return;
    }
    requireThat(state.revision === action.revision, 'Stale roster. Try again.');
    const officer = me.role === 'commander' || me.role === 'officer';
    switch (cmd.op) {
      case 'create': {
        requireThat(!squad, 'Leave the squadron first.');
        const group = randomUUID();
        requireThat(
          !this.db
            .prepare('SELECT id FROM squadrons WHERE scope=? AND tag=?')
            .get(live.scope, cmd.tag),
          'Squadron tag taken.',
        );
        this.db
          .prepare('INSERT INTO squadrons(id,scope,name,tag) VALUES(?,?,?,?)')
          .run(group, live.scope, cmd.name, cmd.tag);
        this.db.prepare("UPDATE directory SET role='commander',squad=? WHERE id=?").run(group, id);
        this.db.prepare('DELETE FROM invitations WHERE pilot=?').run(id);
        break;
      }
      case 'invite':
        requireThat(
          officer && squad && person?.system && this.permits(person.id, id),
          'Invitation denied.',
        );
        requireThat(
          !this.db.prepare('SELECT squad FROM directory WHERE id=?').get(person.id)?.squad,
          'Pilot already assigned.',
        );
        requireThat(
          Number(
            this.db.prepare('SELECT count(*) n FROM invitations WHERE pilot=?').get(person.id)?.n,
          ) < 12,
          'Invitation limit reached.',
        );
        this.db.prepare('INSERT OR IGNORE INTO invitations VALUES(?,?)').run(person.id, squad.id);
        break;
      case 'respond':
        requireThat(
          !squad && state.invites.some((i) => i.id === cmd.target),
          'Missing invitation.',
        );
        if (cmd.accept) {
          requireThat(
            Number(
              this.db.prepare('SELECT count(*) n FROM directory WHERE squad=?').get(cmd.target)?.n,
            ) < 16,
            'Squadron full.',
          );
          this.db
            .prepare("UPDATE directory SET squad=?,role='recruit' WHERE id=?")
            .run(cmd.target, id);
          this.db.prepare('DELETE FROM invitations WHERE pilot=?').run(id);
        } else
          this.db.prepare('DELETE FROM invitations WHERE pilot=? AND squad=?').run(id, cmd.target);
        break;
      case 'rank':
        requireThat(
          person?.role &&
            squad &&
            (me.role === 'commander' ||
              (officer && ranks.indexOf(person.role) < 2 && ranks.indexOf(cmd.role) < 2)),
          'Insufficient rank.',
        );
        if (cmd.role === 'commander')
          this.db.prepare("UPDATE directory SET role='officer' WHERE id=?").run(id);
        this.db
          .prepare('UPDATE directory SET role=?,revision=revision+1 WHERE id=?')
          .run(cmd.role, person.id);
        break;
      case 'leave':
        requireThat(squad, 'No squadron.');
        if (me.role === 'commander') {
          requireThat(
            !state.pilots.some((p) => p.id !== id && p.role),
            'Transfer command before leaving.',
          );
          this.dissolve(squad.id);
        } else this.db.prepare('UPDATE directory SET role=NULL,squad=NULL WHERE id=?').run(id);
        break;
      case 'rally': {
        const system = systems.find((s) => s.id === cmd.system);
        requireThat(
          officer &&
            squad &&
            system &&
            (!cmd.station || system.stations?.some((port) => port.id === cmd.station)),
          'Invalid rendezvous or rank.',
        );
        this.db
          .prepare('UPDATE squadrons SET system=?,station=?,mission=? WHERE id=?')
          .run(system.id, cmd.station ?? null, career.contract?.job ?? null, squad.id);
        break;
      }
      case 'contact':
        requireThat(person, 'Pilot unavailable.');
        if (cmd.add) {
          requireThat(state.contacts.length < 32, 'Contact limit reached.');
          this.db.prepare('INSERT OR IGNORE INTO contacts VALUES(?,?)').run(id, person.id);
        } else
          this.db.prepare('DELETE FROM contacts WHERE pilot=? AND contact=?').run(id, person.id);
        break;
      case 'policy':
        this.db.prepare('UPDATE directory SET policy=? WHERE id=?').run(cmd.policy, id);
    }
    this.db.prepare('UPDATE directory SET revision=revision+1 WHERE id=?').run(id);
  }
  publish(id: string) {
    const p = this.live.get(id);
    if (p) this.broadcast(p.scope);
  }
}
