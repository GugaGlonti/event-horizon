# Mission production

[Story & Missions](README.md#story-and-missions-laboratory) · [14.5](../milestones/milestone-14.md#145--mission-production)

## Production checklist

Use one copy per mission. Record the scene revision, catalogue, hulls, viewport and
whether a run used a fixture. Keep plot drafts and reference boards outside runtime data.

- [ ] Register the schedule, mission, beat, site, contact and separate scene revision.
  Rehearse on an isolated fleet. Check prerequisite facts and all reachable outcomes.
- [ ] Run `npm run story:report`. Check the generated shot list, dialogue, subtitle
  ranges, audio, recovery site, objective order, payload and payments against the draft.
  Run `npm run dialogue:check` and review any unrecorded lines in caption-only playback.
- [ ] Validate the live berth, actor marks, walking route, attachment bones, release
  clearance and seat on both a starter and a slower cargo hull. Count every ship
  against the 42-ship limit. Check that temporary props and effects leave with the scene.
- [ ] Reopen the exported JSON and compare cameras, cast and simulated props at the
  same ticks. Check the transition to walking. Compare still framing and lower
  resolution. Review shot reports for long frames and audio delays.
- [ ] Write the recovery table. Exercise early input, missed input, skip, abandoned
  jobs, failed load, stale choice, wrong actor or location and duplicate settlement.
  Keep payment conditional on simulation evidence and confirmed decisions.
- [ ] Run a continuous keyboard and UI replay for each ending. Include mute, skip and
  retry. Compare same-decision receipts. Verify free control after settlement.
  Log scene, conversation, travel, flight objective and retry seconds separately.
  Remove redundant journeys before introducing deadlines.
- [ ] Save the source data, traces, representative stills and limits. Run the tests,
  type check, build, character and asset checks. Keep release to Main separate.

## Cinematic Laboratory

Open [Cinematic Laboratory](http://127.0.0.1:5173/?realm=story-lab&scenario=studio)
on the development server. Choose **Dead Air** or **Last Contact**. The lab works on
an in-memory copy. Export before switching productions, reloading or leaving.

![Last Contact in the editor](../verification/milestone-14/editor.png)

- Pick a shot or cue in the timeline or **Inspect clip**. A tick is 1/120 s. The white
  line follows the playhead. The dashed amber line marks the required player action.
  Preview passes the marker without answering the prompt or completing the mission.
- Drag the time slider, step one tick, play, or loop the current shot. **Still** uses
  static framing and suppresses shake. **Half res** halves both lens target dimensions.
  **Handoff** shows the ordinary walking camera with movement held. **Back to edit**
  restores the same tick. Esc opens the normal menu.
- Enter a value and press Enter or leave the field. Move a clip by start tick.
  Length trims a subtitle or title. End tick moves the next cut or cue on the track.
  Camera positions use metres from the floor mark or selected joint. Set both lens
  endpoints, the target, blend and shake. **Capture current view as static** bakes
  the current camera and lens relative to the deck. Undo retains up to 20 edits.
- Set the cast's lateral marks within 24 cm of their rehearsal positions. Edit Socket's
  face, gaze and head pitch over the existing body animation. Adjust grip offsets,
  release velocity and damage on the cell track. The cast and room remain live.
- **Board +** opens a local reference image. **Compare** toggles the inset.
  [Compact window example](../verification/milestone-14/compare.png).
  Play or audition to unlock audio. The green waveform uses decoded audio samples.
  Missing takes stay captioned. Seek never fires a one-shot or writes to the fleet.
- **Shot report** downloads timing and resource counters for the current edit, split by
  shot, resolution and motion setting. Times are frame intervals in seconds in aggregate
  and milliseconds for the worst frame. Long frames exceed 50 ms. Voice wait counts
  observed time waiting for a take. Draw calls and triangles are world pass peaks.
  Geometry and texture counts include shared renderer resources. These observations
  do not measure GPU time or attribute a long frame to a particular asset.
- **Export JSON** validates the revision, schedule, clip ownership, rig bindings, grip
  and ejection path. **Open JSON** accepts files up to 256 KiB for registered scenes.
  A rejected edit leaves the previous scene intact. A developer can review the exported
  file and replace [last-contact.json](../../src/engine/fleet/story/last-contact.json)
  to publish it to the rehearsal. The editor cannot write repository files or publish
  a campaign. New performers, locations and mission rules still require code or data
  outside this two-actor editor.

## Last Contact

The [alternate schedule](../../src/engine/fleet/story/productions.ts) gives Socket a
different assignment at Port Helios pad 2. Juniper's recorded transmission has been
repeating for six hours. Eject the recorder, speak to Socket and take the drive up.
Choose whether to send the last known position to every ship or only to rescue.

[Play in the P-8 Peregrine](http://127.0.0.1:5173/?realm=story-lab&scenario=last-contact)
or [play in the M-42 Mule](http://127.0.0.1:5173/?realm=story-lab&scenario=last-contact-mule).
Both links start a **fresh disposable lab fleet**, replacing the previous trial.
The launcher rewrites the link to resume after launch.

| Shot    | Scene seconds | Action and sound                                               |
| ------- | ------------- | -------------------------------------------------------------- |
| tape    | 0–4.083       | Two-shot. A pulse precedes the archived call at 0.30.          |
| keeper  | 4.083–8.583   | Socket listens, then warns the pilot. The PA cuts out at 5.20. |
| isolate | 8.583–10.258  | Close in on the recorder. Alarm at 8.85. Pause at 10.25 for E. |
| capsule | 10.258–11.583 | The drive ejects and bounces. Mechanical report at 10.333.     |
| custody | 11.583–13.667 | Display the time of the last fix. Cut to walking.              |

The [dialogue sheet](../../src/engine/characters/dialogue/missions.json) contains
`socket.loop`, `socket.carry`, `socket.fix-ready` and `socket.fix`. The intercom reuses
`juniper.radio`. Run `npm run story:report` for current text and subtitle times for both
productions. Only the archived call has a recorded take in this scene.

| Interruption                    | Recovery                                                                                                          |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Missing rig or invalid staging  | Hold the berth. R retries preparation. Repair invalid source data before retrying.                                |
| No E within four active seconds | R re-arms the prompt. Skipping and early input cannot succeed.                                                    |
| Reload before handoff           | Resume at the scene opening with the same lab cast and hull.                                                      |
| Reload after handoff            | Speak to Socket again. The pending offer survives.                                                                |
| Accept then leave the berth     | Follow the ship guide. Tab launches. W must reach both 15% throttle and 30 m/s in Solara with the berth released. |
| Abandon before settlement       | The job releases its tonne of cargo without a payment. Start a fresh rehearsal to repeat the scene.               |
| Close transmitter               | Reopen and confirm either **All ships** or **Rescue only**. Both pay 420 CR once and record different facts.      |
| Reload after payment            | Keep the receipt and free flight. The scene and its reward do not repeat.                                         |

The walk uses one existing gallery between the terminal and ship. There is no return
trip after transmission, fixed flight lane, countdown on travel, spawned escort or
permanent prop. The two outcomes reuse the existing drive and choice interpreter.

## Replays

After [Playwright setup](README.md#run-browser-playtests), run against a dev server.

```sh
npm run verify:studio -- http://127.0.0.1:5173 test-results/studio
npm run verify:production -- http://127.0.0.1:5173 test-results/production
```

The studio test edits, auditions, exports, reads back and rejects invalid data while
preserving a previous lab record. The production replay uses fresh desktop contexts,
real keys and UI, writes screenshots and `runs.json`, and compares the two public
receipts. See the [acceptance record](../milestones/milestone-14.md#last-contact--2026-12-28).
