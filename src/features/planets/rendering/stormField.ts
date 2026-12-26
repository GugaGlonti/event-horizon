import { WEATHER_CELL } from '@/engine/planetary/environment';
import { cloudNoise } from './cloudNoise';

// The weather clock and latitude bands come from the same world queries as the HUD.
// Resolve storm cells in rotating metres so their physical sizes survive body changes.
export const stormField = /* glsl */ `
  ${cloudNoise}
  uniform vec4 uWeatherBands;
  float cloudFront(vec3 p,float phase) {
    float broad = sin(phase+dot(p,vec3(${WEATHER_CELL.prevailing.map((v) => v.toFixed(1))})));
    float front = sin(phase*2.+dot(p,vec3(${WEATHER_CELL.fronts.map((v) => v.toFixed(1))})));
    return clamp((broad+front*(1.-broad*broad)*${WEATHER_CELL.frontWeight}-${WEATHER_CELL.threshold})
      /(1.-${WEATHER_CELL.threshold}),0.,1.);
  }
  float stormAt(vec3 p,float phase){
    float y = uWeatherBands.x+p.y;
    float regime=mix(uWeatherBands.y,uWeatherBands.z,smoothstep(-.045,.045,y));
    return cloudFront(p,phase)*mix(regime,uWeatherBands.w,smoothstep(.955,1.045,y));
  }
  vec2 lobes(vec3 p){
    return textureLod(uCloudNoise,(p+.5)/64.,0.).rg;
  }
  vec3 bankPoint(vec3 direction,float radius,float seed,float time) {
    return axialDrift(direction,time*12./radius)*radius+vec3(seed*139.,seed*97.,0.);
  }
  float cloudBank(vec3 q) {
    return cloudNoiseAt(q/8200.)*.57+cloudNoiseAt(q.zxy/3190.)*.43;
  }
  float bankShadow(vec3 p,float radius,float seed,vec2 clock,float cover) {
    vec3 q=bankPoint(p,radius,seed,clock.x);
    float storm=stormAt(p,clock.y);
    float field=cloudBank(q)+.39*(lobes(q*.0032).g-.45);
    float edge=.695-cover*.29-storm*.15;
    return smoothstep(edge-.10,edge+.14,field);
  }
`;
