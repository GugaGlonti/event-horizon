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
