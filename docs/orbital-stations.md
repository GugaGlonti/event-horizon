# Orbital stations and civilian operations

These are three designs for existing catalogue entries. Map targets, leases and
offline ship locations continue to use the established IDs. All pilot berths at a
station reach the same public destination.
Bay 07 and the upper gates handle scheduled traffic.

| Design       | Map target          | System / body    | Station and central berth     | Public destination              |
| ------------ | ------------------- | ---------------- | ----------------------------- | ------------------------------- |
| Manta        | Solara Orbital      | Solara / Pelagos | `solara-orbital` · `hangar-1` | Gate 01 lounge                  |
| Eclipse      | Nivalis Observatory | Nivalis / Boreal | `nivalis-orbital` · `berth-1` | Observation chamber and orrery  |
| Iron Foundry | Kharon Refinery     | Kharon / Slag    | `kharon-orbital` · `berth-1`  | Shift Canteen and upper catwalk |

## Visiting and observing

In Main, travel to the system and select the station on the map. After landing
at any assigned berth, press **F** to disembark.
Choose the public room on the walking minimap. At Kharon, the stairs climb 4.5 m to the gallery.
Return to the same ship, board with **F** and depart with **Tab**.
The public side of each pressure boundary stays sealed against vacuum. The
passenger bridges and industrial equipment are inaccessible to walkers.

Solara has six pairs of landing pads in a single through hangar. Curved steps
lead from the outer edge of each pad to its matching numbered lift. A teal
stripe connects the three twin lift lobbies along each wall. The original six berth identifiers remain
valid for saved ships. Ships depart through the nearer entrance. Use the east
lifts for Gate 01. Two upper platforms per wall sit between the lift banks,
36 m above the lower pad centres. Gates 01 and 03 serve the east gallery.
Gates 02 and 04 serve the west. The 40 m liners and 32 m commuters use the
nearest mouth, connect to a retractable passenger bridge, then push back
and turn outside the station. These four gates have independent clocks and
do not accept pilot leases.

At Nivalis, three open landing arms fan out from a glazed arrivals gallery
on the same floor as both pods. With the disc on your right, Survey Berth 01
points straight out, West 03 angles 30° left and East 02 angles 30° right.
Walk aft from any ship into the gallery. The middle entrance lines up with
the dashed path through the structural pod and across the glazed bridge.
Turn left to reach the orrery or right for the plate archive and aft window.
The parallel pods are 52 m apart.

The orrery's forward window looks along the straight instrument truss to
the eclipse disc. Use **Instrument spine** for the full truss, **Spine detail**
for the exposed pipes and coupling rings, and **Rim detail** for the disc.
Nivalis has no scheduled service ships.

The structural pod has a galley, mess table and crew lounge on the way to
the Listening Dome. Walk through the arched passage next to the galley to
reach the receiver desk and follow the loop around the signal plotter.
The opposite wing houses the flight consoles, star chart and optics bench.
The dome, passage and both pods share one continuous deck. The
furniture and instrument displays are scenery. The walking guide uses their
footprints to route around them.

In **Asset Library → Architecture**, **Parallel tubes** shows both hulls, **Transfer bridge**
shows the crossing, **Orrery** starts on foot by the window, and **Observation
window** frames the disc. **Aft window** and **Aft exterior** show the opposite
end. **Pod axis** looks through both panes along the centre of the hull.
**Structural pod** and **Orrery gallery** start on foot beside the side windows.
**Dome walk** starts on foot inside the saucer. Use **Dome glazing** for
the view in through the windows and **Dome passage** for the entry from the galley.
Turn left or right after entering the structural pod to explore its
two wings. The aft section of the orrery has matching windows across the gap.
Use **W deck** for the overhead layout, **Arrival gates** for the three entrances
and **Arrivals gallery** to start on foot at the central entrance.

For an isolated start use **Asset Library → Characters & Interiors → Walking Scenarios**. The room starts
are `orbital-lounge`, `eclipse-orrery` and `foundry-canteen`. The two additional
parked starts are `eclipse-berth` and `foundry-berth`. The original Solara
`solara-ring` scenario ID now frames the Manta wings in Landing & Docking.

**Asset Library → Architecture → Space Stations** opens Solara's [twelve-pad Manta](structure-laboratory.md#inspecting-a-place)
directly. Choose **Ship platform** to walk or **Flight deck** to inspect the hangar.
Choose **Station operations → Upper platforms** for the whole hangar.
Each **Gate · boarding** view starts with the bridge connected. Watch the
Gate 01 bridge extend or choose **Gate 01 · pushback** to see it retract.
The **Gallery · arriving liner** camera sits behind the east gallery glass.
For the departure board, open `orbital-lounge` in **Asset Library → Characters & Interiors → Walking Scenarios**.

At Solara and Kharon, choose **District / Facility → Station operations**
and keep **In Context** for views from inside the building. These bookmarks
start a disposable scene at an event-specific world time. The simulation then
runs at normal speed. Choose an ordinary bookmark for a lighting comparison.

| Station | Watch from inside        | Outside view     | What to watch for                                               |
| ------- | ------------------------ | ---------------- | --------------------------------------------------------------- |
| Solara  | Gallery · arriving liner | Gate 01 · bridge | A civilian liner docks beside the east gallery                  |
| Kharon  | Canteen · loading        | Gantry · loading | The crane transfers eight loads to the freighter before release |

## How a visit works

The pure schedule in `src/engine/stations/orbitalTraffic.ts` uses station metres
and explicit world seconds. Each gate has an independent lane, an offset, a
repeat period and a service roster. A reservation owns the entire visit from
the inbound boundary through alignment, docking, turnaround, disconnect,
reverse, pivot and departure. The next visit waits for the same lane. Visits
retain their identity when a player blocks the route. An unobstructed cycle
has the following contact intervals across the station.

| Station | Gates | Time between arrivals | Gate period | Turnaround |
| ------- | ----: | --------------------- | ----------: | ---------: |
| Solara  |     4 | 44, 56, 48, 52 s      |       200 s |       42 s |
| Kharon  |     3 | 102, 121, 137 s       |       360 s |      128 s |

`OrbitalTrafficControl` owns elapsed delay and a hold mask per station. The
authority checks approaching ships, stops obstructed lanes and releases them
without compressing missed service time. Movement and equipment use the same
adjusted time. Oriented hull and moving equipment boxes feed the flight and
weapon tests. The HUD uses conservative proximity bounds. The station's static
safety envelopes protect the industrial travel paths. The asteroid collision
surface approximates the rock with sampled cells. Small mining drones are
visual detail inside the work area.

The nominal operating radius is 12 km. The collision broad phase includes
another 1.5 km for lane offsets and hull extents. Civilian operations consume
no AI ship slots. Outside the local route the timetable alone represents
onward service. A delayed lane queues its own visits. It cannot divert them
to another gate. Solara shows local passenger silhouettes crossing the
sealed bridges during turnaround. They follow the held service clock.
Player ticket sales and riding as a passenger remain outside this implementation.

Protocol 34 clients opt in with `orbitalTraffic: true`. The server sends sparse
`gateClocks` only for changed lanes' stations. Clients restore them before
prediction and reconstruct poses at their render time. The server owns every
hold. No vessel positions come from the client. Deploy client and server
together. Older clients lack these visuals and the prior strict server join
schema can reject a new client. Clock corrections belong to the live simulation
and are recoverable from a room snapshot during reconnect.

## Adding a station or service

1. Define station-local poses, structural sections, berth mouths, openings and
   collision beside `mantaHangar.ts`, `eclipse.ts` or `foundry.ts`. Attach the builder to
   the existing catalogue in `stations.ts`. Preserve leased port IDs. Verify every
   automated approach and departure and keep static boxes below the 512 limit.
2. Connect `walkingPorts`, the berth-local `orbitalWalk` floors and obstacles,
   walking destinations, residents and recovery. Share the deck and service anchors
   with `BerthAccess`. Validate support for saved poses before restoration.
3. Build the station in `src/features/stations` and compose it in `StationScene`.
   Use the same dimensions, local frame and inspection sections. Attribute
   permanent geometry to its actual source. Keep moving ships separate from
   architectural inventory. Scope geometry, canvases, materials, audio and
   reflection resources to their scene owners.
4. Register the gates, phase lengths, hull sizes and catalogue-backed routes in
   `orbitalTraffic.ts`. Derive gear motion and collision from the same functions.
   Sweep a complete cycle against structures, concurrent lanes and player
   approaches. Include a blocked lane, recovery and a reconnect. For new visuals
   extend `civilianFleet` and `OrbitalOperations`. The departure display uses the
   real board rows. Solara arrival cues use the flight mix and comms controls.
5. The Asset Library lists new orbital stations from the Main catalogue
   automatically. For a custom tour, add bookmarks and event times in
   `structureSites.ts` and construction sections in `structureAreas.ts`. Use
   `stationVisits.ts` for additional Characters & Interiors starts.
   Verify isolation, walkthrough, flight and cleanup on repeated site changes.

## Reproducing the checks

Use the default Vite development server and the browser setup in
[Playtesting](playtesting/README.md). Replace the local origin as needed.

```sh
npm test -- tests/orbital tests/stations.test.ts tests/solaraOrbital.test.ts tests/manta tests/eclipse.test.ts tests/foundry.test.ts tests/offlineWalking.test.ts
MEASURE_STATIONS=1 node scripts/playStructureSites.mjs http://127.0.0.1:5173 /tmp/station-views stations
node scripts/playStructureSites.mjs http://127.0.0.1:5173 /tmp/station-inspection station-inspection
npm run verify:realms -- http://127.0.0.1:5173 solo-walk
npm run verify:realms -- http://127.0.0.1:5173 hangar
npm run verify:realms -- http://127.0.0.1:5173 minimap
```

The orbital traffic tests sample complete cycles without a wall-clock wait.
The network test uses two loopback connections. The Main replay checks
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
and the standard exchanges. Eclipse uses the three berth transforms in `eclipseApron.ts`. The public interior stays in one place while each
visitor walks in their parked ship's frame. On Manta the twelve pads share the
hangar floor, ramps and lifts. Select Repair Ship from the cockpit at a service berth. In Main,
Pip and Socket work in the Port Helios Arrivals hall alongside Juniper.

When adding a berth layout, check its actual offset, elevation, orientation,
gallery openings and flight clearance. Register any new pad ID for save
validation and update the link profile if the layout differs. Run
`tests/berthAccess.test.ts` against the expanded catalogue. Its round trips
exercise all hulls, every orbital gallery and the generated surface ramps.
