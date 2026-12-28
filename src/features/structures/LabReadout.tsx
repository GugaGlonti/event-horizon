import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import type { Assembly } from '@/engine/stations/structureKit';
import { locatedSection } from '@/engine/stations/structureKit';
import type { StructureRun } from '@/engine/stations/structureWalk';

export function LabReadout({
  assembly,
  run,
  stats,
  noclip,
}: {
  assembly: Assembly;
  run: StructureRun;
  stats: boolean;
  noclip: boolean;
}) {
  const { gl } = useThree();
  const time = useRef(0);
  useEffect(() => {
    if (!stats) return;
    const previous = gl.info.autoReset;
    gl.info.autoReset = false;
    gl.info.reset();
    return () => {
      gl.info.autoReset = previous;
      gl.info.reset();
    };
  }, [gl, stats]);
  useFrame(({ camera }, dt) => {
    time.current -= dt;
    if (time.current <= 0) {
      time.current = 0.125;
      const el = document.getElementById('lab-readout');
      if (el) {
        const { x, y, z } = noclip ? camera.position : run.pilot.pose.position;
        const section = locatedSection(assembly, x, z, y);
        const nearest = noclip ? undefined : run.nearby();
        const active = run.services.active;
        const fixture = noclip ? undefined : run.fixture();
        const label = noclip
          ? ''
          : run.services.message ||
            run.elevatorPrompt() ||
            (active
              ? `${active.result ?? (active.kind === 'sleep' ? 'Resting' : active.kind === 'sit' ? 'Seated' : active.label)} · E to leave`
              : run.riding
                ? `In transit · ${Math.round(run.riding.progress * 100)}%`
                : fixture
                  ? `E · ${fixture.label}`
                  : nearest
                    ? `E · ${nearest.source.label} / ${Math.round(nearest.progress * 100)}%`
                    : '');
        const pressure = nearest?.chamber ? `${nearest.chamber.kPa.toFixed(1)} kPa` : '';
        const area =
          assembly.sections.length > 1 && section
            ? `${section.plan.id} ${section.plan.name}${section.key ? ` / ${section.key}` : ''}`
            : '';
        const metrics = stats
          ? Math.round(gl.info.render.calls) +
            ' draws · ' +
            Math.round(gl.info.render.triangles / 1000) +
            'k tris · ' +
            gl.info.memory.geometries +
            ' geo · ' +
            gl.info.memory.textures +
            ' tex · ' +
            `X ${x.toFixed(1)} m · Y ${y.toFixed(2)} m · Z ${z.toFixed(1)} m`
          : '';
        const utility =
          stats && assembly.sections.some((s) => s.plan.feeds.length)
            ? (['power', 'water', 'air'] as const)
                .map((u) => u + (run.services.powered(u) ? ' +' : ' −'))
                .join(' ')
            : '';
        let mark = '';
        if (stats && assembly.graph) {
          let range = 5;
          for (const m of assembly.graph.marks) {
            const d = Math.hypot(m.at[0] - x, m.at[1] - y, m.at[2] - z);
            if (d < range) {
              mark = `${m.kind} · ${m.id}`;
              range = d;
            }
          }
        }
        const message = [area, label, mark, pressure, utility, metrics]
          .filter(Boolean)
          .join('   /   ');
        if (el.textContent !== message) el.textContent = message;
      }
    }
    if (stats) gl.info.reset();
  }, -5);
  return null;
}
