import { Color, type Quaternion, Vector3, Vector4 } from 'three';
import { surfaceDirection } from '@/engine/planetary/coordinates';
import { ENVIRONMENT_ART, environmentArt } from '@/engine/planetary/environmentArt';
import type { CelestialDefinition } from '@/engine/world/worldTypes';

export function valleyMistUniforms(body: CelestialDefinition) {
  const zones = body.atmosphere?.valleyMist ?? [];
  const anchors = Array.from({ length: 2 }, (_, index) => {
    const zone = zones[index];
    if (!zone)
      return { center: new Vector3(), across: new Vector3(), span: 0, shape: new Vector3() };
    const local = surfaceDirection(zone.latitude, zone.longitude);
    const radial = new Vector3(local.x, local.y, local.z);
    const east = new Vector3(-Math.sin(zone.longitude), 0, Math.cos(zone.longitude));
    const north = new Vector3().crossVectors(east, radial);
    const across = east
      .multiplyScalar(Math.cos(zone.bearing))
      .addScaledVector(north, -Math.sin(zone.bearing));
    return {
      center: radial.multiplyScalar(1 + zone.elevation / body.radius),
      across,
      span: zone.radius / body.radius,
      shape: new Vector3(zone.radius / zone.width, zone.radius / zone.thickness, zone.strength),
    };
  });
  const centers = anchors.map(
    ({ center, span }) => new Vector4(center.x, center.y, center.z, span),
  );
  const axes = anchors.map(({ across }) => across.clone());
  const uniforms = {
    uMistCenters: { value: centers },
    uMistAcross: { value: axes },
    uMistShape: { value: anchors.map(({ shape }) => shape) },
    uMistColor: { value: new Color(ENVIRONMENT_ART[environmentArt(body)].shade) },
  };
  const direction = new Vector3();
  return {
    uniforms,
    count: zones.length,
    rotate(rotation: Quaternion) {
      anchors.forEach(({ center, across, span }, i) => {
        if (!span) return;
        direction.copy(center).applyQuaternion(rotation);
        centers[i]?.set(direction.x, direction.y, direction.z, span);
        axes[i]?.copy(across).applyQuaternion(rotation);
      });
    },
  };
}

export const valleyMist = /* glsl */ `
  uniform vec4 uMistCenters[2];
  uniform vec3 uMistAcross[2], uMistShape[2], uMistColor;
  vec4 valleyInscatter(vec3 eye,vec3 ray,float distance,vec3 sun) {
    vec3 paint = vec3(0.);
    float transmittance = 1.;
    for (int i=0;i<2;++i) {
      vec4 zone=uMistCenters[i];
      if(zone.w<=0.) continue;
      vec3 radial=normalize(zone.xyz), across=uMistAcross[i];
      vec3 shape=uMistShape[i], offset=eye-zone.xyz;
      vec3 start=offset+across*dot(offset,across)*(shape.x-1.)+radial*dot(offset,radial)*(shape.y-1.);
      vec3 direction=ray+across*dot(ray,across)*(shape.x-1.)+radial*dot(ray,radial)*(shape.y-1.);
      float a=dot(direction,direction);
      float b=dot(start,direction);
      float h=b*b-a*(dot(start,start)-zone.w*zone.w);
      if(h<=0.) continue;
      float root=sqrt(h);
      float entry=max(0.,(-b-root)/a);
      float exit=min(distance,(-b+root)/a);
      if(exit<=entry) continue;
      vec3 mid=(start+direction*(entry+exit)*.5)/zone.w;
      float density=max(0.,1.-dot(mid,mid));
      // Analytic integral of the quadratic ellipsoid along the clipped ray.
      vec3 halfPath=direction*(.5*(exit-entry)/zone.w);
      density=max(0.,density-dot(halfPath,halfPath)/3.);
      float cover=1.-exp(-(exit-entry)/zone.w*shape.z*density);
      float light=smoothstep(-.09,.52,dot(radial,sun));
      vec3 color=mix(vec3(.030,.055,.091),uMistColor*vec3(.52,.63,.61)+vec3(.092,.115,.126),light);
      paint+=color*cover*transmittance;
      transmittance*=1.-cover;
    }
    return vec4(paint,1.-transmittance);
  }
`;
