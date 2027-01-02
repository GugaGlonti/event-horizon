# Asset Library construction guide

See [Procedural cities](procedural-cities.md) for the production skyline variants, street bookmarks and ride starts.

Open [Asset Library → Architecture](playtesting/README.md#asset-library) in the desktop development
launcher. Layout changes and visits stay in memory. The **Usage & Statistics** tab compares usage
across the catalogue. Choose **Characters & Interiors** to inspect a crew member or fitting.
[Rime Survey](rime-survey.md) uses the shared compiler with its own production layout.
Kit 01 is the reference. See `galleryPlan` in `src/engine/stations/passengerGallery.ts`,
`src/features/structures/passengerParts.ts` and `tests/structureKit.test.ts`.

See [Destination construction](destination-construction.md) for kits 18–25, the
Expedition campus and Habitation wheel, production adapters and scale guidance.

## Browsing the catalogue

Open **Interiors** to browse room variants or **Furniture & Props** to inspect individual
parts. Both lists share the kit catalogue's counts. Choose **Explore on foot** in a layout
or supported destination. For a dedicated walking start use **Test Realms → Characters & Walking**
or **Characters & Interiors → Walking Scenarios**. Both open the same chooser.

Searching the launcher for **Structure Lab** opens Architecture directly. An old
`?realm=structure-lab` bookmark still opens this inspector. For new links, select
the item and copy the resulting `?realm=assets&tab=architecture` URL with its options.
A bookmarked site stores the selected area and view. A private layout or landing
spot edit lasts only for the open inspector.

Use **Catalogue** at the top left to show or hide the sidebar. In Kits and
Assemblies, Explore on foot and Noclip start with the catalogue tucked away.
Open it to switch models while exploring.

Search kits, assemblies, cities, stations or landing environments by name, ID or
catalogue alias. Each list remembers its search during the library visit.
Press **Enter** in search to load the first match, or **↓** to browse the results.
In a list, **↑** and **↓** move focus, **Home** and **End** jump to the ends,
and **Enter** selects the focused item. **Esc** clears a search.

In Cities and Space Stations, choose a destination above the district and
facility list. The coloured dots follow the construction legend in the toolbar.
In Landing Spots, pick an environment above its list of berths.
The pictures show example views. Smaller ports without a picture use text rows.
To refresh a preview, save a 192 × 128 WebP of the lab view in
`src/features/structures/previews/` using the kit, assembly or site ID as its filename.

## Usage counters

Use **All Assets** on entry. From an inspector, select **Search Assets** or click a
counter to see where a component appears. Follow an installation to highlight it.
**Back to ranking** restores the original result when you started from statistics.
The sidebar counts the whole kit. The header counts the selected variant or part.
Use **Layout** to compare variants, or **Exploded** to compare individual parts.
Search the usage list, sort by count or location, or select **Unused** to find
entries with zero permanent placements. The total above the list covers the whole
category even during a search. A dash means the inventory is pending or unavailable.

- **Main** counts distinct permanent placements in the Cities and Space Stations
  catalogues. **Sites** counts distinct destinations. A location can contain many
  copies. Generated lots count even while their detail is unloaded.
- **Lab** counts indirect uses in assembly examples. A kit or variant counts once
  per section. A part counts once per occurrence within those sections. Click an
  assembly reference to highlight the section in Layout.
- **Assemblies** shows shared part placements (↗). The complete example layouts
  exist only in the lab. If several sections share a part, a given installation
  in Main counts once for that assembly.
- **Landing Spots** and **Environments** count the installed guidance options on
  each berth or across the host. A bare berth has zero. The empty studio and draft
  toggles never add to Main. **Sources** groups non-kit architecture by builder and family.
- Open a location, then select **Highlight** for all matches or choose one placement
  to focus it in Architecture Breakdown. **Spot** opens that exact berth. The
  camera starts at the first match. Repeated moving parts with one selection ID
  highlight together and show the number of copies.

For example, find **Approach lights** in **Parts** and expand Nivalis Observatory.
The three berths each have a light installation. Choose **Spot** to inspect one
or follow its placement to see the lights in context. **Open Kit 08** selects
**Approach lights** on the Port installation variant. If you started at the part,
the kit restores its finish, lighting and framing. **Return to Space Stations**
brings back the highlighted installation. Its orbit is independent of the station
overview. For a district or facility, **Open site** selects that branch of the area
tree. Use **Highlight** separately to see the matching placements across the site.

## Kit 26 · Elevators

Choose **Kits → 26 · Elevators → Layout**. Select Panoramic, Passenger,
Industrial, Freight, Platform or Express to load its defaults. Set two to four
floors, a 4–6 m square cabin, 6–10 m floor spacing, time per floor and acceleration.
The upper doors can face the entrance, open opposite it or open on the right.
**Exploded** separates the cabin, guides, enclosure, shutters, landings and drive.
**Collision** shows the moving tread, overhead clearance and landing barriers.

**Explore on foot** starts inside the car on floor 1 by default. Choose **Top landing**
to start outside the upper door. In Manual, stand in front of the opening on
your floor and press **E** to call the car. Side walls and closed shaft panels
block access to the controls. Inside, **E** rides to the next floor in the indicated
direction. Press a floor number to go directly there. Try **Express → 3 → 1**.
In Auto, these six configurable presets wait five seconds at each floor and reverse at the ends.
The lab holds a closing door open while you straddle the sill. Split doors
and shutters allow passage once they are more than 94% open. The illuminated panel follows
the car and a chime sounds on arrival after keyboard input.

### Station presets

Choose a station in **Layout** to load a single lift on the lab's test landings.
**Assembled** and **Exploded** let you inspect the original cabin, shaft and
door parts separately. **Explore on foot** starts with the lower doors open.
The dimensions, exit direction and travel times are fixed to match each site.

| Preset         | Cabin     | Rise | Travel | Stop including doors | Upper exit            |
| -------------- | --------- | ---- | ------ | -------------------- | --------------------- |
| Solara Orbital | 5.2 × 6 m | 46 m | 8 s    | 8 s                  | Opposite, split doors |
| Rime Survey    | 4 × 4 m   | 12 m | 6 s    | 8 s                  | Opposite, glass gate  |

Each preset defaults to **Auto**. For a return trip on demand, select
**Top landing** and **Manual**, press **E** to call the car, walk inside and
press **1**. The lab runs its own cycle independently of live station traffic.

Select **Cabin** and cycle through **Lighting** to inspect the brass and lacquer
in Solara. **Emergency** switches
the lamps to red. **Blackout** leaves dim markers for orientation.

### Vertical Access and Cargo presets

Select **Vertical Access** or **Cargo** in **Layout** to inspect the two-stop
lifts from Kits 04 and 13 on the same test landings. In **Exploded** or
**Assembled**, click **Lift** or **Shaft** to isolate that part.

| Preset                          | Platform    | Rise  | Travel |
| ------------------------------- | ----------- | ----- | ------ |
| Vertical Access · Panorama lift | 3.2 × 3.2 m | 3.2 m | 2.4 s  |
| Cargo · Open platform           | 3.6 × 4 m   | 2.8 m | 2.35 s |

Both use their original reversible switch. Press **E** to ride, press it
again during travel to reverse, or choose **Top landing** and press **E** to
call the lift. The **Cargo layout** selector switches between **Dispatch
warehouse** and **Cold storage**. Use **Signature** to compare their colors.

### Reusing an elevator

Use `addElevator` in `src/engine/stations/elevator.ts` to place a car in a kit.
It binds the car mesh, moving tread and camera slab to one drive. Give each
shutter the same drive ID, its zero-based `landing`, a solid and an opening
translation. See `kits/elevators.ts` for the shaft cutout, doors and landing
supports. The Vertical Access and Cargo kits use the two-stop switch with
their original car models, collision and travel times.

Solara Orbital and Rime Survey use `ElevatorSchedule` to
sample the car and doors at absolute world time. Each keeps its own geometry,
berth transforms, gate motion and sill clearance. The shared `ElevatorRider`
applies that clearance and carries a jumping pilot relative to the cabin.
The lab controls affect only the disposable walkthrough.

## Landing Spots

Select **Landing Spots** from Kits for an empty one-metre inspection grid.
From **Space Stations** or **Cities**, select a destination and click
**Inspect landing spots** to keep its architecture and surroundings. The
**Environment** list also includes smaller ports without district bookmarks.

1. Choose a **Landing spot** and **Hull**. The fit check compares the hull's
   width, height and length with the declared clearance. Use **Top** for the
   footprint, **Side** for height and **Lane** for the approach. Drag to orbit,
   right-drag to pan and scroll to zoom.
2. Toggle the clearance box, approach path and walkable surfaces separately.
   The blue path shows the entry, overhead and touchdown points. The autopilot
   rounds the descent between them. The green outlines show support patches.
   Collision, shutters and lifts still determine where you can walk.
3. Switch Kit 08 marks, occupancy signal, approach lights or numbering on or
   off. These controls affect only the selected spot's optional guidance.
   Paint and structures built into the host stay visible.
4. Choose **Edit** to try a position, yaw or approach point in station coordinates.
   Enter metres and degrees. The spot must sit over a floor for a natural exit.
   If a change moves the ship away from an authored entrance, the lab reports
   **Footprint only**. The station, staff and walkways remain in place.
5. **Test landing** starts at the approach and requests that exact berth through
   the normal landing controller. **Test boarding** starts parked. Wait for
   **F · Exit ship**, walk with WASD, and press F near the ship to reboard.
   Tab takes off. Escape returns to inspection.

**Reset spot** restores the original placement and guidance. Changing spots or
leaving the tab discards the draft. The lab uses a disposable fleet and never
edits the Main catalogue or opens a multiplayer room.

## Inspecting a place

**Kits** contains the individual modules. **Assemblies** contains Passenger terminal,
Connected tour (nine kits), District spaceport (seventeen kits), Expedition campus
and Habitation wheel plus the six [production examples](destination-construction.md#production-port-assemblies).
Passenger terminal reuses the five sections from the hangar
through the concourse of District spaceport. Add a connected layout by registering
its pure assembly builder, stable unique ID, display name and route description in
`src/features/structures/assemblies.ts`. Preserve the existing starts and connection
tests. Each visit creates its own moving fixtures and occupancy state.

**Cities** opens a citywide view of Port Helios, Pelagos Haven or Rime Survey.
Choose **District / Facility → Spaceport — The Listening Post** at Rime to see the
port and its walking bookmarks. **Space Stations** lists every orbital station from the
Main Universe catalogue. Standard stations offer exterior and berth views, a walkthrough of
the station exchange and a flight start at the first berth. At Solara and Kharon,
choose **Station operations** for timed arrivals, docking and cargo loading. See
[Orbital stations](orbital-stations.md) for the production walking routes and gate clocks.

At **Nivalis Observatory**, choose **W deck** for the landing plan or **Arrivals gallery**
to walk straight through the structural pod to the orrery. **Instrument spine** shows
the straight truss and **Spine detail** shows the pipework and coupling rings.

**Space Stations → Solara Orbital** opens the twelve-pad Manta directly.
**Three-quarter**, **Above** and **Rear entrance**
show the through passage. **Flight deck** and **Twelve pads** show the two rows of six pads.
**Front threshold** and **Rear threshold** show the recessed pressure walls beneath the flight deck from matching approach angles.
**Paired aprons** looks down on the curved steps from Pads 09 and 10 to their lifts.
**Wall walkway** looks along the east pedestrian route toward the opposite opening.
For public transport, select **Station operations → Upper platforms** in context.
Each **Gate 01–04 · boarding** view opens on an active service. The **Gallery · arriving liner**,
**Gate 01 · bridge** and **Gate 01 · pushback** views start just before those events.
These four upper gates are separate from the numbered pilot pads below.
**Gate 01 · follow arrival** and **Gate 02 · follow arrival** track the liner and
commuter through the opening to touchdown. **Gate 01 · follow departure** follows
vertical liftoff, footpad retraction and a level thruster pivot. **Gate 01 · outbound** looks back
toward the station as the ship accelerates. Orbit and zoom work while tracking.

**Flight** starts on Pad 01. From **Ship platform**, follow the curved steps to the west wall.
The teal stripe runs past all three lift banks on each side. Each pad is paired with an elevator of the same number. The
12 cars shuttle between the hangar and the glazed wings. Each car stops for
eight seconds and takes eight seconds to travel 46 m. Wait for the doors to
open, walk inside and leave through the opposite doors at the next stop.
**West lifts** and **East lifts** start at deck level. **West landing** and
**East landing** start upstairs. Press I to hide the controls. Use **Elevator arcade** and **Panoramic lifts** to watch the
cars, or **Wing glazing** to look into the gallery from outside.

Main, multiplayer and all labs share the same twelve boarding platforms. Pad 01 has a
service terrace. The lab runs
in a disposable solo session. Run
`node scripts/playStructureSites.mjs http://127.0.0.1:43170 test-results/manta manta`
against a running development server to check the views and both walking levels.

- The first view frames the selected area. Drag to orbit, right drag to pan and
  scroll to zoom. **Noclip** moves a free inspection camera with WASD, R/V, Shift
  and the arrow keys. The ship stays parked. Reset view returns to the bookmark.
  In any Noclip view, choose **Shift speed** in the bottom bar. Auto keeps the
  original speed for the scene. The other choices multiply normal movement by
  2, 5, 10, 25 or 50 while either Shift key is held. The menu shows metres per
  second and remembers the multiplier across tabs until you exit the library.
- **Flight** starts a fresh P-8 Peregrine on Pad 01 or at the station’s walkable berth. Press
  Tab or click Take off. Once clear, use W/S for throttle, R/V for lift, A/D to
  strafe, Q/E to yaw and the arrows to pitch and roll. C cycles ship cameras.
  The ship uses the normal flight physics and collisions. Visibility stays In Context.
  Reset ship or change the light to restart at the berth. Leaving Flight discards
  the sortie. Kits and Assemblies offer Noclip only for aerial inspection.
- In Context uses the production world. Isolated shows the chosen subset against
  a dark background. Highlighted preserves foreground depth, dims the context
  and redraws that subset. It costs an extra pass. Visibility retains the camera.
  Walking always restores full context so physical walls and routes remain visible.
  Layout uses actual deck supports and obstacles.
  Choose a numbered stop in the sidebar to return to a supported walking start.
- Explore on foot uses the production pilot and keyboard. E interacts and F boards
  near the ship. I hides the destination controls. Escape
  closes a conversation, restores controls or returns to the area overview.
  Explore on foot and Layout are available where the site has a boarding deck.
- Lighting recreates the disposable visit at the selected bookmark. Surface
  settings use local times verified in `structureSites.test.ts`. Solara has a fixed
  stellar bearing, so the lab simulates twilight and night by reducing incident
  light. Emergency also dims the hangar lamp or selects the surface reserve circuit.
- Diagnostics shows current render counts, resident blocks and terrain patches,
  worker failures and live deck information. Exterior wireframes show the selected
  flight volumes. The walking overlay follows moving collision boxes. Raised decks and structural piers
  have dedicated flight boxes. Terrain sweeps own ordinary graded streets.

### Terrain & Foundations

In Cities, choose **Terrain & Foundations** beside Architecture Breakdown. Compare
Natural terrain and Engineered terrain from the same camera. Changes marks cut and
fill. Foundations, Infrastructure, Water and shorelines, Vegetation and Complete
separate the site layers. Regenerate previews a local combination of growth stage,
density, direction and street pattern. Reset growth restores the original recipe.
Expand **Elevation & profiles** to compare the city datum, individual pad heights,
earthwork options and sections through the port, elevated roads and Haven outlet.
See [Terrain, growth and foundations](terrain-growth.md) for sample sizes, overlap
rules, support ownership and the browser checks.

### Checking city surroundings

The Cities tab waits for terrain coverage at the settlement on its rotating planet.
The overview and free camera drive local terrain, vegetation, atmosphere and
district detail while the visit keeps the original ship and berth. At altitude the
camera prioritizes blocks along its sightline with a bounded look-ahead. Explore on foot
uses the normal pilot position. The active city retains up to 16 detailed blocks.
When the planetary graphics budget fills, unused terrain tiles can yield space
to new camera detail while displayed tiles and transition parents stay pinned.

Run `node scripts/playStructureSites.mjs http://127.0.0.1:43170 test-results/city-context cities`
on a fresh development server. Inspect all three overviews, aerial bookmarks and
street starts. The replay checks that terrain loads beyond the globe, scenery
tiles arrive, detailed blocks change and the berth stays the same. Compare
`report.json` across runs at the same viewport and graphics settings. The reported
visual MiB covers the tracked planetary allocations only.

## Architecture Breakdown

In **Cities** or **Space Stations**, open **Architecture Breakdown** next to the
construction status. The status describes how the area was built. The panel groups
the actual architectural components by their source. A generator can place a shared
model or a kit part. **Inspect source** reports its placement separately.

Select a source row to filter the scene. The small arrow opens its children. The
percentages on _every_ row use the measured subtotal for the current area, including
its children. Changing the bookmark or the light leaves this inventory intact.
An empty scope has zero share. Missing measurements show N/A or a known subtotal.

- **Highlight** mutes the context and redraws matching components with the original
  depth buffer. **Isolate** shows just the matches. **Hide** removes the matches from
  the normal scene. These filters temporarily override area visibility. **Restore**
  resumes the previous setting. Selecting another area clears the selection.
- **Locate** isolates a placement and orbits its transformed bounds in the first
  berth's coordinates. It leaves a walking or layout view. **Reset view** restores
  the bookmark. Walking and layout suspend filters so the pilot sees physical walls.
  Picking and navigation never use a hidden mesh as a camera target.
- **Inspect source** gives the builder or model, parent and placement. For a kit,
  open its variant and use the return button in Kits. The lab keeps a single return
  record with the exterior camera, bookmark, area, lighting, metric and selection.
  A walking return restarts at the supported bookmark.
- Try **Port Helios → Spaceport → Modular Kits → 08 → Port installation**.
  Isolate a single flight deck, inspect its source, open Kit 08 and return to Cities.
  In Rime, expand Kit 21 to see eight pressure spans. The two bespoke gallery entries
  cover the end treatments and supporting architecture. Their planning reference
  remains available separately. A common finish or dimension earns no kit credit.

### What gets counted

The inventory covers the intact development destination's permanent built fabric.
A named structure, installed fixture, continuous assembly or independently placed
module owns its geometry. A row of fixed seats counts as one installation. Repeated
rows, fixtures, berths, decks, roads and generated lots have individual keys.
A single gate's frame, railings and lights share its key even across material batches.
The parent area sums its leaves without contributing another copy.

Included sources are the terminal and station builders, pad surfaces,
signage, service installations, berth markings, approach beacons, city buildings,
roads and paving. The observatory is a bespoke asset on a generated civic lot.
The inventory omits terrain, weather, landscaping, sky, shadows, actors, visiting
ships, inspection helpers, visit-only shutters and dressing. Permanent elevator
components use the station variants of Kit 26. Permanent furnishings inside a larger named installation may be grouped
with that installation. Detail replacing a proxy keeps the original placement ID.

| Measurement            | Definition                                                                                                                                                                                                                                                                                                       |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Architectural coverage | Estimated cubic metres occupied by an approximately one-metre-thick sampled shell. Transform each triangle into berth space, project onto its dominant plane and sample at metre cell centres. Use a centroid sample for small triangles missed by the grid. Store the union of occupied cells.                  |
| Instance count         | Distinct component IDs weighted by their installed copies for shared moving batches. Material splits, streamed tiers and drawing passes never multiply the count. The family count groups placement names.                                                                                                       |
| Triangle count         | Full reference builder index count divided by three, or vertex count divided by three for unindexed geometry. Apply once per placement. Use detailed city templates, near Rime models and LOD0 imported geometry. Exclude proxy tiers, repeated passes and fades. Frame submissions are separate in Diagnostics. |

The first contributing surface owns a cell, in stable builder order, with the
port ahead of generated city buildings, streets and lot paving. This keeps area
totals additive across levels and overlap. Close fixtures can receive zero cells.
The grid can exaggerate fine trim and understate thick solids. Coverage measures
occupied shell cells, including decks and walls. It does not imply usable room
volume, enclosed air, actual material quantity or a filled bounding box.
The worker uses 16 × 8 × 16 m tiles and caps packed cell storage at 64 MiB.
A failed GLB decode leaves coverage unavailable and uses the verified manifest
triangle count. Its bounding box remains usable for Locate.

### Registering architectural sources

1. Give each placement a stable site-local ID. Reuse an existing plan key where
   possible. For a procedural building, join the generator's lot ID and district
   across all LODs. For merged components, mark the beginning of each contribution
   with `PortBatch.source`, `component` or `RimeBuilder.source`. Supply the same ID
   across structure, glazing, emissions and labels. An empty Rime tag explicitly
   excludes a non-architectural contribution such as a character.
2. Register the source in `architectureMetrics.ts` and the reference builder in
   `architectureInventory.ts`. Unregistered source families appear as Unclassified.
   Keep the source separate from the Authored or Procedural placement value. Pass
   a `kitSource` to `Survey.add` only for an actual kit model placement. Supply the
   catalogue ID, zero-based variant, adaptation flag and builder. Assign any custom
   additions to a separate source. Use the same ID on the render model.
3. Attach single-component ownership to `userData.owner`, merged ranges to
   `userData.sources` or instance IDs to `instanceSelection`. Keep source offsets in
   index or vertex units. Each instanced inspection batch supports 2,048 placements.
   Filtering changes temporary groups or shader mask bits only during the draw.
   The renderer still submits masked instances, so a lower pixel count need not
   reduce frame triangle counts. The source mask tracks streamed scene replacements
   and releases its listeners when discarded.
4. The disposable worker runs only on demand. It reads production plans, generates
   CPU geometry a model at a time and sends back only records and bounds. It decodes
   imported vertices without textures. The selected site's records are reused
   through scope, camera, metric and light changes. Replacing the site or leaving
   cancels work. Rendering continues with normal streaming. A focused Rime filter
   can admit the associated indoor batch to reveal a selected fixture.
5. Exercise `tests/architectureBreakdown.test.ts` and the architecture replay in
   [Playtesting](playtesting/README.md#architecture). When migrating an
   actual kit part, check for nonzero attribution in the affected scopes and verify
   the corresponding variant on return.

## Registering and migrating areas

1. Reuse the production `walkingPorts` identity. Include the source system in the
   disposable `structure-lab` realm in `testWorlds.ts`. Add a record in
   `src/engine/realms/structureSites.ts` with the category, four lighting times
   and bookmarks. Positions are metres relative to the first public berth. An
   exterior view gives eye, target and vertical field of view. A walking view
   supplies a supported deck anchor, facing, camera orbit, pitch and level.
   Prefer existing checked starts such as those in `rimeSurvey.ts`.
   Register the current design as the sole lab entry for its site ID. Verify
   the first view on a fresh launch and after switching away and back. The
   standard station selector should open the design without a separate toggle.
2. In `structureAreas.ts`, give each scope a stable ID within its site, a parent,
   construction provenance, ordered views and a subset of the station's collision
   boxes. Put parents before children and the overview first. Surface districts
   join the actual city plan to generated lot IDs. Only districts with surviving
   building boxes appear. Commerce is grouped with its actual host district.
   Update the area names when changing generator uses. Author separate station
   mappings for new orbital sites. Keep camera positions clear of the hull and
   any approaching traffic.
3. **Authored** (green) means deliberately designed. **Procedural** (gray) means
   generated. **Hybrid** (amber) combines both, as in a generated city with an
   authored port, or the Helios civic area with its observatory. Determine status
   from the builders. When replacing generated blocks, retire their old membership
   and update the status and test expectations together. Avoid future-only entries.
4. Production builders own the meshes. Attach a `lab:station:<stationId>` name
   to the owning root and `lab:<areaId>` to component roots. The parked craft and
   boarding platform use `lab:visit`. Generated buildings use their existing district
   circuit at both detail levels. For baked station meshes call `PortBatch.section`
   before appending each component. Keep a subtree contiguous within a batch.
   `SiteVisibility` applies temporary draw ranges, object visibility and circuit
   filters in a try/finally around the inspection pass. It never writes shared
   material colors, physics or save data. No picking or flight commands use hidden
   geometry. Production streaming and disposal remain with the source scene.
5. Check every bookmark and generated district against the source in
   `tests/structureAreas.test.ts` and `tests/structureSites.test.ts`. Extend
   `scripts/playStructureSites.mjs` with the new selectors, visibility checks
   and a representative visit. Compare the same camera and light across modes.
   Verify the original kit and assembly replays before merging.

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

Use the [browser replay](playtesting/README.md#architecture) alongside the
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

Every section has one start, including the interchange. Explore on foot keeps all solids
and controls live and culls distant room groups, with a shorter 16 m reflection range.
The main view keeps 27 m of detail or a projected one-metre radius above 20 CSS pixels.
Deeper rooms outside the view through a district entrance can be skipped. All parts stay
available in Layout and Noclip. The shared signs use one atlas with finish-specific branding.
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

Run the [desktop replays](playtesting/README.md#architecture). The selector
check requires all 26 kit IDs. The spaceport replay starts at the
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
