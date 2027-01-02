# Ground combat weapon fit

[Watch all 11 weapons on eight rigs](weapon-fit.mp4) · [Before](weapon-fit-before.jpg) · [After](weapon-fit-after.jpg)

## Pass 1 · Audit

The original weapon carrier reused one dog-sized pivot, one holster
and one rigid rifle support. The grizzly's arms hung below the gun.
The crocodile's head extended past the pistol muzzle. The red faction
marker passed through bodies, and a reload moved the entire weapon
toward storage. The cobra had three usable clips but no combat assignment.

The audit inspected the production GLBs, jaw and hand joints, and
existing movement clips in the Asset Library. The scope is the on-foot
pilot and anonymous combat opponents. Named crew keep their own roles
and authored performances.

## Pass 2 · Adjustments

| Rig       | Contact and movement                                                                                               |
| --------- | ------------------------------------------------------------------------------------------------------------------ |
| Pilot     | Bite bar follows the fitted head through the existing walking and aiming rig.                                      |
| Shepherd  | Longer muzzle contact, jaw opening and chest-mounted holster.                                                      |
| Jaguar    | Feline jaw and shoulder offsets follow the stride and recoil.                                                      |
| Grizzly   | The upright gait frees both forepaws. The right paw holds the handle and the left braces the receiver.             |
| Gorilla   | Grasp blends with movement. The hands reach independently for the handle and support point.                        |
| Raven     | The smaller crossbar fits between the beak tips. The wings remain free.                                            |
| Cobra     | Slither follows distance travelled. Coil and Hood blend as the animal stops and engages.                           |
| Crocodile | The bite point sits at the end of the snout. A low-ready limit keeps long barrels above the floor on level ground. |

The side holster and longarm cradle move with the chest. Draw and stow
clear the body on opposite sides. Cell replacement keeps the weapon in
the grip. Flash, heat, laser origin and spent cells follow the visible
receiver. The simulation tests the barrel and resolves damage from a
species-specific analytical socket, independent of the animated skin.

## Verification

The 74-second silent review uses the game models and animation components
in a staged comparison. Each row has its own display scale. The poses
sample handling phases with scripted timing and angle changes. They do
not measure hit rates or show a continuous fight.

| Start | Gun     | Start | Gun      |
| ----- | ------- | ----- | -------- |
| 0:00  | Viper   | 0:37  | Lancer   |
| 0:06  | Spectre | 0:44  | Raptor   |
| 0:11  | Outlaw  | 0:50  | Cerberus |
| 0:17  | Wasp    | 0:58  | Tempest  |
| 0:23  | Nova    | 1:05  | Vulcan   |
| 0:29  | Horizon |       |          |

- [Rig tests](../../../tests/weaponRig.test.ts) exercise 88 weapon combinations
  through draw, discharge, reload, switch and stow. Eight additional tests
  load the shipped skeletons and check clip availability, animated contact,
  pose restoration and cobra coil movement.
- [Main at Port Helios](weapon-fit-main.json) covers aim priority, changing
  shoulder, switching weapons, reloading and restoring a parked visit.
- The [first three Duels](weapon-fit-duels.json) and [other four Duels](weapon-fit-reptiles.json)
  exercise the opponents in play with pistols. Repeat with the
  [Ground Combat replays](../../playtesting/README.md#ground-combat).

## Raven flight

[Watch all eleven passes](bird-flight.mp4) in weapon order. The tracking
camera follows the production raven and weapon rigs on a review deck.
Each pass uses the shared encounter at 120 Hz, sampled at 30 fps. The
height and shot count come from the simulated actor.

| Start | Gun     | Shots in flight | Start | Gun      | Shots in flight |
| ----- | ------- | --------------: | ----- | -------- | --------------: |
| 0:00  | Viper   |               3 | 0:36  | Lancer   |               3 |
| 0:06  | Spectre |               3 | 0:42  | Raptor   |              14 |
| 0:12  | Outlaw  |               3 | 0:48  | Cerberus |               3 |
| 0:18  | Wasp    |              14 | 0:54  | Tempest  |               9 |
| 0:24  | Nova    |               4 | 1:00  | Vulcan   |              14 |
| 0:30  | Horizon |               2 |       |          |                 |

The [Duel replay](bird-flight.json) separately checks takeoff, firing,
landing and the return to ground movement through browser input. The
[Main survey test](../../../tests/offlineWalking.test.ts) swaps in a raven
after disembarking. The [enemy tests](../../../tests/groundEnemy.test.ts)
check low ceilings, an obstruction during flight and a midair defeat.
The [rig tests](../../../tests/weaponRig.test.ts) check beak contact, wrist
extension and foot position on the shipped skeleton.

## Ground traversal

[Watch the seven patrols](animal-traversal.mp4) or [launch the east lane](http://127.0.0.1:43170/?realm=ground-combat&scenario=traversal).
The review synchronizes four views of separate fixed-step runs, each using
the same character, grip and walking code. The low-cover view sets the beam
45 mm above each rig’s folded height. The live course has a fixed 1.75 m
canopy. Smaller animals can pass upright.

- The [traversal suite](../../../tests/animalTraversal.test.ts) covers the pilot
  and seven combat animals with all eleven weapons. It also samples the seven
  opponent skeletons with each gun, checks the bypass for an impassable
  opening and takes each opponent up and back down the raised decks in
  Firefight and Compound.
- The [browser run](animal-traversal.json) follows a Horizon-equipped grizzly
  through the gate, under the canopy, up and down the ramps and over the
  broken paving. The [Main survey check](../../../tests/offlineWalking.test.ts)
  places a crocodile carrying Vulcan on the Pelagos terrain.
- All suit combinations and two-client playback remain outside this check.

The original weapon fit review also reported
seven ship foothold mismatches on Mule, Wayfarer, Bastion, Gantry,
Parallax, Harrow and Finch. Those checks compare ship geometry with
boarding coordinates and run independently of weapon handling.
