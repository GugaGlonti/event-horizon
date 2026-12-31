# Station and city approaches

Select a station, a city or its spaceport. Press **Tab** to engage autopilot.
The ship approaches a compatible berth, requests clearance and lands. **Tab** aborts the
approach. Press **Tab** to take off or engage another route to depart automatically.
Cyan rails mark free points, green marks your clearance and orange marks another pilot's.
The short bars in the landing circle identify the pad. Hangar doors on nearby buildings are
scenery. Use the marked apron for landing.

Eight orbital facilities provide three berths each. The 46 surface ports provide 71 pads.
Capitals have three, regional cities have two and outposts have one. Five outposts had
terrain in the old approach path. The smaller outpost approach now stays over the foundation.
The pad frames, larger cities' approaches and existing orbital identifiers are unchanged.
The authority tries the next free compatible berth if either leg is obstructed before clearance.
New obstructions during flight cancel guidance. A named berth request never silently moves to another berth.

## Flight comparisons

Matched development starts in Chrome on an Apple M2 Pro at 1440 × 900 CSS pixels, DPR 1.5.
The baseline uses 18d3b8b with the same camera starts. The comparison build isolates the
port and rendering work from concurrent game changes. These are live captures after a short
settling period. Lighting, atmosphere and streaming can vary between frames.

| Realm and start                       | Original                                                 | Updated                                                |
| ------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------ |
| Landing & Docking · Solara at 2.4 km  | [Before](verification/ports/before-orbital-gateway.jpg)  | [After](verification/ports/after-orbital-gateway.jpg)  |
| Landing & Docking · Solara hangar     | [Before](verification/ports/before-hangar.jpg)           | [After](verification/ports/after-hangar.jpg)           |
| Landing & Docking · Vesper external   | [Before](verification/ports/before-external.jpg)         | [After](verification/ports/after-external.jpg)         |
| Landing & Docking · Port Helios apron | [Before](verification/ports/before-port-apron.jpg)       | [After](verification/ports/after-port-apron.jpg)       |
| Cities & Weather · aerial approach    | [Before](verification/ports/before-capital-approach.jpg) | [After](verification/ports/after-capital-approach.jpg) |

Station shells use instanced bevels, panel shading and planet fill. The markings share a
merged mesh per facility. Ship exterior materials add panel seams, service vents and reflected
sky colour to existing GLBs. City blocks use district paving, road paint, stepped silhouettes,
glazing and roof panels. Projected shadows approximate building footprints on the graded plane.
They do not model self-shadowing on towers. This pass retains existing hull shapes and city layouts.

## Verification

- At 1120 × 768 in the shared workspace, keyboard playtests completed approach, docking and departure
  in Survey Hangar 1, Vesper Freight Berth and Port Helios Pad 1. Hull remained at 100.
  See [reserved hangar](verification/ports/live-hangar-docking.jpg) and
  [secured city pad](verification/ports/secured-surface-docked.jpg).
  These are scenario-assisted starts using the flight controls and production renderer.
- Run `npx vitest run tests/stations.test.ts tests/contextAction.test.ts tests/planetaryVisuals.test.ts`
  for 146 checks including 95 complete simulated berth cycles with the starter ship.
  The two-client socket test in `tests/multiplayer.integration.test.ts` checks explicit denial,
  automatic assignment of a second berth and release. It uses fixture positioning.
- Two 240-frame requestAnimationFrame samples in the comparison build averaged 60.0 FPS with
  16.7 ms p95 and 16.8 ms p99 in both views. The 2.4 km gateway showed 123 draws and 131,106
  triangles. The apron showed 107 draws and 111,084 triangles. These short settled samples
  exclude cold start and cannot establish sustained frame pacing.
- The current workspace ran `LOAD_SCENARIO=station LOAD_SECONDS=6 npm run test:load -- 2 8 16`.
  Server and clients share one process. Rates exclude socket headers. This scenario stresses
  ships near a station and does not dock every bot simultaneously.

| Clients |    Hz | Mean / max tick ms | Down / up KiB/s per client | p95 ack ms | CPU % of one core | RSS MiB | Overruns |
| ------: | ----: | -----------------: | -------------------------: | ---------: | ----------------: | ------: | -------: |
|       2 | 29.82 |        1.68 / 6.79 |                  110 / 5.5 |         20 |              11.7 |   176.8 |        0 |
|       8 | 29.83 |        4.27 / 8.74 |                363.5 / 5.5 |         43 |              24.7 |   178.3 |        0 |
|      16 | 29.99 |      11.03 / 24.36 |                753.8 / 5.5 |         58 |              56.4 |   212.2 |        0 |

An earlier four-second run on the isolated build recorded 30.24, 29.92 and 13.97 Hz
with 0, 4 and 39 overruns respectively. At 16 clients the p95 acknowledgement reached
1,001 ms. The workspace and base revision differ and local contention varied. The cause
of the discrepancy remains unisolated. Neither sample establishes a production player limit.

## Shared landing checks

In Landing & Docking, a Chromium run at 1152 × 720 cancelled alignment,
reacquired Solara Orbital, landed in Survey Hangar 1 and took off with Tab. The ship
kept 100 hull. The pad stayed reserved during takeoff and was released on return to
flight. In Shipyard & Fleet at 1366 × 768, landing at Port Helios enabled a
107 CR grain purchase. Two manual descents from the Pelagos low-orbit start ended at
the survey base with 100 hull, a landed flight state and no pad reservation. All three
browser checks used scenario starts and keyboard or map controls.

A five-second loopback sample per population used
`LOAD_SCENARIO=station LOAD_SECONDS=5 npm run test:load -- 2 8 16`.
The server and bots shared one process. Bandwidth counts binary payloads, excluding
socket headers. The bots flew near a station. These short runs measure local load
and do not establish simultaneous landing capacity.

| Clients |    Hz | Mean / max tick ms | Down / up KiB/s per client | p95 ack ms | CPU % of one core | RSS MiB | Overruns |
| ------: | ----: | -----------------: | -------------------------: | ---------: | ----------------: | ------: | -------: |
|       2 | 29.79 |        1.11 / 6.34 |                 98.3 / 5.5 |         26 |               9.8 |   182.3 |        0 |
|       8 | 29.99 |       2.85 / 25.01 |                328.2 / 5.4 |         43 |              20.1 |   187.6 |        0 |
|      16 | 29.80 |       5.98 / 11.04 |                702.0 / 5.5 |         34 |              39.3 |   217.3 |        0 |
