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
