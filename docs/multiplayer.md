# Multiplayer authority, PvP and cooperative PvE

This is the current multiplayer contract. The Milestone 4 record remains a historical acceptance
record for the offline game. The original implementation had reusable commands, deterministic flight,
continuous sphere collisions, weapons, damage, AI, orbital definitions and a cancellable cinematic.
It had no transport, server rooms, guest lifecycle, prediction or authoritative travel. Its simulation
used Three.js math. Milestone 5 extends those systems with shared renderer-independent math and a
Colyseus authority; it retains the offline game and the existing React/Three.js presentation.

## Run locally

Multiplayer uses the desktop browser client. Phones and tablets are unsupported. Use the Node/npm
prerequisites from the README. After `npm ci`, run these in separate terminals:

```bash
npm run server
npm run dev
```

Open `http://127.0.0.1:43170` in two tabs or windows. The authority listens at
`ws://127.0.0.1:43172`. Enter the Main Universe, press **Esc**, enter different callsigns, and choose
**Connect multiplayer**. Press **Esc** again to fly. Pilots join the public Solara instance. Main can use a persistent server fleet or a guest deployment. Manual patrols
and practice targets are available in the solo Combat Arena.
Only Hyperspace & Multiplayer starts a patrol after eight seconds of engaged controls.
Use W/S to accelerate and brake, Space to fire, 1–4 to select weapons,
N or Tab to select hostile ships, and C for cameras. Remote pilot markers include names and distance.
PvP is enabled between guests. Hostiles do not damage other hostiles. The server runs all four
weapons, sphere collisions and shield/hull rules.

The HUD shows connection, pilot count, session kills/deaths and errors. Escape opens controls;
Disconnect is available in the pause menu and the flight/death HUD. **Menus, charts and focus loss
release your controls and send neutral input; they do not pause the multiplayer world or prevent
incoming damage.** Hyperspace continues with the flight menu open. Respawn is a server request,
permitted only for a destroyed ship. It restores
keyboard flight at a clear arrival with three seconds of protection. Reset flight remains an offline
action; it cannot reset a live authoritative ship.

Select Vesper or Aether in **Galaxy** and press **Enter**. The server checks the ship, route,
cooldown and swept departure corridor. The existing cinematic prepares the destination under its
opaque tunnel, obtains destination authority, waits for the destination scene's first frame, then
restores keyboard control. Other pilots stay in their current room. Guests arriving in the same
non-full public instance meet again. A full room creates another instance, identified by Colyseus
room ID. The wire `instanceId` is that unique room ID; the join option `instanceId: public`
selects the matchmaking pool, independently of the actual instance identity.
Protocol 27 scopes matchmaking by `realmId`, join `instanceId` (pool), and `systemId`. Welcome and
snapshots include the realm, pool, and actual room ID. Direct joins validate all three match fields.
Travel permits stay in the source realm and pool, including when a destination needs a new room.
Client reconnect tokens use the endpoint, realm and pool as their per-tab storage namespace.

`SERVER_TEST_REALMS=true` enables Hyperspace & Multiplayer and Shipyard & Fleet on loopback. Main users use
the public pool and the full catalogue. Lab users can name an instance and travel among its scoped
systems. Both use the same validated gameplay intentions and authority. The server caps test room
creation at 24 rooms, including rooms waiting for grace expiry or idle cleanup.

Copy `.env.example` to `.env` for local overrides; it is ignored by Git. Vite reads the public
`VITE_` settings and `npm run server` reads the Node settings. Restart after changing configuration.
If changing `SERVER_PORT`, set `VITE_MULTIPLAYER_URL` to the matching address. Update both values in
any existing `.env` that still uses the previous port `2567`. The web development server uses `43170`
and `npm run preview` uses `43171`; both exit if their selected port is busy. Override them with
`npm run dev -- --port 43270` or `npm run preview -- --port 43271`.
The default endpoint is loopback, never a production endpoint. Deploy the client as static `dist/`
assets and run the Node authority separately; use a TLS WebSocket endpoint for an HTTPS client.
`npm run server:dev` watches server/shared files. Normal `npm run dev` remains fully usable offline.

| Setting                      | Default                | Meaning                                                 |
| ---------------------------- | ---------------------- | ------------------------------------------------------- |
| `VITE_MULTIPLAYER_URL`       | `ws://127.0.0.1:43172` | Public server address                                   |
| `VITE_INTERPOLATION_MS`      | 100                    | Remote buffer delay, bounded to 50–300 ms               |
| `SERVER_HOST`, `SERVER_PORT` | `127.0.0.1`, 43172     | Listening address                                       |
| `SERVER_TICK_RATE`           | 30                     | Fixed authority/input rate, 10–60 Hz                    |
| `SERVER_SNAPSHOT_RATE`       | 20                     | Per-recipient snapshots; capped to tick rate            |
| `SERVER_CAPACITY`            | 16                     | Guests per room; configurable 2–32, tested up to 16     |
| `SERVER_RECONNECT_SECONDS`   | 15                     | Dropped guest reservation grace, 1–60 seconds           |
| `SERVER_RELEVANCE_METRES`    | 6000                   | Full-frequency nearby state, minimum 4000 m             |
| `SERVER_FLEET_DB`            | `data/fleet.sqlite`    | Durable Main fleet storage for the standalone authority |
| `SERVER_DEBUG`               | false                  | Five-second room metrics in the Node console            |
| `SERVER_TEST_REALMS`         | false                  | Opt in to lab rooms on a loopback listener              |

## Walking together

Connect to the same Main Universe room as a guest or with a persistent fleet.
Land on clear ground near one another or take separate pads at the same
spaceport. At any orbital station, each player berth holds one ship. You can
meet in the public interior through the pressure galleries from separate berths.
Your berth stays reserved while you walk.

Press **F** to exit. Click the view to look around. Hold the right mouse
button to aim and press **Q** to swap shoulders. **WASD** moves, **Shift** runs,
**Space** jumps and **H** cycles protective gear outdoors. The **On foot** marker
follows the pilot even when they leave their ship behind. Press **F** near your own
ship to board. See [the controls and suit guide](flight-manual.md#walking-on-open-ground).
The nearest 12 pilots within 350 m get animated characters. The HUD shows up to ten
nearby contacts. There is no walking radius around your own ship.

The server checks your seat, hull, landing and berth. Steering, ship weapons, fleet
changes, ship services and departure require reboarding. The ship remains in
the combat simulation. Exposure continues through menus and connection loss.
Reconnect within the room’s grace interval (15 seconds by default) to resume a
surviving visit. Leaving deliberately or losing the room ends it. Online pilots
use the standard appearance and their current suit. Offline fittings and saves
stay local. Shared walks do not include EVA or boarding another ship.

On foot, tap **Tab** to equip or stow and hold it to choose melee, sidearm,
longarm or an injector. The wheel blocks attacks while open. Server time,
exposure and other players continue normally. Click to capture, hold the
right mouse button to aim, then left-click to fire. Hold for automatic fire
or release a charged Nova. **R** swaps cells. The room retains each weapon’s
charge and both reserves during boarding and reconnect grace. Online inventory belongs to
the current room visit. Other players, friendly crew
and public facilities are protected. The scored range is a solo exercise.

On foot, the lower wheel sector selects any stocked grenade type.
The client sends a type selection, aim and trigger intention. The room
validates stock and release, advances fuses and contact effects, and maps
nearby fields between the pilots’ deck frames. Confirmed snapshots drive
grenade poses, warnings and impairment timers. A reconnect uses the
room’s existing stock and active fields. Match client and server builds.
Nearby pilots receive warnings, impulses and temporary impairments.
Explosions and fire cannot directly damage another pilot’s health.
Ship inputs and weapons are unchanged.

The room owns injector doses, application, cooldowns and Adrenaline timing.
A reconnect resumes the current inventory. The server checks clinic reach
and confirms equipment changes against the shop interior or the pilot’s
own boarding area. Other pilots see the carried models even while holstered.
Both shops offer information only.

At Pelagos Survey Base, a field visit can include one hostile shepherd.
The room advances its patrol, perception, weapons and health with the
walking pilot. The optional `walk.patrol` snapshot carries its pose,
awareness, health, hit and defeat times and weapon state. Nearby observers
receive the same patrol state. Each patrol belongs to one field visit and
engages that pilot. Two-client defeat and reconnect checks remain open
in [15.9](milestones/milestone-15.md#159-verification-record).

## Ownership and protocol

Main clients opt into the protocol 34 walking extension with `walking: true` on join.
Walking commands can include an aim intention and bounded yaw and pitch deltas
in radians. The server applies each delta once across all physics substeps.
Holding aim persists between packets until release or timeout. Snapshots carry
aim and stride direction while aiming. The walking command includes the
selected shoulder, trigger hold, reload and sway preferences and at most one
weapon action. The server consumes each action once, validates handling and
cell charge and resolves laser sweeps, projectiles and melee contacts.
The protocol 34 walking extension carries model, trigger, burst and cell
state in the `pistol` snapshot. Use matching client and server builds.
Remote effects use the latest pulse streak and all live plasma fragments
with centimetre offsets from the muzzle. These offsets are visual only.
Pause clears queued fire. Clients present confirmed shots, impacts and
handling from snapshots without replaying fire during correction.
The room accepts bounded walking controls and requests for a suit, exit, reversal,
door or boarding. Only the server changes pilot health, seat state and position.
Snapshots for participating clients carry the local visit and relevant remote
actors in body-relative frames. Observers without the extension retain the ship-only
snapshot format. Use matching server and client builds.

Fleet profiles and credentials are private messages sent only to the owning client. Shared snapshots
include model, equipment identifiers, paint, registration, relevant component condition and
ammunition/heat where applicable. Prediction resolves the same fitting rules as authority.
Ownership, stock, credits, refits and insurance are server transactions. Test fleet profiles live
in a separate transient repository on the loopback authority. See
[spacecraft and fleet persistence](milestones/milestone-9.md).

```mermaid
flowchart LR
  Input[Browser input] --> Prediction[Shared flight prediction]
  Input --> Wire[Versioned validated intentions]
  Wire --> Room[Colyseus star-system room]
  Room --> World[MultiplayerWorld]
  World --> Sim[Shared flight / combat / AI / orbital state]
  Sim --> Snap[Relevant snapshots + confirmed events]
  Snap --> Replay[Restore / acknowledge / replay]
  Snap --> Buffer[Remote snapshot interpolation]
  Replay --> Render[Three.js presentation + 10 Hz HUD]
  Buffer --> Render
```

- `engine/math/linear.ts`: small tested vector/quaternion operations without renderer imports.
- `engine/simulation`, `physics`, `combat`, `world/SystemRuntime`, `navigation`: existing rules,
  shared tuning and catalogue. Authority has no Three.js, React, browser, store or feature imports.
  `world/RenderOrigin` is a client presentation utility and intentionally retains Three.js.
- `engine/network/protocol.ts`: one versioned Zod/TypeScript contract for join, input, actions,
  compact ship/projectile/effect state, attributed combat events and snapshots. No full model meshes or
  celestial definitions are sent every tick. Colyseus encodes messages with MessagePack.
- `engine/network/MultiplayerWorld.ts`: one system's players, shared encounters, safe spawn selection,
  nearest-live-player AI targeting, celestial collider updates, kills/deaths and authority snapshots.
- `server/createServer.ts`: Colyseus rooms, matching/capacity, guest IDs, tick/snapshot scheduling,
  reconnection reservations, travel permits, rate limits and measurements. Empty rooms dispose after
  guests/reservations expire; Colyseus adds an idle cleanup interval after failed reconnection.
- `features/multiplayer`: transport lifecycle, bounded development impairments, local prediction,
  authoritative presentation adaptation, remote interpolation and terminal UI. `FlightSession` is
  the explicit composition point with combat and exploration. It never steps local authoritative
  combat/AI while multiplayer is enabled.

Positions/velocity use metres and metres/second, rotations use normalized quaternions, angles use
radians, +Y is up and -Z is forward. Logical double-precision coordinates are independent of the
1024 m render-origin grid. The server owns analytical celestial time for every client in its room.
At the default 30 Hz each command runs four 120 Hz physics substeps, using the same flight integration
as client prediction. Other configured rates divide each authority tick into approximately 120 Hz
substeps, with the identical subdivision on predicting clients. Colyseus bounds fixed-tick catch-up
to five steps; packet arrival never advances simulation.

The join payload declares the protocol version, callsign, system/instance and an optional single-use
travel ticket. Client messages are `input` or `action`; actions include travel, cancel-travel, ready,
respawn, takeoff, docking request/capture/cancel, undock, services and ping. The server rejects
legacy protocol 34 `encounter` requests with an `ACTION` error.
Server messages are welcome, snapshot (including confirmed combat
events and input acknowledgement), travel permit, error and pong. Unknown versions, extra input
properties, nonfinite/out-of-range axes and invalid weapons are rejected. WebSocket payloads are
limited to 4096 bytes inbound. Joins accept bounded plain callsigns, not HTML or client state.

Each player has an eight-command queue, monotonic sequence checks, a bounded forward sequence gap
and token-bucket limits (90 inputs/second, burst 30); Colyseus additionally caps total messages at
120/second. Actions have a separate five/second bucket with burst ten. Old/duplicate/out-of-order
commands are ignored. When three or more commands are pending, an identical held
cruise or walking input can replace the last queued copy. Its sequence is acknowledged
only when the server consumes it. Changes of direction, route revisions, jumps and
throttle shortcuts keep their order. A pause replaces queued steering and fire with released controls. Active
commands time out after 250 ms. The ship brakes and unfinished docking releases its berth.
For a connected pilot, the server retains the route for up to one second from the last command.
Fresh input with the same revision resumes guidance at up to normal cruise. Pause, manual steering
and disconnect revoke the route immediately. The server owns movement,
weapons, targets, collisions, damage and death. There is no client position/hit/damage message.

Each guest receives nearby ships and combat targets at the configured snapshot rate, distant
ships once per second and a bounded roster for removals. A stable offset spreads sends over
the second. At 30 Hz with 20 updates per second, the room sends to 10 or 11 of sixteen
consecutive guests per tick. Each snapshot carries the real tick and simulation time.
The offset stays with the guest through reconnect. The room prepares common projectile,
effect, tracer and berth data once per send pass. Distance filters, walking permissions,
acknowledgements and attributed combat events remain specific to each recipient.
The room counts the bytes of queued Colyseus snapshot frames, including the message
header. Earlier room counters estimated the size by encoding each snapshot again as JSON.
PvP shots and AI are shared. Confirmed effects have stable per-room IDs. Audio
consumes each once, and resets its cursor on a new room. Prediction replays only flight inputs,
never weapon simulation or one-shot effects.

Local prediction assigns one sequence per authority tick, retains at most 120 commands, restores
complete authoritative flight state at an acknowledgement and replays newer inputs in free flight.
While a station locks flight, its snapshots drive the approach, berth and departure. The client
keeps sending and acknowledging inputs so a pilot can cancel an approach. It clears the old
visual offset and suspends prediction until the first unlocked snapshot. That snapshot restores
the flight pose and replays pending inputs before interpolation resumes. Subsequent free-flight
corrections over 0.1 m increment the counter. Corrections update physics immediately and the
bounded position error decays separately in presentation.
Local poses interpolate between predicted ticks. Remote ships use a 32-snapshot buffer, quaternion
interpolation, at most 150 ms of free-flight extrapolation and a 250 m teleport threshold.
The planet and server-controlled surface motion can bridge up to 500 ms between updates.
Pad departures follow the same launch curve as the server. On release the renderer
blends the moving launch pose into normal flight over 600 ms. Rendering never mutates
server state. No rewind/lag-compensated hit validation is implemented; projectile sweeps use current
server time, so high-latency aiming remains harder.

## Travel and guest recovery

A server-issued UUID guest ID remains stable during successful reconnection and transfer. The SDK's
rotating reconnect token is kept in per-tab session storage when available. Dropped ships become
neutral and remain vulnerable during grace. Duplicate/stale reconnect tokens cannot create a second
active guest. Expired tokens fall back to a fresh guest join. Explicit Disconnect removes the guest.
Identity, statistics, rooms and tickets are in process memory and are lost on server restart.

Travel tickets last 30 seconds, are destination-bound and consumed once. For a plotted approach
the source validates the optional travel `contactId` against the destination catalogue and binds it
to the ticket. The receiving room resolves the planet or moon and computes the pose from the
source bearing. The client requests normal local autopilot guidance after handoff. Deploy matching
client and server builds for this optional protocol 34 field.

If the connection drops during hyperspace exit, the client waits for a new snapshot before
signalling readiness. Only the same guest still in transfer in the destination system can
resume the pending approach. A manually confirmed jump preserves the plotted contact without
starting autopilot. Steering or clearing the target while waiting cancels automatic guidance.

A source ship becomes
noncombatant while transferring, and a request starts a 13-second server cooldown, including aborted
requests, to prevent invulnerability toggling. The destination computes a clear route/spawn, carries
health, fuel, flight distance and statistics. It removes the source ship and its
projectiles and holds the arriving ship at the fitted speed limit with matching throttle until ready.
Safe arrival checks include other ships and revalidate occupancy at release. Swept
clearance includes the backwards cinematic lead-in, spawn offsets, terrain, atmosphere, rings and
moving bodies/facilities. The receiver's time window includes the client's remaining distance-scaled
transit, scene-readiness wait and exit. A locally blocked course shows flight guidance before a
permit is requested; both client and authority recheck clearance at launch.
Before destination admission, failure/cancellation keeps the source. After admission, recovery holds
the destination; late cancelled preparation cannot revive a journey. Reconnection during a transfer
adopts the server's current system and releases the safe arrival hold. Client cinematics and audio
remain separate from authority and never determine damage or simulation timing.

## Debugging and tests

In the development-only Hyperspace & Multiplayer, enable Network diagnostics in the
Multiplayer tab (or set `VITE_NETWORK_DEBUG=true`). It shows
RTT, snapshot age, server tick rate, client FPS, prediction correction count, player count and room /
system IDs. The controls and `VITE_NETWORK_LATENCY_MS`, `VITE_NETWORK_JITTER_MS`,
`VITE_NETWORK_LOSS_PERCENT` impair input and snapshots, with bounded timers. Reliable control/travel
messages remain deliverable. Simulate connection drop exercises SDK recovery. These settings and
the overlay are disabled in production. Interpolation delay is configurable independently.

```bash
npm run check              # Biome, all tests, strict client/server typing and production build
npm run test:integration   # Real Node server and Colyseus clients; no WebGL
npm run test:load          # 2, 8, 16 clients, ten seconds each
LOAD_LATENCY_MS=75 npm run test:load
LOAD_SECONDS=30 npm run test:load -- 8
```

See [Milestone 5 verification](milestones/milestone-5.md) for executed checks, browser evidence, actual load
measurements and verification limits. The load harness counts binary transport payload bytes (without
WebSocket/TCP framing), input acknowledgement delay, tick time/overruns, process CPU and RSS. CPU/RSS
include both bots and the server in one process. Short local measurements do not establish production
capacity or thousand-player support.

### Station tick timing

Run `LOAD_SCENARIO=station LOAD_SECONDS=6 npm run test:load -- 2 8 16` for the
[station comparison](milestones/milestone-17.md#station-tick-timing). The server and
bots share a process. Keep builds and test runners separate during measurement.

- `overruns` counts elapsed ticks over budget, including time off CPU. At 30 Hz
  the budget is 33.33 ms. Snapshots carry the cumulative elapsed overrun count.
- `threadOverruns` counts ticks whose server thread used more than that budget in
  user and system CPU time. A large gap between elapsed and thread time can include
  scheduling delays, garbage collection pauses and blocking work.
- `maxTickMs` and `maxTickThreadMs` are room lifetime maxima including joins.
  The two overrun counts and mean elapsed time cover the measurement window.
  Thread metrics are null on Node versions without `process.threadCpuUsage`.

### Local walking load check

`LOAD_SCENARIO=walking npm run test:load -- 2 8 16` places ships on a dry bank
on Pelagos. Each client requests exit over a real socket. Timing starts after
every transfer finishes. The clients then run together for ten seconds.

The table shows a macOS loopback run on an Apple M2 Pro with Node 22.20.0.
The bots and server share a process. No added latency or graphics rendering.
Rates, means and overrun counts cover the walking window. The maximum covers
the whole room lifetime, including simultaneous landing setup.

| Pilots | Tick Hz | Mean / max tick (ms) | Binary down / up per pilot (KiB/s) | p95 input ack (ms) | CPU (% of one core) | RSS (MiB) | Overruns |
| -----: | ------: | -------------------: | ---------------------------------: | -----------------: | ------------------: | --------: | -------: |
|      2 |   30.00 |          2.16 / 7.77 |                         79.2 / 6.6 |                 42 |                12.6 |     175.3 |        0 |
|      8 |   29.98 |         5.01 / 24.85 |                        223.1 / 6.6 |                 37 |                23.5 |     190.4 |        0 |
|     16 |   29.96 |         6.95 / 77.42 |                        414.9 / 6.7 |                 50 |                35.6 |     224.7 |        0 |

An earlier 16-pilot run of the same terrain sampling approach recorded 15 overruns,
27.69 Hz and 140 ms p95 acknowledgement. Results vary under local load. These short
checks do not establish production capacity.

### Local guidance load check

On macOS with Node 22.20, `LOAD_AUTOPILOT=true LOAD_SECONDS=4 npm run test:load -- 2 8 16`
exercised Pelagos guidance with no added latency. Each four-second sample had zero overruns.
This measured local guidance only. It did not stress intersystem transfers.

| Clients | Tick Hz | Mean / max tick (ms) | Down / up per client (KiB/s) | p95 input ack (ms) | CPU (% of one core) | RSS (MiB) |
| ------- | ------- | -------------------- | ---------------------------- | ------------------ | ------------------- | --------- |
| 2       | 29.74   | 1.293 / 7.38         | 54.0 / 6.6                   | 21                 | 11.7                | 178.5     |
| 8       | 29.74   | 1.809 / 7.78         | 130.8 / 6.6                  | 21                 | 14.6                | 175.1     |
| 16      | 30.00   | 2.870 / 16.01        | 236.4 / 6.6                  | 24                 | 24.2                | 186.2     |

### Main arrival check

`LOAD_AUTOPILOT=true npm run test:load -- 2 8 16` flew toward Pelagos without requesting a patrol
for ten seconds per population on an Apple M2 Pro, Node 22.20.0, macOS loopback. The server and
bots shared one process. No run recorded an overrun.

| Pilots | Mean / max tick (ms) | Binary down / up per pilot (KiB/s) | p95 input ack (ms) | CPU (% of one core) | RSS (MiB) |
| -----: | -------------------: | ---------------------------------: | -----------------: | ------------------: | --------: |
|      2 |          1.38 / 5.92 |                         54.2 / 7.0 |                 25 |                10.5 |     165.6 |
|      8 |          1.88 / 5.48 |                        131.1 / 7.0 |                 41 |                13.1 |     177.3 |
|     16 |          2.98 / 9.60 |                        235.0 / 7.0 |                 40 |                20.4 |     185.9 |

## Extension rules and remaining limits

Add gameplay rules to the shared engine first, expose bounded intentions through the protocol,
validate them in the room and test authoritative behavior with real clients. Add rendering/UI through
the client adapter. Never implement a browser-only authoritative weapon, AI spawn, travel pose or
health mutation. Extend archetypes through shared configuration and compact IDs/flags, not per-tick
configuration objects. Retain prediction state whenever adding flight-affecting properties.

This milestone targets small guest sessions. Public deployment needs TLS/origin policy, operational
monitoring, connection/admission limits and application identity appropriate to its use. Guests are
not authenticated accounts. SQLite stores persistent fleets and squadron membership on one
authority. There is no durable live room state, distributed room migration, sticky routing,
combat rewind, matchmaking party placement, delta-compressed state or long-duration WAN soak test.
Full rooms can place friends in separate instances. Snapshot bandwidth grows with nearby combat;
measure before increasing capacity. Remote labels are limited to ten nearby pilots and renderer
slots to 32 players plus ten AI. No cross-platform bitwise determinism is promised.

Milestones 6–7 extend this authority with planetary fields, landing, station docking/occupancy and
services. See [planetary architecture](planetary-exploration.md) and the
[dated acceptance record](milestones/milestones-6-7.md).
Protocol 34 adds career intentions, private fleet replies, squadron presence, radio,
sorties and capital section telemetry. Upgrade client and authority together.
See [Operations](operations.md) for pilot storage and multiplayer verification.

The protocol requires matching Pelagos spin for ground velocity, prediction and moving berths.
No lighting messages are needed. The current protocol replicates body-local surface attachments, travel mode, flight lock,
per-ship docking phase and the bounded port roster. The authority computes manual touchdown
from ordinary flight inputs. Takeoff, docking, undocking and services use validated intentions.
At a dockable destination the client waits for the room to confirm the approach for the active
autopilot revision before requesting docking at that facility. The room validates the berth and
corridor at request time. Queued throttle samples from that approach cannot cancel clearance.
New manual flight commands can still cancel unfinished docking.
Clients and servers must update together. The full snapshot owns `travelMode` (`normal`, `transit`, `surface`)
instead of the previous transit boolean. Only shared input/action processing selects it; clients
cannot assign that automatic handling or send pose mutations. The input carries only a validated
`flightMode` intention (`travel` or `combat`), which always enables stabilization. G selects that intention.
Full snapshots include the selected throttle and fuel.
Prediction replays thrust and fuel burn. Weapons, shields and fuel services are authoritative.
Run matching client and server builds. Protocol 34 retains the legacy mode fields.
Authority and prediction use the same persistent throttle for pilots and ignore mode
and boost requests. Signed selected throttle supports reverse. Both sides derive
speed and braking from the replicated fit. Paused pilots keep the selected throttle
while the server advances. An expired active command or a disconnected pilot cuts thrust.
Docking remains guided by the shared authority.
See [approach verification](planetary-approach.md).


Surface generation revision 2 changes shared terrain and modular building collision geometry.
Protocol v21 removes cannon heat from ship snapshots and retires the weapon cooling service action.
Restart the server and client with matching builds. The catalogue retains
existing settlement and spaceport anchors. Surface descriptions, maps, vegetation and render meshes
are regenerated locally, never added to ordinary snapshots. Facility sweeps cache conservative
rotated bounds before testing oriented boxes, including radius padding at rotated corners.
