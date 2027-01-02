import { useFrame } from '@react-three/fiber';
import { memo, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { type Group, Vector3 } from 'three';
import { SceneErrorBoundary } from '@/app/SceneErrorBoundary';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { cabinPressure, vacuumPressure } from '@/engine/characters/ChamberAirlock';
import { CharacterController, dogs, WalkingPose } from '@/engine/characters/CharacterController';
import { type Deck, DeckFrame } from '@/engine/characters/deck';
import { GravityChamber, practiceMark } from '@/engine/characters/GravityChamber';
import { WalkingKeyboard } from '@/engine/input/WalkingKeyboard';
import { Vector3 as Logical, Quaternion } from '@/engine/math/linear';
import { CHARACTER_LAB_ID } from '@/engine/realms/realmDirectory';
import { movingCourse, sampleCourseFrame, sealedChamber } from '@/engine/realms/walkingCourse';
import { SceneCanvas } from '@/engine/rendering/SceneCanvas';
import { FLIGHT_STEP_CONFIG } from '@/engine/simulation/config';
import { FixedStepLoop } from '@/engine/simulation/FixedStepLoop';
import { RenderOrigin } from '@/engine/world/RenderOrigin';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { useProductionAsset } from '@/features/assets/useProductionAsset';
import { LabSelector, TestRealmPanel } from '@/features/realms/TestRealmPanel';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { ActorName } from './ActorName';
import { ChamberEquipment } from './ChamberEquipment';
import { CourseDeck, CourseSky } from './CourseDeck';
import { WalkingCamera } from './walkingCamera';
import { walkingRig } from './walkingRig';

type Dog = keyof typeof dogs;
interface CourseOptions {
  deck: Deck;
  dog: Dog;
}
function session({ deck, dog }: CourseOptions) {
  const { fixedStep, maxFrameTime, maxSteps } = FLIGHT_STEP_CONFIG;
  const controller = new CharacterController(
    deck,
    dogs[dog],
    0,
    deck === sealedChamber ? 1.52 : 4.7,
  );
  const keys = new WalkingKeyboard(deck === sealedChamber);
  const chamber = deck === sealedChamber ? new GravityChamber(controller) : null;
  const fixed = new DeckFrame();
  return {
    keys,
    controller,
    chamber,
    fixed,
    attitude: new Quaternion(),
    tick(dt: number) {
      if (!chamber) return controller.step(keys.sample(), dt);
      sampleCourseFrame(deck, controller.pose.time + dt, fixed);
      const detached = chamber.phase !== 'Supported';
      chamber.step(keys.sample(), dt, fixed);
      if (detached && chamber.phase === 'Supported') keys.clear();
    },
    loop: new FixedStepLoop(fixedStep, maxFrameTime, maxSteps),
    pose: new WalkingPose(),
    frame: new DeckFrame(),
    world: new Logical(),
    velocity: new Logical(),
    origin: new RenderOrigin(),
    walkingCamera: new WalkingCamera(deck),
    aim: new Vector3(),
    nextReport: 0,
  };
}

function readout(run: ReturnType<typeof session>) {
  const { controller: c, frame, velocity, world } = run;
  const p = c.pose;
  sampleCourseFrame(c.deck, p.time, frame);
  frame.resolve(p.position, c.velocity, world, velocity);
  const v = p.speed / c.body.scale;
  const detached = run.chamber && run.chamber.phase !== 'Supported';
  return {
    chamber: run.chamber && {
      phase: run.chamber.phase,
      message: run.chamber.message,
      exercise: run.chamber.exercise,
      hold: run.chamber.hold,
      range: run.chamber.targetDistance,
      rise: practiceMark.center.y - (p.position.y + c.body.height / 2),
      roll: run.chamber.roll,
      relative: c.velocity.toArray(),
      assist: run.chamber.assist.length(),
      tether: {
        distance: run.chamber.tether.distance(c),
        attached: run.chamber.tether.attached,
        length: run.chamber.tether.length,
        taut: run.chamber.tether.taut,
      },
      lock: {
        pressure: run.chamber.airlock.pressure,
        pump: run.chamber.airlock.pump,
        inner: run.chamber.airlock.inner,
        outerOpen: run.chamber.airlock.outerOpen,
        notice: run.chamber.airlock.notice,
      },
      gravity: run.chamber.artificialGravity.y,
    },
    gait: detached
      ? 'Deck relative'
      : p.airborneHeight > 0
        ? 'Jump'
        : v > 2.2
          ? 'Run'
          : v > 0.04
            ? 'Walk'
            : Math.abs(p.turn) > 0.1
              ? 'Turn'
              : 'Idle',
    speed: detached ? c.velocity.length() : p.speed,
    x: p.position.x,
    y: p.position.y,
    z: p.position.z,
    grounded: c.grounded,
    contacts: c.contacts,
    blocked: c.blocked,
    normal: c.normal
      .toArray()
      .map((n) => n.toFixed(2))
      .join(' '),
    velocity: velocity
      .toArray()
      .map((n) => n.toFixed(2))
      .join(' '),
    origin: run.origin.position.x,
    time: p.time,
    orbit: Math.atan2(Math.sin(p.orbit), Math.cos(p.orbit)),
    pitch: p.pitch,
    distance: run.walkingCamera.eye.distanceTo(run.walkingCamera.target),
  };
}
type Report = ReturnType<typeof readout>;

function PracticeHint({ chamber }: { chamber: NonNullable<Report['chamber']> }) {
  const { exercise, phase, range, rise, hold } = chamber;
  if (exercise !== 'practice' || (phase !== 'Drift' && phase !== 'Lift')) return null;
  if (hold === practiceMark.seconds) {
    return (
      <>
        <br />
        <span className="text-traffic">Station keeping complete</span>
      </>
    );
  }
  const height =
    Math.abs(rise) < 0.25 ? 'Level' : `${rise > 0 ? '↑' : '↓'} ${Math.abs(rise).toFixed(1)} m`;
  return (
    <>
      <br />
      <span className="text-traffic">
        Cyan hoop · {range.toFixed(1)} m · {height}
      </span>
      <br />
      {hold > 0
        ? `Hold steady · ${Math.floor((100 * hold) / practiceMark.seconds)}%`
        : 'Brake inside the hoop for one second'}
    </>
  );
}

const WalkingScene = memo(function WalkingScene({
  deck,
  dog,
  paused,
  onReport,
  onError,
}: CourseOptions & {
  paused: boolean;
  onReport: (value: Report) => void;
  onError: (reason: string) => void;
}) {
  const run = useMemo(() => session({ deck, dog }), [deck, dog]);
  const lease = useProductionAsset(productionAsset(dog));
  const rig = useMemo(
    () => (lease.status === 'ready' ? walkingRig(lease.asset, deck, dogs[dog].scale) : null),
    [lease, deck, dog],
  );
  const root = useRef<Group>(null);
  const actor = useRef<Group>(null);
  const sky = useRef<Group>(null);
  const shadow = useRef<Group>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (lease.status === 'error') onError(lease.error);
  }, [lease, onError]);
  useEffect(() => {
    if (!rig || paused) return;
    const stop = run.keys.listen();
    function command(event: KeyboardEvent) {
      if (event.target instanceof HTMLSelectElement) return;
      if (!run.chamber || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
      if (
        event.code === 'KeyG' ||
        event.code === 'KeyE' ||
        (event.code === 'KeyT' && run.chamber.phase === 'Supported')
      ) {
        sampleCourseFrame(deck, run.controller.pose.time, run.fixed);
        if (event.code === 'KeyG') run.chamber.toggleGravity(run.fixed);
        else run.chamber.toggle(run.fixed, event.code === 'KeyT' ? 'pulse' : 'practice');
        if (run.chamber.phase !== 'Supported') {
          run.keys.clear();
          // Return Space to the brake after a keyboard or mouse reset.
          if (event.target instanceof HTMLButtonElement) event.target.blur();
        }
      }
      if (event.code === 'KeyB') run.chamber.toggleTether();
      if (event.code === 'KeyP') run.chamber.airlock.cycle();
      if (event.code === 'KeyI') run.chamber.toggleInner();
      if (event.code === 'KeyH') run.chamber.checkHatch();
    }
    if (run.chamber) window.addEventListener('keydown', command);
    return () => {
      stop();
      window.removeEventListener('keydown', command);
    };
  }, [run, rig, paused, deck]);
  useEffect(() => () => rig?.dispose(), [rig]);
  useFrame(({ camera }, elapsed) => {
    if (!actor.current || !root.current || !sky.current || !shadow.current || !rig) return;
    const { controller, loop, tick, pose, origin, frame, world, velocity, aim, walkingCamera } =
      run;
    const dt = paused ? 0 : Math.min(elapsed, 0.1);
    const alpha = loop.advance(dt, tick);
    pose.interpolate(controller.previous, controller.pose, alpha);
    sampleCourseFrame(deck, pose.time, frame);
    frame.resolve(pose.position, controller.velocity, world, velocity);
    origin.update(world);
    const q = frame.orientation;
    const group = root.current;
    origin.toRender(frame.position, group.position);
    group.quaternion.set(q.x, q.y, q.z, q.w);
    sky.current.position.copy(group.position);
    const dogGroup = actor.current;
    const smooth = 1 - Math.exp(-19 * dt);
    dogGroup.position.x = pose.position.x;
    dogGroup.position.z = pose.position.z;
    dogGroup.position.y += (pose.position.y - dogGroup.position.y) * smooth;
    dogGroup.rotation.set(
      dogGroup.rotation.x + (pose.incline - dogGroup.rotation.x) * smooth,
      pose.yaw,
      dogGroup.rotation.z + (pose.bank - dogGroup.rotation.z) * smooth,
      'YXZ',
    );
    if (run.chamber || pose.airborneHeight > 0 || pose.landing > 0)
      dogGroup.position.y = pose.position.y;
    if (run.chamber && run.chamber.phase !== 'Supported') {
      const rotation = run.attitude.slerpQuaternions(
        run.chamber.previous,
        run.chamber.local,
        alpha,
      );
      dogGroup.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
      // The walking rig is rooted at the paws. Rotate around the body centre
      // while keeping the collision envelope and camera in chamber coordinates.
      const half = controller.body.height / 2;
      aim.set(0, -half, 0).applyQuaternion(dogGroup.quaternion);
      dogGroup.position.add(aim);
      dogGroup.position.y += half;
    }
    shadow.current.position.copy(pose.position);
    shadow.current.position.y = run.chamber ? 0 : pose.position.y - pose.airborneHeight;
    shadow.current.position.y += 0.009;
    if (run.chamber) shadow.current.rotation.set(0, pose.yaw, 0);
    else shadow.current.rotation.copy(dogGroup.rotation);
    rig.update(
      pose,
      dogGroup.quaternion,
      reduced,
      dogGroup.position.y,
      !controller.grounded,
      !!run.chamber && run.chamber.phase !== 'Supported',
    );
    const bodyY = run.chamber ? pose.position.y : dogGroup.position.y;
    walkingCamera.track(pose, reduced, dt, bodyY, controller.body.scale);
    const { eye, target } = walkingCamera;
    // Rebase the whole deck together. All damping is in the support frame.
    camera.position.copy(eye).applyQuaternion(group.quaternion).add(group.position);
    camera.up.set(0, 1, 0).applyQuaternion(group.quaternion);
    camera.lookAt(aim.copy(target).applyQuaternion(group.quaternion).add(group.position));
    if (pose.time >= run.nextReport) {
      run.nextReport = pose.time + 0.1;
      onReport(readout(run));
    }
  });
  return (
    <>
      <color attach="background" args={['#071225']} />
      <group ref={sky}>
        <CourseSky />
      </group>
      <group ref={root}>
        <CourseDeck deck={deck} />
        {run.chamber && <ChamberEquipment chamber={run.chamber} />}
        <group ref={actor} dispose={null}>
          {rig && <primitive object={rig.scene} />}
        </group>
        <group ref={shadow} scale={dogs[dog].scale}>
          <mesh rotation-x={-Math.PI / 2} scale={[0.185, 0.39, 1]}>
            <circleGeometry args={[1, 32]} />
            <meshBasicMaterial transparent opacity={0.46} depthWrite={false} color="#031117" />
          </mesh>
        </group>
      </group>
    </>
  );
});

export function WalkingLaboratory({
  deck,
  dog,
  onReturn,
  onLibrary,
  onScenario,
  scenarios,
}: CourseOptions & {
  onReturn: () => void;
  onLibrary: (() => void) | undefined;
  onScenario: (id: string) => void;
  scenarios: ReactNode;
}) {
  const [paused, setPaused] = useState(false);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [report, setReport] = useState<Report>();
  const moving = deck === movingCourse;
  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (
        event.code !== 'Escape' ||
        event.repeat ||
        event.defaultPrevented ||
        document.querySelector('dialog[open]')
      )
        return;
      event.preventDefault();
      setPaused((v) => !v);
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, []);
  const failed = () => setError('Renderer unavailable');
  const resetCourse = () => {
    setPaused(false);
    setError('');
    setReport(undefined);
    setRevision((r) => r + 1);
  };
  const controls = (
    <>
      <p className="text-instrument">
        Solo · Disposable · Ship starts use the flight pilot and fixed P-8.
      </p>
      <LabSelector value={deck.id} onChange={onScenario} onReset={resetCourse}>
        {scenarios}
      </LabSelector>
      <InstrumentButton onClick={() => setPaused((v) => !v)} disabled={!!error}>
        {paused ? 'Resume course' : 'Pause course'}
      </InstrumentButton>
    </>
  );
  return (
    <main
      data-active-realm={CHARACTER_LAB_ID}
      className="grid h-svh grid-rows-[auto_minmax(0,1fr)_auto] bg-space font-mono text-phosphor"
    >
      {deck === sealedChamber ? (
        <TestRealmPanel
          title="Sealed chamber"
          info="Start inside the blue ring. The outer hatch stays locked throughout the drill."
          bindings={[
            ['E', 'Launch or toggle recovery'],
            ['T', 'Start a timed drift'],
            ['G', 'Cut or restore gravity'],
            ['WASD', 'Push in the camera direction'],
            ['R / V', 'Rise or descend'],
            ['Q / Shift+Q', 'Roll left or right'],
            ['Space', 'Brake and level out'],
            ['B', 'Clip or release the tether'],
            ['Z / X', 'Reel in or pay out'],
            ['P', 'Fill or vent the test cell'],
            ['I', 'Open or close the inner door'],
            ['H', 'Test the outer hatch interlock'],
            ['Esc', 'Pause or resume the course'],
          ]}
        >
          {controls}
        </TestRealmPanel>
      ) : (
        <TestRealmPanel
          title={moving ? 'Moving station' : 'Collision course'}
          info={
            moving
              ? 'Watch the grid change while standing still on the moving deck.'
              : 'Test paw contact, ramps and clearance around obstacles.'
          }
          bindings={[
            ['WASD / Shift', 'Walk or run'],
            ['Space', 'Jump'],
            ['Arrows / C', 'Look around or recenter the camera'],
            ['Esc', 'Pause or resume the course'],
          ]}
        >
          {controls}
        </TestRealmPanel>
      )}
      <header className="flex items-center justify-between gap-3 border-b border-line px-5 pt-5 pb-2">
        <div>
          <p className="text-[11px] uppercase tracking-[.19em] text-phosphor-dim">
            Manta Pad 01 / <ActorName actor={productionAsset(dog)} />
          </p>
          <h1 className="text-xl">
            {deck === sealedChamber
              ? 'Sealed chamber'
              : moving
                ? 'Moving station'
                : 'Collision course'}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <InstrumentButton onClick={() => setPaused((v) => !v)} disabled={!!error}>
            {paused ? 'Resume' : 'Pause'}
          </InstrumentButton>
          <InstrumentButton onClick={resetCourse}>Reset course</InstrumentButton>
          {onLibrary ? (
            <InstrumentButton onClick={onLibrary}>Back to library</InstrumentButton>
          ) : (
            <InstrumentButton onClick={onReturn}>Back to stage</InstrumentButton>
          )}
        </div>
      </header>
      <section className="relative min-h-0" aria-label="Walking deck">
        <SceneErrorBoundary key={revision} onError={failed}>
          <SceneCanvas
            showFps
            label="Third-person course"
            cameraSettings={{ fov: 51, near: 0.018, far: 90 }}
            onContextLost={failed}
          >
            <WalkingScene
              deck={deck}
              dog={dog}
              paused={paused || !!error}
              onError={setError}
              onReport={setReport}
            />
          </SceneCanvas>
        </SceneErrorBoundary>
        <div className="pointer-events-none absolute inset-x-4 top-4 flex justify-between gap-3 text-xs">
          <p className="self-start border-l-2 border-phosphor bg-space/85 px-3 py-2 leading-5">
            {deck === sealedChamber ? (
              <>
                <span className="text-instrument">
                  {report?.chamber?.phase === 'Supported'
                    ? 'DECK GRAVITY'
                    : report?.chamber?.phase === 'Drift'
                      ? 'ZERO GRAVITY'
                      : 'FIELD TRANSITION'}{' '}
                  · {report?.chamber?.phase}
                </span>
                <br />
                {report?.chamber?.message}
                {report?.chamber && <PracticeHint chamber={report.chamber} />}
              </>
            ) : (
              <>
                <span className="text-instrument">← Steep ramp</span> · Stairs ↑ · Gentle ramp →
                <br />
                Low hatch for Pip · Jump lane far right
              </>
            )}
          </p>
          {report && (
            <div
              data-walk={JSON.stringify(report)}
              className="bg-space/85 px-3 py-2 text-right leading-5 tabular-nums"
            >
              <p className="uppercase tracking-wider">
                {paused ? 'Paused' : report.gait} · {report.speed.toFixed(2)} m/s
              </p>
              <p className="text-instrument">
                {deck.id} /{' '}
                {report.gait === 'Jump'
                  ? 'Airborne'
                  : (report.chamber?.phase ?? (report.grounded ? 'Supported' : 'Blocked'))}
              </p>
              <p>
                XYZ {report.x.toFixed(2)} {report.y.toFixed(2)} {report.z.toFixed(2)}
              </p>
              {report.chamber && (
                <>
                  <p>
                    Field {report.chamber.gravity.toFixed(2)} m/s² · Assist{' '}
                    {report.chamber.assist.toFixed(1)} m/s²
                  </p>
                  <p>
                    Roll {Math.round((report.chamber.roll * 180) / Math.PI)}° · Anchor{' '}
                    {report.chamber.tether.distance.toFixed(1)} m
                  </p>
                </>
              )}
              <p>World m/s {report.velocity}</p>
              <p>
                Contacts {report.contacts} · {report.blocked}
              </p>
              {report.blocked !== 'clear' && <p>Normal {report.normal}</p>}
              <p>
                Camera {report.distance.toFixed(2)} m · Grid {report.origin}
              </p>
            </div>
          )}
        </div>
        {report?.chamber && (
          <div className="pointer-events-none absolute inset-x-4 bottom-4 flex items-end justify-between gap-3 text-xs leading-5 tabular-nums">
            <div className="border-l-2 border-instrument bg-space/90 px-3 py-2">
              <p className="text-instrument">
                AIRLOCK · Inner {report.chamber.lock.inner} / Outer locked
              </p>
              <p>
                Cabin {cabinPressure} · Cell {Math.round(report.chamber.lock.pressure)} · Outside{' '}
                {vacuumPressure} kPa
              </p>
              <p className="text-traffic">
                {report.chamber.lock.pump} · {report.chamber.lock.notice}
              </p>
            </div>
            <div className="border-r-2 border-traffic bg-space/90 px-3 py-2 text-right">
              <p className={report.chamber.tether.taut ? 'text-instrument' : 'text-traffic'}>
                TETHER ·{' '}
                {report.chamber.tether.attached
                  ? `${report.chamber.tether.taut ? 'Taut' : 'Slack'} · ${report.chamber.tether.distance.toFixed(2)} / ${report.chamber.tether.length.toFixed(2)} m`
                  : 'Stowed'}
              </p>
            </div>
          </div>
        )}
        {(error || paused || !report) && (
          <div className="absolute inset-0 grid place-items-center bg-space/45">
            <p role="status" className="border border-line bg-console px-5 py-3 text-sm">
              {error || (paused ? 'Paused · Esc to resume' : 'Loading course…')}
            </p>
          </div>
        )}
      </section>
      <p
        id="scene-instructions"
        className="border-t border-line px-4 py-3 text-center text-xs tracking-wide"
      >
        {deck === sealedChamber && report?.chamber && report.chamber.phase !== 'Supported'
          ? report.chamber.exercise === 'pulse'
            ? 'Timed drift'
            : 'Free drift'
          : 'WASD Move · Shift Run · Space Jump'}
        {' · '}Arrows Look · C Recenter · Esc Pause
      </p>
    </main>
  );
}
