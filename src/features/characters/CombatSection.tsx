import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimationMixer,
  type CircleGeometry,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
  MeshStandardMaterial,
  SkinnedMesh,
  type Sprite,
} from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { GroundEncounter, SectionBoard } from '@/engine/characters/groundEncounter';
import type { GroundEnemy } from '@/engine/characters/groundEnemy';
import { switchPoint } from '@/engine/stations/combatSections';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { useProductionAsset } from '@/features/assets/useProductionAsset';
import type { FlightSession } from '@/features/flight/FlightSession';
import { tree } from '@/features/stations/havenGarden';
import { PortBatch } from '@/features/stations/terminalGeometry';
import { animalFooting } from './animalFooting';
import { combatMotion } from './combatMotion';
import { boardTexture } from './RangeTargets';
import { Sidearm } from './Sidearm';

const colors = {
  Resupply: '#ffbf52',
  Ready: '#61ffb4',
  Countdown: '#ffbf52',
  Active: '#ff6556',
  Complete: '#70c8ff',
};
function Panel({
  board,
  kind,
}: {
  board: SectionBoard;
  kind: 'start' | 'abort' | 'score' | 'sign';
}) {
  const s = board.section,
    score = kind === 'score',
    sign = kind === 'sign',
    abort = kind === 'abort';
  const { texture, ctx } = useMemo(
    () => boardTexture(score ? 900 : sign ? 1100 : 360, sign ? 216 : score ? 480 : 340),
    [sign, score],
  );
  useEffect(() => () => texture.dispose(), [texture]);
  const prior = useRef('');
  useFrame(() => {
    if (!ctx) return;
    const t = board.stats;
    const key =
      sign || abort
        ? kind
        : board.phase + Math.ceil(board.countdown) + (score ? Math.floor(t.time * 5) : 0);
    if (key === prior.current) return;
    prior.current = key;
    const c = abort ? '#ff785f' : colors[board.phase];
    const { width: w, height: h } = ctx.canvas;
    ctx.fillStyle = '#061521';
    ctx.fillRect(0, 0, w, h);
    ctx.lineWidth = 6;
    ctx.strokeStyle = c;
    ctx.strokeRect(9, 9, w - 18, h - 18);
    function text(value: string, x: number, y: number, size: number, color = '#effbf4') {
      if (!ctx) return;
      ctx.fillStyle = color;
      ctx.font = `bold ${size}px monospace`;
      ctx.fillText(value.toUpperCase(), x, y, w - 64);
    }
    if (score) {
      text(`${s.letter}  /  ${s.name}`, 39, 73, 53, c);
      text(s.objective, 40, 130, 35);
      text(
        `${board.outcome || board.phase}   ${t.time.toFixed(1)} S    WAVE ${t.wave}`,
        40,
        202,
        41,
        c,
      );
      text(
        'KILLS ' +
          t.kills +
          '    SHOTS ' +
          t.shots +
          '    ACC ' +
          Math.round((t.hits * 100) / (t.shots || 1)) +
          '%',
        40,
        267,
        36,
      );
      text(`DAMAGE   OUT ${Math.round(t.damage)}    IN ${Math.round(t.received)}`, 40, 328, 36);
      text(`MELEE ${t.melee}    GRENADES ${t.grenades}    MED ${t.medshots}`, 40, 388, 34);
      text(`SURVIVED  ${t.time.toFixed(1)} S`, 40, 444, 32, '#ffcb71');
    } else if (sign) {
      text(`0${s.letter.charCodeAt(0) - 64}    ${s.letter}  /  ${s.name}`, 40, 100, 78, '#ffc05a');
      text(s.objective, 42, 170, 41);
    } else {
      ctx.textAlign = 'center';
      text(abort ? 'ABORT' : board.phase, w / 2, 67, 48, c);
      ctx.strokeStyle = c;
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(w / 2, 177, 70, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(w / 2, 177, 48, 0, Math.PI * 2);
      ctx.fill();
      text(
        abort
          ? 'SHOOT TO END'
          : board.phase === 'Countdown' || board.phase === 'Resupply'
            ? `${String(Math.ceil(board.countdown))} SEC`
            : board.phase === 'Active'
              ? 'IN PROGRESS'
              : 'SHOOT TO START',
        w / 2,
        305,
        32,
      );
    }
    texture.needsUpdate = true;
  });
  const p = switchPoint(s, abort);
  return (
    <mesh
      position={
        score
          ? [s.x + 6.6, 1.31, s.z - 10.93]
          : sign
            ? [s.x, 3.98, s.z - 16.93]
            : [p.x, 1.12, p.z - 0.105]
      }
      rotation-y={Math.PI}
    >
      <planeGeometry args={score ? [4.4, 2.4] : sign ? [10, 1.96] : [1.42, 1.35]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}
export type EnemyView = Pick<
  GroundEnemy,
  'profile' | 'pose' | 'hp' | 'hit' | 'downAt' | 'body' | 'state' | 'gun' | 'flight'
> &
  Partial<Pick<GroundEnemy, 'walker'>>;
export function Opponent({
  enemy,
  session,
  reduced,
  clockTime,
}: {
  enemy: EnemyView;
  session: FlightSession;
  reduced: boolean;
  clockTime?: () => number;
}) {
  const entry = productionAsset(`crew-${enemy.profile.rig}`);
  const state = useProductionAsset(entry);
  const group = useRef<Group>(null);
  const shadow = useRef<Mesh<CircleGeometry, MeshBasicMaterial>>(null);
  const rig = useMemo(() => {
    if (state.status !== 'ready') return;
    const scene = clone(state.asset.gltf.scene);
    const mixer = new AnimationMixer(scene);
    const mats: MeshStandardMaterial[] = [];
    scene.traverse((m) => {
      if (m instanceof SkinnedMesh && m.material instanceof MeshStandardMaterial) {
        m.material = m.material.clone();
        mats.push(m.material);
      }
    });
    const animate = combatMotion(mixer, state.asset.gltf.animations, enemy.profile.rig);
    const feet = animalFooting(scene, enemy.profile.rig);
    return { scene, mixer, mats, animate, feet, time: -1, height: 0, incline: 0, bank: 0 };
  }, [state, enemy.profile.rig]);
  useEffect(
    () => () => {
      if (rig) {
        rig.mixer.stopAllAction();
        rig.scene.traverse((part) => {
          if (part instanceof SkinnedMesh) part.skeleton.dispose();
        });
        for (const m of rig.mats) m.dispose();
      }
    },
    [rig],
  );
  useFrame(() => {
    const root = group.current;
    if (!root) return;
    const p = enemy.pose,
      g = enemy.gun;
    const clock = clockTime?.() ?? session.visit?.access.arsenal.time ?? g.time;
    const down = enemy.downAt < 0 ? 0 : Math.min(1, (clock - enemy.downAt) / 0.52);
    if (shadow.current) {
      const h = p.airborneHeight;
      shadow.current.position.copy(p.position);
      shadow.current.position.y += 0.012 - h;
      shadow.current.rotation.set(h ? 0 : p.incline, p.yaw, h ? 0 : p.bank, 'YXZ');
      shadow.current.rotateX(-Math.PI / 2);
      shadow.current.scale.set(enemy.body.half.x + h * 0.095, enemy.body.half.z + h * 0.08, 1);
      shadow.current.material.opacity = 0.26 / (1 + h * 0.8);
    }
    if (!rig) return;
    // Ease the step discontinuities over a few frames. Feet still solve
    // against the real tread and the simulation keeps its full collision pose.
    const dt = p.time - rig.time;
    const snap =
      rig.time < 0 || dt < 0 || enemy.flight?.active || Math.abs(p.position.y - rig.height) > 0.2;
    const blend = snap ? 1 : 1 - Math.exp(-dt * 24);
    rig.time = p.time;
    rig.height += (p.position.y - rig.height) * blend;
    rig.incline += (p.incline - rig.incline) * blend;
    rig.bank += (p.bank - rig.bank) * blend;
    root.position.copy(p.position);
    root.position.y = rig.height + down * enemy.body.half.x;
    root.rotation.set(rig.incline * (1 - down), p.yaw, rig.bank * (1 - down) + down * 1.52, 'YXZ');
    const hurt = clock - enemy.hit;
    rig.feet.restore();
    rig.animate(p, g, enemy.state, hurt, reduced, enemy.flight);
    if (enemy.walker && !down && !enemy.flight?.active)
      rig.feet.update(p, enemy.walker.deck, rig.height - p.position.y, rig.incline, rig.bank);
    for (const m of rig.mats)
      m.emissive.setHex(hurt < 0.16 ? (reduced ? 0x39211f : 0x722414) : 0x10161b);
  }, -0.32);
  return (
    <>
      {rig && (
        <mesh ref={shadow}>
          <circleGeometry args={[1, 32]} />
          <meshBasicMaterial transparent depthWrite={false} color="#05111a" />
        </mesh>
      )}
      <group ref={group}>{rig && <primitive object={rig.scene} dispose={null} />}</group>
      <Sidearm
        scene={rig?.scene}
        scale={enemy.profile.scale}
        session={session}
        gun={enemy.gun}
        pose={enemy.pose}
        visible={() => !!rig && enemy.hp > 0}
        reduced={reduced}
        distance={() =>
          enemy.pose.position.distanceTo(
            session.visit?.access.walker?.pose.position ?? enemy.pose.position,
          )
        }
      />
    </>
  );
}
function Trail() {
  const geometry = useMemo(() => {
    const forest = new PortBatch();
    for (const side of [-1, 1])
      for (let i = 0; i < 5; i++) {
        tree(forest, side * (i % 2 ? 7 : 4), 0, -7 + i * 5, 8 + (i % 3));
        tree(forest, side * 15.8, 0, -12 + i * 6, 10 - (i % 3));
      }
    return forest.build(true);
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial vertexColors />
    </mesh>
  );
}
function Diagnostics({ enemy, flags }: { enemy: GroundEnemy; flags: readonly string[] }) {
  const cone = useRef<Mesh>(null),
    path = useRef<Mesh>(null),
    label = useRef<Sprite>(null);
  const { texture, ctx } = useMemo(() => boardTexture(448, 76), []);
  useEffect(() => () => texture.dispose(), [texture]);
  const prior = useRef('');
  useFrame(() => {
    const p = enemy.pose.position;
    if (cone.current) {
      cone.current.position.copy(p);
      cone.current.position.y += 0.05;
      cone.current.rotation.set(-Math.PI / 2, enemy.pose.yaw, 0, 'YXZ');
    }
    if (path.current) {
      const x = enemy.route.x - p.x,
        z = enemy.route.z - p.z;
      path.current.position.set(p.x + x / 2, p.y + 0.09, p.z + z / 2);
      path.current.rotation.y = Math.atan2(x, z);
      path.current.scale.z = Math.hypot(x, z);
    }
    if (label.current && ctx) {
      label.current.position.copy(p);
      label.current.position.y += enemy.profile.height + 0.42;

      const value =
        (flags.includes('Health') ? `${Math.ceil(enemy.hp)} HP  ` : '') +
        (flags.includes('Awareness') ? enemy.state : '');
      if (value === prior.current) return;
      prior.current = value;
      ctx.fillStyle = '#061521';
      ctx.fillRect(0, 0, 448, 76);
      ctx.fillStyle = '#ffc45c';
      ctx.font = 'bold 34px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(value, 224, 52);
      texture.needsUpdate = true;
    }
  });
  return (
    <>
      {flags.includes('Spawns') && (
        <mesh
          position={[enemy.home.x, enemy.home.y + 0.05, enemy.home.z]}
          rotation-x={-Math.PI / 2}
        >
          <ringGeometry args={[0.68, 0.78, 24]} />
          <meshBasicMaterial color="#f669b1" />
        </mesh>
      )}
      {flags.includes('Vision cones') && (
        <mesh ref={cone}>
          <circleGeometry args={[38, 36, Math.PI / 2 - Math.acos(0.37), 2 * Math.acos(0.37)]} />
          <meshBasicMaterial color="#ff9b56" transparent opacity={0.12} depthWrite={false} />
        </mesh>
      )}
      {flags.includes('Paths') && (
        <mesh ref={path}>
          <boxGeometry args={[0.07, 0.04, 1]} />
          <meshBasicMaterial color="#86ffd8" />
        </mesh>
      )}
      {(flags.includes('Health') || flags.includes('Awareness')) && (
        <sprite ref={label} scale={[4.8, 0.82, 1]}>
          <spriteMaterial map={texture} />
        </sprite>
      )}
    </>
  );
}
export function CombatSection({
  encounter,
  session,
  reduced,
}: {
  encounter: GroundEncounter;
  session: FlightSession;
  reduced: boolean;
}) {
  const flags = session.developerTools ? encounter.options.overlays : undefined;
  const [revision, update] = useState(encounter.revision);
  useFrame(() => {
    if (encounter.revision !== revision) update(encounter.revision);
  });
  return (
    <>
      {encounter.boards.map((b) => (
        <group key={b.section.id} position-y={encounter.site.range?.armory?.y ?? 0}>
          {b.section.id === 'ambush' && (
            <group position={[b.section.x, 0, b.section.z]}>
              <Trail />
            </group>
          )}
          <Panel board={b} kind="start" />
          <Panel board={b} kind="abort" />
          <Panel board={b} kind="score" />
          <Panel board={b} kind="sign" />
        </group>
      ))}
      {flags?.length
        ? encounter.actors.map((a) => <Diagnostics key={a.id} enemy={a} flags={flags} />)
        : null}
      {encounter.actors.map((enemy) => (
        <Opponent key={enemy.id} enemy={enemy} session={session} reduced={reduced} />
      ))}
    </>
  );
}
