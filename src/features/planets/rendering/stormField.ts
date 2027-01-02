import { WEATHER_CELL } from '@/engine/planetary/environment';
import { STORM_CORE, STORM_FADE } from '@/engine/planetary/stormCells';
import { cloudNoise } from './cloudNoise';

// The weather clock and latitude bands come from the same world queries as the HUD.
// Resolve storm cells in rotating metres so their physical sizes survive body changes.
export const stormField = /* glsl */ `
  ${cloudNoise}
  uniform vec4 uWeatherBands;
  uniform vec2 uFrontThreshold;
  uniform mat4 uStormFootprints;
  uniform vec4 uStormPower,uStormHeight;
  uniform vec4 uLightning;
  vec3 lightningLight(vec3 point) {
    if(uLightning.w<=0.) return vec3(0.);
    vec3 delta=(point-uLightning.xyz)/7600.;
    float falloff=max(0.,1.-dot(delta,delta));
    return vec3(.54,.70,1.)*uLightning.w*falloff*falloff;
  }
  float cloudFront(vec3 p,float phase) {
    float broad = sin(phase+dot(p,vec3(${WEATHER_CELL.prevailing.map((v) => v.toFixed(1))})));
    float front = sin(phase*2.+dot(p,vec3(${WEATHER_CELL.fronts.map((v) => v.toFixed(1))})));
    float threshold=uFrontThreshold.x+p.y*uFrontThreshold.y;
    return clamp((broad+front*(1.-broad*broad)*${WEATHER_CELL.frontWeight}-threshold)
      /(1.-threshold),0.,1.);
  }
  float stormAtHeight(vec3 p,float phase,float height){
    float y = uWeatherBands.x+p.y;
    float regime=mix(uWeatherBands.y,uWeatherBands.z,smoothstep(-.045,.045,y));
    float background=cloudFront(p,phase)*mix(regime,uWeatherBands.w,smoothstep(.955,1.045,y));
    vec4 radial=smoothstep(0.,${STORM_CORE},uStormFootprints*vec4(p,1.));
    vec4 fade=1.-smoothstep(uStormHeight*${STORM_FADE},uStormHeight,vec4(height));
    vec4 clear=1.-uStormPower*radial*fade;
    return 1.-(1.-background)*clear.x*clear.y*clear.z*clear.w;
  }
  float stormAt(vec3 p,float phase){
    return stormAtHeight(p,phase,0.);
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
