import { Vector3 } from '@/engine/math/linear';
import { planetaryRivers } from '@/engine/planetary/rivers';
import { lodDither } from '@/engine/rendering/renderLod';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { atmosphereScattering } from './atmosphereMaterial';
import { celestialNoise } from './celestialNoise';
import { waterOptics } from './waterOptics';

export function riverRibbons(body: CelestialDefinition) {
  return planetaryRivers(body).map(({ id, knots }) => {
    const position = new Float32Array(knots.length * 9);
    const bank = new Float32Array(position.length);
    const uv = new Float32Array(knots.length * 6);
    const index = new Uint16Array(Math.max(0, knots.length - 1) * 12);
    const right = new Vector3();
    const along = new Vector3();
    const cursor = new Vector3();
    let distance = 0;
    for (let i = 0; i < knots.length; i++) {
      const knot = knots[i];
      if (!knot) continue;
      const before = knots[i - 1]?.direction ?? knot.direction;
      const after = knots[i + 1]?.direction ?? knot.direction;
      along.subVectors(after, before);
      right.crossVectors(along, knot.direction).normalize();
      distance += before.distanceTo(knot.direction) * body.radius;
      for (let side = 0; side < 3; side++) {
        cursor
          .copy(knot.direction)
          .addScaledVector(right, ((side - 1) * knot.halfWidth) / body.radius)
          .normalize()
          .multiplyScalar(1 + (knot.level + 0.16) / body.radius);
        const vertex = i * 3 + side;
        position.set(cursor.toArray(), vertex * 3);
        bank.set(
          [right.x * knot.halfWidth, right.y * knot.halfWidth, right.z * knot.halfWidth],
          vertex * 3,
        );
        uv.set([side / 2, distance], vertex * 2);
      }
      if (i + 1 < knots.length) {
        const a = i * 3;
        index.set(
          [a, a + 1, a + 3, a + 3, a + 1, a + 4, a + 1, a + 2, a + 4, a + 4, a + 2, a + 5],
          i * 12,
        );
      }
    }
    return { id, position, bank, uv, index, length: distance };
  });
}

export const riverVertex = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec3 bank;
  uniform float uRadius;
  varying vec2 vFlow;
  varying vec3 vBody, vBank;
  void main(){
    vFlow = uv;
    vBank = bank;
    vBody = mat3(modelMatrix) * position / uRadius;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
    #include <logdepthbuf_vertex>
  }
`;

export const riverFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform vec2 uAnimation;
  uniform float uTerrainWeight, uRiverLength;
  uniform float uRadius, uSeaRadius, uUseSurfaceMap, uFineSurface, uReliefRatio, uWaterDetail;
  ${waterOptics}
  ${celestialNoise}
  uniform vec3 uLight, uStarlight;
  varying vec2 vFlow;
  varying vec3 vBody, vBank;
  ${atmosphereScattering}
  ${lodDither}
  void main(){
    #include <logdepthbuf_fragment>
    #ifdef SYNTHETIC_VISION
      gl_FragColor=visionGrid(cameraPosition+(vBody-uAirEye)*uRadius,true);
      return;
    #endif
    float width = abs(2.*vFlow.x-1.);
    float coverage = (1.-smoothstep(.985,1.,width))
      * smoothstep(0.,2.8,vFlow.y)
      * (1.-smoothstep(uRiverLength-30.,uRiverLength,vFlow.y))
      * (1.-smoothstep(.26,1.3,fwidth(vFlow.x))) * uTerrainWeight;

    vec3 up = normalize(vBody);
    vec3 view = normalize(uAirEye-vBody);
    vec3 local=uBodyFromWorld*vBody;
    float distance=length(vBody-uAirEye)*uRadius;
    float detail=1.-smoothstep(360.,1900.,distance);
    float time=uAnimation.x;
    vec3 p=local*uRadius;
    vec3 across=normalize(vBank);
    vec3 downstream=cross(normalize(local),across);
    // Two advected eddies shear the wave fronts. Keep gradients in metres and
    // filter before discarding the shoreline, where screen derivatives are undefined.
    float channel=noise3(p*.053-downstream*(time*.083));
    float pool=noise3(p*.21-downstream*(time*.19));
    float flow=vFlow.y*1.72-time*3.1+channel*14.+pool*5.;
    float crest=sin(flow+1.6*sin(vFlow.x*41.+vFlow.y*.35));
    float ripple=sin(dot(p,vec3(2.42,1.1,-.77))+time*1.7+pool*7.);
    float filterWidth=1.-smoothstep(.7,3.8,fwidth(flow));
    if (coverage < 1. && lodNoise() >= coverage) discard;
    vec3 gradients=downstream*(.016*crest+.085*(pool-.5))+
      across*(.021*ripple+.068*(channel-.5));
    gradients*=mix(.18,1.,filterWidth)*detail;
    vec3 normal=normalize(up+transpose(uBodyFromWorld)*gradients);
    vec3 reflected=reflect(-view,normal);
    float skyHeight=max(0.,dot(reflected,up));
    float daylight=smoothstep(-.06,.48,dot(up,uLight));
    float angle=1.-clamp(dot(normal,view),0.,1.);
    float fresnel=.073+.89*pow(angle,3.8);
    vec3 sky=mix(vec3(.006,.016,.034),
      mix(vec3(.64,.79,.81),vec3(.078,.276,.48),sqrt(skyHeight)),daylight);
    vec3 reflection=sky;
    float weight=uUseSurfaceMap*uWaterDetail*detail;
    if(weight>.005) {
      reflection=mix(sky,reflectedLandscape(local,uBodyFromWorld*reflected,sky,daylight),weight);
    }
    // Estimate the wooded edge from the reflected ray's crossing of the local
    // graded bank. The low-frequency terrain ray supplies the far reflection.
    vec3 localRay=uBodyFromWorld*reflected;
    float lateral=dot(localRay,across);
    float toBank=length(vBank)*(1.-sign(lateral)*(2.*vFlow.x-1.));
    float travel=(toBank+11.)/max(.045,abs(lateral));
    vec3 shore=p+localRay*min(travel,420.);
    float grove=noise3(shore*.037);
    float tops=noise3(shore*.128);
    float line=3.+grove*20.+tops*9.;
    float shade=(1.-smoothstep(line-2.,line+2.,travel*skyHeight))
      *(1.-smoothstep(100.,390.,travel))*detail*smoothstep(.04,.18,abs(lateral));
    vec3 foliage=mix(vec3(.012,.036,.034),vec3(.105,.18,.083),grove*tops);
    reflection=mix(reflection,foliage*daylight,shade*.9);
    float shelf=smoothstep(.49,.99,width+(pool-.5)*.24+channel*.1);
    vec3 bottom=mix(vec3(.009,.075,.088),vec3(.109,.324,.227),shelf);
    bottom*=.76+.32*channel+crest*.045*filterWidth;
    vec3 color=mix(bottom*(daylight*.92+.08)*uStarlight,reflection,fresnel);
    float glint=pow(max(0.,dot(reflected,uLight)),390.);
    float churn=smoothstep(.78,.97,width)*smoothstep(.48,.92,channel+.35*(pool-.5)+.19*crest*filterWidth);
    color+=daylight*(vec3(.64,.81,.76)*churn*.44+uStarlight*glint*.81);
    gl_FragColor = vec4(aerialPerspective(color,vBody-uAirEye,uLight),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
