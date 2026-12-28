import type { MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { lightSurface } from '@/engine/rendering/surfaceLighting';
import type { PelagosTerminal } from '@/engine/stations/pelagosTerminals';
import type { GridLighting } from '@/features/planets/rendering/CityLights';

type Shader = Parameters<MeshStandardMaterial['onBeforeCompile']>[0];
function localMetres(shader: Shader) {
  shader.vertexShader =
    'varying vec3 vPort;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvPort=position;',
    );
  shader.fragmentShader = `varying vec3 vPort;\n${shader.fragmentShader}`;
}

// The terminal and yard share the city's grid. A soft wash from the ceiling
// strips keeps the gallery legible without adding point lights or shadow maps.
export function portFinish(shader: Shader, grid: GridLighting, port: PelagosTerminal) {
  lightSurface(shader, grid.incident);
  localMetres(shader);
  shader.uniforms.uSupply = grid.supply;
  shader.uniforms.uSpan = { value: port.halfWidth + 0.1 };
  shader.uniforms.uGarden = { value: Number(port.site === 'haven') };
  shader.uniforms.uGate = { value: port.padX[0] + port.gate };
  shader.fragmentShader =
    'uniform float uSupply, uSpan, uGate, uGarden;\n' +
    shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
    vec3 p=vPort;
    float power=smoothstep(.045,.14,uSupply);
    float hall=step(abs(p.x),uSpan)*step(-126.1,p.z)*step(p.z,-81.8);
    float high=smoothstep(1.,27.,p.y);
    float yard=step(161.,p.x);
    vec3 paint=diffuseColor.rgb;
    float bay=abs(mod(p.x-uGate+50.,100.)-50.);
    float tube=step(bay,3.8)*step(p.z,-9.)*step(-82.,p.z);
    float amber=exp(-abs(p.y-14.)*.4)*hall + .28*high + .28*tube;
    float floorMask=step(6.55,p.y)*step(p.y,6.65)*max(hall,tube);
    vec2 grid=abs(fract(p.xz*.5+.5)-.5);
    float seams=1.-smoothstep(.004,.012+fwidth(p.x)*.5,min(grid.x,grid.y));
    diffuseColor.rgb*=1.-seams*.36*floorMask;
    float sheen=pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),3.);
    surfaceSpill+=paint*vec3(.55,.28,.09)*power*amber;
    surfaceSpill+=power*vec3(.20,.11,.053)*floorMask*(.22+sheen)*(.6+.4*cos(p.x*1.4));

    if(uGarden>.5){
      float crown=step(25.9,p.y)*step(paint.r*1.25,paint.g)*step(paint.b,paint.g);
      float leaves=.68+.25*sin(p.x*3.1+sin(p.z*4.))*sin(p.y*4.+p.x)+.17*sheen;
      diffuseColor.rgb*=mix(1.,leaves,crown);
      surfaceSpill+=paint*power*vec3(.95,1.13,.14)*leaves*crown;
      float lamp=exp(-abs(p.y-14.)*.53)*hall;
      surfaceSpill+=paint*power*vec3(.92,.43,.09)*lamp;
      // Reflected window strips on the polished concourse and forecourt.
      float pools=exp(-abs(p.z+81.)*.075)*step(p.y,6.65)*step(abs(p.x),84.);
      float ribbon=pow(abs(cos(p.x*.79+sin(p.z*3.)*.03)),10.);
      surfaceSpill+=power*vec3(1.,.51,.19)*(.08+.45*ribbon)*pools;
    }
    if(yard>.5){
      float ribs=abs(fract((p.z+p.x)*.25)-.5);
      float stripe=step(ribs,.046)*step(1.,p.y)*step(p.y,48.);
      diffuseColor.rgb*=1.-stripe*.24;
      surfaceSpill+=paint*power*vec3(.55,.27,.12)*smoothstep(8.,45.,p.y);
    }
    `,
    );
}

export function litWindows(
  shader: Parameters<MeshBasicMaterial['onBeforeCompile']>[0],
  grid: GridLighting,
) {
  localMetres(shader);
  shader.uniforms.uSupply = grid.supply;
  shader.fragmentShader = `uniform float uSupply;\n${shader.fragmentShader}`;
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <color_fragment>',
    `#include <color_fragment>
    // Keep floor-level path markers and apron guidance independent.
    if(vPort.y>6.65)diffuseColor.rgb*=smoothstep(.045,.14,uSupply);
    if(vPort.y>15.9 && vPort.y<20.7 && abs(vPort.x)<141. && vPort.z < -76.){
      float t=clamp((vPort.y-16.)*.22,0.,1.);
      float mullion=step(.93,fract(vPort.x*.8));
      float shade=fract(sin(floor(vPort.x*1.6)*7.19)*172.4);
      float objects=1.-smoothstep(.07+shade*.34,.12+shade*.34,t);
      diffuseColor.rgb*=mix(vec3(1.,.44,.15),vec3(.35,.38,.42),t)
        *(1.-.72*objects)*(1.-.62*mullion)+vec3(.42,.34,.2)*exp(-abs(t-.8)*22.);
    }`,
  );
}
