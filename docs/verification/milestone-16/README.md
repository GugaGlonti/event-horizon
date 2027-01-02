# 16.1 · Launcher and Asset Library compatibility baseline

[Implementation plan](../../milestones/milestone-16.md) · [Measurements and URL traces](../../benchmarks/realm-library-16.1.json) · [Inventory](inventory.json.gz) · [Checkout record](source.json)

This is the reference **before** the navigation changes. The destination column below
names the intended route. Checks in the last column are the regression owners for later
phases. See [executed checks](#executed-checks) for the subset run during capture.

## Reproduce and compare

Use the [Playwright setup](../../playtesting/README.md#run-browser-playtests) and a
development server from the checkout being measured. The baseline used default Vite
mode on a separate port, with the existing roster and manifest left in place.

```sh
# Terminal 1
npm exec -- vite --host 127.0.0.1 --port 43216 --strictPort

# Terminal 2, with PLAYWRIGHT_MODULE and optionally CHROME_EXECUTABLE set
npm run benchmark:realms -- http://127.0.0.1:43216
npm run verify:realms -- http://127.0.0.1:43216 links test-results/milestone-16/links
npm test -- tests/realmBaseline.test.ts
```

The [capture script](../../../scripts/realmBaseline.mjs) writes only to
`test-results/milestone-16/`. Compare `report.json` for timings, picker cards, old URLs,
flow outcomes and category counts. The default run compares the candidate inventory
against the frozen archive and exits nonzero on any added, removed or changed key.
Inspect `changes.json` and compare the affected records, including additions from
independent content work. Use `REALM_CYCLES=2` for a quick comparison or the default
20 for measurements. Append `--capture` to skip comparison when collecting a candidate.
Never overwrite the reference to make a regression pass.

For example, print the same record from both inventories from the repository root.

```sh
for path in docs/verification/milestone-16 test-results/milestone-16
do
  gzip -dc "$path/inventory.json.gz" | node -e \
    'console.log(JSON.parse(require("node:fs").readFileSync(0)).usage["actor/crew-pip"])'
done
```

The archive is JSON keyed by ID. Sorted object keys support comparison. Ordered arrays
retain authored sequences, bookmark positions, role bindings and ranking order.

- `realms` records scope, capabilities, persistence, system order, first preset and
  scenario order. `scenarios` uses `realm/id` keys and retains complete authored setup
  plus the initial query. Resolve defaults through the entry actions below. The first
  authored character preset does not run when opening the stage.
- `models` links each manifest ID to its shared usage key and embedded clips.
  `lineups`, `stage` and `comparison` retain family pages, selectable actions and
  comparison motions. A stage action may have no corresponding embedded clip.
- `kits`, `assemblies`, `sites` and `landing` cover variant order, section plans,
  area parents, bookmark names, survey layers, station IDs and host-specific port IDs.
  There are 465 area bookmark entries, 54 real landing environments with 104 spots,
  and one independent blank studio excluded from placement counts.
- `usage` is the development worker's result. It includes actor and production targets,
  member keys, placements by site and source, assignments, assembly references,
  scenario roles and examples. `totals` covers 28 categories including overlapping
  filters. `rankings` stores all nine sort orders per category with an empty query.
  Keep Main placements and assignments separate from lab references. Do not sum
  categories to obtain a global total.

## Launcher coverage

The [launcher](../../../src/app/RealmLauncher.tsx) handles selection, cancellation,
timeout, retry and exit. [Realm worlds](../../../src/engine/realms/realmWorlds.ts)
resolve playable scopes. [Test worlds](../../../src/engine/realms/testWorlds.ts) own
the starting catalogues unless another builder is named. Ordinary cards open their
first preset. Start scenario applies setup, Reset scenario replays it and Return to
realm selection leaves the session. Preserve the separate exits listed below.

| Current entry and default                                                                          | Owner                                        | Destination                                    | Regression check                                                       |
| -------------------------------------------------------------------------------------------------- | -------------------------------------------- | ---------------------------------------------- | ---------------------------------------------------------------------- |
| Main Universe · last valid system or Solara                                                        | RealmLauncher, FlightSession                 | Play → Main Universe                           | `main`, `main-landing`, `network`                                      |
| Chapter I button · mission-01                                                                      | ChapterGame, ChapterSlot                     | Play → Chapter I                               | `verify:chapter` with save and exit                                    |
| Flight Range · continuous                                                                          | testWorlds, ScenarioControls                 | Test Realms → Flight Range                     | `continuous`, `panels`                                                 |
| Combat Arena · patrol                                                                              | testWorlds, FlightTestPanel                  | Test Realms → Combat Arena                     | `arena`, practice reset and opponent selection                         |
| Ground Combat · free                                                                               | groundCombat, ScenarioControls               | Test Realms → Ground Combat                    | `ground-combat`, `ground-pve`, `arsenal`                               |
| Asset Library → Characters & Interiors → Walking Scenarios · explicit start or Resume parked visit | characterLab, WalkingLaboratory, HangarVisit | Test Realms → Characters & Walking             | `characters`, `hangar`, `excursions`, Back to stage                    |
| Landing & Docking · hangar                                                                         | testWorlds, ScenarioControls                 | Test Realms → Landing & Docking                | `gameplay`, `panels`                                                   |
| Planets & Terrain · deep                                                                           | planetaryLab                                 | Test Realms → Planets & Terrain                | `terrain`, `planetary-course`                                          |
| Cities & Weather · capital-approach                                                                | capitalLab, weatherPasses                    | Test Realms → Cities & Weather                 | `gameplay`, `lighting`, manual intact and recovery starts              |
| Shipyard & Fleet · shipyard                                                                        | testWorlds, PilotFleet                       | Test Realms → Shipyard & Fleet                 | `verify:fleet`, Tern space and Pelagos starts                          |
| Story & Missions · resume                                                                          | StoryLaboratory, ChapterGame                 | Test Realms → Story & Missions                 | `verify:story`, `verify:studio`, `verify:chapter`                      |
| Hyperspace & Multiplayer · network                                                                 | testWorlds, NetworkSession                   | Test Realms → Hyperspace & Multiplayer         | `travel`, `network`                                                    |
| Sandbox · field                                                                                    | testWorlds, ScenarioControls                 | Test Realms → Sandbox                          | `smoke`, `links`                                                       |
| Asset Library · Kit 01, Promenade, Exploded                                                        | AssetsRealm, UsageProvider                   | Development Tools → Asset Library → All Assets | `benchmark:realms`, `links`, Exit library                              |
| Performance · read-only reports                                                                    | PerformanceRealm                             | Development Tools → Performance                | `performanceRealm.test.ts`, manual select trajectory, return or Escape |

Keep the launcher accessible as Realm selection, with Search realms, Chapter I,
Fullscreen, Previous realm, Next realm and Scroll through realms. Card selectors use
`[data-realm-id]`. Active sessions expose `[data-active-realm]`, `[data-scenario]` and
the existing read-only `window.eventHorizonLab?.status()`. Keep `Test controls`,
`Scenario`, `Start scenario`, `Reset scenario`, `Back to stage` and cancellation
reachable. The hidden character ID still identifies the stage and visits. The
performance card has no simulation ID.

## Library coverage

Paths start at Asset Library. The [browser probe](../../../scripts/measureRealmLibrary.mjs)
retains original link inputs. The report records normalized outputs and the selectors
used to check them. Retain the old links when the visible navigation changes.

| Current entry                                                              | Owner                                     | Destination                                          | Regression check                                                                             |
| -------------------------------------------------------------------------- | ----------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Search Assets and counters in every tab                                    | UsagePanel, usage worker                  | All Assets and item usage                            | `usage` replay, `[data-usage]`, dialog `[data-placements]`, Esc returns to item              |
| 3D Models → Single-seat, Multi-seat, Capital                               | AssetLaboratory                           | Spacecraft and 3D Models filter                      | `assets:benchmark`, `[data-readout]`, Tern deep link, cockpit and sockets                    |
| Characters & Interiors → Characters, Animations and 3D Models → Characters | CharacterLaboratory, CharacterStage       | Characters → stage or production preview             | Pip flow, `characters`, `crew-profile`, rig and clip links                                   |
| Characters & Interiors → Equipment and 3D Models → Equipment               | CrewCatalogue, AssetLaboratory            | Weapons & Equipment → suits or fittings              | `excursions`, `assets` replay, verify separate counters                                      |
| Ground Combat → armory, energy and inspection starts                       | groundCombat                              | Weapons & Equipment → training actions               | `arsenal`, `energy` and turntable review                                                     |
| Characters & Interiors → Wardrobe                                          | Wardrobe, pilotAppearance                 | Characters → Wardrobe                                | `excursions`, Save pilot and cancel                                                          |
| Compare motion, stage clips and mechanical clips                           | MotionReview, AssetLaboratory             | Animations by owner                                  | `motionStudy.test.ts`, Pip Walk comparison, gear clip                                        |
| Walking Scenarios → Collision course, Moving station, Sealed chamber       | walkingCourse, WalkingLaboratory          | Characters & Walking and supported character actions | Three course links, `[data-walk]`, `chamber`, Back to stage                                  |
| Architecture → Kits, Assemblies and 3D Models → Buildings                  | StructureLaboratory, registry, assemblies | Architecture                                         | `catalogue`, `tour`, `spaceport`, `elevators`, check section starts and layout reset         |
| Architecture → Interiors, Furniture & Props                                | StructureLaboratory, usage                | Interiors and Furniture & Props filters              | `sidebar`, `usage`, preserve variant and part                                                |
| Architecture → Space Stations, Cities and 3D Models → Stations             | DestinationLaboratory, structureSites     | Stations & Facilities and Cities                     | `playStructureSites`, `architecture`, `flight`, bookmarks and return from highlighted source |
| Architecture → Landing Spots                                               | LandingLaboratory, landingLab             | Stations & Facilities → landing tools                | Blank studio link, `landing`, Escape from approach or boarding, Reset spot                   |
| Architecture → Cities → Terrain & Foundations                              | TerrainInspection                         | Cities → survey                                      | Helios natural layer link, `terrainSurvey.test.ts`, Reset growth                             |
| 3D Models → Environment                                                    | AssetLaboratory, sceneryCatalogue         | Nature & Environment                                 | `productionUsage.test.ts`, check terrain assignments                                         |
| 3D Models → Materials, LOD and Stress                                      | AssetLaboratory                           | Materials & Textures and model tools                 | `assets:benchmark`, factory comparison, forced tiers, mixed instancing                       |
| Usage & Statistics → Overview, Rankings, Reuse Opportunities, Distribution | Statistics, assetStatistics               | Usage & Statistics                                   | `assetStatistics.test.ts`, reuse flow, rankings and site totals                              |

Use the [guide](../../playtesting/README.md#architecture) for the structure scripts.
Keep the catalogue buttons' stable `value`, `aria-pressed`, the Parts catalogue,
the Animation combobox and the Search Assets dialog accessible. The initial local
character course supports only the base trio. A direct character visit can return
to the stage. A destination flight or local gallery walk returns to its own inspector.

## Setup and storage contracts

[ScenarioControls](../../../src/features/realms/ScenarioControls.tsx) disables setup
online. Empty fields use the authored preset. [testLinks](../../../src/features/realms/testLinks.ts)
drops invalid numbers and preserves zero. Keep unrelated query parameters and fragments.
Main cannot be selected by a test link. Production ignores development links.

| Control             | Baseline                                                                                                                                                                     |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| World time          | 0–1,000,000 seconds where offered. Ground presets Day 0, Night 36,900 and Rain 6,300                                                                                         |
| Surface starts      | Altitude 30–500,000 m, heading −180° to 180°. Omitted values retain authored poses                                                                                           |
| Configurable debris | Whole number 0–8 in eligible offline ranges                                                                                                                                  |
| Ships               | Factory hulls for continuous flight and arena. Arena supports maximum cargo via `:loaded` and an opponent outside practice. Custom hostile count 1–10                        |
| Ground encounters   | Scenario default or 1–10 enemies, mixed or named family, default, melee or firearm, difficulty 0.65, 1 or 1.45, five diagnostic overlays. Keep combat overrides out of links |
| Flight inspection   | Angle −180° to 180°, distance 18–650 m and FOV 30°–90°. Restore flight camera clears the override                                                                            |
| Model inspection    | FOV 25°–90°, default 49°. Stress 1–128 copies, default 24, up to eight animated copies. Preserve material, light, LOD, clip and mode fields                                  |

Storage names below omit the common `event-horizon:` prefix except for the guest key.
Capture the contract only. Never copy player data, credentials or reconnect tokens.

| Scope and owner                              | Keys and return behaviour                                                                                                                                                                |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Local · realmStorage                         | `realm:event-horizon:profile:v1` for last system, `realm-picker:recent:v1` for four distinct IDs, `realm:<id>:pause-unfocused:v1` and `realm:<id>:computer-voice:v1` for preferences     |
| Local · PilotFleet and ChapterSlot           | `main:offline-fleet:v1` and independent `offline:mission-01:v1`. Online pilot credentials remain under `pilot-fleet:<encoded endpoint>`                                                  |
| Tab · PilotFleet and ChapterSlot             | `story-lab:checkpoint:v1` and `story-lab:mission-01:v1`. Fresh story starts become resume links after readiness. Keep studio and directed chapter starts distinct                        |
| Tab · pilotAppearance and HangarVisit        | `character-lab:pilot:v1` and `character-lab:survey-visit:v1`. Explicit Resume or matching parkedScenario history on reload. Preserve ship and berth validation                           |
| Tab · inspectionStorage and inspectionCamera | `flight-range:inspection:v1`, `assets:camera:v1:<view key>`, `assets:fov:v1:<model>`. Reset the active framing independently                                                             |
| Tab · NetworkSession                         | Full key `event-horizon-guest:<encoded endpoint>:<realm>:<pool>`. Test rooms require loopback opt-in. Test URLs confer no network admission                                              |
| In memory · inspector and scenario owners    | Kit fixtures, edited spots and private berths are disposable. Library drafts and cameras have different lifetimes. Gallery exits, cancelled loads and teardown must leave Main untouched |

## Executed checks

Captured on 2027-01-01 at `4db70fdd540b6c738e8aaf3d2659a8882944a624` with local
work. The [checkout record](source.json) lists 351 changed paths under the sampled
source, Vite configuration, lockfile and public GLB paths, with Git blob IDs for
present files. These were stable across the recorded capture. This identifies local
differences but cannot reconstruct uncommitted files. The Tern brings the production
catalogue to 137 models, up from 136 during planning.

- A fresh headless Chromium 156.0.8078.4 session on Apple M2 Pro, ANGLE Metal,
  Darwin 25.6.0, 1440×900, DPR 1, default development Vite on port 43216.
  The server had already served earlier runs. The first picker card was present
  732.7 ms after navigation start. One first visit and 19 consecutive warm visits
  produced the [raw samples](../../benchmarks/realm-library-16.1.json).
- All 20 exits returned to the picker with zero attached canvases and zero observed
  workers awaiting termination. The probe counts Worker construction and terminate
  calls. It does not establish GPU disposal or heap stability. No page or console
  errors were recorded. Warm p95 below uses nearest rank, the maximum of 19 values.
- The capture exercised nine explicit legacy links, the Pip usage handoff and
  refresh, search, inspector switching and reuse navigation. The link checks verify
  the routed controls and parameters. They do not prove full scenario playthroughs.
  An independent two-cycle run found zero differences across all 13 inventory sections.
- The [links replay](links.json) passed 12 checks, including camera restoration,
  history, nine flight lab defaults, valid and missing sandbox starts and Main entry.
  It began at 1366×768 and switched to 980×600 for the flight labs.
- The seven focused suites in the plan plus the baseline test file covered all 229 saved start URLs, bound checks and inventory comparison.
  See the exact command and wider test results below.

| Interval in milliseconds                                           |  First | Warm median | Warm p95 |
| ------------------------------------------------------------------ | -----: | ----------: | -------: |
| Library click to canvas and first visible decoded Kit 01 thumbnail |  875.8 |       280.2 |    298.5 |
| Usage worker construction to message delivery                      | 1779.2 |      1445.4 |   1483.3 |
| Exit click to picker card with canvas removed                      |   17.0 |        14.5 |     15.8 |

Preview and worker times overlap. Worker timing includes module loading, survey and
message transfer. For later comparisons use the same Kit 01 scene even if the
library starts empty. Measure an empty catalogue separately.

## Existing failures and limits

Preserve these observations as a record. The search and selection problems are
targets for improvement in 16.3 and 16.5, never expected future behaviour.

- Wardrobe search returned zero cards. Walking returned only the library and opened
  Kit 01. From Pip, 3D Models selected the Peregrine and the character tab reset to
  the flight pilot. The usage dialog correctly opened Pip and retained him on reload.
- The focused eight files passed 46 tests. Adding ten related files produced 781
  passes and seven failures across 18 files. A separate run of the 13 hull checks
  reproduced the same seven failures. The [contact assertion](../../../tests/characterLab.test.ts)
  compares foothold height with the production hull surface at LOD0. The allowed
  absolute difference is below 0.045 m. First failing differences in metres were
  Mule 0.091, Wayfarer 0.378, Bastion 0.067, Gantry 0.128, Parallax 0.459, Harrow
  0.261 and Finch 0.201. These belong to the shared checkout before navigation changes.
  The test file also had local changes (blob `323fc46562f5dc9ec5a5d9dbdfc37d5ee8585364`).
  No tolerance or hull change is part of 16.1.
- Production, multiplayer, every interactive asset, long-duration performance and
  end-to-end gameplay remain outside this capture. The [release matrix](../../milestones/milestone-16.md#verification-matrix)
  covers later verification.

```sh
npm test -- tests/{realmBaseline,realms,testLinks,performanceRealm,assetPipeline,productionUsage,structureUsage,assetStatistics}.test.ts
npm test -- tests/{realmBaseline,realms,testLinks,performanceRealm,assetPipeline,productionUsage,structureUsage,assetStatistics,characterLab,motionStudy,structureAreas,structureSites,structureTour,landingLab,terrainSurvey,terrainInspection,landingSpots,structureKit}.test.ts
npm test -- tests/characterLab.test.ts -t 'footholds, canopy and gear'
```
