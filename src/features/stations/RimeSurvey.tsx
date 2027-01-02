import { useFrame } from '@react-three/fiber';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { type Group, Mesh, Vector3, Vector4 } from 'three';
import { rimeGateHeight, rimeLiftHeight, rimeStroke } from '@/engine/characters/rimeLift';
import { surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { snowDeposit } from '@/engine/planetary/snow';
import { focalPixels, projectedRadius } from '@/engine/rendering/renderLod';
import { rime } from '@/engine/stations/rime';
import { TerminalGates } from '@/features/characters/TerminalGates';
import type { FlightSession } from '@/features/flight/FlightSession';
import type { GridLighting } from '@/features/planets/rendering/CityLights';
import { doorPocket } from './elevatorDoor';
import { InspectionDetail } from './inspectionDetail';
import { RimeFloor } from './RimeFloor';
import { RimeGlacier } from './RimeGlacier';
import { RimeWeather } from './RimeWeather';
import { rimeApron } from './rimeApron';
import { RimeBuilder } from './rimeBuilder';
import { rimeExterior } from './rimeExterior';
import { rimeHall } from './rimeHall';
import { rimeRelay } from './rimeRelay';
import { rimeRooms } from './rimeRooms';
import { rimeCar, rimeGate, rimeVertical } from './rimeVertical';

interface Props {
  session: FlightSession;
  grid: GridLighting;
}
type Model = (b: RimeBuilder) => void;
function ModelGroup({
  model,
  indoor = false,
  far = false,
  pocket,
  grid,
  day,
}: {
  model: Model;
  indoor?: boolean;
  far?: boolean;
  pocket?: Vector4;
  grid: GridLighting;
  day: { value: number };
}) {
  const built = useMemo(() => {
    const builder = new RimeBuilder(far);
    model(builder);
    const result = builder.build(indoor, grid.supply, day, undefined, grid.incident);
    if (pocket)
      result.group.traverse((node) => {
        if (node instanceof Mesh) node.material.onBeforeCompile = doorPocket(pocket);
      });
    return result;
  }, [model, indoor, far, grid, day, pocket]);
  useEffect(() => () => built.dispose(), [built]);
  return <primitive object={built.group} dispose={null} />;
}
function closedGate(b: RimeBuilder) {
  b.box('petrol', 0, 1.8, 0, 3.04, 3.6, 0.24);
  for (const x of [-0.72, 0.72]) {
    b.box('orange', x, 1.63, 0, 1.39, 3.21, 0.27, 0.09);
    b.box('red', x, 2.4, 0, 0.92, 0.065, 0.31);
  }
  b.text('BERTH LOCKED', 0, 1.67, -0.145, 2.38, 0.29, Math.PI, '#ffecbe', '#322122');
}
function Doors({ session, grid, day }: Props & { day: { value: number } }) {
  const pockets = useMemo(
    () => ({
      lower: new Vector4(0, 1, 0, rimeStroke),
      upper: new Vector4(0, 1, 0, rimeStroke),
    }),
    [],
  );
  const locks = useRef<(Group | null)[]>([]);
  const car = useRef<Group>(null),
    lower = useRef<Group>(null),
    upper = useRef<Group>(null);
  useFrame(() => {
    const t = session.renderWorld.time;
    const station = session.visit?.station;
    for (const [i, g] of locks.current.entries())
      if (g) g.visible = station?.site === 'rime' && station.pad !== `pad-${i + 1}`;
    if (car.current) car.current.position.y = rimeLiftHeight(t);
    const a = rimeGateHeight(t, false),
      b = rimeGateHeight(t, true);
    pockets.lower.w = rimeStroke - a;
    pockets.upper.w = rimeStroke - b;
    if (lower.current) lower.current.position.y = a;
    if (upper.current) upper.current.position.y = 12 + b;
  });
  return (
    <>
      {rime.padX.map((x, i) => (
        <group
          key={x}
          ref={(g) => {
            locks.current[i] = g;
          }}
          position={[x + rime.gate, 0, rime.mouth]}
        >
          <ModelGroup model={closedGate} grid={grid} day={day} indoor />
        </group>
      ))}
      <group ref={car}>
        <ModelGroup model={rimeCar} grid={grid} day={day} indoor />
      </group>
      <group ref={lower} position={[-74, 0, -85.5]}>
        <ModelGroup model={rimeGate} pocket={pockets.lower} grid={grid} day={day} indoor />
      </group>
      <group ref={upper} position={[-78, 12, -85.5]}>
        <ModelGroup model={rimeGate} pocket={pockets.upper} grid={grid} day={day} indoor />
      </group>
    </>
  );
}
export function RimeSurvey({ session, grid, z }: Props & { z: number }) {
  const day = useMemo(() => ({ value: 0 }), []),
    root = useRef<Group>(null);
  const [detail, setDetail] = useState(0),
    queue = useRef(0);
  const feed = useMemo(() => ({ ...grid, supply: { value: grid.supply.value } }), [grid]);
  const point = useMemo(() => new Vector3(), []);
  const world = session.renderWorld;
  const powder = useMemo(() => {
    const body = world.definition.bodies.find((b) => b.id === 'rime');
    const site = world.definition.stations?.find((s) => s.id === rime.id)?.surfaceAnchor;
    const value = new Vector3();
    const up = site && surfaceDirection(site.latitude, site.longitude);
    const inverse = up && tangentFrame(up).invert();
    let last = -Infinity;
    return {
      value,
      update() {
        const time = Math.floor(world.time * 2) * 0.5;
        if (!body || !up || !inverse || time === last) return;
        last = time;
        const { cm, wind } = snowDeposit(body, time, up);
        wind.applyQuaternion(inverse);
        value.set(wind.x, wind.z, cm);
      },
    };
  }, [world]);
  useFrame(({ camera, size }) => {
    if (!root.current) return;
    powder.update();
    day.value = 1 - grid.night.value;
    feed.supply.value = session.visit?.station?.wing?.emergency() ? 0 : grid.supply.value;
    const local = root.current.worldToLocal(point.copy(camera.position));
    const d = local.length();
    const px = projectedRadius(
      20,
      d,
      focalPixels(size.height, camera.projectionMatrix.elements[5]),
    );
    const tier =
      px > (detail > 0 ? 32 : 40)
        ? Math.hypot(local.x - rime.towerX, local.y - 12, local.z - rime.towerZ) <
          (detail === 3 ? 32 : 25)
          ? 3
          : Math.hypot(Math.max(0, Math.abs(local.x) - 90), local.z + 75, local.y) <
              (detail >= 2 ? 51 : 42)
            ? 2
            : 1
        : 0;
    if (queue.current !== tier) {
      queue.current = tier;
      setDetail(tier);
    }
  });

  const inspect = useContext(InspectionDetail);
  const interior = detail === 2 || inspect === 'interior';
  const near = detail > 0 || inspect !== null;
  const props = { grid: feed, day };
  return (
    <group ref={root} name="lab:port" position={[0, rime.deck, z]}>
      <ModelGroup model={rimeExterior} far={!near} {...props} />
      <ModelGroup model={rimeApron} far={!near} {...props} />
      <ModelGroup model={rimeVertical} far={detail < 2 && !interior} indoor {...props} />
      <RimeFloor powder={powder} daylight={day} power={props.grid.supply} />
      <group position={[rime.towerX, rime.upper, rime.towerZ]} rotation-y={rime.turn}>
        <ModelGroup model={rimeRelay} far={detail !== 3 && inspect !== 'relay'} indoor {...props} />
      </group>
      <group name="lab:environment">
        <RimeGlacier session={session} />
      </group>
      {near && (
        <group position-y={-rime.deck}>
          <TerminalGates
            inspect={import.meta.env.DEV && session.realm.metadata.id === 'structure-lab'}
            port={rime}
          />
        </group>
      )}
      {near && <ModelGroup model={rimeHall} far={!interior} indoor {...props} />}
      {interior && (
        <>
          <ModelGroup model={rimeRooms} indoor {...props} />
          {detail === 2 && <RimeWeather session={session} />}
        </>
      )}
      {detail >= 1 && <Doors session={session} {...props} />}
    </group>
  );
}
