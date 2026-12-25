# Asset credits

## Spacecraft models

The bundled Spitfire, Striker and Insurgent hulls are by **Quaternius**, from the May 2021
[Ultimate Spaceships Pack](https://quaternius.com/packs/ultimatespaceships.html). The
[original release announcement](https://www.patreon.com/quaternius/posts/ultimate-pack-51541119)
and the included `src/features/spacecraft/assets/License-Quaternius.txt` identify this release as
**CC0 1.0 Universal**. These model derivatives retain CC0; project code remains MIT.

The creator's Google Drive download was quota-limited on 2026-11-01. Originals were obtained from
the [archived release mirror](https://github.com/yolanother/QuaterniusUltimateSpaceships/tree/c005a95cd2166989a3a8a115e2f401d69fab580e),
pinned to commit `c005a95cd2166989a3a8a115e2f401d69fab580e`, with its original CC0 license.
This attribution applies specifically to that archived release, not newer Quaternius assets.

| Hull      | Paint source                           | Triangles | In-game use             |
| --------- | -------------------------------------- | --------- | ----------------------- |
| Spitfire  | `Spitfire/Textures/Spitfire_Blue.png`  | 3,512     | Kestrel player exterior |
| Striker   | `Striker/Textures/Striker_Red.png`     | 4,530     | Enemy fighter           |
| Insurgent | `Insurgent/Textures/Insurgent_Red.png` | 8,292     | Alternate enemy hull    |

`scripts/build-spacecraft-assets.mjs` bakes the original glTF vertices/normals into the game's -Z
forward frame, centers each hull inside a 4.8m sphere and transforms measured exhaust mounts.
It packs the unchanged topology/UVs and selected paint into self-contained GLB files, using opaque
materials with modest metallic/roughness values and a restrained emissive texture lift for readability.
The three GLBs total about 1.6 MB. `assets/manifest.json` records source/output SHA-256 hashes,
triangle counts and transformed nozzle anchors. Original downloads are not bundled.

To reproduce, download each hull's `glTF/NAME.gltf` and paint PNG from the pinned mirror, plus
`License.txt`, into one source directory. Prepare `Spitfire.jpg`, `Striker.jpg` and `Insurgent.jpg`
as 1024px JPEGs at quality 85. The initial conversion used macOS `sips`, for example:

```sh
sips -Z 1024 -s format jpeg -s formatOptions 85 Spitfire_Blue.png --out Spitfire.jpg
node scripts/build-spacecraft-assets.mjs /path/to/spacecraft-sources
```

Repeat the image conversion with `Striker_Red.png` and `Insurgent_Red.png`. The packing script uses
only Node built-ins. The license, model buffers and textures ship locally; no runtime asset services
or external decoder downloads are needed.

## Spacecraft sound

The source clips for the Kestrel machinery, airflow and hyperdrive were generated
for Event Horizon with OpenAI AudioGen. The game uses edited PCM16 WAVs at 32 kHz.
The mastering recipe cuts the reels, shapes the spectrum, adds structural resonances and manages
levels, fades and loop seams. The adjacent `assets/manifest.json` files record reel and output
SHA-256 hashes, source offsets, durations and levels. The original source reels are kept outside the
repository. The game serves all mastered stems locally.

- Flight uses the approved twin-ion auditions for the idle, two turbine voices, boost pressure
  and jets. Short cuts of the boost audition cover engagement and release. The canopy airflow
  comes from its own source reel.
- Hyperdrive pairs a loaded rotary converter with a lower airframe vibration bed. A bright
  electrical flare marks entry, and a descending pressure wave marks exit braking.
- The gun, missile, railgun and flak recordings were generated for Event Horizon with OpenAI AudioGen
  and edited as 32 kHz PCM. The combat asset manifest records the approved audition hashes and
  stem cuts. The railgun audition is split at 0.8 seconds. The missile ignition is a short attack,
  followed by a mono loop from the motor scream with a 100 ms overlap for spatial playback.
- Combat impacts, nearby-engine fallback and fallback weapon attacks use deterministic procedural
  synthesis. The hyperdrive also has synthesized fallback beds and one-shots.

To remaster the stems, pass the directory containing the approved `idle-and-spool.wav`,
`boost-and-release.wav` and `braking-jets.wav` auditions, plus the `airflow.wav`, `hyperdrive.wav`,
`hyperdrive-entry.wav` and `hyperdrive-exit.wav` reels:

```sh
node scripts/build-flight-audio.mjs /path/to/source-reels
```

To render an offline audition of the normal-flight palette:

```sh
npm exec -- tsx scripts/preview-flight-soundscape.mjs /tmp/kestrel-soundscape.wav
```

The audition approximates the live gain envelopes and uses stereo panning and soft saturation.
Browser HRTF, cockpit filtering and the live compressor are audible in the game.

## Interface font

Share Tech Mono is bundled in `public/assets/fonts/`. Its SIL Open Font License is included there.


## Original Blender assets

The Milestone 8.9 reference collection, Milestone 9 fleet, aftermarket assemblies and baked
material maps are original to Event Horizon and use the repository's MIT license. Their recipes
and editable Blender scenes are in `assets-source/`.
