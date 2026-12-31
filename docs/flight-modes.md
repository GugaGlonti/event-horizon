# Historical flight modes and verification

> [Milestone 13.13](milestones/milestone-13.13.md) replaced these controls in Main
> and multiplayer. See the [flight manual](flight-manual.md#speed-and-autopilot)
> for the current throttle, fuel and autopilot behavior. The following record describes
> the earlier two-mode implementation and its benchmarks.

## Hyperspace, Sublight and Combat

| Mode       | Purpose                                    | Speed and handling                                                                        |
| ---------- | ------------------------------------------ | ----------------------------------------------------------------------------------------- |
| Hyperspace | Travel between star systems                | Confirm a clear lane on the galaxy chart. Resume at maximum Sublight boost (100,000 m/s). |
| Sublight   | Travel between planets, moons and stations | 0–5,000 m/s at normal throttle and 5,000–100,000 m/s on boost.                            |
| Combat     | Maneuver and fight near other ships        | 0–180 m/s normal thrust, 260 m/s boost and up to 120 m/s of strafe.                       |

New offline and multiplayer pilots start in Sublight. W and S raise and lower its throttle setting.
Releasing both keys holds that setting. At full normal throttle, Shift raises the setting through
the boost range up to 100,000 m/s. Releasing Shift holds it, and S lowers it through both ranges.
Shift makes fine adjustments until the setting leads actual speed by 400 m/s, then raises it
faster. From steady 5,000 m/s cruise, the Kestrel selects full boost in 2 seconds and reaches
100,000 m/s in about 37 seconds in clear space. Above 5,000 m/s the drive accelerates
at up to 2,800 m/s² and brakes at up to 14,000 m/s². In normal Sublight it accelerates
at up to 280 m/s² and brakes at up to 1,400 m/s². Holding S lowers the boost setting
ten times as fast as the normal setting.
Double-tap W to select full normal throttle (5,000 m/s) or double-tap S to select zero throttle.
In clear space, double-tapping S stops the Kestrel in about 5.5 seconds from normal
cruise or 11 seconds from full boost. Autopilot uses both braking rates to plan when
to slow down for turns and arrival.
In Combat, hold W to accelerate and S to brake. Continued S
applies reverse thrust after braking, up to 60 m/s. Releasing both keys slows the ship to a stop.

Local thrust builds gradually and tapers as the ship settles at its target speed. Combat eases
back to cruise when Shift is released. In Sublight, lower the selected boost with S to ease back
through the boost range. Steering and translation jets also ease in and settle as input changes.

Switching modes with G preserves the ship's velocity. On entry to Sublight, the throttle matches the current forward
speed within the new mode's range. At travel speed, the ship brakes into Combat along its current
course using the same thrust buildup and limits as reducing Sublight throttle. With an empty
tank, the ship coasts at the Sublight rate until it reaches Combat speed. Weapons and shields activate
once the ship reaches the Combat envelope. Switching back to Sublight makes the higher range
available immediately. Hyperspace exits into Sublight regardless of departure mode. R/V control
manual lift and descent. Tab engages autopilot for a selected destination or confirms the displayed
takeoff action. On autopilot, double-tap S to hold position. Press Tab or W to resume.

In clear space, full yaw turns the Kestrel's nose 180° in about 3 seconds in Sublight or
1.67 seconds in Combat. The Kestrel's Sublight turning acceleration is 3,000 m/s² through
5,000 m/s. It rises linearly with actual speed to 60,000 m/s² at 100,000 m/s. If you
overshoot, turn back toward the target and let the flight path catch up with the nose.
Atmospheric density still reduces turn rates. In Combat, full strafe reaches 120 m/s in half a
second and reverses from full right to full left in one second.

## Braking and arrival

During **Braking to Combat**, the velocity instrument tracks speed lost since the transition began
and marks the 260 m/s target. Weapons and shields are offline during braking. **Combat Active**
and the red HUD indicate that both systems have come online.

Sublight uses the same ceiling in clear space, in atmosphere and around ships or stations. The pilot
controls approach speed. Collision sweeps still resolve impacts with terrain, facilities and ships.
The upper Throttle bar fills from 0 to 5,000 m/s. It stays full as the lower Boost bar
fills from 5,000 to 100,000 m/s. Each bar has its own percentage. At 50% boost, the selected
speed is 52,500 m/s. Sublight also shows the available speed and estimated stopping distance.

At 5,000 m/s, the 414 km Pelagos–Lyra center distance takes about 83 seconds and
the 6,253 km Pelagos–Cairn center distance takes about 21 minutes. Actual flight times depend on
departure position, route and approach.

## Fuel

At full command, normal thrust can burn 0.0015% of a tank per second in Combat or 0.0025% in Sublight.
Boost adds up to 0.0975% per second, scaled by forward thrust, the boost setting, and actual forward
speed as a share of 100,000 m/s in Sublight or 3,000 m/s in Combat. Combat at full boost and 260 m/s
burns 0.00995% per second. Sublight burns 0.0025% per second at a steady 5,000 m/s
and 0.1% per second at 100,000 m/s. Fuel carries through hyperspace and reconnects.

Braking and passive coasting are free. Powered reverse, strafe and lift use the normal fuel rate
in proportion to their input, including manual surface jets.

The Propulsion HUD shows burn in percent of a tank per second. With a destination and forward
throttle, **Set range** estimates remaining distance at the selected speed. A shortfall triggers
an amber warning and a double chime. You keep control of boost even with autopilot engaged.
Otherwise **Est. range** uses current speed and measured burn. It shows a dash with zero burn
and reads zero for an empty tank.

Select **Refuel** at a secured berth. An empty tank cuts manual thrust in both modes. The ship
retains its momentum and coasts gradually toward zero. A jump with an empty tank still hands off
at 100,000 m/s before coasting down. Allow extra room because powered braking requires fuel.

## Weapons and shields

Weapons follow their cooldowns, and the railgun charges before firing. The Kestrel's shield begins
regenerating four seconds after damage and restores 10 points per second while Combat is active.
Weapons and shields work with an empty fuel tank. In Sublight they are offline and damage goes
directly to the hull.

## Tuning reference

- [Flight simulation](../src/engine/simulation/config.ts) owns the speed floor, Combat and Sublight
  speed envelopes, fuel burn, control response and physics tick rate. The hyperspace handoff uses
  the maximum Sublight boost speed.
- [Planetary flight](../src/engine/planetary/config.ts) owns the descent envelope, lift altitude,
  landing tolerances and takeoff profile shared by physics and telemetry.
- [Station operations](../src/engine/stations/config.ts) owns berth request and capture limits.
  Pad guidance reads the same request range and speed as the authority.
- [Combat](../src/engine/combat/config.ts) owns target range and entity budgets. The snapshot schema
  enforces those budgets, and [multiplayer configuration](../src/engine/network/config.ts) owns
  network tick-rate bounds and input queue limits.

## Authority and verification

The protocol carries local mode, W/S and boost intentions, Sublight throttle shortcuts, throttle
selection and fuel.
Flight snapshots include engine acceleration so prediction can replay the thrust
envelope and fuel burn. The server validates refueling, transfers and weapon availability.
Pausing releases steering and weapons and preserves the Sublight
setting, including any selected boost. Offline velocity is held until resume. Multiplayer keeps
simulating with released controls.

Real-socket tests exercise throttle and boost selection, Combat braking, weapon availability, arrival
and transfer recovery. Bandwidth measures binary payloads per client. CPU is a percentage of one
core. CPU and RSS include the authority and SDK clients in the same Node process.

### Protocol v21

`LOAD_SCENARIO=station npm run test:load -- 2 8 16` sampled ten seconds of station-area Combat
per group on an Apple M2 Pro with Node 22.20.0. All groups held fire, averaged 30 authority ticks
per second and ran over local loopback with no simulated latency.

| Clients |  Mean / max tick | Down / up per client | p95 input ack |         CPU / RSS | Overruns |
| ------: | ---------------: | -------------------: | ------------: | ----------------: | -------: |
|       2 |   2.40 / 6.32 ms |    124.1 / 5.0 KiB/s |         26 ms | 14.0% / 162.1 MiB |        0 |
|       8 |  5.63 / 11.30 ms |    390.2 / 5.0 KiB/s |         46 ms | 28.9% / 174.7 MiB |        0 |
|      16 | 12.02 / 25.11 ms |    804.7 / 5.0 KiB/s |         58 ms | 60.2% / 208.6 MiB |        0 |

### Protocol v20

`LOAD_SCENARIO=station npm run test:load` ran ten-second station-area Combat samples over local
loopback on an Apple M2 Pro with Node 22.20.0. All three groups averaged 30 authority ticks per
second. These timings describe short local sessions.

| Clients | Mean / max tick | Down / up per client | p95 input ack |       CPU / RSS | Overruns |
| ------: | --------------: | -------------------: | ------------: | --------------: | -------: |
|       2 | 1.42 / 31.55 ms |     81.7 / 5.0 KiB/s |         38 ms |  9.9% / 162 MiB |        0 |
|       8 | 3.28 / 11.82 ms |    249.4 / 5.0 KiB/s |         43 ms | 18.9% / 167 MiB |        0 |
|      16 | 7.42 / 34.89 ms |    519.8 / 5.0 KiB/s |         69 ms | 39.0% / 197 MiB |        1 |

### Protocol v19

The v19 and v18 samples ran five seconds in station-area Sublight over local loopback in one Node
22.20 process on macOS. Chrome checks covered the Propulsion HUD separately.

| Clients | Mean / max tick | Down / up per client | p95 input ack |       CPU / RSS | Overruns |
| ------: | --------------: | -------------------: | ------------: | --------------: | -------: |
|       2 |  0.97 / 5.30 ms |     54.4 / 5.0 KiB/s |         20 ms | 10.0% / 171 MiB |        0 |
|       8 |  2.06 / 5.52 ms |    155.1 / 5.0 KiB/s |         35 ms | 17.4% / 169 MiB |        0 |
|      16 | 3.31 / 13.19 ms |    270.4 / 5.0 KiB/s |         35 ms | 24.2% / 181 MiB |        0 |

### Protocol v18

| Clients | Mean / max tick | Down / up per client | p95 input ack |       CPU / RSS | Overruns |
| ------: | --------------: | -------------------: | ------------: | --------------: | -------: |
|       2 |  0.96 / 5.66 ms |     54.4 / 5.1 KiB/s |         20 ms |  9.9% / 168 MiB |        0 |
|       8 |  2.29 / 8.20 ms |    155.2 / 5.0 KiB/s |         43 ms | 18.0% / 167 MiB |        0 |
|      16 | 3.82 / 13.95 ms |    270.4 / 5.0 KiB/s |         44 ms | 27.8% / 178 MiB |        0 |

Earlier five-second station-area Sublight samples used protocol v17 and the previous speed ceilings.

| Clients | Mean / max tick | Down / up per client | p95 input ack |       CPU / RSS | Overruns |
| ------: | --------------: | -------------------: | ------------: | --------------: | -------: |
|       2 | 2.16 / 16.78 ms |     54.4 / 5.0 KiB/s |         39 ms | 15.4% / 170 MiB |        0 |
|       8 |  3.17 / 8.01 ms |    155.2 / 5.0 KiB/s |         44 ms | 23.8% / 168 MiB |        0 |
|      16 |  3.60 / 9.02 ms |    267.0 / 5.0 KiB/s |         46 ms | 26.3% / 178 MiB |        0 |

These are short station-area samples. Earlier tuning is recorded in the
[previous flight-mode benchmarks](benchmarks/flight-modes-2026-11-02.json).

Five-second station-area Combat samples on protocol v11 used the same loopback setup.
The socket integration test separately exercised held thrust, release, braking, reverse and strafe.

| Clients | Mean / max tick | Down / up per client | p95 input ack |       CPU / RSS | Overruns |
| ------: | --------------: | -------------------: | ------------: | --------------: | -------: |
|       2 |  1.42 / 5.24 ms |     82.3 / 5.0 KiB/s |         38 ms | 10.9% / 173 MiB |        0 |
|       8 |  3.22 / 9.93 ms |    278.1 / 5.0 KiB/s |         41 ms | 20.1% / 178 MiB |        0 |
|      16 | 7.34 / 15.49 ms |    568.0 / 5.0 KiB/s |         55 ms | 42.1% / 204 MiB |        0 |
