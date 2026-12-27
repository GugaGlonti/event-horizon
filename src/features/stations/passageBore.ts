import type { MeshStandardMaterial } from 'three';
import { surveyDeckY } from '@/engine/characters/surveyWorkshop';
import { berthLink, passageHalf } from '@/engine/stations/berthLinks';
import { gallery } from '@/engine/stations/terminalApron';
import type { Position3 } from '@/engine/world/worldTypes';

// The Manta bulkheads and the solid freight apron were built as uninterrupted
// plates. Cut the interior of the passage out of those plates in station space.
// Flight still sees the continuous outer envelope, including the tunnel roof.
export function passageBore(id: string, origin: Position3) {
  const f = (v: number) => v.toFixed(5);
  const y = origin[1] + surveyDeckY;
  const z = origin[2] + berthLink(id, true).z;
  let tests = '';
  for (const east of [false, true]) {
    const { spans, offset, rise } = berthLink(id, east);
    for (const span of spans) {
      tests += `if(abs(b.x-(${f(span.x)})) < ${f(span.width / 2 + 0.03)} &&
        abs(b.y-(${f(y + span.y + 1.45)}+(b.x-(${f(span.x)}))*${f(span.grade)})) < 1.56)discard;\n`;
    }
    tests += `if(abs(b.x-(${f(offset + gallery.gate)}))<1.78 && abs(b.y-(${f(y + rise + 1.45)}))<1.56)discard;\n`;
  }
  return (shader: Parameters<MeshStandardMaterial['onBeforeCompile']>[0]) => {
    shader.vertexShader =
      'varying vec3 vBore;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vBore=position;',
      );
    shader.fragmentShader =
      'varying vec3 vBore;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
  #include <color_fragment>
  if(abs(vBore.z-(${f(z)}))<${f(passageHalf - 0.04)}){vec3 b=vBore;
  ${tests}
  }`,
      );
  };
}
