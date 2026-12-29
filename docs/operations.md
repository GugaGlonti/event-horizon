# Pilot operations · Combined milestones 10–12

This is a playable slice that extends the existing Main game, Shipyard Laboratory and asset range.
The earlier Port Helios, lighting and hyperspace milestones keep their original numbers.
The controls below use a desktop browser. Open **Esc → Operations**. Game time continues online.

## A flight to try

1. Choose Main. For shared flight, connect in Multiplayer with the persistent fleet option
   before editing your pilot. In Pilot, save a callsign, portrait and affiliation. The local
   offline save is separate. A guest without a fleet has no career or radio directory.
   In solo Main, **Customize pilot** in the Pilot panel opens the standing and seated
   fitting preview. See [walking at a port](flight-manual.md#walking-at-a-port).
2. Open **M** and select Solara Orbital. Close the chart and use **Tab** to engage autopilot.
   In Exchange, inspect the export and import lines. Buying and selling at the same port costs
   money. An orbital port sells logic cores at 451 CR to a new pilot. Industry pays 787 CR.
   Leave room for sealed freight. Cargo, equipment and ballast share the fitted capacity.
3. At a port, hire one of four companions for 650 CR. Escort screens within 850 m, guard
   closes that to 450 m and intercept attacks your hostile target or searches within 1.9 km.
   Regroup calls the wing back. A damaged companion retreats below 25% hull. The wing
   deploys in clear space, stands down near facilities and rejoins in the destination
   system. Loss puts the wing on a 45-second recovery timer.
4. Take **Daybreak escort**. Take off with Tab, then use **M → Galaxy** to jump to Vesper.
   Wait for the exit, press **G** to brake into Combat. In clear space use
   **Task force → Answer fleet call**. Choose 2–7 enemy fighters before calling.
   A system supports one battle. Existing hostiles, nearby facilities, atmosphere,
   the entity cap or a leased recovery deck can prevent launch.
5. Aim at Halberd, press **N** and fire with **Space**. Stay within 3 km of the initial
   carrier position. A successful defense requires Combat participation and damage to a
   hostile. A spectator gets no victory. The fight ends on capital loss or after 110 seconds.
   After victory, let Daybreak brake, then use Tab near it for one of two external decks.
   Use Contracts to claim the reward. A surviving contributor can then take **Lifeboat run**
   from Patch in Exchange. Leave the carrier, return to Sublight with G if necessary, and
   deliver the patient at a permanent port in the same system.
6. Refit, replenish consumables or trade. A ship loss removes its freight and fails the
   active job. Insurance and the existing starter recovery remain available. Unload before
   switching hulls. A temporary carrier cannot warehouse ships or sell commodities.

### Contracts

One active contract per pilot. The log holds 12 outcomes and the credit ledger 16 changes.
Rank is based on kills, jumps, settled contracts and fleet victories. Every settled job
adds one point with its sponsor. Each point reduces the corresponding market's purchase
markup by one percentage point up to nine. Choosing an affiliation does not grant discounts.

| Job               | Sponsor           | Condition                                                                        |    CR |
| ----------------- | ----------------- | -------------------------------------------------------------------------------- | ----: |
| Cold chain        | Pip / Accord      | Load a sealed tonne, jump and deliver at a permanent port in the marked system   | 1,800 |
| Chart the relay   | Juniper / Survey  | Reach the marked system by hyperspace and claim from flight                      |   900 |
| Clear the lane    | Latch / Accord    | Two attributed patrol or raid kills, excluding practice ships                    | 1,400 |
| Reclaim the wreck | Crowbar / Foundry | A fresh kill recovers one tonne of ore if it fits. Surrender one tonne at a port |   850 |
| Daybreak escort   | Voss / Accord     | Survive and contribute to a fleet victory                                        | 2,600 |
| Cut the spear     | Sable / Foundry   | Requires a prior win and the killing blow on Halberd during a victory            | 3,200 |
| Lifeboat run      | Patch / Survey    | One recovery assignment per victory, from carrier to permanent port              | 1,300 |

The solo [Story & Missions lab](playtesting/README.md#carrier-noise) also offers
one-time work by radio. Accepting **Carrier noise** occupies the same job slot
as a contract. Use Story to abandon it or replay a completed transmission.
Repeatable work stays in Contracts. Declining a signal leaves the slot free.

Orbital and trading markets export logic cores, industry exports ore, research exports
antivirals and surface ports export sungrain. An export is priced at 70% of base and
a local need at 145% before spread. Commodities are per-hull cargo. A courier parcel or
medical pod uses one tonne and cannot be sold. The survey and courier routes point from
Solara to Vesper or back to Solara from other systems. Salvage is automatic and contract
gated. It competes with purchased goods for hold space and can be sold instead of delivered.

### Flying together

Create a squadron with a name and a 2–5 character tag. Select a connected pilot, invite
them and let them accept or decline. Commanders can transfer command or assign officers.
Officers may manage recruits and pilots. The last member can dissolve a squad by leaving.
Transfer command first if others remain. A squad holds up to 16 pilots. The directory
prioritizes members and 32 saved contacts within a 128-pilot view. A pilot can have
12 pending invitations. Contacts are one-way.

Share a system, optional port and current contract type through **Share rally & contract**.
Each pilot plots the jump and accepts a personal contract. Squad tags identify friendly
pilots. Squadmates are excluded from weapon locks and direct gun traces.
Use global, system, squad or direct radio. Global is scoped to the current realm and pool.
The permission choices are open, contacts and quiet. Text is limited to 180 characters,
one message per second. The last 40 lines are local to the live session.

## Data ownership and migration

- Use the existing Node 22 SQLite authority. Back up the database with a consistent SQLite
  backup before upgrading. The server applies the version 1 → 2 migration inside a transaction.
  This adds public identities, contacts, invitations and squadrons. Older private fleets parse
  with a default career. Unsupported database versions fail at startup. Restore a backup with
  the server stopped if reverting to an older server. Node still labels node:sqlite experimental.
- One active lease per pilot, 30-second expiry. Multiplayer bearer credentials remain in the
  browser's endpoint-scoped fleet storage. Public UUIDs are separate from credential digests.
  Use a trusted endpoint. Clearing local storage can lose access to the profile.
- The server validates request shapes, revisions, the live hull, station occupancy, hold
  capacity, objective state and funds. The existing transaction atomically saves the profile
  and a receipt for each successful mutation. The newest 128 successful revisions are retained.
  Older revisions cannot repurchase or repay. Replays return the current profile. Combat
  events, destination admission and actual berths feed progress. Loaded freight pins direct
  admission to its current system. Server-issued travel moves the freight with its owner.
- Squadron mutations have their own revisions and rank checks. Presence, chat, input,
  encounter state, projectiles and temporary decks are transient. SQLite supports one
  authority process here. Independent servers do not synchronize their live directories.
- Offline Main is browser-local and editable by its owner. No offline credits or inventory
  upload to multiplayer. Test fleets are disposable and use a separate loopback store.
  The offline fleet record also keeps the fitting and supported P-8 berth and walking
  position. The local adapter removes those fields before validating the shared profile.
  The workshop terminal uses the existing fleet transaction and ledger.
  Browser verification uses fresh contexts and a separate local database for Main.

## Models and character workflow

The six factions in `public/assets/characters` each have 16 named characters, for a total of
96 profiles and 1,248 WebPs. Run `npm run characters:sync` to validate the folder links,
format and animation flags and rebuild `src/engine/fleet/roster.json` and the
[character tracker](character-tracker.html). Keep profile IDs unique across factions.
The flight UI uses stills in lists, a selected idle portrait and situational talking clips,
with still fallbacks for reduced motion. In a development fleet lab the Pilot controls also
preview expression, speech, idle and laughter. Species and economic allegiance are independent.
The pilot ID combines an animated portrait with a separate vector faction badge from
`Insignia.tsx`. See the [source notes](../public/assets/characters/README.md).
No new third-party art or independent relicensing of these portraits is included.

Daybreak and Halberd are original procedural Blender models under the repository license.
Their editable scenes live in assets-source/editable, with recipes in assets-source/capitals.py.
Use the [shared Blender pipeline](asset-pipeline.md), including the asset showroom, for revisions.
The generator writes the editable copy to `.asset-work/<id>/<id>.blend` with `--blend`.
Review it before copying it into `assets-source/editable`. The Python recipe remains the
source for procedural regeneration. The tool check found Blender 5.3.1 and Basis Universal.
Optional ImageMagick and system FFmpeg were unavailable and unnecessary for these hulls.

```sh
npm run assets:doctor
npm run assets:generate -- capital --max-texture=512 --blend
npm run assets:validate
```

| Vessel         | Overall metres X/Y/Z | LOD triangles           | Export bytes | Production bytes |
| -------------- | -------------------- | ----------------------- | -----------: | ---------------: |
| CV-72 Daybreak | 134 / 56 / 203       | 15,868 / 13,244 / 6,236 |    4,266,672 |        1,100,116 |
| DD-19 Halberd  | 90 / 49 / 145        | 12,476 / 10,548 / 6,084 |    3,475,188 |          799,184 |

The carrier has two recovery decks, a dorsal island and launch corridors. The destroyer has
an armored spine and split bow. Combat uses central spheres for these long
hulls, so extreme ends of the visual model extend past collision. Hull hits are classified
in local space. Dorsal hits degrade batteries, stern hits degrade drive thrust and the
remaining hull sector feeds the generator. Gun cadence slows, then stops. Destroying the
generator drains shielding. Turrets alternate anti-ship shots and nearby fighter defense.
Escorts use regular flight and AI. Two raiders press Daybreak while a guard presses Halberd.
A reinforcement wave attempts to join at 14 seconds, subject to clearance and entity limits.

## Verification recipes

Use a fresh non-production database. These are separate processes. The default development
mode disables hot reloading. Restart both processes after source changes.

```sh
mkdir -p test-results/universe
SERVER_TEST_REALMS=true SERVER_FLEET_DB=test-results/universe/fleet.sqlite SERVER_PORT=43923 npm run server
VITE_MULTIPLAYER_URL=ws://127.0.0.1:43923 npm run dev -- --port 43921 --strictPort
```

Set PLAYWRIGHT_MODULE to the installed Playwright module and CHROME_EXECUTABLE to a
local desktop Chrome executable as in [playtesting](playtesting/README.md).
The third argument to verify:operations picks the replay. Use **crew** for speech and reduced
motion, **surface** for a Port Helios approach and purchase, **market** for docking
and reload, **survey** for a paid jump, **freight** for
a mixed load of vaccines and logic cores from Solara to Vesper, **journey** for a
continuous trade, recruitment, travel, battle and reward flight, **battle** for orbital
combat, **stress** for the maximum screen without player fire and **social** for two
independent browser contexts on the real server. Output goes to the second argument.
Run timing cases individually, with other load stopped.

```sh
npm run verify:operations -- http://127.0.0.1:43921 test-results/universe battle
npm run assets:benchmark -- http://127.0.0.1:43921 test-results/universe/capitals capital
BENCH_PATROL_COUNT=5 BENCH_REALM=combat-arena BENCH_SCENARIO=arena node scripts/playtestRealms.mjs http://127.0.0.1:43921 benchmark test-results/universe/after
LOAD_FLEETS=true npm run test:load -- 2 8 16
LOAD_DAYBREAK=true npm run test:load -- 2 8 16
LOAD_DAYBREAK=true LOAD_LATENCY_MS=40 LOAD_SECONDS=60 npm run test:load -- 16
npm run benchmark:fleet
npm run test:integration
npm run lint
npm run build
npm run test
```

## Measurements

Apple M2 Pro, 32 GiB, macOS, 12 logical processors. Chrome 159 with ANGLE Metal.
The matched Arena runs used High in development, 1920 × 1080 CSS, emulated device
scale 1.5 and graphics preset DPR 1. The five-ship patrol ran for 60 seconds after
warmup. The baseline was revision 656950b. The comparison was recorded during integration,
before the final artwork and deck refinements. GPU timer queries were unavailable.

| Patrol          |   FPS | p50 / p95 / p99 ms | Long frames | Peak draws / triangles | JS heap bytes |
| --------------- | ----: | ------------------ | ----------: | ---------------------- | ------------: |
| Baseline        | 59.92 | 16.7 / 17.6 / 18.4 |           4 | 70 / 51,026            |    92,011,263 |
| With operations | 59.88 | 16.7 / 18.3 / 18.8 |           5 | 70 / 50,974            |    89,343,073 |

The average was similar. Tail latency rose. These single runs cannot establish the cause.
The new engagement has no like-for-like baseline. Its first Pelagos orbit run including
screenshots averaged 59.30 FPS over 30 seconds. A separate 60-second run reached ten hostiles,
154 sampled draws and 167,773 triangles, averaging 59.25 FPS. The undefended carrier fell
about 42 seconds in, so that interval includes quieter flight. Frame samples in these runs
use browser animation timestamps. They are distinct from the Arena's renderer telemetry.

The final Pelagos runs used both revised hulls at 1920 × 1080 CSS and emulated scale 1.5.
The escort replay took screenshots while fighting, won, recovered, claimed and undocked.
The stress replay withheld player fire and reached ten hostiles. Daybreak fell between
the 44 and 47 second samples. Both windows include flight after combat. Draw and triangle
peaks are sampled every 2.2 seconds. Neither run logged browser errors.

| Final replay | Seconds |   FPS | p50 / p95 / p99 ms | Peak draws / triangles |
| ------------ | ------: | ----: | ------------------ | ---------------------: |
| Escort       |      30 | 59.34 | 16.7 / 16.8 / 33.3 |          146 / 168,416 |
| Stress       |      60 | 59.44 | 16.7 / 16.8 / 16.8 |          156 / 179,597 |

The final models each used six draws at LOD0, three textures and an estimated 0.167 MiB
of textures in the asset lab. Local load/decode times were 10.3/70 ms for Daybreak
and 10/68 ms for Halberd. These figures exclude isolated GPU upload timing.

### Local multiplayer

Node 22.20.0. Ten seconds each with server and real Colyseus bots sharing one process,
zero artificial latency, 30 Hz authority. Payload rates are binary per-client KiB/s,
excluding transport headers. CPU is percent of one core. Memory includes clients.
Daybreak started with seven raiders. The reinforcement wave occurs after this window.
The harness received 398 / 1,600 / 3,200 snapshots with capital sections respectively.

| Run           | Pilots |    Hz | Mean / max tick ms | Overruns | Down / up    | p95 input ack ms | CPU % | RSS MiB |
| ------------- | -----: | ----: | ------------------ | -------: | ------------ | ---------------: | ----: | ------: |
| Patrol before |      2 | 29.89 | 3.06 / 11.77       |        0 | 212 / 5.4    |               41 |  20.2 |   171.4 |
| Patrol after  |      2 | 29.99 | 3.75 / 13.93       |        0 | 213.1 / 5.4  |               38 |  21.7 |   174.5 |
| Daybreak      |      2 | 29.90 | 3.74 / 10.54       |        0 | 311.7 / 5.4  |               38 |  21.3 |   174.1 |
| Patrol before |      8 | 29.90 | 4.99 / 8.58        |        0 | 551.9 / 5.4  |               46 |  31.4 |   187.2 |
| Patrol after  |      8 | 29.99 | 5.39 / 9.80        |        0 | 551.9 / 5.4  |               46 |  32.2 |   191.2 |
| Daybreak      |      8 | 29.98 | 5.56 / 11.15       |        0 | 650.6 / 5.4  |               48 |  31.9 |   191.6 |
| Patrol before |     16 | 29.98 | 7.38 / 16.26       |        0 | 929.6 / 5.4  |               52 |  44.8 |     205 |
| Patrol after  |     16 | 29.97 | 8.46 / 15.66       |        0 | 930.6 / 5.3  |               56 |  50.3 |   196.8 |
| Daybreak      |     16 | 29.90 | 8.89 / 30.40       |        0 | 1032.4 / 5.3 |               59 |  50.8 |     220 |

At 16 pilots the largest tick approaches the 33.3 ms budget. Roughly 1 MiB/s down per pilot
and the per-pilot directory queries need longer profiling and snapshot compression before
raising the limits. No production capacity or lower-end hardware claim follows from this.

A separate 60-second run with 16 pilots added 40 ms of simulated delay each way to
inputs and snapshot processing. It included reinforcements, 14,976 capital-bearing
snapshots and quieter flight after combat. It sustained 30.00 Hz with 9.15 ms mean ticks,
**one overrun** and a 47.11 ms worst tick. Input acknowledgement p95 was 131 ms.
Payload per pilot averaged 1,025.8 KiB/s down and 5.4 KiB/s up. CPU used 56.4% of one
core. Combined RSS ended at 322 MiB, up 143.7 MiB. This includes delayed messages and
the measurement harness. Browser checks ran concurrently. Longer isolated runs should
separate retained server memory from transient serialization and client costs.

### SQLite and directory costs

`npm run benchmark:fleet` creates a temporary file-backed database, deploys 16 pilots
and removes its own files on exit. Each series discards 32 warmup operations. Times
include validation, JSON and database work. The directory case builds all 16 personalized
views, excluding transport. No statement results or access decisions are cached.

| Operation                                             | Samples | Before p50 / p95 ms | With prepared directory queries p50 / p95 ms |
| ----------------------------------------------------- | ------: | ------------------- | -------------------------------------------- |
| Load pilot with lease validation                      |   1,000 | 0.032 / 0.061       | 0.032 / 0.060                                |
| Alternate one-tonne purchases and sales with receipts |     500 | 0.284 / 0.418       | 0.288 / 0.425                                |
| Publish 16 directories                                |     200 | 1.027 / 1.385       | 0.615 / 0.823                                |

Reusing SQLite statements and skipping squad-member lookup for unaffiliated pilots
reduced median directory cost by about 40% in these runs. This operation is triggered by
presence and roster changes. It does not account for the per-tick snapshot bandwidth.

## Gameplay checks and handover

Browser checks used ordinary UI and keyboard input. The orbital scenario stages a starting pose
in a Test Realm. Main journeys used the normal launch flow. The multiplayer browser test used
two separate browser contexts with a local authority, one active combat pilot and one squadmate
connected. This does not measure two human pilots independently maneuvering in combat.

- Pilot selection, character speech preview and reduced-motion still for Miso passed.
  The roster build validated 36 profiles, five expression pairs, idle, laugh and portrait.
- In the fleet lab the Harrow approached Port Helios under autopilot, secured a surface
  pad and bought one tonne of sungrain for 107 CR. The lab confirmed the balance fell
  from 250,000 to 249,893 CR. The first replay expected 73 CR in error. The corrected
  check uses the 140 CR base price, 70% export factor and 9% spread rounded up.
- In Main, Argo docked at Solara Orbital, bought a logic core for 451 CR, sold it back for
  379, recruited Crosswind, issued intercept, accepted the escort contract and undocked.
  The same flight jumped to Vesper, engaged Halberd, recovered on Daybreak and claimed
  2,600 CR. Reload retained the active wing, discovery, victory and 14,378 CR balance.
  A separate survey flight ended with 13,400 CR and a Survey reputation point.
- The Main freight flight carried one tonne of logic cores alongside sealed freight.
  At Vesper the pilot saw the permanent port requirement with the claim button disabled.
  Autopilot flew the roughly 500 km approach to Vesper Outpost. Earlier attempts hit
  the replay's 125 second limit during normal cruise. The replay now allows six minutes
  for docking. The 451 CR purchase sold for 787 CR and the delivery paid 1,800 CR.
  Reload preserved the 14,636 CR balance and cleared freight assignment.
- Online, Vega invited Argo, approved a promotion, shared a rally and sent squad radio.
  Argo fought, docked, claimed the defense reward, collected a pod from Patch, undocked,
  and used autopilot to Solara Orbital. Two paid jobs and 17,020 CR were confirmed in SQLite.
  The integration replay checked persistence through server restart, a real travel permit,
  same-ID reward replay and simultaneous observation of both capital ships.
  A shared simulation test staged the anchored carrier, captured two pilots on distinct
  decks, rejected a third request and confirmed one departure preserved the other lease.
- Fixed issues found during verification. The carrier now anchors after a bounded
  braking window even when orbital gravity prevents it from stopping. Target cycling and direct traces exclude
  squadmates. A neutral launch after leaving Combat treats sub-1 m/s residual drift as
  stopped while respecting a deliberate slow approach. The server publishes a private
  profile on berth changes so the rescue claim updates immediately. Radio errors no longer
  release a pending purchase. Courier jobs now require a permanent destination berth.
  The claim button and authority use the same physical delivery rules, with a regression
  check against claiming at a temporary carrier. The real server also rejected a reused squad tag in the
  repeated local run. Replay tags now use a larger namespace.
- The production asset lab loaded both final models at close, medium and distant LOD,
  exercised Studio and Ember light, then returned to Main and switched cameras. No browser
  errors or warnings were reported by this asset replay. All 37 catalogue items validated.
  Each new GLB generated four nonblocking glTF warnings in the VALUE_NOT_IN_LIST and
  IMAGE_UNRECOGNIZED_FORMAT categories. Runtime decode was verified.
- Matching checks passed for TypeScript, Biome, Vite build, all 15 real-server integration
  tests and 42 focused operations, autopilot and asset cases. Vite still warns about large chunks.
  The full suite recorded 1,081 passes and five failures. The same turbine, boost, jets,
  engage and release WAV DC-offset failures were recorded [before this work](milestones/milestone-10.2.md).
  The audio files and test thresholds are unchanged.

### Boundaries and next work

- Operations uses the supplied portrait library, original vector insignia and UI animation.
  [Milestone 13](milestones/milestone-13.md#stage-9-review) adds animated dogs and walking
  at selected solo P-8 berths. Carrier crew counts remain descriptive. The carrier provides
  interactive engineering and medical services. Pilots cannot fly the capital ships.
- Two hull classes and one bounded encounter. Firing uses the existing combat effect and
  audio paths. There is no independent cinematic camera, articulated gun tracking, separate
  lock per subsystem, persistent wreck field, mobile carrier docking or fully simulated
  strategic war. The next modeling work should reconcile hull collisions with the authored
  compound bounds and aim animated batteries from their validated sockets.
- Factions sponsor jobs and shape market prices. There is no territorial simulation,
  full diplomacy matrix or faction-restricted docking. No dynamic stock clearing, player
  exchange, mining tool, separate patrol job or shared payout pool. A bounty can be
  completed on patrol. A squad shares the chosen objective and rendezvous as information.
  Coordinated automatic jumps, offline messaging, moderation and cross-server presence
  are open. Further balance work needs sustained trade and combat sessions.
- Character, economy, squadron and battle checks share the existing fleet lab.
  Hyperspace integration uses isolated Main runs. No new all-in-one test galaxy.
  Long soaks, WAN tests, simultaneous multi-berth browser stress, full city-to-city trade routes,
  independent profiling of every commodity and continuous browser runs for every job remain
  unverified. Direct GPU time, individually timed database queries and audio quality were
  not measured. No phone or tablet support is implied.
