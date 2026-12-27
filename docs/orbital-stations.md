# Orbital stations

These are three designs for existing catalogue entries. Map targets, leases and
offline ship locations continue to use the established IDs. All pilot berths at a
station reach the same public destination.

| Design       | Map target          | System / body    | Station and central berth     | Public destination              |
| ------------ | ------------------- | ---------------- | ----------------------------- | ------------------------------- |
| Manta        | Solara Orbital      | Solara / Pelagos | `solara-orbital` · `hangar-1` | Gate 01 lounge                  |
| Eclipse      | Nivalis Observatory | Nivalis / Boreal | `nivalis-orbital` · `berth-1` | Observation chamber and orrery  |
| Iron Foundry | Kharon Refinery     | Kharon / Slag    | `kharon-orbital` · `berth-1`  | Shift Canteen and upper catwalk |

## Visiting and observing

In Main, travel to the system and select the station on the map. After landing
at any assigned berth, press **F** to disembark.
Follow the cyan guide from the directory. At Kharon, the stairs climb 4.5 m to the gallery.
Return to the same ship, board with **F** and depart with **Tab**.
The public side of each pressure boundary stays sealed against vacuum. The
outside passenger bridges and industrial equipment are inaccessible to walkers.

Solara has six internal pads in a single through hangar. The first three keep
the identifiers `hangar-1`, `port-east` and `port-west` for saved ships. Pads 04–06
use `hangar-4` through `hangar-6`. The two glazed galleries share twelve lifts
with the hangar. Use the east lifts for Gate 01.

At Nivalis, three open arms radiate at 120° intervals from the elevator under
the structural tube. Each ship lands 86 m from the centre, facing the lobby.
Follow the amber chevrons to the entrance facing Survey Berth. The directory
and maintenance station are on that arm only. Enter the automatic lift when
the door opens. Ride up, turn around and exit through the same side. Cross
the glazed bridge and turn left into the orrery. Its tube runs parallel to
the structural tube, 52 m away. The forward window looks down the straight
instrument truss to the eclipse disc. Turn right from the bridge to reach
the matching aft window.

In Structure Laboratory, **Parallel tubes** shows both hulls, **Transfer bridge**
shows the crossing, **Orrery** starts on foot by the window, and **Observation
window** frames the disc. **Aft window** and **Aft exterior** show the opposite
end. **Pod axis** looks through both panes along the centre of the hull.
Use **Lower keel**, **Survey pads** and **Radial deck**
to inspect the elevator attachment, entrance and overhead layout.

For an isolated start use **Character & Interior Laboratory**. The room starts
are `orbital-lounge`, `eclipse-orrery` and `foundry-canteen`. The two additional
parked starts are `eclipse-berth` and `foundry-berth`. The original Solara
`solara-ring` scenario ID now frames the Manta wings in Pad Landing Laboratory.

**Structure Laboratory → Space Stations** opens Solara's [six-pad Manta](structure-laboratory.md#inspecting-a-place)
directly. Choose **Ship platform** to walk or **Flight deck** to inspect the hangar.
For Gate 01, open `orbital-lounge` in Character & Interior Laboratory.

## Adding a station

1. Define station-local poses, structural sections, berth mouths, openings and
   collision beside `mantaHangar.ts`, `eclipse.ts` or `foundry.ts`. Attach the builder to
   the existing catalogue in `stations.ts`. Preserve leased port IDs. Verify every
   automated approach and departure and keep static boxes below the 512 limit.
2. Connect `walkingPorts`, the berth-local `orbitalWalk` floors and obstacles,
   directory targets, residents and recovery. Share the deck and service anchors
   with `BerthAccess`. Validate support for saved poses before restoration.
3. Build the station in `src/features/stations` and compose it in `StationScene`.
   Use the same dimensions, local frame and inspection sections. Attribute
   permanent geometry to its actual source. Keep moving ships separate from
   architectural inventory. Scope geometry, canvases, materials, audio and
   reflection resources to their scene owners.
4. Register disposable starts in `stationVisits.ts`, inspection bookmarks in
   `structureSites.ts`, and membership in `structureAreas.ts`.
   The lab reads the catalogue station directly. Keep inspection cameras in
   the bookmarks. Use the same station definition for pilots and inspection.
   Verify isolation, walkthrough, flight and cleanup on repeated site changes.

## Reproducing the checks

Use the default Vite development server and the browser setup in
[Playtesting](playtesting/README.md). Replace the local origin as needed.

```sh
npm test -- tests/orbitalWalking.test.ts tests/stations.test.ts tests/solaraOrbital.test.ts tests/manta tests/eclipse.test.ts tests/foundry.test.ts tests/offlineWalking.test.ts
MEASURE_STATIONS=1 node scripts/playStructureSites.mjs http://127.0.0.1:5173 /tmp/station-views stations
node scripts/playStructureSites.mjs http://127.0.0.1:5173 /tmp/station-inspection station-inspection
npm run verify:realms -- http://127.0.0.1:5173 solo-walk
npm run verify:realms -- http://127.0.0.1:5173 hangar
npm run verify:realms -- http://127.0.0.1:5173 directory
```

The Main replay checks
Solara. The two other stations also have disposable walking starts and
simulation checks. Short browser samples measure frame intervals and renderer
counters. Use longer hardware-specific profiling before inferring capacity.


## Berth access

Main has 27 orbital berths and 71 surface pads. The live catalogue and the
ship's settled lease select the visit in solo and multiplayer. `walkingBerth`
receives the current system for generated sites. Each station keeps its own body, gravity,
pad, services and save identity. Manta, Eclipse and Foundry supply their own
landing surfaces, edges, service locations and resident routes through
`NativeApron`. The hangar kit supplies flush landing marks and compact consoles.
Generated ports share a chamfered apron with an opening to the station exchange
or a ramp to the street. Only Rime has a sliding weather seal at the pad.

`berthLinks.ts` defines the transfer path for side berths at Foundry
and the standard exchanges. Eclipse uses the radial frame in `eclipseApron.ts`. The public interior stays in one place while each
visitor walks in their parked ship's frame. On Manta the six pads share the
hangar floor, ramps and lifts. Every orbital berth has maintenance. Pip and
Socket work at the first berth of each flagship station.

When adding a berth layout, check its actual offset, elevation, orientation,
gallery openings and flight clearance. Register any new pad ID for save
validation and update the link profile if the layout differs. Run
`tests/berthAccess.test.ts` against the expanded catalogue. Its round trips
exercise all hulls, every orbital gallery and the generated surface ramps.
