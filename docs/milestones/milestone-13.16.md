# Milestone 13.16 · Dogfighting & Combat Maneuvering

**In progress · 4 of 5 phases verified in Main** · [Tracker](../roadmap.html) · [Milestones](README.md) · [Combat Arena](../playtesting/README.md#combat-arena)

Keep the single throttle from [13.13](milestone-13.13.md). The pilot chooses the speed
of an attack, how tightly to turn and when to leave the fight. Acquiring a target,
firing a weapon and entering a patrol zone must leave the flight controls unchanged.

## Try a crossing pass

Start **Dogfight** in the [Peregrine](http://127.0.0.1:43170/?realm=combat-arena&scenario=dogfight&trialShip=peregrine)
or the [Mule](http://127.0.0.1:43170/?realm=combat-arena&scenario=dogfight&trialShip=mule).
Both starts use the same controls as Main and put three fighters nearby.

1. Press **N** to select a fighter. Hold **W** until the speed marker enters
   the **Tight turn** band and release.
2. Hold **E** through a half turn. Use **A** or **D** to adjust your line of fire.
3. Repeat at 600 m/s. Watch the ship slide through the turn. On the next pass,
   brake before turning and compare the time it takes to bring the target back into view.

## 13.16.1 · Forward throttle and deliberate reverse

A hard turn can point the nose back along the ship’s previous path. Let the pilot
drift through that turn without selecting reverse. W accelerates forward. S brakes.
Release and press S from rest for powered reverse. Verify hard turns under thrust,
coasting, braking, deliberate reverse and recovery in Main and multiplayer prediction.

The throttle now distinguishes actual backward motion from an order to reverse.
The chase display reads **Drifting aft** if the nose turns past the velocity vector
while the selected throttle is zero or positive. **REV** indicates a negative setting.

## 13.16.2 · Fitted turns, strafing and drift control

Use the fitted hull’s agility, installed thrusters and loaded mass for angular response,
sideways acceleration and stabilization. Make quick adjustments practical during close
passes, with a continuous transition to high-speed handling. Share the same lateral
limits with autopilot and collision previews. Check matched inputs in a mission and Main.

The fitted lateral speed determines where close handling fades. The full response
lasts up to that speed and blends into cruise handling by four times that speed.
The pilot retains the fitted top speed. An emergency brake-and-turn preview now
uses the same 120 Hz integration as the ship.

### Measurements

In clear space at 150 m/s, release **W** and hold full yaw until the nose turns 180°.
Offset is straight-line distance from the starting point. The separate strafe check
starts at rest and measures speed after half a second of full side thrust.

| Ship and configuration                     | Half turn | Offset | Strafe speed |
| ------------------------------------------ | --------: | -----: | -----------: |
| P-8 Peregrine, J5 Control Thrusters        |    1.63 s |  154 m |    124.6 m/s |
| P-8 Peregrine, factory J2 Vector Thrusters |    1.99 s |  187 m |    103.4 m/s |
| P-8 Peregrine, factory with 2 t of cargo   |    2.06 s |  194 m |    100.2 m/s |
| M-42 Mule, factory                         |    2.93 s |  275 m |     71.5 m/s |

On the factory Peregrine, the angle between the nose and direction of travel at
the end of the turn fell from 67° to 15°. At 1,000 m/s the ship still travels
more than 90° away from its nose at the end of the turn. Brake early to stay close.

### Verification

- Desktop keyboard checks in solo Main covered turning at held speed, a powered
  reversal, the **Drifting aft** readout and settling at zero after release.
  The Main landing replay covered touchdown and takeoff at Pelagos. Combat Arena
  checks covered firing, turning and braking against three hostiles, plus matched
  starts in the factory Peregrine and Mule.
- Fixed-step tests cover all twelve factory hulls, a thruster swap and added cargo.
  Main and the Carrier Noise radio activity produce matching motion for the same
  inputs. Swift and Mule predictions match Main authority for a powered turn and strafe.
- These checks cover steering and speed. Live two-pilot combat under latency, opponent
  tactics and pilot judgement of balance remain open.

## 13.16.3 · Combat speed and closing guidance

The combat lock shows **Closing**, **Opening** or **Steady** with a rate in m/s.
The rate uses relative velocity along the line of sight, so a fast crossing can read
zero at closest approach. **Your speed** is the ship’s actual speed. The marker on
the horizontal scale turns amber above the suggested band. The scale ends at 1.5 times
the upper speed. The number continues to show actual speed beyond that point.

**Tight turn** is a clear-space reference for 75–100 m turn radii. For each radius,
use the slower of the fitted angular and lateral limits, capped at fitted top speed.
Reserve a quarter of lateral thrust for corrections. With no reserve, the factory
Finch lost about 14% of its speed through a full yaw reversal at the suggested upper
speed. With the reserve, all twelve factory hulls kept at least 95% of entry speed
and ended the turn within 30° of the direction of travel.

| Ship and configuration                   |  Tight turn |
| ---------------------------------------- | ----------: |
| P-8 Peregrine, factory                   | 127–154 m/s |
| P-8 Peregrine, J5 Control Thrusters      | 148–171 m/s |
| P-8 Peregrine, factory with 2 t of cargo | 122–152 m/s |
| M-42 Mule, factory                       |  86–113 m/s |

The band is advisory. It never writes the throttle or changes flight handling.
Atmosphere, collision avoidance and sustained side thrust can change the actual turn.
The speed guide hides during surface coasting, flight lock and fuel exhaustion.
Clearing or losing the target removes the readout.

### Guidance checks

- Main solo session tests cover relative motion, transverse passes, target changes,
  zero separation and clearing the lock. Matching inputs in Main and the Carrier noise
  activity give the same band and closing rate.
- Two local Main clients tracked a guest at 90 m, then opened the range in chase
  and cockpit views. This checks local display behavior. Multiplayer balance under
  latency remains in 13.16.5.
- At 1024 × 650, Peregrine and Mule pilots in Combat Arena saw the rate change
  from closing to opening on a fast crossing. The `arena` replay compares the
  Swift band in both cameras and confirms that **X** removes the guide.

## 13.16.4 · Opponent pursuit, attack and disengagement

Each fighter in Main derives its turn speed from its hull, installed equipment and
mass. Pursuit is capped at 2.8 times that speed and at the fitted drive limit.
The target’s velocity affects the intercept and timing of a pass.

- **Pursuit** leads a moving target. Within weapon reach the fighter matches part
  of the target’s velocity, corrects the range and takes a side pass. Nearby
  wingmates adjust for their predicted separation.
- **Attack** leads the gun independently using the weapon’s projectile speed,
  velocity inheritance, range and lifetime. Fire requires alignment and a valid
  solution. The shared weapon simulation enforces heat and reloads.
- **Break and return** uses predicted closest approach and available lateral thrust.
  A heavy ship needs more warning before a head-on pass. A fast crossing can be
  safe. Wounded fighters retreat. Patrols allow for reaction time and fitted
  braking distance before their 2.8 km boundary.

### Compare opponents

Fly the same Peregrine in a Duel against a
[Swift](http://127.0.0.1:43170/?realm=combat-arena&scenario=duel&trialShip=peregrine&opponentShip=swift)
or a [Mule](http://127.0.0.1:43170/?realm=combat-arena&scenario=duel&trialShip=peregrine&opponentShip=mule).
**Opponent · factory fit** changes the Arena roster only. Choose Corsair for
the comparison below. **Dogfight** starts with three opponents.

### Fighter checks

- A solo Main Daybreak engagement exercised a Corsair attacking the carrier.
  A Main authority test compared Swift and Mule intercepts. Main and the Carrier
  Noise activity issued identical evasive orders and produced matching velocities.
- Tests compare a factory Peregrine, upgraded jets, added cargo and a Mule. They
  also cover reduced drive and sensor limits, weapon reach and lost targets.
- In the Arena presets, a protected pilot flew straight for 40 seconds without
  firing. At 150 m/s, one Corsair scored 20 hits and three scored 68. The closest
  pair of fighters stayed 63 m apart. At 600 m/s both groups lost contact without
  a hit. In all four runs the fighters stayed within 2.8 km of their posts and
  returned to patrol. These counts measure contact against a predictable target.
  Other hulls can still hit a pilot leaving at 600 m/s.

### Local Daybreak checks

The battle replay completed victory and reward collection.
The local Main load harness ran the server and bots in one process with no added latency.
Rates are binary payload per client. CPU is a percentage of one core.

| Pilots | Seconds | Mean / max tick (ms) | Overruns | Down / up (KiB/s) | p95 input ack (ms) | CPU | RSS (MiB) |
| -----: | ------: | -------------------: | -------: | ----------------: | -----------------: | --: | --------: |
|      2 |      10 |           4.0 / 14.7 |        0 |         370 / 5.3 |                 36 | 23% |       185 |
|      8 |      10 |           6.1 / 13.5 |        0 |         787 / 5.3 |                 47 | 32% |       235 |
|     16 |      10 |          10.6 / 85.9 |        2 |       1,073 / 5.2 |                 59 | 53% |       298 |
|     16 |      20 |           9.7 / 27.0 |        0 |         816 / 5.3 |                 57 | 55% |       212 |

The first 16-pilot run averaged 29.96 Hz. The repeat averaged 30 Hz and included
time after fighting ended. The cause of the two overruns remains open. These short
local runs cannot establish production capacity or player balance.

## 13.16.5 · Pilot review and multiplayer balance

**Survivability revised after pilot review. A second flight is pending.** The sight now uses
both pilots’ velocities. A reused vector had erased transverse target motion.
The sight, aim assist and fighters use the same fitted projectile calculation.
Online, only the sight advances the last confirmed target pose toward the local
predicted tick, for up to 150 ms. The server still resolves each hit once.

### Fly the review

Try the same Corsair in an
[interceptor](http://127.0.0.1:43170/?realm=combat-arena&scenario=duel&trialShip=swift),
[empty Mule](http://127.0.0.1:43170/?realm=combat-arena&scenario=duel&trialShip=mule)
and [loaded Mule](http://127.0.0.1:43170/?realm=combat-arena&scenario=duel&trialShip=mule:loaded).
Both ship selectors offer maximum legal cargo. A factory Mule has 16 t of storage
and 10 t of available mass. Arena starts use disposable supplies.

1. Hold a close pursuit near the top of each ship’s turn band. Strafe away from the lead
   cue and try to bring the guns back on target while keeping the lock.
2. Repeat with a faster crossing. Miss deliberately, turn back in and compare the
   effort needed to line up a second pass. Accelerate away on the last run.
3. Open **Test controls → Duel review** before resetting. The result freezes on victory
   or destruction. Report whether each ship has a fair chance to disengage and whether
   recovering from a miss feels manageable in both hulls.

**On target** measures aim alignment against the selected target, including gun assist
or missile lock. Reloads and protection can prevent damage during this time.
**Last recovery** measures the last gap in alignment while holding the target.
Damage totals use actual shield and hull losses, excluding blocked shots and overkill.

### Time to maneuver and recover

The first review found that a single pass could end a fight before the defender
could turn around. A P12 bolt now takes three points from a fleet ship and four from a
Corsair. Shields take the hit first. Armor adds hull, and screen choice changes
both capacity and the time needed to recover. The same rules apply to AI ships,
guests and fleet pilots. The lighter patrol gun deals 2.25 points to a fleet ship.
Patrol and guard guns now have higher base damage to keep them effective against
fighters. This also makes their hits on capital ships stronger. Impacts still
depend on closing speed and mass.

Try a [Swift](http://127.0.0.1:43170/?realm=combat-arena&scenario=duel&trialShip=swift&opponentShip=harrow)
and a [loaded Mule](http://127.0.0.1:43170/?realm=combat-arena&scenario=duel&trialShip=mule:loaded&opponentShip=harrow)
against the same Harrow. Let the first burst hit, turn and strafe clear, then watch
your shields as you prepare to reengage. In unattended browser duels the Harrow
destroyed the Swift in 11.0 s and the loaded Mule in 15.7 s from scenario start.
Pilot review remains open for how much time a moving defender has to counterattack.

### Measured balance

`npm run benchmark:dogfight` compares five loadouts in six drills with two Main
pilots in clear Solara space after spawn protection expires. The 30 Hz authority,
20 Hz snapshot stream and both flight predictors agreed on final flight state.
Both players received the same attributed events as the server. All 30 comparisons
matched at zero delay and with two ticks each way (133 ms round trip).

A Peregrine fires from 450 m behind a pilot holding course at 150 m/s. Times
include projectile travel and the attacker's cooling limits. The final column
repeats the attack with the defender turning and strafing from 2.5 to 4 s.
All five survived the break and began recharging while the attacker kept firing.

| Factory fit | Previous time to destruction | Revised time to destruction | Shield points restored by 10 s |
| ----------- | ---------------------------: | --------------------------: | -----------------------------: |
| Swift       |                       1.23 s |                      4.99 s |                          33.00 |
| Mule        |                       1.65 s |                     10.38 s |                          32.25 |
| Mule +10 t  |                       1.65 s |                     10.38 s |                          32.25 |
| Harrow      |                       1.44 s |                      8.25 s |                          33.00 |
| Bastion     |                       1.93 s |                     13.63 s |                          17.21 |

In the fixed-step tests all 12 factory hulls have time for a one-second reaction
and a half turn at 150 m/s after first contact. On the same stationary Mule, a
Renew Screen reduced survival to 9.39 s, ceramic armor extended it to 11.67 s
and a Bastion Screen extended it to 12.98 s. Six seconds after the attacker
released the trigger following a four-second burst, Renew had restored 44.43 shield
points, Aegis 16.67 and Bastion 3.97. Routing power to defense raised Aegis recovery
to 20.33. At 50% screen condition with balanced power it restored 12.33. Hull loss
persisted in every case.

The four-second handling drills use the same commands across fits. The loaded
Mule spent 3.13 s aligned during the strafe versus 0.40 s for the Swift, whose
jets moved it farther off the firing line. Payload also reduced escape speed.

| Factory fit | Pursuit damage in 0.7 s | Strafe recovery | Crossing hits | Speed after escape |
| ----------- | ----------------------: | --------------: | ------------: | -----------------: |
| Swift       |                      30 |          1.03 s |             2 |            602 m/s |
| Mule        |                      30 |          0.87 s |             2 |            343 m/s |
| Mule +10 t  |                      30 |          0.87 s |             2 |            301 m/s |
| Harrow      |                  34.125 |          1.00 s |             2 |            417 m/s |
| Bastion     |                    25.5 |          0.83 s |             0 |            357 m/s |

The I6 repeater retains its burst advantage. A ten-second firing check on the
same Harrow with identical cooling still favors the P12 pulse cannon. The H24
retains its longer reach.

Two Main browser clients used a local server with 65 ms added each way. Both saw
the stationary defender drop to 91% shields with full hull after a burst at 90 m,
then recover to full shields. The guest ships used real sockets. Fitted comparisons
used scripted pilots and simulated delivery. Solo Main also completed the Daybreak
escort and reward claim. These checks do not measure human
reaction times or variable network delay.

### Delayed Daybreak load

`LOAD_DAYBREAK=true LOAD_LATENCY_MS=65 npm run test:load -- 2 8 16` ran each
case for ten seconds on loopback. Server and clients shared a process. Rates
exclude WebSocket and TCP headers. CPU is measured against one core. Other local
activity varied across runs. These results include the revised survivability tuning.

| Pilots |    Hz | Mean / max tick (ms) | Overruns | Down / up (KiB/s per pilot) | p95 input ack (ms) | CPU | RSS (MiB) |
| -----: | ----: | -------------------: | -------: | --------------------------: | -----------------: | --: | --------: |
|      2 | 30.00 |           2.2 / 21.1 |        0 |                   370 / 5.2 |                171 | 15% |       201 |
|      8 | 29.90 |           5.3 / 14.8 |        0 |                   784 / 5.2 |                171 | 32% |       277 |
|     16 | 29.90 |           9.7 / 15.5 |        0 |                 1,065 / 5.3 |                201 | 58% |       347 |

These runs measure local load. The earlier 16-pilot spikes remain unexplained.
