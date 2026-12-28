import { Color, type MeshStandardMaterial } from 'three';

// Warm indirect light from the cabin fittings. Brushing stays in the moving
// part's own frame, including when many Solara cars share a single draw.
export function elevatorFinish(
  supply = new Color(0xffffff),
): MeshStandardMaterial['onBeforeCompile'] {
  return (shader) => {
    shader.uniforms.cabinSupply = { value: supply };
    shader.vertexShader =
      'varying vec3 cabinPoint, cabinFace;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n cabinPoint=position; cabinFace=normal;',
      );
    shader.fragmentShader =
      'varying vec3 cabinPoint, cabinFace; uniform vec3 cabinSupply;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        vec3 faceDir=normalize(cabinFace);
        float line=abs(faceDir.y)>.75 ? cabinPoint.x+cabinPoint.z : cabinPoint.y;
        float grain=fract(52.982*fract(floor(line*380.)*.06711))-.5;
        float brush=1.+.13*grain*(1.-smoothstep(.002,.016,fwidth(line)));
        vec3 eye=normalize(vViewPosition);
        float edge=pow(1.-clamp(dot(eye,normal),0.,1.),3.);
        vec3 reflected=reflect(-eye,normal);
        float ribbon=exp(-abs(reflected.y-.45)*19.)+.45*exp(-abs(reflected.y+.38)*32.);
        float bounce=.22+.13*faceDir.y+.18*abs(faceDir.x);
        vec3 warm=cabinSupply*vec3(1.,.79,.56);
        outgoingLight=brush*(.68*outgoingLight+warm*(bounce*diffuseColor.rgb+
          (.072*edge+.12*ribbon)*(.32+diffuseColor.rgb)));
        #include <opaque_fragment>`,
      );
  };
}
export const stationElevatorFinish = elevatorFinish();
