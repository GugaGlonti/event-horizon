import {
  attacks,
  burstRecovery,
  type Firearm,
  firearms,
  type Injector,
  injectors,
  isSidearm,
  magazine,
} from '@/engine/characters/groundWeapons';
import { grenades, type Throwable } from '@/engine/characters/throwableTypes';
import { category, type Sector, sectors, wedges } from '@/engine/input/weaponWheel';
import { FLIGHT_STEP_CONFIG } from '@/engine/simulation/config';
import type { HangarVisit } from './hangarVisit';

const canister = 'M-6-25H6V-21H14V-16H-14V-21H-6Z M-14-13H14V16H-14Z M-14 19H14V24H-14Z';
const grenadeIcons: Record<Throwable, string> = {
  he: 'M-8-25H6V-20H21V-15H7V-10A18 18 0 1 1-8-10Z M-8-4V1H8V-4Z M-10 7V12H10V7Z',
  fire: `${canister} M-1-10Q1-2-5 1L-6-4C-17 18 16 17 7 0L5 4Q6-4-1-10Z`,
  emp: `${canister} M0-10H8L2-1H9L-5 13L-2 4H-9Z`,
  smoke: `${canister} M-9-8H-5V11H-9Z M-2-8H2V11H-2Z M5-8H9V11H5Z`,
  gravity:
    'M0-15A15 15 0 1 1 0 15A15 15 0 1 1 0-15Z M-25-3Q0-34 25-3Q0-24-25-3Z M-25 3Q0 34 25 3Q0 24-25 3Z',
  flash: `${canister} M0-11L3-2L12 1L3 4L0 14L-3 4L-12 1L-3-2Z`,
};
const shape = {
  top: 'M-7 9Q0 -7 7 9Q20 24 0 18Q-20 24 -7 9M-21 -10a5 8 -30 1 0 8 -4a5 8 -30 1 0 -8 4M-11 -16a5 8 -10 1 0 10 -2a5 8 -10 1 0 -10 2M1 -18a5 8 10 1 0 10 2a5 8 10 1 0 -10 -2M13 -14a5 8 30 1 0 8 4a5 8 30 1 0 -8 -4',
  left: 'M-27 -12h50v-3h4v3h4v12h-23l-4 9h-10l-2 12h-15l6 -21h-10z M-5 0l-1 6h8l2 -6z',
  right:
    'M-49 -4L-24 -2L-18 -7H-8V-10H-17V-16H5L13 -19V-8L5 -10H-3V-7H20V-3H43V-5H51V2H43V0H19V5H2V15H-8V5H-13L-17 16H-25L-22 3L-49 12Z',
  adrenaline: 'M3 -19H-7L-15 4H-3L-7 20L16 -6H4L12 -19Z',
  medshot: 'M-21 -13h11v-6h20v6h11v29h-42zM-4 -9v7h-7v7h7v7h8v-7h7v-7h-7v-7z',
} satisfies Record<Exclude<Sector, 'throwables'>, string>;

const injectorColors = { medshot: '#75f7a4', adrenaline: '#ffaa58' };

function InjectorIcon({ kind, remaining }: { kind: Injector; remaining: number }) {
  const color = injectorColors[kind];
  return (
    <g fill={color}>
      <circle
        r="24"
        fill="none"
        stroke={color}
        strokeWidth="2"
        pathLength="1"
        strokeDasharray={`${1 - remaining / injectors[kind].cooldown} 1`}
        transform="rotate(-90)"
      />
      <path d={shape[kind]} fillRule="evenodd" transform="scale(.8)" />
    </g>
  );
}

function EmptyIcon() {
  return (
    <g stroke="currentColor" strokeWidth="3" fill="none">
      <circle r="15" />
      <path d="M-11 11L11 -11" />
    </g>
  );
}

const silhouettes: Record<Firearm, string> = {
  pistol: shape.left,
  rifle: shape.right,
  patrol: 'M-39-12h43v4h34v8H-13l-6 19h-15l7-21h-12z',
  outlaw: 'M-40-14h17a13 13 0 0 1 21 5H40V0H-2Q-8 12-20 5L-28 20H-40L-32 0H-40Z',
  wasp: 'M-25-13h46v10h6v4H2V21H-9V2H-13L-16 14H-28L-22 0H-25Z',
  nova: 'M-34-12H-13L-6-18H16L28-9H34V4H23L14 10H-9V2H-17L-23 20H-35L-30 0H-34Z',
  scout: 'M-50 4L-30-6H-15V-14H10V-9H-10V-6H28V-3H52V1H20L14 6H2L-2 16H-13V3H-24L-48 12Z',
  raptor:
    'M-47-5H-21V-10H-9V-15H5V-10H30V-6H47V0H23L18 4H9L14 17H2L-4 3H-10L-16 15H-25L-20 2H-30L-47 10Z',
  cerberus: 'M-45 0L-24-9H45V-2H38V4H27V10H-2V4H-18L-21 17H-31L-28 6L-45 12Z',
  tempest: 'M-46-8H-30V-14H12V-9H32V-6H49V-2H27V2H49V6H13L5 16H-6L-3 5H-10L-13 12H-38L-46 6Z',
  vulcan: 'M-51-7H-32V-12H-15V-19H7V-11H26V-8H49V4H21V9H4V20H-23V3H-31L-51 9Z',
};
function comparison(id: Firearm) {
  const w = firearms[id];
  // The next discharge can only start on a fixed tick after recovery.
  const { fixedStep } = FLIGHT_STEP_CONFIG;
  const ticks = (time: number) => Math.ceil((time - 1e-8) / fixedStep);
  const cycle =
    fixedStep *
    (w.action === 'Burst'
      ? (ticks(w.interval) * 2 + ticks(burstRecovery)) / 3
      : ticks(w.interval) + ticks(w.charge));
  return [
    [
      'DAMAGE',
      w.fragments > 1 ? `${w.fragments} × ${w.damage}` : w.damage,
      Math.min(100, w.damage * w.fragments),
    ],
    ['RATE', `${Math.round(60 / cycle)} RPM`, Math.min(100, 6 / cycle)],
    ['ACCURACY', `${Number((w.spread * 1000).toFixed(2))} mrad`, 100 / (1 + w.spread * 500)],
    ['RANGE', `${w.effective} m`, w.effective / 3],
    ['DRAW', `${w.draw} s`, 35 / w.draw],
    ['RELOAD', `${w.reload} s`, 150 / w.reload],
    ['RECOIL', w.recoil, w.recoil * 50],
    ['MOVE', `${Math.round(100 * w.mobility)}%`, 100 * w.mobility],
  ] as const;
}
export function WeaponWheelHud({ visit }: { visit: HangarVisit }) {
  const { wheel, access } = visit;
  const gun = access.arsenal;
  const { loadout, bag } = gun;
  const ready = gun.throws.ready;
  const equipped = ready ? undefined : gun.equipped;
  const centered = wheel.sector === null;
  const grenadeId = centered && ready ? ready : wheel.grenade;
  const grenade = grenades[grenadeId];
  const preview = grenades[wheel.grenade];
  const count = bag.grenades[wheel.grenade];
  const sectorLabels: Record<Sector, string> = {
    top: 'CANINE MELEE',
    left: 'SIDEARM',
    right: 'LONGARM',
    medshot: injectors.medshot.name,
    adrenaline: injectors.adrenaline.name,
    throwables: preview.name,
  };
  const slot = category(wheel.sector);
  const medical = wheel.sector === 'medshot' || wheel.sector === 'adrenaline' ? wheel.sector : null;
  const current = equipped === 'melee' ? 'melee' : equipped ? bag.carried[equipped] : null;
  // Returning to center discards the preview for display without selecting a sector.
  const holstered = loadout.selected === 'melee' ? null : bag.carried[loadout.selected];
  const id = centered
    ? (current ?? holstered)
    : slot
      ? wheel.choice(slot)
      : wheel.sector === 'top'
        ? 'melee'
        : null;
  const compare = current && current !== 'melee' && id !== current ? comparison(current) : null;
  const browsing = wheel.browsing && access.inventoryAccess;
  const throwablePosition = wheel.position('throwables');
  const unarmed = !bag.carried.pistol && !bag.carried.rifle;
  return (
    <section
      data-weapon-wheel={wheel.sector ?? 'center'}
      aria-label="On-foot weapon selection"
      className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-space/75 font-mono uppercase text-phosphor"
    >
      <svg
        viewBox="0 0 600 600"
        className="size-[min(85vh,680px)]"
        role="img"
        aria-label="Weapon wheel"
      >
        <circle
          cx="300"
          cy="300"
          r="295"
          stroke="currentColor"
          opacity=".3"
          fill="none"
          strokeDasharray="1 9.297"
        />
        <circle cx="300" cy="300" r="157" fill="#051019" stroke="#48716b" />
        {sectors.map((sector, i) => {
          const wedge = wedges[i];
          if (!wedge) return null;
          const { angle, width } = wedge;
          const a = ((width - 1.6) * Math.PI) / 360;
          const point = (r: number, sign: number) =>
            `${300 + sign * r * Math.sin(a)} ${300 - r * Math.cos(a)}`;
          const throwing = sector === 'throwables';
          const hovered = wheel.sector === sector;
          const drug = sector === 'medshot' || sector === 'adrenaline' ? sector : null;
          const key = category(sector);
          const position = throwing
            ? throwablePosition
            : browsing && key
              ? wheel.position(key)
              : undefined;
          // Keep the entire label stack clear of the rim marks and inner circle.
          const x = 300 + 224 * Math.sin((angle * Math.PI) / 180);
          const y = position
            ? throwing
              ? 503
              : 240
            : 300 - 224 * Math.cos((angle * Math.PI) / 180);
          const iconScale = throwing ? 0.66 : position && key === 'rifle' ? 0.74 : 0.8;
          const item = key ? wheel.choice(key) : sector === 'top' ? 'melee' : null;
          const active = ready ? throwing : !!current && (key ?? item) === equipped;
          const subdued = active && !hovered && wheel.sector !== null;
          const disabled = throwing ? !count : drug ? !!gun.unavailable(drug) : !item && !browsing;
          const label = item && item !== 'melee' ? firearms[item].name : sectorLabels[sector];
          const info = throwing
            ? `${count} / ${preview.limit} IN STOCK`
            : drug
              ? bag[drug].doses +
                ' / 3' +
                (bag[drug].remaining ? ` · ${Math.ceil(bag[drug].remaining)} s` : ' DOSES')
              : key && item && item !== 'melee'
                ? `${magazine(loadout, item)} / ${loadout[key].reserve}`
                : key
                  ? 'NONE'
                  : 'CLOSE';
          return (
            <g
              key={sector}
              data-slot={throwing ? 'throwables' : (drug ?? key)}
              aria-current={active || undefined}
              fill="currentColor"
              className={hovered || active ? 'text-instrument' : 'text-phosphor'}
              opacity={subdued ? 0.78 : disabled && !hovered ? 0.57 : 1}
              textAnchor="middle"
            >
              <g transform={`rotate(${angle} 300 300)`}>
                <path
                  d={`M${point(286, -1)} A286 286 0 0 1 ${point(286, 1)} L${point(166, 1)} A166 166 0 0 0 ${point(166, -1)} Z`}
                  fill={hovered ? '#573919' : active ? '#38291a' : '#08191f'}
                  stroke="currentColor"
                  strokeWidth={hovered ? 3.5 : active ? 2 : 1.2}
                />
                {position && (
                  <g fill="none" stroke="currentColor" strokeLinecap="round">
                    {Array.from({ length: position.total }, (_, n) => {
                      const highlighted = position.index === n;
                      const half = (throwing ? 6 : 10) * (highlighted ? 1.5 : 1);
                      const rim = 300 - Math.sqrt(275 ** 2 - half ** 2);
                      // Advance down both sides and left to right across the bottom.
                      const turn = ((n + 0.5) / position.total - 0.5) * (width - 10);
                      return (
                        <path
                          key={turn}
                          transform={`rotate(${key === 'rifle' ? turn : -turn} 300 300)`}
                          d={`M${300 - half} ${rim} A275 275 0 0 1 ${300 + half} ${rim}`}
                          strokeWidth={highlighted ? 9 : 3}
                          opacity={highlighted ? 1 : 0.54}
                        />
                      );
                    })}
                  </g>
                )}
              </g>
              <g transform={`translate(${x} ${y})`}>
                <g transform="translate(0 -10) scale(.875)">
                  {drug ? (
                    <InjectorIcon kind={drug} remaining={bag[drug].remaining} />
                  ) : key && !item ? (
                    <EmptyIcon />
                  ) : (
                    <path
                      fill={throwing ? preview.color : 'currentColor'}
                      d={
                        throwing
                          ? grenadeIcons[wheel.grenade]
                          : item && item !== 'melee'
                            ? silhouettes[item]
                            : shape[sector]
                      }
                      fillRule="evenodd"
                      transform={`scale(${iconScale})`}
                    />
                  )}
                </g>
                <text y={throwing ? 19 : 29} letterSpacing="1.5" fontSize="13" fontWeight="bold">
                  {label.toUpperCase()}
                </text>
                <text y={throwing ? 34 : 44} fontSize="13">
                  {info}
                </text>
                {position && (
                  <text y={throwing ? 56 : 66} fontSize="15" fontWeight="bold" letterSpacing="0.6">
                    {`< ${position.index + 1} of ${position.total} >`}
                  </text>
                )}
              </g>
            </g>
          );
        })}
        <g textAnchor="middle" fill="currentColor">
          {wheel.sector === 'throwables' || (centered && ready) ? (
            <g fontSize="14" data-throwable={grenadeId}>
              <path
                d={grenadeIcons[grenadeId]}
                transform="translate(300 193) scale(1.21)"
                fill={grenade.color}
                fillRule="evenodd"
              />
              <text x="300" y="249" fontWeight="bold" fontSize="23" fill={grenade.color}>
                {grenade.name.toUpperCase()}
              </text>
              <text x="300" y="268" letterSpacing="1.5">
                {bag.grenades[grenadeId]} / {grenade.limit} IN STOCK
              </text>
              <text x="300" y="297" fontSize="17">
                {grenade.effect.toUpperCase()}
              </text>
              <path d="M257 314v39M343 314v39" stroke="#48716b" />
              <g fontSize="12" letterSpacing="1" opacity=".8">
                <text x="214" y="326">
                  TRIGGER
                </text>
                <text x="300" y="326">
                  RADIUS
                </text>
                <text x="386" y="326">
                  DURATION
                </text>
              </g>
              <g fontSize="16" fontWeight="bold">
                <text x="214" y="348">
                  {grenade.fuse ? `${grenade.fuse} s FUSE` : 'IMPACT'}
                </text>
                <text x="300" y="348">
                  {grenade.radius} m
                </text>
                <text x="386" y="348">
                  {grenade.duration ? `${grenade.duration} s` : 'INSTANT'}
                </text>
              </g>
              <text x="300" y="387">
                {centered
                  ? 'READY'
                  : !throwablePosition
                    ? 'OUT OF STOCK'
                    : throwablePosition.total > 1
                      ? 'SCROLL TO CYCLE'
                      : 'LAST TYPE IN STOCK'}
              </text>
              <text x="300" y="409" className="text-instrument">
                {centered
                  ? 'RELEASE TAB TO KEEP'
                  : count
                    ? 'RELEASE TO READY'
                    : 'RESTOCK AT ARMORY'}
              </text>
            </g>
          ) : medical ? (
            <>
              <g transform="translate(300 194) scale(1.32)" data-center-icon={medical}>
                <InjectorIcon kind={medical} remaining={bag[medical].remaining} />
              </g>
              <text x="300" y="253" fontWeight="bold" fontSize="23" fill={injectorColors[medical]}>
                {injectors[medical].name.toUpperCase()}
              </text>
              <text x="300" y="271" fontSize="14">
                {bag[medical].doses} / 3 DOSES · {injectors[medical].application.toFixed(1)} s
              </text>
              <text x="300" y="301" fontSize="16">
                {medical === 'medshot' ? '+50 HP' : 'SPRINT +30% · 15 s'}
              </text>
              <text x="300" y="324" fontSize="13">
                {medical === 'medshot'
                  ? `HEALTH ${Math.ceil(gun.health)} / 100`
                  : 'HANDLING +25% · MELEE +25%'}
              </text>
              <text x="300" y="351" fontSize="13">
                {bag[medical].remaining
                  ? `${bag[medical].remaining.toFixed(1)} s LEFT`
                  : `${injectors[medical].cooldown} s COOLDOWN`}
              </text>
              <text x="300" y="391" fontSize="15" className="text-instrument">
                {gun.unavailable(medical).toUpperCase() || 'RELEASE TO INJECT'}
              </text>
            </>
          ) : !id ? (
            <>
              <g
                transform="translate(300 207) scale(1.67)"
                className="text-instrument"
                data-center-icon="empty"
              >
                <EmptyIcon />
              </g>
              <text y="255" x="300" fontSize="12" letterSpacing="3">
                {browsing ? 'COLLECTION' : 'GROUND COMBAT'}
              </text>
              <text y="301" x="300" className="text-instrument" fontWeight="bold" fontSize="23">
                {slot
                  ? slot === 'pistol'
                    ? 'NO SIDEARM'
                    : 'NO LONGARM'
                  : unarmed
                    ? 'NO FIREARMS'
                    : 'HOLSTERED'}
              </text>
              <text y="335" x="300" fontSize="14">
                {slot
                  ? browsing
                    ? slot === 'pistol'
                      ? 'No holster'
                      : 'No longarm mount'
                    : 'Equip at shop or ship'
                  : 'Move to select'}
              </text>
              <text y="370" x="300" fontSize="12">
                {slot && browsing && bag.carried[slot]
                  ? 'RELEASE TAB TO UNEQUIP'
                  : 'Release Tab to keep'}
              </text>
            </>
          ) : (
            <>
              <path
                data-firearm={id === 'melee' ? undefined : id}
                d={id === 'melee' ? shape.top : silhouettes[id]}
                transform="translate(300 181) scale(1.15)"
                fillRule="evenodd"
                className="text-instrument"
                fill="currentColor"
              />
              <text y="229" x="300" fontSize="21" fontWeight="bold" className="text-instrument">
                {id === 'melee' ? sectorLabels.top : firearms[id].name.toUpperCase()}
              </text>
              {id === 'melee' ? (
                <>
                  <text x="300" y="247" fontSize="13">
                    HOLD TO CHARGE
                  </text>
                  {Object.entries(attacks).map(([name, spec], i) => (
                    <g key={name} fontSize="14" transform={`translate(0 ${280 + i * 28})`}>
                      <text x="202" textAnchor="start">
                        {name.toUpperCase()}
                      </text>
                      <text x="398" textAnchor="end">
                        {spec.damage} HP · {spec.cooldown} s
                      </text>
                    </g>
                  ))}
                </>
              ) : (
                <>
                  <text x="300" y="247" fontSize="12">
                    {firearms[id].energy} · {firearms[id].action} · {magazine(loadout, id)} /{' '}
                    {loadout[isSidearm(id) ? 'pistol' : 'rifle'].reserve}
                  </text>
                  {comparison(id).map(([label, value, width], i) => (
                    <g key={label} fontSize="12" transform={`translate(0 ${265 + i * 17})`}>
                      <text textAnchor="start" x="189">
                        {label}
                      </text>
                      <text textAnchor="end" x="410">
                        {value}
                      </text>
                      <path d="M259 -4h73" stroke="#254348" strokeWidth="5" />
                      <rect x="259" y="-6.5" height="5" width={width * 0.73} />
                      {compare && (
                        <rect
                          className="text-instrument"
                          x={259 + (compare[i]?.[2] ?? 0) * 0.73}
                          y="-10"
                          height="12"
                          width="2"
                        />
                      )}
                    </g>
                  ))}
                  {compare && (
                    <text x="300" y="404" className="text-instrument" fontSize="11">
                      ┃ EQUIPPED
                    </text>
                  )}
                </>
              )}
              {centered && (
                <text x="300" y="404" className="text-instrument" fontSize="12">
                  {current ? 'EQUIPPED' : 'HOLSTERED'}
                </text>
              )}
              <text x="300" y="423" fontSize="12">
                {centered
                  ? 'RELEASE TAB TO KEEP'
                  : id === current
                    ? 'DRAWN'
                    : slot && bag.carried[slot] !== id
                      ? 'RELEASE TO EQUIP'
                      : 'RELEASE TO DRAW'}
              </text>
            </>
          )}
        </g>
      </svg>
      <p className="bg-space/90 px-4 py-1 text-xs tracking-widest">
        Move to select · {browsing ? 'Scroll to switch · Choose None to unequip' : 'Carried gear'} ·
        Esc cancel
      </p>
    </section>
  );
}

export function RifleScope({ visit }: { visit: HangarVisit }) {
  const gun = visit.access.arsenal;
  return (
    <section
      className="absolute inset-0 grid place-items-center overflow-hidden"
      aria-label="Rifle scope"
    >
      <div className="relative size-[86vh] rounded-full border-4 border-black bg-transparent shadow-[0_0_0_100vw_#02070b,inset_0_0_6vh_#000b]">
        <svg
          aria-hidden="true"
          viewBox="-250 -250 500 500"
          className="size-full text-black"
          fill="none"
          stroke="currentColor"
        >
          <path d="M-250 0h242M8 0h242M0 -250v242M0 8v242" strokeWidth=".8" />
          <path d="M-250 0h100M150 0h100M0 150v100" strokeWidth="4" />
          {Array.from({ length: 20 }, (_, i) => {
            const a = i % 2 === 0 ? 4 : 8;
            const t = (i + 1) * 10;
            return (
              <path
                key={t}
                d={`M${t} -${a}v${2 * a}M-${t} -${a}v${2 * a}M-${a} ${t}h${2 * a}M-${a} -${t}h${2 * a}`}
              />
            );
          })}
          <circle r="2" fill="#ffb439" strokeWidth=".7" />
        </svg>
        <div className="absolute inset-x-0 bottom-[14%] text-center text-sm tracking-widest text-phosphor">
          <span className="bg-space/90 px-3 py-1">
            {visit.zoom}× · {visit.sight.hasTarget ? `${Math.round(visit.sight.distance)} M` : '—'}{' '}
            · {gun.loaded} / {gun.ammo.reserve}
          </span>
        </div>
      </div>
    </section>
  );
}
