# Destination construction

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
frame. The compiler prefixes port ids with the instance key. Use cap-independent
walkable apron surfaces under hulls. For P-8 testing the ship origin is 1.397 m
above the walking surface. Whole destination limits are 96 rooms, 384 sockets,
512 flight boxes and 32 berths. Aim at 60 material batches and 100k triangles per
kit before host passes. Spend detail on near silhouettes, thresholds and furnishings.

Use marks for boarding, return, mission, conversation, camera, route, cover, eva
and entrance positions. A mark records a location, not permission to perform an
action. Use anchors for reservable staff workstations and usable furniture. Use live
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

The lab selector lists 25 kits and four walks. Connected tour and District spaceport
keep their original layouts. See [browser controls and commands](playtesting/README.md#structure-laboratory).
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
  construction computes the hub from all joint positions. The exterior Fly
  camera frames the solar arrays, spokes and observation domes together.

| Kit               | Layouts                                        | What to check                                                                            |
| ----------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 18 Infrastructure | Grand air terminal, Orbital freight yard       | Compare the directory to three flight envelopes. Pads use Helios spacing.                |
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
Fly is a free inspection camera. Flight bounds display the coarse collision boxes.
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
