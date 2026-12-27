# Rime Survey · The Listening Post

Rime Survey in Vesper is the first production site assembled with the destination
compiler. Solo and multiplayer use the same station, city, berths and boarding rules.
The Structure Laboratory loads the same builders in a disposable visit. See the
[production port assemblies](destination-construction.md#production-port-assemblies).

## Walk the port

1. Travel to **Vesper → Rime → Rime Survey**. Keep the assigned pad. Equip the
   Expedition suit before leaving the ship with **F**. Rime's open apron is cold.
2. Enter the pressure corridor. Use **E** at the directory and select **Juniper**.
   Follow the glazed gallery from the lounge to arrivals. The opposite gallery
   serves the other lease. For **Survey relay** and Socket, head east into the
   **Field Workshop** on the arrivals level.
3. Head west past **Night Shift**. Use **E** at the counter for the menu. Take
   the two illuminated flights or enter the glass lift at the lower end of its
   cycle. Step out on the opposite side upstairs. Follow the bent bridge to the
   circular watch room. Face the owl, the notebook and the receiver separately.
   **E** opens each interaction. **Esc** returns to the room.
4. Return by the same bridge. The east side of arrivals opens into the clinic,
   quarters, terrace, shelter, research room, field workshop and freight depot.
   Follow the guide to your assigned gallery for the public apron, covered street
   exit and ship. Use **F** within boarding range and **Tab** after seating.

The café menu, receiver and log are local inspections. The owl uses a bespoke
static model and Juniper's existing portrait, voice and dialogue. No new campaign
flags, mission rewards, purchases, healing, lodging or persistent room state are
created. The environment uses real daylight, weather, grid power and reserve
lighting. Distant ice relief and settlement silhouettes are scenery. The
existing terrain and city remain authoritative. Reflections and the local spill
from fixtures are approximations.

## Reuse the migration pattern

- Retain the catalogue identity. The key is `rime-regional-0-spaceport` on
  `rime-regional-0`. Keep `pad-1` and `pad-2` at X ±50, Y 8, Z 0.64 times the
  city radius. The approach is 380 m farther out at Y 180. Pilot anchors stay
  local to the occupied berth. Existing saves require no conversion.
- Define kit dimensions, named instances, openings, walking support, obstacles,
  marks, coarse masses and ports in [rime.ts](../src/engine/stations/rime.ts).
  The large terminal uses Kit 18 dimensions and the insulated gallery adapts
  Kit 21. Custom station art follows the same frames. Compile with
  [destination](destination-construction.md), then exercise both graph paths
  and physical paths. A connected graph alone cannot prove clearance.
- Keep the architectural datum at the public floor. Add the station datum for
  flight and subtract the leased pad's X for walking. Transform the rotated
  watch room with the same placement for collision, camera and interaction
  points. Keep the compiler's internal part keys out of city damage records.
  Only seeded destructible city lots own production building IDs.
- The city scene owns the exterior, both sets of berth fixtures and the detailed
  rooms. A visit supplies the ship equipment, crew and interactive wing contents.
  Keep all support and return paths alive as projected size and distance change.
  The finish batches solids, glazing and packed signs separately. Each group
  releases its buffers, materials and atlas at retirement. Reuse shared lighting
  feeds and bound the local weather pass.
- A Concourse owns its moving solids. The 12 m lift and two interlocked shutters
  sample the analytical world clock on a 28 s cycle, with eight seconds at each
  floor. Carry the rider before normal motion. Clear a closing sill toward the
  side containing the pilot. The stair route stays available. Server and client
  evaluate the drive independently. Only the server advances multiplayer pilot
  position and health. No user-controlled position messages or new protocol
  fields are involved. A restored anchor samples the current support after lease
  validation. A reconnect uses the room's existing actor.
- Keep contact volumes, story marks and directory waypoints together. Preserve
  service and boarding validation when adding labels. Room inspection and NPC
  presentation do not confer permission to repair a hull, change a lease or
  advance a mission.

## Reproduce the checks

Use the default Vite server and a desktop Chromium build. In **Character &
Interior Laboratory**, choose a Rime Survey start. Blue hour, Day, Night and
Snow front hold the ship relative to the port until manual input. Pad 1 and
Pad 2 start seated. Arrivals, Emergency, Relay, Receiver, Watch log and Night
Shift restore supported walking positions after obtaining a berth. The initial
compositions release on movement or orbit. None of these shortcuts is in Main.

```sh
npm run dev -- --port 43177
# In another terminal, with PLAYWRIGHT_MODULE pointing to Playwright's index.mjs
node scripts/playRime.mjs http://127.0.0.1:43177 test-results/rime
MAIN_SITE=rime npm run verify:realms -- http://127.0.0.1:43177 solo-walk test-results/rime-main
npm test -- tests/rime*.test.ts tests/portDirectory.test.ts tests/offlineWalking.test.ts tests/multiplayerWalking.test.ts
```

Set `RIME_SCENES=approach,walk-1,walk-2` for the comparable exterior and on-foot
views. `RIME_HUD=1` keeps the overlays. Sampling precedes capture and includes
the game UI. The harness records animation-frame intervals and scene counters.
Use the same viewport, graphics setting, browser and sample durations for both
runs. The Main replay flies the route and tests a real reload. The loopback
test uses server-side fixtures for occupied berths and starting positions.

## Local verification

Headless Chromium with Metal on an Apple M2 Pro, High, 1600 × 900, DPR 1.
The original site ran from a separate snapshot with the same inspection starts.
Each page settled for 3.2 seconds before a 2.4 second sample. The world, hull
and normal resident population remained active. Draw calls and triangles are
whole-frame samples and vary with the background city and traffic.

| View           | Original FPS | Migrated FPS | P95 ms after | Draws before / after | Triangles before / after |
| -------------- | -----------: | -----------: | -----------: | -------------------: | -----------------------: |
| Approach       |        59.18 |        59.17 |         16.7 |            103 / 121 |        109,604 / 284,954 |
| Pad 01 on foot |        59.59 |        59.58 |         16.8 |             99 / 106 |        147,682 / 315,740 |
| Pad 02 on foot |        60.00 |        53.75 |         16.8 |            103 / 109 |        133,194 / 301,060 |
| Arrivals       |            — |        59.17 |         16.7 |              — / 116 |              — / 526,096 |
| Relay          |            — |        59.18 |         16.8 |              — / 130 |              — / 435,472 |

Pad 02 repeated after a five-second settle with a seven-second sample at 59.29
and 59.58 FPS respectively. Both recorded 16.8 ms at the 95th percentile.
The first drop did not reproduce. These short frame-capped samples show the
added geometry cost and cannot establish sustained GPU headroom on other hardware.

The Main solo replay used Pad 02, the public relay, reload, reboarding and takeoff.
Fixed-step checks cover both galleries, the stair and lift routes, both street
exits, room revisits and safe return. A two-client Colyseus run checked the
shared visit and reconnect. A separate authority test carries two pilots through a
full lift cycle with one temporarily disconnected. The six-second generic walking
load check used two clients and recorded 30.1 ticks/s, zero overruns and 36 ms
p95 input acknowledgement. It measures the walking host, not network capacity.

For the continuous keyboard route up the stairs and across both bridge corners,
run `RIME_TOUR=1 RIME_SCENES=hall node scripts/playRime.mjs http://127.0.0.1:43177 test-results/rime-walk`.
The harness checks the 12 m rise, grounding, ship and berth at the waypoints and
opens Juniper’s conversation. Keep frame sampling separate from video recording.
