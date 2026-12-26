import { carrier } from '@/engine/combat/capital';
import { board, type Career, type Faction, type Good, roster, weight } from './career';
import type { FleetContext } from './fleetOperations';
import type { FleetCommand, FleetProfile } from './fleetTypes';
import { MAX_CREDITS as limit } from './fleetTypes';
import { activeShip, fitFor, fitStats } from './shipFit';

type Dock = NonNullable<FleetContext['dock']>;
export const commodities = {
  ore: { name: 'Titanium ore', base: 260 },
  grain: { name: 'Sungrain', base: 140 },
  circuits: { name: 'Logic cores', base: 590 },
  medicine: { name: 'Antivirals', base: 400 },
};
const markets: Record<Dock['trade'], { faction: Faction; exports: Good; needs: Good }> = {
  industrial: { faction: 'foundry', exports: 'ore', needs: 'circuits' },
  orbital: { faction: 'accord', exports: 'circuits', needs: 'ore' },
  surface: { faction: 'accord', exports: 'grain', needs: 'medicine' },
  research: { faction: 'survey', exports: 'medicine', needs: 'grain' },
  trading: { faction: 'foundry', exports: 'circuits', needs: 'grain' },
};
export function quote(trade: Dock['trade'], good: Good, career: Career) {
  const market = markets[trade];
  const multiplier = market.exports === good ? 0.7 : market.needs === good ? 1.45 : 1;
  const price = commodities[good].base * multiplier;
  const discount = Math.min(0.09, 0.01 * career.reputation[market.faction]);
  return { buy: Math.ceil(price * (1.09 - discount)), sell: Math.floor(price * 0.92), market };
}

export function recordBalance(profile: FleetProfile, delta: number, label: string) {
  if (!delta) return;
  profile.career.ledger.unshift({
    sequence: (profile.career.ledger[0]?.sequence ?? 0) + 1,
    label,
    delta,
    balance: profile.credits,
  });
  profile.career.ledger.length = Math.min(16, profile.career.ledger.length);
}
export function visit(c: Career, system: string) {
  c.jumps++;
  if (!c.discoveries.includes(system) && c.discoveries.length < 64) c.discoveries.push(system);
  if (c.freightSystem) c.freightSystem = system;
  if (c.contract?.destination === system && ['survey', 'courier'].includes(c.contract.job))
    c.contract.progress = 1;
}
export function finishContract(profile: FleetProfile, result: 'paid' | 'cancelled' | 'lost') {
  const c = profile.career;
  if (!c.contract) return;
  const ship = activeShip(profile);
  delete ship.parcel;
  if (!weight(ship.goods)) delete c.freightSystem;
  c.history.unshift({
    sequence: (c.history[0]?.sequence ?? 0) + 1,
    job: c.contract.job,
    result,
    system: c.contract.destination,
  });
  c.history.length = Math.min(12, c.history.length);
  c.contract = null;
}
export function battleCredit(
  profile: FleetProfile,
  kills: number,
  outcome?: 'won' | 'lost' | 'strike',
  system?: string,
) {
  const c = profile.career;
  const contract = c.contract;
  c.kills += kills;
  if (
    contract &&
    system &&
    !contract.progress &&
    ((kills > 0 && ['salvage', 'bounty'].includes(contract.job)) ||
      (outcome && ['assault', 'defense'].includes(contract.job)))
  )
    contract.destination = system;
  if (contract?.job === 'bounty') contract.progress = Math.min(2, contract.progress + kills);
  if (outcome === 'won' || outcome === 'strike') {
    c.victories++;
    if (system) c.evacuation = system;
  }
  if (
    contract &&
    (contract.job === 'defense' || contract.job === 'assault') &&
    outcome &&
    !contract.progress
  ) {
    if (outcome === 'lost' || (contract.job === 'assault' && outcome !== 'strike'))
      finishContract(profile, 'lost');
    else contract.progress = 1;
  }
  const current = activeShip(profile);
  if (
    kills > 0 &&
    current.status === 'deployed' &&
    contract?.job === 'salvage' &&
    !contract.progress
  ) {
    current.goods ??= {};
    const goods = current.goods;
    goods.ore = (goods.ore ?? 0) + 1;
    if (fitStats(fitFor(profile, current)).error) goods.ore--;
    else {
      contract.progress = 1;
      c.freightSystem = system ?? contract.destination;
    }
  }
}

export function destination(system: string) {
  return system === 'solara' ? 'vesper' : 'solara';
}
/** Jump progress alone never completes a physical delivery. Shared with the claim controls. */
export function deliveryRequirement(profile: FleetProfile, dock: FleetContext['dock']) {
  const task = profile.career.contract;
  if (!task) return;
  const ship = activeShip(profile);
  if (task.job === 'courier' || task.job === 'rescue') {
    if (!ship.parcel || dock?.site.systemId !== task.destination || dock.site.stationId === carrier)
      return `Bring the ${task.job === 'courier' ? 'parcel' : 'medical pod'} to a permanent port in ${task.destination}.`;
  } else if (task.job === 'salvage' && (!dock || !ship.goods?.ore)) {
    return 'Return one tonne of ore to a port.';
  }
}
export function operation(
  profile: FleetProfile,
  command: FleetCommand,
  context: FleetContext,
): { ok: boolean; message: string } | undefined {
  const c = profile.career;
  const current = activeShip(profile);
  const dock = context.dock;
  const ok = (message: string) => ({ ok: true, message });
  const fail = (message: string) => ({ ok: false, message });
  const system = dock?.site.systemId ?? context.systemId;
  if (
    c.freightSystem &&
    c.freightSystem !== system &&
    (command.kind === 'trade' || command.kind === 'settle')
  )
    return fail(`Redeploy your cargo at ${c.freightSystem}.`);
  switch (command.kind) {
    case 'identity':
      c.name = command.name;
      c.face = command.face;
      c.affiliation = command.affiliation;
      return ok('Pilot record updated.');
    case 'order':
      if (!c.wing) return fail('Recruit an escort first.');
      c.order = command.order;
      return ok(`${roster[c.wing].name} acknowledged ${c.order}.`);
    case 'wing':
      if (!dock || current.status !== 'deployed')
        return fail('Recruit or release pilots at a port.');
      if (command.pilot === c.wing) return fail('That is your current assignment.');
      if (command.pilot) {
        if (profile.credits < 650) return fail('The retainer costs 650 CR.');
        profile.credits -= 650;
      }
      c.wing = command.pilot;
      c.order = 'escort';
      return ok(c.wing ? `${roster[c.wing].name} will join in clear space.` : 'Escort released.');
    case 'trade': {
      if (!dock || current.status !== 'deployed') return fail('Land at a port before trading.');
      const { good, units, side } = command;
      const rates = quote(dock.trade, good, c);
      current.goods ??= {};
      const stock = current.goods;
      const have = stock[good] ?? 0;
      const cost = rates[side] * units;
      if (side === 'buy') {
        if (profile.credits < cost) return fail('Insufficient credits.');
        stock[good] = have + units;
        const error = fitStats(fitFor(profile, current)).error;
        if (error) return fail(error);
        profile.credits -= cost;
        c.freightSystem = dock.site.systemId;
      } else {
        if (have < units) return fail('Not enough cargo aboard.');
        if (profile.credits + cost > limit) return fail('Account limit reached.');
        stock[good] = have - units;
        profile.credits += cost;
        if (!weight(stock) && !current.parcel) delete c.freightSystem;
      }
      return ok(
        (side === 'buy' ? 'Loaded ' : 'Sold ') +
          units +
          ' t of ' +
          commodities[good].name +
          ' · ' +
          cost +
          ' CR',
      );
    }
    case 'contract': {
      if (!system || current.status !== 'deployed') return fail('No live deployment.');
      if (c.contract) return fail('Finish your current contract first.');
      const job = command.job;
      if (context.interstellar === false && (job === 'courier' || job === 'survey'))
        return fail('This assignment requires interstellar flight.');
      if (job === 'courier' || job === 'rescue') {
        if (job === 'rescue') {
          if (dock?.site.stationId !== carrier || c.evacuation !== system)
            return fail('Earn a rescue assignment in this system and land on Daybreak.');
          delete c.evacuation;
        }
        if (!dock) return fail('Pick up sealed freight at a port.');
        current.parcel = true;
        const error = fitStats(fitFor(profile, current)).error;
        if (error) return fail(error);
        c.freightSystem = system;
      }
      if (job === 'assault' && !c.victories)
        return fail('Win an escort battle to unlock assault duty.');
      c.contract = {
        job,
        destination: job === 'courier' || job === 'survey' ? destination(system) : system,
        progress: 0,
      };
      return ok(`${board[job].title} accepted.`);
    }
    case 'abandon':
      if (!c.contract) return fail('No contract.');
      finishContract(profile, 'cancelled');
      return ok('Contract cancelled.');
    case 'settle': {
      if (!c.contract || current.status !== 'deployed') return fail('No active contract.');
      const { job, progress } = c.contract;
      const offer = board[job];
      if (progress < offer.goal) return fail('Objective incomplete.');
      const blocked = deliveryRequirement(profile, dock);
      if (blocked) return fail(blocked);
      if (job === 'salvage' && current.goods?.ore) current.goods.ore--;
      if (profile.credits + offer.reward > limit) return fail('Account limit reached.');
      profile.credits += offer.reward;
      c.reputation[offer.faction]++;
      c.completed++;
      finishContract(profile, 'paid');
      return ok(`Contract paid · ${offer.reward} CR`);
    }
  }
}
