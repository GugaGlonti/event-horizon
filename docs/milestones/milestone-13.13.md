# Milestone 13.13 · Flight Model Overhaul

**In Main · 4 of 4 phases verified** · [Tracker](../roadmap.html) · [Milestones](README.md) · [Flight Range guide](../playtesting/README.md#flight-range)

Main, multiplayer and Test Realms use one set of pilot controls. The ship's fit
determines its speed and handling. The Flight Range supplies repeatable starts
for comparing factory hulls on the same Solara route.

## 13.13.1 · Continuous manual flight — verified in simulation

- W builds forward speed. S cuts forward thrust and brakes immediately. Releasing
  either key holds the achieved forward speed in clear space. Tap W once for
  precision. Double-tap W to accelerate to the fitted limit. S cancels automatic
  acceleration. Double-tap S for a full stop. Press and hold S from rest for reverse.
- The shared controller interpolates drive and braking limits from actual speed.
  Steering and lateral authority decrease progressively. Fuel cost still increases
  at high speed. G has no flight action while piloting.
- Hold Shift with W for 1.5× acceleration or S for 1.5× braking. The stop estimate
  follows the active braking rate. Reverse keeps its normal rate.
- Each automatic maneuver starts at 1×. Tap Shift to toggle 1.5× until cancellation
  or completion. The velocity gauge shows Auto Accel or Auto Brake and adds an amber
  ×1.5 on the same line whenever the higher rate is active.
- Keep the reference Kestrel's 100,000 m/s ceiling.
  Verify bounded reverse, steering, fuel exhaustion, speed hold, the first brake tick,
  and monotonically increasing stops through 5,000 m/s.

At 120 Hz in straight, unobstructed vacuum with the initial Kestrel tuning, a 100 ms W
tap reached 1.38 m/s. Holding W from rest reached the ceiling in 50.62 seconds.
Holding Shift+W reached the same ceiling in 33.98 seconds. From 100,000 m/s at
steady cruise, holding Shift+S stopped the ship in 16.35 seconds over 402.08 km.
These are simulation times. The table shows normal braking from steady cruise.

| Initial speed | Time to rest |  Distance |
| ------------: | -----------: | --------: |
|     1,000 m/s |       5.68 s |   2.00 km |
|     5,000 m/s |      10.16 s |  13.81 km |
|    10,000 m/s |      12.34 s |  30.06 km |
|   100,000 m/s |      24.71 s | 601.64 km |

## 13.13.2 · Flight Range and instruments — verified in the browser

The default marked course pairs the existing gates with a logarithmic speed scale,
signed drive acceleration, and estimated time and distance to stop. The estimate
integrates the braking curve and current drive response in vacuum. Wind, gravity, steering,
fuel loss and collisions can change the outcome.

In chase view, hold W and watch the nozzle glow, exhaust and fresh trail particles.
The Kestrel fades from blue to amber around 5,000 m/s and reaches crimson at
100,000 m/s. These color landmarks scale with each hull's top speed. Brake with S
to see the jets fade as the drive unloads, even at high speed. The colors follow
actual speed and engine power without a second ignition or a boost control.

The full-speed start isolates braking. Pelagos starts at 22 km and 1.85 km compare
an orbital pass and atmospheric resistance. Suggested speeds are advisory. The orbital
pass follows the pilot's heading and requires steering to follow the planet's curvature.
Manual drag uses density and velocity relative to rotating air and wind.

Three starts use the full Solara catalogue. Free flight starts above Pelagos with
Cairn selected and manual control active. The Kestrel flyby starts at 100,000 m/s on a
course about 22 km above the limb of Pelagos. The landing starts 250 m over Pelagos
Survey Base. Use the local map to choose any other destination in the system.

The shared combat simulation handles practice targets, patrols, shields, weapons and
damage. The `continuous` browser replay checked throttle release, stop, reverse,
reset, a practice kill, all seven configured starts, the full Solara chart, target selection,
a fast Pelagos pass, touchdown, takeoff, the original course and return to Main
at 1366 × 768 with a 1024 × 650 reverse and combat check. No browser errors or warnings
were recorded. In a separate keyboard run from Pelagos to Cairn, the
ship reached 100,000 m/s on W and held that speed on release. Double-tapping S
at 709 km brought the ship below 1 m/s about 108 km above Cairn. Allow extra
distance for reaction time and course corrections.

## 13.13.3 · Autopilot, predictive braking and pilot tuning — verified

### Autopilot and factory fits

Select a ship in Test controls and press Tab at the Cairn start. The reference
Kestrel retains 100,000 m/s. Each factory fit uses the existing speed multiplier
for the hull, installed engine and engine condition. The controller uses fitted
acceleration, lateral control, braking, reverse and atmospheric handling.

Autopilot starts at the fitted limit from rest, or retains an existing forward
setting. W and S change the cruise limit on release. The ship slows for turns,
brakes before a planetary pull-out and matches moving ground. The initial orbital
cruise target is 3% of fitted top speed, subject to tighter turning and braking
limits. Manual flight has no orbital cap. Route ETA estimates time to the approach
point. The final descent and berth capture take additional time.

At 120 Hz all twelve factory hulls flew the Pelagos to Cairn route through
touchdown in the shared controller simulation. In a separate browser flight
the Swift cruised at about 128,722 m/s and landed on Cairn with its hull intact.
The `autopilot` browser replay checked position hold, W resume, steering takeover,
a Swift full-speed start, a Mule map-directed landing at Survey Base, and return
to the original course. The original course now uses the same controls.

### Manual braking guidance

In Main and the Flight Range, select a planet in manual flight. Navigation shows the radial
distance to its surface, the estimated straight stop and how much longer you can
coast before braking. The countdown uses distance **along the velocity vector**
to predicted contact, less the stop distance, divided by speed. An oblique course
can still be clear when the radial distance is much shorter than the stop.

- At five seconds the centre cue turns amber. At two seconds it asks for S in red.
  After the estimated brake point it advises turning away. Impact time has its own label.
- A projected miss or opening range has no brake countdown. The fast Pelagos pass
  also suppresses the misleading vertical descent warning. Surface controls retain
  their separate landing guidance.
- These cues never apply thrust, cap speed or engage autopilot. The estimate assumes
  the current course and powered braking in vacuum. Leave room for reaction time,
  atmospheric forces, fuel loss and steering. The guidance covers the fixed-centre
  planets, excluding moons, facilities, surface sites and stars.

**Main verification at Pelagos.** In a 1366 × 768 cockpit run, holding S on
the red cue cleared both warnings and reduced the stop estimate to zero about
3.9 km above the ground. In a separate 1024 × 650 chase run, holding W carried
the ship past the brake point. X cleared the selected-planet guidance while the
impact countdown remained active. A Main session test also coasts through the
braking point at 100,000 m/s with unchanged speed and heading.

The 120 Hz Kestrel stop estimate at 100,000 m/s is 601.64 km and 24.71 seconds.
The 1366 × 768 browser replay recorded the red cue about 776 km above Cairn.
Double-tapping S brought speed below 1 m/s with 158 km remaining. The ship
maintained 100,000 m/s on the clear Pelagos flyby without a braking warning.
Survey Base touchdown and takeoff also passed. In a separate 1024 × 650 keyboard
run, pitching toward Pelagos changed the flyby into an approach. Ignoring both
braking cues produced the turn warning with the ship still at full speed.
Pilot feedback on timing and legibility is still open.

## 13.13.4 · Main flight, multiplayer and travel integration — verified

The HUD shows the fitted speed scale, acceleration and braking estimates.
Weapons work throughout unlocked flight. The surface lift, station clearance
and pad lease procedures still own landing and departure. Hyperspace reserves
the fitted braking distance and returns control at the fitted speed limit.
Transfer holds preserve that speed and throttle until the destination releases
the ship. Protocol 34 retains legacy fields. Run matching client and server builds.

### Checks in the local Main checkout

- The `main-flight` browser replay checked W/S speed hold, G and Shift alone,
  double-S stop, map routing, autopilot hold, W resume and docking
  at Solara Orbital. `main-landing` checked manual Pelagos touchdown and takeoff.
  `main` jumped to Vesper and restored the destination after leaving and re-entering.
  The successful runs used 1366 × 768 and reported no browser errors or warnings.
- Main and the Carrier noise mission produced identical speed, selected throttle
  and fuel samples for the same pose, world time and W/S sequence. The Lyra test
  landed on autopilot, walked over 2.1 km, restored the field save, returned to
  the ship and took off.
- The Main authority test checked the Vesper exit sweep, transfer hold,
  fitted arrival speed and predicted braking on all twelve factory hulls.
  Real-socket tests covered reverse, guidance, travel and landing. The full
  hull matrix ran in simulation. It did not use twelve separate browser clients.

### Manual flight and automatic throttle checks

Main keyboard checks covered held Shift with W/S, double-W acceleration, single-S
cancellation, double-S braking, switching rates in both directions, and clearing
the rate at rest. In Flight Range the Kestrel accelerated automatically to 100,000 m/s
and braked automatically to zero. The gauge returned to Steady at both ends.
Auto Brake ×1.5 fit on one line at 1024 × 650 and 1024 × 600.

A five-second local space-combat sample used `LOAD_SECONDS=5 npm run test:load -- 2 8 16`
on macOS with Node 22.20.0. The server and bots shared a process. The bots held normal
thrust. Binary rates exclude WebSocket and TCP headers. This measures the default
workload only. Other work was running on the machine.
An earlier three-second run during the full test suite recorded 18 overruns and
a 723 ms p95 acknowledgement at 16 pilots. These samples cannot establish capacity.

| Pilots | Mean / max tick (ms) | Overruns | CPU (% of one core) | RSS (MiB) | Up / down (KiB/s per client) | p95 input ack (ms) |
| -----: | -------------------: | -------: | ------------------: | --------: | ---------------------------: | -----------------: |
|      2 |        7.03 / 103.61 |        3 |                23.1 |     171.7 |                  4.7 / 201.7 |                 67 |
|      8 |         8.88 / 65.59 |        2 |                37.0 |     194.9 |                  5.1 / 477.0 |                 75 |
|     16 |        11.46 / 66.54 |        3 |                57.2 |     259.0 |                  4.9 / 772.8 |                 98 |

### Short local load check

`LOAD_AUTOPILOT=true LOAD_FLEETS=true LOAD_SECONDS=5 npm run test:load -- 2 8 16`
ran the server and clients together on macOS with Node 22.20.0. No simulated
latency was added. Binary rates exclude WebSocket and TCP headers.

| Pilots | Mean / max tick (ms) | Overruns | CPU (% of one core) | RSS (MiB) | Up / down (KiB/s per client) | p95 input ack (ms) |
| -----: | -------------------: | -------: | ------------------: | --------: | ---------------------------: | -----------------: |
|      2 |          1.54 / 9.70 |        0 |                12.4 |     196.8 |                   6.4 / 73.6 |                 36 |
|      8 |         3.17 / 11.54 |        0 |                21.4 |     186.8 |                  6.4 / 182.5 |                 43 |
|     16 |         3.84 / 11.05 |        0 |                26.6 |     192.0 |                  6.4 / 327.1 |                 32 |

These five-second samples cover local guided flight only. Sustained load,
wide-area latency, high-speed combat balance and subjective handling across
custom fittings remain open for further playtesting.
