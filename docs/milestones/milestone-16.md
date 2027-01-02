# Milestone 16 — Realm Launcher & Unified Asset Library

**In progress · 9 of 10 phases verified** · [Milestone index](README.md) · [Roadmap](../roadmap.html) · [Current playtesting guide](../playtesting/README.md)

Separate playing the game, running a test and inspecting an asset. Give each asset one
searchable identity and let the user change tools without losing the selection. Keep every
existing start, inspection control, bookmark, usage counter and replay reachable.

**Example of done.** Search for Pip, open his profile, choose Walk, inspect the same
clip on the production model, compare motion and return to the profile. Follow a usage
link to his station, try a supported walk and return to Pip with the search and camera
intact. No step should silently select the flight pilot, the Peregrine or Kit 01.

## Starting point

Before 16.2 the [launcher](../../src/app/RealmLauncher.tsx) used the presence of a
scenario to choose between an inspector and a game. Before 16.3 the
[picker](../../src/features/realms/RealmPicker.tsx) hid `character-lab` behind
`structure-lab`. Searching for `wardrobe` returned nothing and `walking` opened
an exploded passenger gallery. Both searches now open their specific tools.

Before 16.5 a tab switch cleared the target. Pip became the Peregrine in 3D Models
and the default pilot on returning to the stage. The [library](../../src/features/assets/AssetsRealm.tsx)
now carries the actor and compatible motion across tools.

The [16.1 baseline](../verification/milestone-16/README.md) has **229 registered scenario starts**, **137 production models**
(99 characters including the flight pilot), **1,564 embedded clips**, **26 kits**,
**85 variants**, **11 assemblies** and **11 inspection sites**. Compare actual IDs
and relationships at migration time. Counts alone miss
substitutions, and the scenario list omits local courses and generated inspections.

## Destination map

Use three clearly labelled sections. Keep existing realm names searchable and preserve
the current capabilities of each world. The numbers below count authored scenario IDs
in [the realm catalogue](../../src/engine/realms/testWorlds.ts).

| Section           | Destination              | Existing scope            | Reachability to preserve                                                            |
| ----------------- | ------------------------ | ------------------------- | ----------------------------------------------------------------------------------- |
| Play              | Main Universe            | `event-horizon`           | Last system, offline fleet, multiplayer, settings and normal entry                  |
| Play              | Chapter I                | `chapter` at credits      | Direct chapter start, independent save, retry, receipt and exit                     |
| Test Realms       | Flight Range             | `flight-range` · 9        | Handling, course, hull selection and inspection camera                              |
| Test Realms       | Combat Arena             | `combat-arena` · 7        | Patrols, practice, opponents, waves, custom setup and rocks                         |
| Test Realms       | Ground Combat            | `ground-combat` · 19      | Walking, armory, equipment review, training, PvE and airborne starts                |
| Test Realms       | Characters & Walking     | `character-lab` · 38      | Ship and surface starts, parked resume, baseline and three additional local courses |
| Test Realms       | Landing & Docking        | `docking-lab` · 7         | Orbital, external and surface approaches                                            |
| Test Realms       | Planets & Terrain        | `planetary-lab` · 63      | Body starts, handoffs, archetypes, altitude and heading                             |
| Test Realms       | Cities & Weather         | `capital-lab` · 23        | City approaches, recovery, weather, lighting and timed passes                       |
| Test Realms       | Shipyard & Fleet         | `fleet-lab` · 34          | Fittings, trade, squadrons, Daybreak and isolated online checks                     |
| Test Realms       | Story & Missions         | `story-lab` · 23          | Fresh and resumed trials, cast, studio, directing and Chapter I sequences           |
| Test Realms       | Hyperspace & Multiplayer | `transition-range` · 3    | Travel, reconnect and room isolation                                                |
| Test Realms       | Sandbox                  | `sandbox` · 3             | Bounded setup, reset and debris                                                     |
| Development Tools | Asset Library            | `assets` destination      | Browse without a game session. Use `structure-lab` for disposable site sessions     |
| Development Tools | Performance              | `performance` destination | Read-only reports, comparisons, profiles, screenshots and 3D trajectories           |

Production exposes Play only. Preserve the desktop gate before any flight, tool or
world imports. Keep Chapter I and its development starts separate throughout
[14.8 integration](milestone-14.8.md#shared-simulation-integration).

## Library design

Open **All Assets** with search focused and no arbitrary scene running. Keep a filterable
catalogue on the left, the active preview in the centre and the selected item's tools
and usage on the right. Collapse panels on smaller desktop windows. Keep the item name,
current tool and return action visible. Reuse the terminal theme, keyboard focus states,
static CRT treatment and reduced-motion behaviour.

| Browse by                      | Records and contextual actions                                                                                                               |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Spacecraft                     | Single-seat, multi-seat availability and capital vessels. Showroom, cockpit where supported, gear, sockets, collision, paint, LOD and stress |
| Characters                     | Families, lineups, actors, rigs, stage, production preview, motion comparison, wardrobe, suit and fit review                                 |
| Weapons & Equipment            | Separate ship fittings, personal equipment and suits. Link to existing training displays for procedural weapons                              |
| Architecture                   | Buildings, construction kits, variants, parts, assemblies, layouts and walkthroughs                                                          |
| Interiors · Furniture & Props  | Two filters over shared variants and parts. Retain the selected variant and parent kit                                                       |
| Stations & Facilities · Cities | Distinguish model, installed site, district, facility, source, landing spot and berth. Link related records in both directions               |
| Nature & Environment           | Production scenery, terrain palette assignments and links to applicable site surveys                                                         |
| Animations                     | Actor and mechanical clips grouped by owner. Keep rig, source motion and in-game action distinct                                             |
| Materials & Textures           | Find models with existing material, texture and paint inspection data. Open the owning model and channel                                     |
| Usage & Statistics             | Overview, rankings, reuse opportunities, distribution, assignments, locations and lab examples                                               |

Retain **3D Models** as a searchable filter for all production entries. Let an item appear
under several filters using the same key. Label similar results by type and owner, for
example a station model and its installed site. Show only supported actions. Preserve
the multi-seat Tern's cockpit and crew station and existing restrictions such as character stress mode.
Do not fabricate texture records, rig editors, playable ships or new weapon models.

## Implementation sequence

Implement in order on the shared code path. Each phase must leave a usable launcher.
Replace a navigation path and migrate its callers in the same change. Keep compatibility
at the input boundary and remove superseded state owners. No parallel application,
gameplay flags, new simulation, asset re-export or save-format change is planned.

### 16.1 — Capture the compatibility baseline

**Verified · 2027-01-01.** [Coverage, commands and known failures](../verification/milestone-16/README.md)
· [Browser measurements](../benchmarks/realm-library-16.1.json)

- Enumerate realm IDs, capabilities, scenario IDs, defaults, setup bounds, launch and
  return actions, storage scopes and automation selectors. Include non-scenario entries
  such as the sealed chamber, motion review, terrain survey and blank landing studio.
- Generate a comparison report from the current manifest, kit registry, assemblies,
  sites, crew bindings and usage worker. Record sorted keys, target relationships,
  Main assignments, placements by site, lab references and category totals.
- Capture old URLs and representative UI flows before changing selectors. Measure
  picker readiness, first usable preview, usage worker time and repeated exits on the
  same machine and Vite mode used for final comparison.

**Pass when** every row in both maps has an owner, old entry point, intended destination
and a named automated or manual check. Store the baseline with its revision and any
local differences. Record existing failures separately.

### 16.2 — Separate destinations from simulation scopes

**Verified · 2027-01-01.** [Typed destinations](../../src/features/realms/launchDestinations.ts)
· [Browser checks](../verification/milestone-16/destinations.json)
· [Repeat measurements](../benchmarks/realm-library-16.2.json)

- In [testLinks.ts](../../src/features/realms/testLinks.ts) and `RealmLauncher`, replace
  the overloaded selection with typed destinations for Main, chapter, scenario,
  character courses, library and performance. A tool can request an explicit validated
  scenario. Opening the tool itself must never allocate a pilot or network room.
- Keep [realmDirectory.ts](../../src/engine/realms/realmDirectory.ts) lightweight.
  Derive launcher groups, keywords and supported actions in `features/realms`.
  Keep world validation and capabilities in `engine/realms`. Preserve the existing
  `structure-lab` and `character-lab` scopes for private berths, checkpoints and replays.
- Reuse cancellable preparation, generation checks, readiness timeout, error recovery
  and keyed teardown. Validate development access on dispatch, refresh and history
  navigation. Ignore late completions after cancel or a newer selection.

**Pass when** every previous launch resolves to its original world and scenario or
tool, malformed input fails safely, and no library or performance route enters room
resolution. Test rapid select, cancel, retry and leave with delayed imports.

### 16.3 — Group the launcher and route search results

**Verified · 2027-01-01.** [Launcher replay](../verification/milestone-16/launcher.json)
· [Playtesting guide](../playtesting/README.md#choose-a-realm)

- Update `RealmPicker`, `RealmCard` and `useRealmScroll` to implement the destination
  map. Preserve fullscreen, resume hints, recent entries, keyboard selection, scroll,
  clear search, empty results and focus return. Read existing recents without rewriting
  Main or conflating an actual walking start with a library visit.
- Return labelled actions for `wardrobe`, `walking`, `compare motion`, `interiors`,
  `landing spots`, `reuse` and legacy names. Send walking to the scenario chooser and
  wardrobe to the pilot fitting tool. Offer distinct inspect and practice results for
  ambiguous searches. Keep the full asset index behind library entry.
- Preserve `data-realm-id`, `data-active-realm`, `data-scenario` and the read-only
  laboratory status API. Update affected accessible names and script helpers together.

**Pass when** keyboard and pointer users can reach every destination, including both
chapter paths, at 980×600 and 1920×1080. Direct searches land on the requested task.
Production and unsupported-device checks must pass before continuing.

### 16.4 — Build one searchable catalogue

- Extend [usage.ts](../../src/features/assets/usage.ts) and the existing catalogue
  adapters. Derive a lightweight record with stable key, type, label, aliases, parent,
  related keys and available targets. Reuse `actorKey`, `modelKey`, `clipKey`, rig,
  fitting, suit, kit, assembly, site and scenario identities. Keep a clip scoped to
  its owner and a part scoped to its kit and variant.
- Merge actor and production targets by shared key. Keep an installed instance linked
  to its source, with its own location. Search names, IDs, families, roles, kit numbers,
  former category names and places. Filter and sort deterministically. Keep walking
  starts discoverable as actions and lab references outside production model totals.
- Populate initial results from metadata. Join the expensive placement survey by key
  when ready. Render pending, failed and retry states. Browsing models and characters
  must still work when the survey fails. Avoid eager GLB, scene or thumbnail generation.

**Pass when** every baseline identity resolves, every target is valid, no key has two
owners and overlapping filters return one row per key. A failed worker must never
make an unknown count appear as zero.

### 16.5 — Own selection, history and deep links in one place

Move selection into the library shell. Store the selected key, active tool, typed
tool options, catalogue filters and return context. Keep small per-item view settings
while unmounting inactive scenes. Reuse [inspection camera memory](../../src/features/assets/inspectionCamera.ts)
for framing. Keep live transforms, workers, WebGL objects and audio out of history.

| Input or action                                                                                                 | Required result                                                                                                     |
| --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `?realm=assets`                                                                                                 | All Assets. Explicit old tab links still open the corresponding inspector                                           |
| `?realm=structure-lab` or `?realm=character-lab` without a scenario                                             | Original architecture or character entry, respecting valid explicit tab options                                     |
| `?realm=character-lab&scenario=landed-p8`                                                                       | Same disposable start. Resume only under the existing same-tab parked-visit rules                                   |
| [Pip walking](http://127.0.0.1:43170/?realm=assets&tab=characters&actor=crew-pip&mode=Profile&clip=Walk)        | Pip, Profile, Walk. Switching to production preview retains actor and compatible clip                               |
| [Wayfarer showroom](http://127.0.0.1:43170/?realm=assets&tab=models&asset=aster-wayfarer)                       | Same model and supported showroom defaults                                                                          |
| [Eclipse approach](http://127.0.0.1:43170/?realm=assets&tab=architecture&category=Space+Stations&asset=eclipse) | Correct site, with valid area, bookmark, lighting and visibility restored when supplied                             |
| Usage, statistics and performance links                                                                         | Preserve usage dialog including empty search, rankings, category, sort, report, side, metric, trajectory and sample |
| Unknown asset, obsolete option or missing scenario                                                              | Explain the missing selection, fall back within the correct catalogue or return to the picker for an invalid start  |

- Centralize parsing and serialization in [assetLinks.ts](../../src/features/assets/assetLinks.ts)
  and `testLinks.ts`. Preserve existing URL spellings where possible. Validate each
  field against the selected target, remove stale owned fields and preserve unrelated
  diagnostics and fragments. Keep setup bounds, zero values and permitted ship overrides.
- One settled selection writes history. Push deliberate item and tool changes, replace
  transient corrections and ignore camera motion. Back, Forward and refresh restore the
  same selection without extra default entries. Preserve existing history state on replace.
- Remember search, scroll, focused result and origin through drill-down. Keep unsaved
  wardrobe and spot edits local to their owner. Preserve existing reset and discard
  behaviour and make any loss explicit before launching away. Never serialize drafts,
  live positions, online intent, permits, tokens or a resume instruction into a URL.
- Replace independent tab defaults and competing Escape listeners. A modal closes
  first, then the active subview returns, then the library exits. Respect existing
  pause, pointer unlock, text input and walking controls inside active sessions.

**Pass when** direct links, usage links, keyboard selection and history converge on
the same item. Cover stale URLs, blocked storage, a replaced canvas writing late,
a delayed search response and a non-default clip with no equivalent in another view.

### 16.6 — Integrate production models and the character stage

- Mount the existing `AssetLaboratory`, `CharacterLaboratory` and `MotionReview`
  through the common selection. Replace their outer catalogue navigation with shared
  results. Keep specialized controls local. Start with Pip and the Peregrine, then
  enumerate every supported model, actor, rig and clip.
- Preserve Showroom, LOD, Materials and Stress, including forced tiers, approach sweep,
  detail, FOV, lighting, background, paint regions, factory comparison, sockets,
  collision, interior, animation, raw export comparison, mixed models, instancing,
  animated copies, capture and performance readouts. Keep raw files optional.
- Preserve actor search, species groups, lineup pages, all actors, profile, berth,
  cockpit, study guides, playback, scrubbing, original versus in-game comparison,
  combat previews, suit suggestions, fit review and explicit pilot save or cancel.
  Preserve species restrictions and separate the player from the named roster.
- Keep production decoding and renderer-local leases in
  [useProductionAsset.ts](../../src/features/assets/useProductionAsset.ts).
  Release clones, mixers and leases on replacement. Never retain a hidden canvas just
  to remember selection. Keep intentional side-by-side comparisons working.

**Pass when** the Pip example works in both directions, pilot drafts survive compatible
view changes, cancel leaves saved fittings intact and the production benchmark can
still compare raw and optimized exports. Validate actual WebGL output and clip playback.

### 16.7 — Integrate architecture, sites and landing tools

- Bind `StructureLaboratory`, `DestinationLaboratory` and `LandingLaboratory` to the
  same selection. Retain kit and part thumbnails, exploded and assembled views, layout,
  section starts, lighting, finishes, collision and support overlays, walkthrough,
  noclip speed, stats and reset. Keep all assembly tours, doors, airlocks, lifts,
  trams, utility switches and interactive fixtures.
- Preserve area trees, bookmarks, visibility modes, station operations, formation
  controls, flight bounds, Architecture Breakdown, source highlighting and return
  paths. Retain Terrain & Foundations layers, profiles, growth previews and reset.
  Keep [site and kit controls](../structure-laboratory.md) as the parity reference.
- Keep blank-grid and hosted landing spots, smaller ports, hull fit, guidance,
  occupancy, clearance, approach and walkable overlays, cameras, editing, footprint
  warnings and reset. Keep the chosen host, berth, hull and allowed local edits
  through Test landing and Test boarding. Discard disposable changes on exit as today.

**Pass when** following a part to an installed source and back restores its exact
variant, highlight and framing. Check every site and assembly, an elevator ride, an
interactive tour, terrain regeneration and both landing workflows at Manta and Helios.

### 16.8 — Connect inspections to playable tests and back

- Offer **Test in Game** only for supported combinations. Display the destination,
  effective actor or hull and disposable scope before launch. A fixed P-8 start must
  never imply it accepts every selected hull. Keep ordinary realm entry available.
- Use the existing course chooser for Collision course, Moving station and Sealed
  chamber. Preserve its supported actors. Route ship and surface starts through
  `RealmLauncher` and the existing character scenarios. Preserve Silver Run, blocked
  lift, all parked berths, resume, worn ship, crowded room and flight baseline.
- Keep local kit walkthroughs with their existing deck owner. Use the existing
  `prepareFlightSession` and `SpaceScene` path for site flight, berth reservations,
  landing and boarding. Preserve the separation between private inspection berths and
  character checkpoints described in [architecture](../architecture.md#asset-library-and-passenger-gallery).
  Leave landing practice in the docking realm available independently.
- Carry a validated return destination with the launch. Restore the originating item,
  tool, search and focus after return, cancellation or failure. Direct launches retain
  their existing stage or picker exit. Never resume stale input, duplicate history
  entries or restore disposed sessions. Preserve pause, reset and explicit exit.
- Preserve all Main storage keys, chapter and story saves, tab-only fittings, disposable
  fleets, recents and per-realm preferences. Keep test multiplayer opt-in, endpoint,
  pool, reconnect and permit checks unchanged. Do not send library state over the wire.

**Pass when** selecting, launching, resetting, leaving and returning work from both
entry points. Verify that only the active scene owns input, camera and simulation.
A failed berth request, cancelled load or stale callback must leave a usable caller.
Compare persistent Main data before and after each disposable flow.

### 16.9 — Reconcile usage, reuse and statistics

- Retain the single [usage worker](../../src/features/structures/usage.worker.ts) per
  library visit. Join the architectural survey, crew and production bindings once.
  Reuse the result across tools, cancel pending work on exit and ignore obsolete replies.
- Keep Search Assets and counters available from every inspector. Preserve filters,
  sorting, unused-only, role and assembly links, location highlighting, Inspect,
  Where used, Reuse Opportunities and return to the originating ranking.
- Compare per-key placements, distinct sites, assignments, indirect examples and
  variant coverage to 16.1. Preserve Main uses as direct placements plus assignments.
  Keep lab examples, repeated previews and runtime traffic out of Main totals.
  Retain separate rig and model rows and separate counts for overlapping categories.
  Preserve utilization, reuse, concentration, all ranking orders and distribution.

**Pass when** the same source data yields identical baseline counts and rankings,
every related link resolves and opening a preview or replay leaves usage unchanged.
Explain changes from concurrently added content by ID before accepting the comparison.

### 16.10 — Verify parity and retire superseded navigation

- Remove obsolete picker exceptions, duplicate catalogues, tab-index dispatch and
  independent URL writers once their replacements pass. Retain old URL readers,
  storage keys, supported inspection modes and runtime isolation. Revert a failing
  migration step with its callers if needed. No data conversion should be needed.
- Update the [playtesting guide](../playtesting/README.md), [asset pipeline](../asset-pipeline.md),
  structure guide, architecture, project README, agent asset-reuse instructions,
  tracker links, browser scripts and benchmark selectors together. Keep historical
  verification records intact. Document where each former tab or scenario moved.
- Record the final comparison and unresolved limitations below. Keep the roadmap
  planned or in progress until the release checks pass. This tooling milestone
  does not close any outstanding Main integration work in other milestones.

**Pass when** the complete verification matrix has evidence and there are no unexplained
missing entries, broken links, changed counters, lost settings or new lifecycle failures.

## Verification matrix

Run the focused checks with each phase and the complete matrix before release. Extend
the existing suites to assert outcomes through public controls. Keep the old URL
fixtures even after updating the scripts to use the new navigation.

| Area                   | Checks and required evidence                                                                                                                                                                                                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Inventory and routing  | Extend `realms`, `testLinks`, `performanceRealm`, `assetPipeline`, `productionUsage`, `structureUsage` and `assetStatistics` unit tests. Compare all baseline keys and round-trip every authored start and supported target                                                                |
| Launcher               | Extend `verify:realms` suites `smoke`, `links`, `focus` and `panels`. Exercise all destinations, search aliases, keyboard-only navigation, compact windows, reduced motion, reload and browser history                                                                                     |
| Models and characters  | Run `assets:validate`, `assets:benchmark`, `characters:check`, the structure `assets` replay and realm suites `characters`, `crew-profile`, `excursions`, `hangar`, `chamber`, `minimap`, `wings` and `field-walk`. Include the Pip regression, fit cancel/save and motion comparison      |
| Structures             | Run the [structure and site replays](../playtesting/README.md#architecture) for catalogue, sidebar, usage, tours, lifts, finishes, construction, performance, lifetime, site views, noclip, flight, landing and breakdown. Include a terrain survey and a failed worker retry              |
| Gameplay and isolation | Run `main`, `main-landing`, `gameplay`, `arena`, `ground-combat`, `travel`, `solo-walk` at all four sites, fleet, story and chapter checks. Verify Performance stays read-only and both chapter paths keep separate saves                                                                  |
| Multiplayer            | Use the [isolated multiplayer setup](../playtesting/README.md#multiplayer-isolation) for `network` and integration tests. Confirm no automatic connection, no Main room joins from tools and unchanged travel and reconnect scope                                                          |
| Startup and production | Run `npm run check` and the `production` suite against preview. Check direct development links and browser history in production. Verify phone and tablet notices before flight imports and a clean desktop Main launch                                                                    |
| Resources and failure  | Run 20 switch cycles, `context-loss`, `pilot-lifetime` and structure lifetime tests. Delay imports, model downloads and surveys. Exercise cancel, bad data, WebGL loss, retry, blur and exit. Check console, active canvases, workers, listeners, audio and renderer leases after teardown |

### Repeatable checks

Use the [browser setup](../playtesting/README.md#run-browser-playtests) and default
Vite mode. Start development and production preview in separate terminals as required.
The commands below are the core comparison set. Run the other suites in the matrix
against their documented environments.

```sh
npm test -- tests/{realmBaseline,realms,testLinks,performanceRealm,assetPipeline,productionUsage,structureUsage,assetStatistics,usageParity,searchCatalogue,assetLinks,inspectorResults,gameTests,structureAreas,structureSites,terrainInspection,landingLab}.test.ts
dev=http://127.0.0.1:43170
npm run benchmark:realms -- "$dev"
npm run verify:realms -- "$dev" launcher
npm run verify:realms -- "$dev" destinations
npm run verify:realms -- "$dev" links
REALM_CYCLES=20 npm run verify:realms -- "$dev" smoke
node scripts/playtestStructures.mjs "$dev" search
node scripts/playtestStructures.mjs "$dev" navigation
node scripts/playtestStructures.mjs "$dev" inspectors
node scripts/playtestStructures.mjs "$dev" architecture
node scripts/playtestStructures.mjs "$dev" playable
node scripts/playtestStructures.mjs "$dev" statistics
node scripts/playtestStructures.mjs "$dev" tour
node scripts/playTerrainInspection.mjs "$dev" test-results/milestone-16/terrain
node scripts/playtestStructures.mjs "$dev" assets
npm run assets:validate
npm run characters:check
npm run verify:realms -- "$dev" characters
node scripts/playtestStructures.mjs "$dev" usage
node scripts/playStructureSites.mjs "$dev" test-results/milestone-16/landing landing
npm run assets:benchmark -- "$dev" test-results/asset-pipeline quick
npm run verify:realms -- "$dev" main
npm run check
# Start npm run preview after the build, then run the production check.
npm run verify:realms -- http://127.0.0.1:43171 production
```

For the remaining browser checks use the same local `dev` URL and the
[isolated multiplayer setup](../playtesting/README.md#multiplayer-isolation) for `online`.
Use a fresh output directory for each suite. Run timing captures without other
browser replays or test workers.

```sh
out=test-results/milestone-16/release
for suite in launcher destinations links focus panels characters excursions hangar chamber minimap wings field-walk main main-landing gameplay arena ground-combat travel context-loss; do
  npm run verify:realms -- "$dev" "$suite" "$out/$suite"
done
REALM_CYCLES=20 npm run verify:realms -- "$dev" smoke "$out/smoke"
CREW_HEAP=1 npm run verify:realms -- "$dev" pilot-lifetime "$out/pilot-lifetime"
npm run verify:realms -- "$dev" crew-profile "$out/crew-profile"
for site in orbital helios haven rime; do
  MAIN_SITE="$site" npm run verify:realms -- "$dev" solo-walk "$out/solo-$site"
done
for suite in assets search navigation inspectors architecture playable statistics usage sidebar ports tour elevators station-elevators kit-lifts spaceport construction lifetime catalogue finishes performance; do
  node scripts/playtestStructures.mjs "$dev" "$suite" "$out/kit-$suite"
done
node scripts/playStructureSites.mjs "$dev" "$out/sites"
for suite in noclip flight landing architecture; do
  node scripts/playStructureSites.mjs "$dev" "$out/site-$suite" "$suite"
done
node scripts/playTerrainInspection.mjs "$dev" "$out/terrain"
npm run verify:fleet -- "$dev" "$out/fleet-main" main
npm run verify:fleet -- "$dev" "$out/fleet-local" local
npm run verify:story -- "$dev" "$out/story"
npm run verify:chapter -- "$dev" "$out/chapter"
npm run test:integration
npm run verify:realms -- "$online" network "$out/network"
npm run verify:fleet -- "$online" "$out/fleet-network" network
```

Compare cold and warm runs separately. Record revision, hardware, browser, viewport,
DPR, sample count, median and p95 timings. Require zero surviving game canvases or
active session workers at the picker, no hidden flight on tool entry and no sustained
growth in retained resources after warm-up. Investigate slower startup, interaction
or frame times against matched baseline runs and document variance before sign-off.

## Acceptance record

**16.1 verified.** The [compatibility record](../verification/milestone-16/README.md)
maps each existing entry to its owner, destination and regression check. A repeat
capture matched all 2,949 usage records and 229 scenario definitions. The 20-visit
browser run and 12 link checks passed. The wider character suite exposed seven
[existing hull-contact failures](../verification/milestone-16/README.md#existing-failures-and-limits).
The baseline preserves these findings.

**16.2 verified.** On `4db70fd` with local changes, all 229 frozen links resolved to
the same start and system, including the 11 Chapter I checkpoints. The 20-visit
[comparison](../benchmarks/realm-library-16.2.json) matched all 13 inventory sections,
including all 2,949 usage records. All three courses opened. No workers or canvases
remained at the picker after each visit.

The [browser checks](../verification/milestone-16/destinations.json) covered cancellation
during a delayed library import, switching to Performance, retry, exit, history, a
rejected character scenario, a parked P-8 reload and return to the stage, and both
Chapter I entry paths. Tool entry made zero flight app requests and opened zero game
sockets. One development smoke cycle covered Main and nine labs. Production preview
ignored development links, including history navigation, launched Main and passed the
phone and tablet gates. These are scripted desktop checks. Multiplayer load, continuous
flight and the grouped launcher remain outside this phase.

On the same M2 Pro, Chromium 156 and 1440 × 900 viewport at DPR 1, the isolated
repeat measured warm preview median/p95 of 283/308 ms, usage delivery of 1,465/1,557 ms
and exit of 15/17 ms over 19 warm visits. The 16.1 usage p95 was 1,483 ms. An earlier
run alongside other checks reached 1,694 ms. Keep tracking usage delivery before
release. These samples do not establish a performance trend.

The type-checked build and 76 focused tests passed. The full suite passed 4,189 tests
and failed 12. Four timed-out walking and landing checks passed when repeated with
one worker. The seven 16.1 hull checks still fail. The lighting test expects 14 ships
while both inventories contain 15 spacecraft and capital ships combined. Repository
lint reported formatting in unrelated documents and import order in `eclipseDome.ts`.
The changed launcher, test and verification files passed their scoped checks.

**16.3 verified.** On `4db70fd` with local changes, Chromium checked tab order and
pointer access for all 15 cards at 980 × 600 and 1920 × 1080. The
[46 replay checks](../verification/milestone-16/launcher.json) include keyboard launches
at the smaller size and pointer launches at the larger size. They covered Main, both
Chapter I paths, all eleven Test Realms and both tools. Seven task searches at each
size reached the expected controls and restored the query and card focus on exit.
Walking reached the chooser with all three local courses and the ship and surface
starts. Wardrobe opened the flight pilot's editor without saving.

The type-checked build and 90 focused tests passed. Smoke, focus and panel replays
covered scrolling, resume hints, fullscreen, cancellation, flight focus and the three
walking courses. With reduced motion enabled, scrolling and task searches loaded no
flight app, model, asset index or usage worker. Production preview kept the Play
section, ignored development links and passed phone and tablet checks.

The two-visit inventory comparison matched all 13 baseline sections and all nine
legacy tool links. Earlier runs were discarded when planetary source files changed
during capture. This short run checks compatibility only. Repository lint still
reports unrelated formatting and import-order errors. The files changed for 16.3
had no lint errors. These checks do not verify every scenario in flight or selection
persistence across inspector tabs.

**16.4 verified.** On `4db70fd` with local changes, Search Assets resolved all
2,949 baseline keys. The [catalogue checks](../../tests/searchCatalogue.test.ts)
validated inspector targets, parent links, overlapping filters, stable ordering and
7,328 site-scoped installation IDs. The 137 production models include 99 actors.
The 1,564 clips belong to their models. All 41 walking starts remain separate.
The two-visit comparison found zero differences across 13 inventory sections and
retained all nine legacy links. Captures interrupted by concurrent source changes
were discarded. The short comparison measures compatibility only.

The [search replay](../verification/milestone-16/search.json) opened Search Assets
over Statistics at 980 × 600. With the survey delayed and then failed, the catalogue
requested no GLBs and created no canvas or thumbnails. Pip opened in 3D Models and
on the character stage. At 1600 × 900 the real worker restored the Happy clip's
single placement without losing the selection, filter or query. The Port Helios
passenger terminal led back to its source. The `assets`, `usage` and `links` replays
passed. Production preview launched Main and passed the phone and tablet gates.
At this point the library still opened Architecture and each inspector managed its own selection.

The type-checked build and 95 focused tests passed. The full suite passed 4,233
tests and failed 13. All five timed-out walking and berth checks passed with one
worker. The seven hull contact failures and the lighting test expecting 14 ships
instead of 15 remain from earlier phases. Repository lint reported unrelated
formatting and import-order errors. The files changed for this phase passed scoped
checks. A fresh tracker showed 4 of 10 phases and both Awaiting Main links launched.

**16.5 verified.** On `4db70fd` with local changes, the library now opens All Assets
with search focused and no canvas. One shell owns the current selection, filters,
return location and history. The [navigation replay](../verification/milestone-16/navigation.json)
ran in Chromium 156 on an Apple M2 Pro at 980 × 600 and 1600 × 900. Opening Pip’s
Walk by keyboard added one history entry. A delayed survey completed without changing
the clip. Back restored the result, scroll and focus. Forward, refresh and Esc restored
the inspector and then the original search. Walk followed Pip to production and back.
Trot stayed on the stage with a notice in the showroom. Esc closed a usage dialog
before leaving the stage, including with a populated search field.

Both legacy aliases, Eclipse’s Observation window at night in isolation, stale model
correction, blocked session storage and the Wayfarer showroom passed. Declining
Exit or browser Back retained a local landing spot draft until Reset. The
[link tests](../../tests/testLinks.test.ts) cover late camera disposal, and the
[selection tests](../../tests/assetLinks.test.ts) cover owner-specific options.
The launcher (46 checks), destinations (4), links (12), search, assets and usage
replays passed. The usage replay exposed a duplicate vertex uniform on the Eclipse
shield. The atmosphere pass now binds the shared star direction under a distinct
name. The production preview passed five checks including Main and both device gates.

A stable two-visit comparison found zero inventory differences, including all
2,949 usage keys, and passed nine legacy links. Two captures interrupted by other
source edits were discarded. Preview timing now includes choosing Architecture from
All Assets. This comparison checks compatibility only. The roadmap showed 5 of 10
in a fresh context and both Awaiting Main links launched.

The type-checked build and 117 focused tests passed. The full run passed 4,270 and
failed 12. Three walking timeouts and one landing guidance assertion passed in
isolation with one worker and a 25 s timeout. The seven hull contact failures and
the lighting roster mismatch (14 expected, 15 present) remain. Repository lint
reported unrelated formatting and import ordering errors. Scoped checks passed.
A later typecheck after concurrent flight instrument changes reported a nullable
`last.course` in `instrumentModes.ts`. The library build and production replay
preceded those changes.
The shared outer catalogue for production and characters is scheduled for 16.6.

**16.6 verified.** On `4db70fd` with local changes, the stage, motion review and
production tools now draw their result lists from the catalogue. The
[inspector tests](../../tests/inspectorResults.test.ts) enumerate all 137 models,
99 actors, 99 rigs and 1,564 embedded clips by owner. The 98 named characters and
flight pilot remain separate. The character tracker was regenerated to include
the Tern in the pilot’s ship list. `characters:check` and `assets:validate` passed.
Validation still reported glTF warnings and 24 unreferenced production files.

The [inspector replay](../verification/milestone-16/inspectors.json) checked keyboard
search at 980 × 600, Pip’s Walk on stage and in production, moving WebGL frames,
[side-by-side playback](../verification/milestone-16/pip-motion.jpg), stepping and
return to the profile. Switching to Cowl in review returned Cowl’s Slither. A rig
search reopened Pip. At 1600 × 900 the replay verified a combat preview across
review, saved a Cinnamon fitting, switched to production with a seated Silver draft,
returned to the draft and cancelled it. Reopening showed Cinnamon. The
[Peregrine factory comparison](../verification/milestone-16/factory.jpg) kept both
models in frame. Exit left zero canvases.

The [quick benchmark](../benchmarks/realm-library-16.6.json) rendered 137 models
in Chromium 156 on an Apple M2 Pro at 1440 × 900, DPR 1. It exercised Walk on 97
rigs, Slither on two and distant LODs on 38 other assets. Raw and optimized
Peregrine exports drew 485,472 triangles each in the instanced stress case.
Instancing used 12 calls against 288 for individual draws. The run returned to
Main and exercised both cameras. It did not measure sustained frame times. Two
library visits retained all 13 inventory sections, 2,949 usage keys and nine
legacy links with zero workers or canvases at the picker.

The type-checked build, 210 focused tests, character replay (15 checks), search,
navigation, assets and production startup (five checks) passed. The assets replay
timed out once entering Port Helios under concurrent load and passed on retry.
The full suite with four workers and a 25 s timeout passed 4,298 tests. The seven
known hull contact failures and the lighting roster mismatch remain. Scoped lint
passed. Repository lint still reported unrelated formatting and import errors.
A fresh tracker showed 6 of 10 and both Awaiting Main links launched.

**16.7 verified.** On `4db70fd` with local changes, architecture, destinations
and landing spots now use the same catalogue as All Assets. The 26 kit rows and
both filtered lists share aliases and counters. Opening an area selects its own
branch, including areas with no placements. A usage link carries one record or
installation key. The inspector resolves it at the selected site after the survey.

The [architecture replay](../verification/milestone-16/architecture.json) opened
all 11 assembly layouts, selected the last section in each and loaded all three
cities and eight stations. It selected Port Helios's port from search. At Nivalis
Observatory it followed Kit 08 variant 2 to the [installed approach lights](../verification/milestone-16/installation.jpg).
Opening the source previously lost the part. The [returned part](../verification/milestone-16/returned-part.jpg)
kept Assembled mode, Port Helios finish, Emergency lighting and an identical
canvas image after orbiting. The highlighted berth returned with the same camera
pose. The replay exercised Back, Forward and a failed placement survey on reload.
Retry restored the installation. Exit left zero canvases.
The separate [breakdown replay](../../scripts/inspectArchitecture.mjs) checked
source returns at Helios and Rime, Manta hangar filters and worker cleanup across
two city and station switches at 1060 × 630.

The [connected tour](../verification/milestone-16/tour.json) crossed all nine kits
and operated both locks. The express lift reached 3.20 m and returned to ground.
The separate [elevator replay](../verification/milestone-16/elevators.json)
checked the 12 m express ride, manual operation and calling the industrial cabin.
[Terrain & Foundations](../verification/milestone-16/terrain.json) regenerated
each city's alternate growth twice with matching measurements and reset to the
original plan. The [landing replay](../verification/milestone-16/landing.json)
checked the blank grid and all 13 hull choices. It ran boarding and approach with
a Peregrine at Helios `pad-3` and an Osprey at Manta `hangar-5`. Each run included
walking, reboarding, takeoff and return to the same berth and hull. A 0.5 m shift
in the approach point and a change to the landing marks survived both workflows.
Reset restored the authored settings. These were disposable lab sessions.

Chromium 156 on an Apple M2 Pro passed the assets, sidebar, usage and navigation replays.
Two library visits matched all 13 baseline sections, 2,949 usage keys and nine
legacy links with zero workers or canvases left at the picker. The stable comparison
followed a retry during concurrent simulation edits. All 608 focused tests passed.
A full run with four workers and a 25 s timeout passed 4,319 tests. Seven hull
contact tests and the lighting roster check still failed. Scoped lint passed.
Repository lint still reported issues in unrelated files. The type-checked build
passed on retry after concurrent flight changes. Production preview passed five
checks including desktop Main and the phone and tablet gates.
A fresh tracker showed 7 of 10 and both Awaiting Main links launched.

**16.8 verified.** On `4db70fd` with local changes, character flights previously
lost the source inspector. Course selection could silently change the actor.
[Playable tests](../../src/features/assets/gameTests.ts) now use the walking roster,
authored character starts, local decks and existing private flight and landing tools.
Only the flight pilot and P-8 have the fixed ship starts in their test menu.
A ship’s own private spot choices depend on hull clearance. The character chooser
still offers all starts and resume. A test and its resets share one browser entry.
Direct links retain their stage or picker exit.

All 13 [playable replay checks](../verification/milestone-16/playable.json) passed.
The [script](../../scripts/playAssetTests.mjs) exercises All Assets,
Search Assets, the production inspector and Walking Scenarios. It checks the restored
URL, control or row focus, canvas count, released flight status and protected storage.
It delays a module until after cancellation and intercepts berth restoration in the
development browser for both a character visit and private boarding. A first pass found that
opening a restored search dialog moved focus to its close button. The dialog now
refocuses the selected row when it opens. The Swift approach uses the Swift.
The private spot, site and kit checks leave the tab’s Manta visit unchanged.
These are scripted desktop checks with storage sentinels. They do not measure
continuous Main flight or multiplayer capacity.

Chromium 156 on an Apple M2 Pro passed the character, panel, asset, navigation,
destination and link replays. The course replay holds a movement key through pause
and reset and checks that the new actor starts at rest. Two library visits matched
all 13 baseline sections including 2,949 usage keys, exercised nine legacy links
and left zero workers and canvases at the picker. The tracker showed 8 of 10 in a
fresh context and both Awaiting Main links launched.

All 612 focused tests passed. The full run passed 4,333 tests and failed nine.
Seven hull contact checks and the lighting roster check still failed. The planet
advisory test passed on rerun after concurrent flight changes. Scoped lint passed.
Repository lint reported 31 errors in unrelated files. Typecheck and the build
passed on retry after a concurrent story test fix. Production preview passed
five checks including desktop Main and the phone and tablet gates.

**16.9 verified.** On `4db70fd` with local changes, both the initial comparison
and the final two-visit capture matched all 13 sections of the
[16.1 inventory](../verification/milestone-16/README.md). All 2,949 usage records,
28 category totals and 252 ranking orders matched. No changed IDs needed exceptions.
The [parity tests](../../tests/usageParity.test.ts) also checked coverage, concentration
and distribution by site and system, with assignments counted once in a separate
column. Link checks covered 2,915 lab examples, 483 assembly references, 1,747
members, 81 roles and the highlight sets for every physical structure location.

Previously, returning to a ranking lost rows beyond the first 40. The rig link
could open its character, and the Parts case listed all five lab references as
assembly uses. The [statistics replay](../verification/milestone-16/statistics.json)
at 1060 × 630 restored filters, ordering, expanded rows, scroll and focus after
inspection. It followed Pip’s skeleton directly and through a counter, separated
four story examples from one assembly reference and highlighted Kit 08 at Port
Helios. After one deliberately cancelled visit, the next visit ignored an obsolete
reply. Its one completed survey stayed identical through previews and a disposable
`landed-p8` flight and return.

On Chromium 156 and an Apple M2 Pro, the benchmark exercised nine legacy links.
Both visits started one survey each and left zero workers and canvases at exit.
The assets, usage, search, navigation and playable replays passed, including worker
failure and retry. Header controls fit at nine desktop widths from 960 to 1600 px.
Production preview passed all five checks including desktop Main and the phone
and tablet gates. The tracker showed 9 of 10 in a fresh context and both Awaiting
Main links launched. These scripted checks cover correctness and teardown. The
full release matrix remains in 16.10.

All 643 focused tests passed. The full suite passed 4,383 tests. Seven existing
hull contact checks and the lighting roster check failed again. Scoped lint,
typecheck and the build passed. Repository lint reported 31 errors outside the
changed files.

**16.10 in progress.** Tested on `4db70fd` with local changes. The picker now
dispatches the selected destination. Model controls use the same groups as the
catalogue and the [character tracker](../character-tracker.html#pip) opens the
selected model and clip. The [migration table](../playtesting/README.md#finding-a-former-tab-or-scenario)
maps the old tabs and starts. No save conversion or storage key change is required.
Replay selectors identify actions separately from their underlying realm. Legacy
link fixtures still exercise the old readers.

The [release checks](../verification/milestone-16/release.json) distinguish scripted
starts from continuous play. In default development Vite, 20 switch cycles covered
200 launches of Main and nine flight labs. The picker returned to 1,649 DOM nodes,
292 listeners and no attached game canvas or active worker. Main-thread heap after
collection measured 78.0, 82.5 and 83.7 MB at cycles 1, 10 and 20. This does not
establish a flat heap or measure driver memory. Performance stayed read-only on
reload. Tool entry loaded no flight session and opened no game socket.

Five pilot cycles plus forced context loss and resume accounted for 19 WebGL
contexts and 12 audio contexts. The library restored the character inspector,
then resumed the parked visit. The forced loss produced one Three.js warning
about the loss extension. Heap samples after the first and fifth cycles retained
no skinned mesh, skeleton or mixer. One disposed renderer and four render target wrappers
remained reachable. The lifetime check counts these separately from active contexts.

Kit 01 alternated between 66 and 84 geometries at identical draw counts. A trace
identified eight LOD1 and ten LOD2 meshes on the parked Peregrine. The floor
reflection could draw the clone before its first detail selection. Applying a fixed
level on mount and on selection changes kept Kit 01 at 66 geometries and 11 textures
on all three visits. Port, campus and wheel counts also repeated. The catalogue
replay checks the recorded parts and variants for all 26 kits, including Kit 18's
five parts. It no longer requires a sixth thumbnail.

The quick model benchmark opened 137 production models and exercised 97 Walk
and two Slither clips plus 38 non-character detail checks. The tracker opened
Pip’s Walk in 3D Models. Inspection, motion comparison, fitting save and cancel,
ranking return, survey failure and retry passed. In Landing Spots the replay
checked the edited yaw and Draft label before declining Exit and Back, then reset
the draft. Two further runs repeated the navigation checks successfully.

The Story replay detected a chapter metadata import on unsupported devices.
`main.tsx` now defers the launcher itself until the desktop check. The iPhone and
iPad probes requested no launcher, chapter or flight modules. Production preview
passed all five checks including direct development links, history and desktop Main.
A separate replay reached the public `pin` checkpoint and the laboratory `aft`
checkpoint in one tab. The public local save was identical before and after the
laboratory wrote its session save. Neither checkpoint appeared in the wrong store.

Offline Main passed manual Pelagos touchdown and takeoff, the field walk and
four parked visits with reload at Solara Orbital, Port Helios, Pelagos Haven and
Rime Survey. The site replay tested departures from three cities and eight
stations. These starts and keyboard replays are separate from sustained manual
flight. They do not close any outstanding Main integration in other milestones.

The isolated multiplayer replay checked a shared test room and a separate Main
pilot. Earlier captures reached Vesper but failed to dock during concurrent changes
to station approach guidance. After restarting the loopback server with the updated
station code, the unchanged four-minute arrival check passed. The test pilot
landed at Rime Survey with 100 hull in the destination room. Main still had one
pilot. Fleet replays passed in Main, the disposable lab and isolated multiplayer.

The Story replay covered public and private outcomes, the contact mission,
journal, optional activity, retry, receipt and ordinary survey jump. Chapter I
returned to the launcher with a panel 126 receipt after full playback at
1366 × 768 and after skipping with reduced motion at 1060 × 680.

#### Library performance

The [timing samples](../benchmarks/realm-library-16.10.json) and
[16.1 baseline](../benchmarks/realm-library-16.1.json) used Chromium 156.0.8078.4,
ANGLE Metal on an Apple M2 Pro, Darwin 25.6.0, 1440 × 900 CSS pixels, DPR 1 and
default development Vite. Each run used a fresh browser, one first visit and 19
warm visits. Times below are milliseconds. Warm p95 is the nearest rank, the
maximum of 19. The development server had already served earlier requests.

| Interval                                       | 16.1 first | 16.1 warm median / p95 | 16.10 first | 16.10 warm median / p95 |
| ---------------------------------------------- | ---------: | ---------------------: | ----------: | ----------------------: |
| Launcher click to the first All Assets rows    |          — |                      — |       548.4 |             44.6 / 49.0 |
| Architecture click to decoded Kit 01 thumbnail |          — |                      — |       759.1 |           328.4 / 369.2 |
| Launcher click to the same thumbnail           |      875.8 |          280.2 / 298.5 |      1772.1 |           412.4 / 454.9 |
| Usage worker start to delivery                 |     1779.2 |        1445.4 / 1483.3 |      1730.7 |         1583.1 / 1748.1 |
| Exit to picker with canvas removed             |       17.0 |            14.5 / 15.8 |        20.5 |             16.7 / 19.0 |

The first picker appeared after 1149.9 ms versus 732.7 ms in 16.1. Previously,
entering the library opened Kit 01 directly. All Assets now renders the catalogue
without starting a preview or requesting a GLB. The warm median for the full path
to Kit 01 rose 132.2 ms. The median time before the Architecture click was 83.1 ms,
including the replay’s readiness checks and input scheduling. The preview itself
also took longer. Survey work overlaps the preview, so the intervals cannot be
added. All 20 visits started one survey each and ended with zero game canvases
and workers. All nine legacy links resolved and all 13 inventory sections matched,
including 229 starts, 2,949 usage records, 28 totals and 252 ranking orders.

A second independent 20-visit run matched the same inventory and links. The
first picker took 1203.6 ms and the first thumbnail took 1351.8 ms. Warm median
and p95 were 43.7 / 50.7 ms for All Assets, 316.5 / 388.3 ms from Architecture
to thumbnail, 401.6 / 474.2 ms for the full path, 1643.3 / 1815.2 ms for the
worker and 16.9 / 19.1 ms for exit. The warm slowdown repeated. The picker now
waits for the desktop check before loading launcher modules. These runs include
development module delivery and cannot isolate how much time that change added.
The worker and preview costs remain open for profiling.

At 1600 × 900 and DPR 1, the 37 structure samples covered 4,775 animation frame
intervals. Each case had a 16.7 ms median and the p95 range was 16.7–33.4 ms.
These short browser samples include idle views, kit walks and route changes.
They measure browser frame scheduling. GPU time was not recorded.

#### Release blockers

The 60-second Lounge duo replay completed docking, walking, boarding and
departure with Pip and Socket. The first run overlapped other checks and recorded
a 562.1 ms frame gap. Two isolated repeats at 1920 × 1080 CSS and DPR 1.5 still
failed the 250 ms validity limit. They captured 2,760 and 2,576 frames, both
with 16.9 ms median intervals and respective p95s of 46.8 and 52.2 ms. The
largest gaps were 487.6 and 491.1 ms. The slowest seconds began at 47.2 and
51.4 seconds, after departure at 36.5 and 36.4 seconds. The invalid samples are
retained as diagnostics. They cannot establish performance parity.

The flight-only control passed at the same resolution and DPR. It recorded
3,097 frames, a 16.8 ms median, 35.1 ms p95 and an 82.1 ms worst interval.
Departure came later at 46.5 seconds, leaving less time in flight. These runs
do not establish whether the crew visit caused the gap. A useful next check
is to profile the same departure window with and without the visit.

All 649 focused tests and all 19 real-server integration
tests passed. The full run passed 4,415 tests and failed 11. Seven existing hull
contact checks failed for Mule, Wayfarer, Bastion, Gantry, Parallax, Harrow and
Finch. The lighting test expects 14 hulls and now finds 15 including Tern. The
Helios handoff still showed a terrain profile during pad guidance. The Peregrine
and Mule wind tests reported peak final closing speeds of 8.31 and 8.23 m/s
against a 3 m/s limit. Station guidance changed concurrently. No hull, flight or
landing limits were changed for this migration.

`npm run check` stopped at 30 repository lint errors outside the scoped files.
Scoped Biome, typecheck and the production build passed separately. The build
still reports large chunks. The roadmap showed 9 of 10 in a fresh context and
both Awaiting Main links launched. Keep the release open pending green checks.
