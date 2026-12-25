# Star Dogs character assets

The fifteen characters use stable lowercase IDs. [manifest.json](manifest.json) lists their
profiles in roster order. Each folder contains a JSON profile with the character's name, breed,
role, short bio, and a sample radio line. The accompanying `portrait.webp` comes from the
original roster artwork.

Every image and animation is a 256 × 256 WebP with an opaque dark backdrop. The dialogue library
uses the same five moods for every character.

| Mood       | Dialogue use                      |
| ---------- | --------------------------------- |
| `neutral`  | Routine radio traffic             |
| `serious`  | Briefings and urgent instructions |
| `happy`    | Greetings and successful outcomes |
| `angry`    | Frustration or confrontation      |
| `stressed` | Trouble, uncertainty, or surprise |

Each mood has a `still` and a looping `talk` clip. Profiles also name an `idle` blink loop and a
`laugh` loop, each with a still fallback. The talk clips use a generic dialogue cadence.
The reduced-motion display uses the still from the same mood or action.

## Loading

Vite serves the manifest at `assets/characters/manifest.json` relative to the app base URL.
Resolve each profile link against the manifest URL and each media path against its profile URL.
For example, the `voss` profile's `moods.serious.talk` resolves to
`assets/characters/voss/animations/talk-serious.webp`. An ordinary image element can display
both the stills and the loops. Load clips as needed when a conversation opens.

## Extending the roster

The expressions were drawn with the built-in image generator using the original portrait for
identity and style. The generation brief used a four-column, three-row atlas with square tiles,
a locked head-and-shoulders pose, fixed wardrobe and lighting, dark backgrounds, and magenta
grid guides. The mouth and eyes change while the body holds position.

| Row | Column 1       | Column 2        | Column 3      | Column 4       |
| --- | -------------- | --------------- | ------------- | -------------- |
| 1   | Neutral still  | Neutral speech  | Serious still | Serious speech |
| 2   | Happy still    | Happy speech    | Angry still   | Angry speech   |
| 3   | Stressed still | Stressed speech | Wide laugh    | Neutral blink  |

When adding a character, trim the guides before resizing the tiles. Sequence each still with its
speech drawing to make the talking clip. Use the happy and laugh drawings for the laugh, and the
neutral and blink drawings for idle. Keep a still available for each clip and register the
profile in the manifest.
