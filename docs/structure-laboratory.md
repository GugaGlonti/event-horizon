# Structure Laboratory construction guide

## Ownership and registration

Each additional kit owns three files, with the same short camelCase stem in each.

- `src/engine/stations/kits/<stem>.ts` exports a pure named function `plan(variant=0): KitPlan`.
  It contains all authored layouts including the default connected demonstration. No Three,
  browser, React, global mutable state or feature imports. Keep source records JSON round-trippable.
- `src/features/structures/kits/<stem>.ts` exports `const kit: KitSpec`. The lead registers these
  modules explicitly. Use the same two-digit id and name in the plan and kit. Export no
  side effects. Keep all models and decoration in this file. Shared types are in
  `../kitSpec`. Six distinct nonempty model names fill the catalogue. Extra model names are
  welcome. The assembly clones each model at the positions in the plan.
- `tests/<stem>.test.ts` exercises both plan variants and the functional route. Run
  `npm test -- tests/<stem>.test.ts` and scope Biome to these three files. Coordinate any
  shared needs with the lead. The lead owns the registry, runtime, gallery, UI, docs,
  cross-kit tests and end-to-end checks.

## Geometry and connections

Use metres, radians, +Y up, -Z forward. Import `kitPlan, tread, type KitPlan` from
`@/engine/stations/structureKit` and `box` from `@/engine/characters/boardingLayout`.
The centred entry is at [0,0,2]. The exit is at [0,rise,2-length]. Both are 4 m wide,
3 m high. Each must have a continuous tread at least 4 m wide reaching its plane. No gaps,
overhangs, doors or transverse walls at either seam. The host owns glazed end caps,
shared aperture surrounds, and their collision. Use `endProfile` for narrower ends such as a bridge with outboard piers. The next floor starts at the preceding
exit height. Only Kit 04 changes the exit level. Default spawn [0,0,-1] can be overridden.
Keep the central route at x=0 clear both ways in the first variant. The integrated tour
runs straight through all nine first variants with W and E for any switches. Aim for
lengths of 8–20 m, up to 28 m for large structures. Use at least one additional layout
variant per new kit. Variants can change furniture, room arrangements or mechanisms.

```ts
const p = kitPlan('02', 'Rooms & Concourses', 10, 4, 12);
p.floor.push(tread(0, 0, -4, 10, 12));
p.obstacles.push(box(-4.9, 2, -4, 0.2, 4, 12));
p.pieces.push({ model: 'Deck', at: [0, 0, -4], layer: 'deck', explode: [0, -0.8, 0] });
```

A tread's height is at its centre. Positive grade rises toward -Z, maximum 0.577.
Use continuous graded support for stairs with closely matched step geometry. A separate
walkable level may overlap in XZ. The lab selects support near the current feet, tracks
the four paw probes and blocks unsupported drops. Provide solid undersides under high
landings and collision for all substantial walls, ceilings, machinery, rails and fixtures.
Leave at least 2 m headroom on routes and a 1.6 m clear path for the 0.84 m crew pilot.
The camera sweeps the same obstacles and actual floor slabs. Provide space for a 3.8 m
follow offset where possible. Test against the capsule controller.

## Moving parts

Each piece has a model, at, optional yaw `turn`, and an optional `explode` offset in
plan axes. Use these offsets to separate large parts in Exploded. Set `layer:'roof'`
for removable ceilings and `layer:'deck'` for every part using the deck finish. Layout
removes roofs. A `solid:[width,height,depth]` is a plan-axis box centred at the piece's
origin plus optional `solidOffset`. No implicit rotation of boxes. Use separate static
boxes for complex shapes. Never duplicate a piece solid in obstacles.

```ts
p.drives.push({
  id: 'west',
  label: 'Open gate',
  kind: 'switch',
  at: [0, 0, -4],
  range: 2.6,
  seconds: 0.65,
});
p.pieces.push({
  model: 'Leaf',
  at: [-0.6, 1.3, -4],
  drive: 'west',
  travel: [-1.2, 0, 0],
  solid: [1.2, 2.6, 0.12],
});
```

A drive moves every bound piece and its solid by the same translation at 120 Hz.
Use `kind:'auto'` for proximity, `'switch'` for the nearest E control. Switches sharing
an `interlock` string close each other before opening. Interlocks are local to the section.
The pressure lock uses two positive `pressureKPa` setpoints, 101 and 97. The sealed
chamber changes by 4 kPa per second. This is a timed pressure model with no gas flow,
vacuum or damage simulation. Mark full transverse barriers with `partition`. The
walkthrough skips sections beyond seated barriers except for close porthole inspection.
The softer mirror pass admits sections within 15 m. Collision, support and mechanism
state stay resident throughout. Use `'lift'` with
`platform:{width,depth,rise}` for a moving support. Its at is the centre of the bottom
tread. Bind the deck visual to this drive with vertical travel equal to rise. Do not
add its floor, slab or solid separately. E operates from either landing. Leave an open
shaft over the full travel, keep all moving solids clear of riders, and keep the footprint
clear of other treads. The host carries grounded riders and prevents partial boarding.

## Rendering and budgets

Use `new Fabricator(shop)` from `../fabrication`. Its block, arch, ring, rod, leaf and add
methods bake into material batches. Call finish() for each reusable model. Return a record
of Three Groups, with identity roots, from `models(shop,plan)`. The host disposes all
geometry, maps and materials. Reuse shared enamel, steel, glass, matte, deck, vent and
lamp finishes. Keep deck tops at local y=0. Use the generic finish profile unless the
geometry matches the specialized gallery shader. Use shop.trim and distinct accents for
Signature, Helios orange, Haven botanical pearl and Solara midnight brass. Draw on the
reference's layered ivory casings, rounded corners, petrol reveals, warm indirect lights,
fine brass seams, cyan guides and convincing variations in material roughness. Use lamp,
amber, core, access and guide batches for all four lighting modes. No extra light sources,
textures, render loops, per-frame allocations or private caches.

Aim for <60 static draws and <90k triangles per default new module. Merge repeated small
details, use bevels selectively and inspect at walking height. Each plan is capped at
128 placements, 128 supports, 256 static obstacles and 16 drives. The host shares one
512 × 288 reflection pass, pilot-only shadow and studio environment. Static views
render on demand. The 1600 × 900 DPR 1 pre-migration Chromium baseline on an M2 Pro
averaged 224 moving draws, 165 standing, zero after the exploded view settled.
Compare short matching samples with diagnostics off. Stats shows the preceding frame
including secondary passes. Full tour cost depends on viewing direction and location.

Before integration check JSON identity, validateKit, both seams, solid boundaries,
motion and every variant with `structureWalk(joinKits([plan()]))`, `run.step(input,1/120,use)`
and `run.pilot.pose.position`. Use a one-tick E pulse. The lead checks all modes,
lighting, reset, disposal, snapshots and route continuity with the integrated browser.


## Integrated demonstration and results

The pure `structureTour` recipe joins the short gated gallery and first variant of each
new kit in numerical order. Keep this explicit order aligned with the two-digit kit ids
used by the renderer. The resulting station is 151 m long with one 3.2 m level change.

| Kit                       | Layouts and checks                                            | Mean walking draws |
| ------------------------- | ------------------------------------------------------------- | -----------------: |
| 01 Passenger Gallery      | Editable bays, observation gate                               |                225 |
| 02 Rooms & Concourses     | Arrivals hall, quiet lounges, open rotunda                    |                 75 |
| 03 Doors & Airlocks       | Pressure lock, security checkpoint, passenger transfer        |                 85 |
| 04 Vertical Access        | Grand staircase, central ramp, express lift                   |                 77 |
| 05 Service Corridors      | Coolant loop and air exchange, movable fan guards             |                 73 |
| 06 Furniture & Interiors  | Sky lounge and transfer office, ticket feeds and luggage tray |                 83 |
| 07 Workshops & Machinery  | Engine overhaul and twin hoists                               |                 82 |
| 08 Hangars & Landing Pads | Hangar 08, traversing gantry, twin launch pads                |                 68 |
| 09 Exterior Architecture  | Signal bridge, covered viaduct and exterior tower shells      |                 71 |

These are short headless Chromium samples on an Apple M2 Pro, ANGLE Metal, 1600 × 900,
DPR 1, daylight Signature, holding W for 2.2 seconds from each spawn. The lock sample
approaches a closed leaf. These are averages of WebGL submissions across all passes.
For the connected scene the same sample gave 147 at the gallery, 272 at Vertical Access
and 266 at Service Corridors. The static exploded view settled to zero. The first
gallery measured 224 before migration, 225 after, with stationary walking at 165 both
times. At the end of the finish sweep the gallery returned to 58 renderer geometries
and 11 textures. This checks a single return cycle, not long-term memory or slower GPUs.

Use the [browser replay](playtesting/README.md#structure-laboratory) alongside the
fixed-step tests. The lab demonstrates physical mechanisms and architectural finishes.
The fan rotors, workbench displays and high tower cabins are scenery. The pads do not
accept flight traffic. Fixtures reset on leaving the walk.

## District kit contracts for 10–17

Follow the same three-file and six-part convention above. The integration lead explicitly
imports each named kit into the registry. Run with the default development server restarted
after adding modules. Verify the live construction selector before capturing. Keep every
new plan 6–19 m wide and 8–22 m long (up to 42 m for the transit tunnel). Include two or
more complete variants. First layouts join the spaceport. Preserve a clear x=0 through
route from z=2 to z=2-length, including 4 m-wide flat entrance and exit treads.
Keep both ends at y=0. Additional raised walkways can overlap ground-level treads.
The tram is the exception to continuous static support. It carries the rider between
landings. Use a central route and make an E operation available close to the default
spawn for easy inspection. Keep deck tops at local y=0. Add no transverse end caps.

The host provides these additional arrays on every kitPlan. They are serializable.
Position triples are local to the section. The examples below illustrate individual
records, not a complete room.

```ts
p.signs.push({ text: 'BOTANICAL COURT', at: [0, 3.2, -4], width: 3.3 });
p.anchors.push({
  id: 'couch',
  kind: 'sit',
  label: 'Sit',
  at: [1.25, 0, -2],
  range: 1.35,
  pose: [2.24, 0.46, -2],
  yaw: Math.PI / 2,
});
p.anchors.push({
  id: 'sleep',
  kind: 'sleep',
  label: 'Rest',
  at: [-1, 0, -4],
  range: 1,
  pose: [-2, 0.49, -4],
  yaw: 0,
});
p.anchors.push({
  id: 'scan',
  kind: 'use',
  label: 'Run scanner',
  at: [0, 0, -1],
  range: 1.25,
  needs: ['power', 'air'],
  result: 'Scan complete',
});
p.anchors.push({ id: 'nurse', kind: 'staff', label: 'Attendant', at: [2, 0, -4], range: 1 });
p.belts.push({ at: [0, 0, -5], width: 2, depth: 6, speed: 1.5 });
```

- Signs are 16:3 luminous plaques, facing +Z by default. Optional turn rotates about Y.
  Place on a visible solid backing or suspend them from the ceiling. The host applies the
  finish brand. Reserve headroom and avoid the entrance and exit collars.
- Each anchor owns a unique id and a supported approach at ground height. A shared
  occupancy lease admits a single actor. Staff is reserved for NPC placement. E uses
  the nearest fixture or drive and E again returns to the protected approach. Provide the
  actual seat or bed top centre for pose, with clear space above. Yaw 0 looks toward
  -Z and positive π/2 toward -X. Use anchors need a concrete result. Prefer moving
  equipment on drives for physical responses. The lab uses a real Sit clip and a
  reclining rest pose. Keep dismounts outside the paths of moving machinery.
- Only Kit 15 declares `p.feeds.push('power','water','air')`. Add one anchor of
  kind switch per utility with matching circuit field. These switches control the whole
  connected lab. Air and water need power. Other kits can add needs arrays to anchors
  and switch drives. Leave essential egress and lift drives independent. Standalone kits
  have a local supply. This models availability, not pipe flow or oxygen depletion.
- Belts take a supported rectangle with positive speed toward -Z (maximum 3 m/s).
  The host draws moving light bars, applies the surface velocity, and checks blockers.
  The kit owns the tread, surface, rails and landings. Stop before thresholds.
- Kit 16 uses a tram drive. Example with two docks 20 m apart:
  `{id:'car',kind:'tram',label:'Transit',at:[0,0,-4],range:4,seconds:5,tram:{width:4,depth:5,dz:-20}}`.
  Its at is the near car centre. Use matching travel [0,0,-20] on each car piece,
  including the visible deck. Never duplicate its floor, slab or solid. The car owns
  a moving support and camera slab. Make it open-ended with safe side guards. At rest
  the near platform ends at -1.5 and the far one starts at -26.5. E calls the car
  from the empty dock or departs when fully aboard. Hold the rider during travel.
  Supply a safe supported approach and a continuous exit in both directions. Keep
  moving walls off the centreline. Skip overlapping static track support.
- Test using `run.services.active`, `run.services.powered('water')`, `run.drives`,
  `run.riding` and the real crew pilot. Check the first layout in both directions.
  Verify clearances for all entrances and reachability of furniture and controls.

## District spaceport

The second assembly is 100 m across and 173 m long. The terminal runs from the
berth through the workshop, pressure lock, gallery and arrivals hall. The interchange
owns one transverse floor and its two glazed ends. Each branch owns its interior
joins. The assembly adds a 20 m bay with one shared doorway for each district.
Use the section X offset for signs, collision, floors, poses and moving solids.
Branch coordinates start at the common exit plane. Local Y offsets accumulate
independently down each branch.

| District | X (m) | Walk away from the interchange      |
| -------- | ----: | ----------------------------------- |
| A        |   -40 | Cargo → Service Corridors → Power   |
| B        |   -20 | Garden → Clinic                     |
| C        |     0 | Stairs → Command at +3.2 m          |
| D        |    20 | Market → Lounge                     |
| E        |    40 | Exterior bridge → Tram → Residences |

Every section has one start, including the interchange. Walkthrough keeps all solids
and controls live and culls distant room groups, with a shorter 16 m reflection range.
The main view keeps 27 m of detail or a projected one-metre radius above 20 CSS pixels.
Deeper rooms outside the view through a district entrance can be skipped. All parts stay
available in Layout and Fly. The shared signs use one atlas with finish-specific branding.
The lab disposes the atlas, sign material and owned geometry when the assembly changes.
Room geometry is built up front. Visibility saves submissions without streaming out the
CPU-side models. A distant opening can lose detail when a group leaves range.

### New kit walkthrough checks

| Kit            | Layouts                                      | Try                                          | Mean walking draws |
| -------------- | -------------------------------------------- | -------------------------------------------- | -----------------: |
| 10 Landscaping | Glasshouse plaza, Orbital arboretum          | Fountain and garden seats                    |                 99 |
| 11 Habitation  | Panorama hotel, Crew quarters, Sky apartment | Rest, washbasin and privacy screen           |                 72 |
| 12 Retail      | Dining arcade, Market day, Supper club       | Booths, vending and service counters         |                102 |
| 13 Cargo       | Dispatch warehouse, Cold storage             | Conveyor pallet, cargo lift and loading dock |                 96 |
| 14 Medical     | Diagnostic ward, Specimen laboratory         | Imager, recovery bed and microscope          |                 80 |
| 15 Power       | Generation hall, Hydroponic reserve          | Power, air and water switches                |                106 |
| 16 Transit     | Residential line, Airport express            | Walkways, route map and two-way tram         |                109 |
| 17 Command     | Approach control, Orbital relay              | Approach console and deployable radar        |                 82 |

The residential line runs 20 m in 4.5 seconds and the express runs 14 m in 2.8 seconds.
Call or depart with E. A partial footprint holds the car at its dock. The pilot can look
around while carried. The station benches are usable. Seats inside the car are trim.
Essential transport and locks remain available on loss of main power. The controls
demonstrate local state and scripted results. There are no scheduled NPCs, live traffic,
economy transactions, medical effects, or persistent player changes.

### Verification and costs

Run the seven [desktop replays](playtesting/README.md#structure-laboratory). The selector
check requires all 25 ids and four connected layouts. The spaceport replay starts at the
interchange, crosses the bridge, rides in both directions, restarts on the stairs, reaches
the upper control deck and checks rest, seating, power and flight inspection. The tests in
`tests/spaceport.test.ts` also walk through the locks from the berth and return from every
branch with the fixed-step controller. Use `tests/structureServices.test.ts` and
`tests/transit.test.ts` for occupancy, moving walls, track edges and partial boarding.

These samples use the same local M2 Pro, Chromium Metal, 1600 × 900, DPR 1 and
2.2-second W input as the first tour. Recorded separately from screenshots, with
diagnostics off. The gallery stayed at 225 moving draws. The original tour averaged
147 at the entry, 272 at the stairs and 266 at the service corridor, compared with
148, 272 and 266 before this extension.

| District spaceport start | Mean WebGL draws | Mean triangles | 95th percentile frame interval |
| ------------------------ | ---------------: | -------------: | -----------------------------: |
| 08 Berths                |              132 |        162,182 |                        16.8 ms |
| Grand interchange        |              284 |        368,955 |                        16.7 ms |
| 04 Stairs                |              288 |        332,261 |                        16.7 ms |
| 16 Tram platform         |              123 |        166,404 |                        16.7 ms |

The frame interval is measured with requestAnimationFrame. These short samples do not
measure GPU headroom or the cost of loading the complete spaceport. Three alternating
visits returned to 79 renderer geometries and 9 textures at the berth and 58 and 11
in the gallery. The counters cover uploaded resources for those views. They do not
measure total memory. The free camera and collision overlay can submit more geometry.
