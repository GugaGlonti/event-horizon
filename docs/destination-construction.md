# Destination construction

See [Terrain, growth and foundations](terrain-growth.md) for urban plans, shared support and the terrain inspection replay.

See [Procedural cities](procedural-cities.md) for extending a settlement beyond the port boundary.

Read [the laboratory guide](structure-laboratory.md) for kit authorship, finishes,
inspection and walking. The first production implementation is
[Rime Survey](rime-survey.md). All dimensions use metres. Each base kit owns the three files
`src/engine/stations/kits/<stem>.ts`, `src/features/structures/kits/<stem>.ts`
and `tests/<stem>.test.ts`. Export named `plan(variant=0)` and `kit:KitSpec`.
Provide six inspectable model names and at least two authored variants. Prefer a
clear central E action and a useful starting view. Use the existing Fabricator,
theme materials, seams, labels and fixtures. Model around each part's local origin
for inspection. No kit registers itself. The lead owns shared code and registration.

## Layout contract

A kit id identifies the design. A stable instance key identifies one room in the site.
`destination(id, instances)` compiles explicit placements into one JSON plan containing
rooms, links, walls, marks, pad definitions and oriented flight proxies. The compiler
copies each plan on placement. Same kit and same recipe can appear more than once.
The yaw rotates local +Z toward +X. Use the same right-handed Y-up frame as Three.
A facility's orbit or surface frame and orientation remain external to its local plan.

```ts
const hall = instance('central', crossroads('Central'), [0, 0, 0], Math.PI / 6);
const east = snap(hall, 'east', 'service', plan());
const tower = snap(hall, 'exit', 'stairs', vertical());
const site = destination('test-terminal', [hall, east, tower]);
```

Openings meet to 1 mm, with opposite outward normals. The host owns one wall and
one collider set per joint, including a glazed cap on unused sockets. Default entry
is [0,0,2] facing +Z, exit [0,rise,2-length] facing -Z. Keep this through route in
variant zero. The normal aperture is 4 × 3. Use endProfile to narrow a wall for an
outdoor module. Ship-scale interiors may set site.clearance down to 1.6 × 2.
Use site.openings only to replace the two default sockets with custom ones.
Each needs id, at, outward turn, surrounding wall span and height. Branches
and closed cycles use the same matching logic. A sector for radial(id,plan,8)
uses entry turn -π/8 and exit turn π+π/8 with angled ends and supported thresholds.
Crossroads owns four compass sockets. Use route(graph,from,to) to find a room path,
then check live clearance for each segment. The graph describes connectivity even
when a door is closed. Separate floors by actual Y coordinates, with support,
underside collision and a walkable ramp, lift or stair.

## Flight scale and landmarks

Use actual dimensions. Helios spans 280 m with three pads at 100 m spacing.
Do not stretch a 22 × 24 m model to fill it. Keep furniture, controls, capsules and
openings at pedestrian scale. For every new kit set a site with a small number of
coarse boxes, and actual local purpose-specific marks. All ids within a room must be
distinct across masses, sockets, marks and ports. Use simple alphanumeric keys with
dashes or underscores. The following illustrates the data format.

```ts
p.site = {
  masses: [
    { id: 'beam', at: [0, 8, -8], size: [22, 1, 18], role: 'hangar' },
    { id: 'spire', at: [9, 6, -8], size: [2, 12, 2], landmark: true },
  ],
  marks: [
    { id: 'guide', kind: 'conversation', at: [1, 0, -2] },
    { id: 'panorama', kind: 'camera', at: [0, 1.8, 0], turn: 0 },
  ],
};
```

A mass provides the far model and a StationBox, rotated by optional turn.
Use visualOnly for decorative volume. Keep approach and departure volumes free.
Model the walls of an open hangar individually. Supply actual pad records with
site.ports when applicable. Positions and approach points are in the same local
frame. The compiler prefixes port ids with the instance key.
Whole destination limits are 96 rooms, 384 sockets,
512 flight boxes and 32 berths. Aim at 60 material batches and 100k triangles per
kit before host passes. Spend detail on near silhouettes, thresholds and furnishings.

Use marks for mission, conversation, camera, route, cover, eva and entrance
positions. Boarding and return marks are optional landmarks. The hull supplies
the actual transfer points. Use anchors for reservable staff workstations and usable furniture. Use live
residentPassage for short supported segments and lineOfSight for visual obstruction.
Use existing production interactions and task rewards when a destination is migrated.
No kit changes an interaction id, a save or a protocol. EVA, detention and weapons
remain architectural provisions in this phase.

## Ownership and proof

The compiler and structureWalk share a pure placement transform. Deck supports
are checked in each room's frame at the pilot's current level. Capsule and camera
solids use oriented boxes. Rotated slopes use conservative camera strips. The GPU
may retire room buffers beyond the projected range with ten metres of hysteresis.
Detailed geometry is retained on CPU for re-upload. The distant mass replaces
the detail. Collision, marks, returns and control state remain authoritative throughout.
The lab owns finish resources, atlas and geometry teardown. Use branded signs on
real backing and share powered fixtures with the four independent lighting presets.

constructedStation creates a fresh facility definition. destinationAccess uses
StationSimulation occupancy, the exact lease token and landed controller, and
transforms the site into the production ShipBoarding frame. The test host must
validate access on each tick and release it on disconnect. The lab has no network
entry point. See tests/destination.test.ts for the isolated MultiplayerWorld,
three-pad sweep, boarding, lease loss and loop fixtures. See constructionShell.test.ts
for retirement and the existing cityPlan, heliosPort, boarding, publicWing and
multiplayerWalking suites for unchanged production behavior. For each kit test
serialization, every variant, spawn, clearances, traversal and interactions. Scope
Biome and Vitest to your own files. The lead verifies the integrated browser.

## Integrated examples

The lab selector lists 26 kits and four walks. Connected tour and District spaceport
keep their original layouts. See [browser controls and commands](playtesting/README.md#architecture).
The new plans are in `src/engine/stations/expedition.ts`.

- **Expedition campus** joins 14 rooms with 14 links. From Terminal Square walk
  north across the boulevard to Orbital Exchange. Continue up the stairs to the
  boarding bridge and cutter, 3.2 m above street level. The east route through
  the shelter leads to Lookout Plaza. Continue east for the checkpoint, or go
  south through the farm and west along the marina to return to the square.
  A passenger gallery connects the square to the three-pad apron to the south.
- **Habitation wheel** repeats one 45° sector eight times. The final socket must
  coincide with the first. Each sector retains independent seals, labels and
  interaction keys. Use Stats to follow the room change at a joint. The radial
  construction computes the hub from all joint positions. The exterior Noclip
  camera frames the solar arrays, spokes and observation domes together.

| Kit               | Layouts                                        | What to check                                                                            |
| ----------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 18 Infrastructure | Grand air terminal, Orbital freight yard       | Compare the operations board to three flight envelopes. Pads use Helios spacing.         |
| 19 Urban streets  | Civic boulevard, Market promenade              | Cross at grade and signal at the tram stop. `placeOnStreet` takes a generated city road. |
| 20 Orbital        | Boarding bridge, Habitation wheel              | Test bridge seals and follow the angled sector joints.                                   |
| 21 Frontier       | Rime Survey, Caldera Station                   | Trigger decontamination. Inspect the insulated dome and raised thermal shelter.          |
| 22 Waterfront     | Tidal marina, Underwater gallery               | Hoist the oyster cradle and descend to the glazed gallery.                               |
| 23 Resources      | Harvest exchange, Deepcore refinery            | Operate the irrigation boom and inspect the drill travel.                                |
| 24 Shipboard      | Survey cutter, Freight tender                  | Sit at the helm, rest in the berth and test the inner hatch. The outer seal stays shut.  |
| 25 Security       | Watch station, Custody wing, Operations bunker | Open the bulkhead, inspect cover and follow the guard route.                             |

## Production migration boundary

Keep the site identity and layout revision stable while occupied. Each placement
is translated in three dimensions and turned around the local up axis. The host
provides the oriented station frame. A tilted deck with independent local gravity
would require a separate walking frame. The current pad adapter accepts level pads.
Projected detail changes affect presentation only. The construction graph stays
resident, including the path back to a ship. No state is saved by either demo.

`tests/expedition.test.ts` drives the real fixed-step controller around the loop,
across the gate, up to the cutter and back, and around the wheel. It installs a
test-only station in an isolated MultiplayerWorld, sweeps each pad approach and
exercises boarding with a restored lease. `tests/destination.test.ts` covers an
obliquely rotated apron, conflicting leases, occupant exclusion, line of sight,
camera selection, interaction range and removal. Berth ids are unique across
the entire compiled station, including names with embedded dashes.

The campus and wheel exercise shared leases and equipment reservations in process.
Each boarding visit has its own local deck. These examples do not grant mission
rewards, write live saves or run networked transit.
Noclip is a free inspection camera. Flight bounds display the coarse collision boxes.
Rime Survey compiles a separate production plan using these contracts. See the
[migration notes](rime-survey.md#reuse-the-migration-pattern) for walking,
clock synchronization and stable save identifiers.

## Local performance check

The performance replay sampled 2.2 seconds per start, holding W except for the two
idle views. The browser was headless Chromium on Apple M2 Pro using ANGLE Metal,
1600 × 900, DPR 1, Signature and Daylight. Counters include reflection and shadow
passes. No capture, other replay or test workers ran during the measurement.

| Start             | Earlier mean draws | Current mean draws | Current mean triangles |
| ----------------- | -----------------: | -----------------: | ---------------------: |
| Gallery at rest   |                165 |                165 |                212,857 |
| Connected tour    |                147 |                147 |                201,612 |
| Grand interchange |                284 |                284 |                369,413 |
| Expedition campus |                  — |                249 |                294,158 |
| Habitation wheel  |                  — |                171 |                229,595 |

The eight new standalone walks averaged 65, 101, 59, 91, 82, 99, 99 and 95 draws
respectively. Across the 26 shared samples, average draw counts changed by at
most one per frame. The 95th percentile frame interval was 16.7–16.8 ms in each
of 36 samples. These short measurements cannot establish GPU headroom, cold
loading cost, long-session memory usage or networked performance. Three cycles of
District spaceport, Expedition campus, Habitation wheel and Passenger Gallery
returned identical geometry and texture counts at each entrance. The lifetime
replay also checks a single canvas and its removal on exit.

## Adding a landing spot

Add a record to the station's `ports` array. This example faces local −Z
with a clear approach from +Z.

```ts
const quay: LandingSpot = {
  id: 'north-quay',
  name: 'North quay',
  clearance: [18, 12, 28],
  position: [0, 0, 0],
  orientation: [0, 0, 0, 1],
  approach: [0, 0, 330],
};
```

Keep the ID stable for leases and saved visits. Every spot declares its maximum
ship width, height and length in metres in `clearance`. Add an optional `departure`
point when takeoff follows a different route from approach. Use station coordinates
for all three positions. Place the spot over the station's own floor, with
the ship reference 1.397 m above it. Without a walkway, the pilot can walk
within that footprint and board again. No model or kit is required.

To mark a spot, add a station property such as
`guidance: [{ portId: quay.id, marks: true, signal: true }]`.
Kit 08 also offers `approach: true` and `number: 1`. Each option is independent
and visual only. Omit `guidance` for an unmarked station.

For connections to a terminal, use `stationWalkways(design, entrances)` to
record fixed entrance frames in the station's `walkways`. Match the position
and orientation of a spot to an entrance. Author routes, fixtures and staff in
the station plan. Moving a landing spot leaves those features in place.

## Production port assemblies

The authored ports share component recipes with Asset Library. Main
retains its own station frames, berth transforms and collision authorities.
The lab uses those builders under Cities and Space Stations. Assemblies provides
smaller through routes with inspection collars, lit display bays and a choice of
entry section. The through rail openings and open rear wall in those examples
keep the aisle clear. Main uses the secure side exit and closed service backs.

| Assembly                      | Installed source and ownership                                                                                                                                            |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Landing & Guidance            | Kit 08 offers optional landing marks, approach lights, an occupancy signal and a pad number. The preview floor belongs to the lab.                                        |
| Passenger Reception           | The two Pelagos ports share the Kit 01 vaulted gallery. Kits 02, 03 and 06 supply bays, pressure doors and seats. Haven uses Kit 22 tideglass.                            |
| Medical Centre                | Kit 02 service shell and Kit 14 intake desk, scanner bed and imager. Haven and Helios each have one public clinic.                                                        |
| Engineering Workshop          | Gate 01 Lounge uses the Kit 13 case. Kit 15 grid control serves Helios. Haven dispatch uses Kit 12.                                                                       |
| Communications & Relay Centre | Rime uses Kit 21 pressure spans and a Kit 17 receiver in the Field Workshop. The watch room, radio desk, Juniper and log retain their own bespoke geometry and contacts.  |
| Public Access & Transit       | Kit 04 heated ramp and Kit 19 shelter or arcade meet the authored apron. Rime retains its insulated street connection. Generated streets and lots begin beyond this work. |

### Adding a production placement

1. Register the model with its actual kit in `engine/stations/portModules.ts`.
   Use `streetFit` for a terminal's street access and `serviceFit` for its public rooms. Give it
   a stable key in that frame. Use metres from the finished floor, yaw in radians
   and a front facing +Z. Apply the pad offset once. The existing surface landing
   reference is 8 m above the station datum. The deck top remains 1.397 m below
   the ship reference so the original struts, pilot lift and return probes align.
   The supporting structure fills the gap under the raised deck.
2. Keep the public coordinates in `portServices.ts`. Use the same values for
   support, openings, interaction bodies, walking routes and camera starts.
   For a new room add floor and wall coverage in the terminal plan or Rime plan.
   Maintain the walking entrance even when a visitor comes from another pad.
   Keep the approach clear and update the facility solids for external changes.
   Unusable saved poses fall back to the same leased ship after lease validation.
3. Build the actual part in `characters/portParts.ts` or bake an existing kit
   mesh in `PortInserts.tsx`. Preserve the ranges through batching. For a structural
   span register its envelope, aisle and end obstacles in `portFrames.ts`. Call
   the same span builder from the production mesh and `structures/portSpans.ts`.
   Identify ranges with `portFrames/<model>#<key>`. Update `installedSource` with
   the original builder. Keep bespoke trim in its own named source. Only installed
   geometry enters the inventory. Dynamic visitors, moving leaves and ship gear
   are outside the static count.
4. Add a representative layout to `productionExamples` in `structures/assemblies.ts`.
   Define a valid spawn on every slope and check every starting section. Use
   `portSample` or `spanPlan` for the appropriate variant. The sample controls
   exercise the part locally. Transactions and mission dialogue belong to real
   visits. Production spans retain their native paints under lab lighting.
5. The simulation owns the public shutter and worker. Online, each station has a
   single controller. Every occupied berth contributes pilot coordinates relative
   to the same sill, including pilots in reconnect grace. The local snapshot
   carries optional door progress and worker pose. The client cannot request a
   pose or opening fraction. Separate pressure doors remain berth-specific.
   Preserve the protocol 34 interaction allowlist and revalidate paid work at
   the existing service boundary.

Run the productionPorts, walkingRoutes, publicWing, multiplayerWalking,
offlineWalking and architectureBreakdown tests. With the Playwright environment
from the [playtesting guide](playtesting/README.md), exercise the following.

```sh
node scripts/playtestStructures.mjs http://127.0.0.1:43170 ports test-results/ports
node scripts/playStructureSites.mjs http://127.0.0.1:43170 test-results/sources architecture
LOAD_SCENARIO=walking LOAD_SECONDS=10 npm run test:load -- 2
```

The ports replay compares renderer resources at identical starts across two
cycles, enters an additional section of each example and checks teardown.
The source replay includes kit isolation and return, display restoration,
geometry attribution, scope changes and worker cleanup. Use solo-walk, wings,
minimap and hangar for Main and development visits.
