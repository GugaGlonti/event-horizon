# Orbital stations

These are three designs for existing catalogue entries. Map targets, leases and
offline ship locations continue to use the established IDs. Each station's central berth,
`port-east` and `port-west` connect to the same public walking route.

| Design       | Map target          | System / body    | Station and central berth     | Public destination              |
| ------------ | ------------------- | ---------------- | ----------------------------- | ------------------------------- |
| Manta        | Solara Orbital      | Solara / Pelagos | `solara-orbital` · `hangar-1` | Gate 01 lounge                  |
| Eclipse      | Nivalis Observatory | Nivalis / Boreal | `nivalis-orbital` · `berth-1` | Observation chamber and orrery  |
| Iron Foundry | Kharon Refinery     | Kharon / Slag    | `kharon-orbital` · `berth-1`  | Shift Canteen and upper catwalk |

## Visiting and observing

In Main, travel to the system and select the station on the map. After landing
at any assigned berth, press **F** to disembark.
Follow the cyan guide to the pressure door, use **E**, and continue past the
directory. At Kharon, the stairs climb 4.5 m to the gallery. Use **B** for the
return guide. Return to the same ship, board with **F** and depart with **Tab**.
The public side of each pressure boundary stays sealed against vacuum. The
outside passenger bridges and industrial equipment are inaccessible to walkers.

For an isolated start use **Character & Interior Laboratory**. The room starts
are `orbital-lounge`, `eclipse-orrery` and `foundry-canteen`. The two additional
parked starts are `eclipse-berth` and `foundry-berth`. The original Solara
`solara-ring` scenario ID now frames the Manta wings in Pad Landing Laboratory.

In **Structure Laboratory → Space Stations**, select the station. The first
three whole-station bookmarks show the exterior, a supported walking start
and an interior camera.

## Berth access

Main has 24 orbital berths and 71 surface pads. The live catalogue and the
ship's settled lease select the visit in solo and multiplayer. `walkingBerth`
receives the current system for generated sites. A standard module reuses a
finish while retaining its own body, gravity, station, pad, services and save
identity. Orbitals outside the three flagship sites share an exchange design.
Generated surface ports connect to the local terrain via the public apron.

`berthLinks.ts` defines the transfer path in central berth metres. Its profile
drives pressure galleries, flight envelopes, supported floors and the station
geometry cutouts. The return lock is specific to the local lease. The public
interior stays in one place while each visitor walks in their parked ship's
frame. The side decks have a service terminal. Named crew such as Pip and
Socket remain at the central workshop.

When adding a berth layout, check its actual offset, elevation, orientation,
gallery openings and flight clearance. Register any new pad ID for save
validation and update the link profile if the layout differs. Run
`tests/berthAccess.test.ts` against the expanded catalogue. Its round trips
exercise all hulls, every orbital gallery and the generated surface ramps.
