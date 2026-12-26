import { raySphere } from './atmosphereMaterial';
import { celestialNoise } from './celestialNoise';
import { urbanIrradiance } from './cityGlow';
import { stormField } from './stormField';

export const skyVertex = /* glsl */ `
  out vec2 vUv;
  void main() {
    vUv=position.xy*.5+.5;
    gl_Position=vec4(position.xy,0.,1.);
  }
`;

export const skyFragment = /* glsl */ `
  in vec2 vUv;
  layout(location=0) out vec4 radiance;
  layout(location=1) out vec2 distances;
  uniform vec2 uAnimation;
  uniform vec3 uCloudEye,uLocalSun,uStarlight,uLastEye;
  uniform vec4 uLocalBounce;
  ${urbanIrradiance}
  uniform mat3 uRay,uHistoryProjection;
  uniform float uRadius,uCloudTop,uGroundRadius,uSeed,uClouds,uJitter,uHistory,uFlash;
  uniform int uSteps,uClimate;
  uniform sampler2D uLastColor,uLastDepth;
  ${raySphere}
  ${celestialNoise}
  ${stormField}

  // Vertical coordinates are metres above the liquid datum. Temperate and marine
  // convection shares a flat base, scalloped middle and sparse anvil tops.
  float bankDensity(vec3 q,float h,float bank,float storm,float night,out float stratum,out float fall) {
    bool cold=uClimate==1;
    bool dry=uClimate>=2;
    vec2 l=lobes(q*.0032);
    float local=bank+.49*(l.y-.45)+.035*(l.x-.5);
    // Clear nights lose convective lift. Storm cores persist after sunset.
    float cover=local-.69+uClouds*.30+storm*.139-night*.143*(1.-storm*.83);
    float core=smoothstep(.03,.24,cover);
    float base=mix(1420.,1510.,storm)+660.*(bank-.5);
    float top=base+mix(900.,3300.,smoothstep(-.12,.2,cover))+4100.*core*storm;
    top=mix(top,base+620.,night*(1.-storm)*.86);
    if(cold) {base=1650.; top=2900.+storm*1800.;}
    if(dry){base=70.;top=(uClimate==3?5200.:2400.)*(.34+storm);}
    stratum=clamp((h-base)/max(500.,top-base),0.,1.);
    fall=storm*smoothstep(-.065,.16,cover)*(1.-smoothstep(base,base+450.,h));
    if(h>top+380. || (cover<-.23 && !dry))return 0.;
    vec2 folds=lobes(q.zxy*.0113+l.x*1.52);
    float curl=lobes(q.yzx*.042+folds.x*1.85).y;
    float detail=(folds.y-.45)*.21+(curl-.45)*.09;
    float heightMask=smoothstep(base-245.,base+165.,h+detail*1700.)*
      (1.-smoothstep(top-990.,top+330.,h-detail*5200.));
    float fringe=cover+detail+.04-stratum*stratum*.11;
    float density=smoothstep(-.07,.106,fringe)*heightMask;
    float low=1.-smoothstep(530.,1620.,h+detail*1850.);
    float stratus=low*smoothstep(195.,540.,h)*smoothstep(.65,.89,bank+detail+storm*.04);
    if(dry){
      float wall=smoothstep(.39,.73,bank+detail+storm*.12);
      density=heightMask*wall*(.06+storm*.82);
      if(uClimate==3)density+=core*.39*heightMask;
    }else{
      density=max(density,stratus*storm*(cold?.22:.18));
      fall*=.50+folds.x*.75;
    }
    return density;
  }

  void main(){
    radiance=vec4(0.);
    distances=vec2(1.);
    vec3 ray=normalize(uRay*vec3(vUv*2.-1.,1.));
    vec2 shell=sphereInterval(uCloudEye,ray,1.+uCloudTop);
    float a=max(0.,shell.x)*uRadius;
    float b=shell.y*uRadius;
    if(b<=a)return;
    vec2 ground=sphereInterval(uCloudEye,ray,uGroundRadius);
    if(ground.y>ground.x && ground.x>0.)b=min(b,ground.x*uRadius);
    if(b-a<27.)return;
    vec3 sun=uLocalSun;
    float alignment=max(0.,dot(ray,sun));
    float rim=pow(alignment,8.);
    float forward=pow(alignment,48.);
    float altitude=(length(uCloudEye)-uGroundRadius)*uRadius;
    float nearWeight=1.-smoothstep(3600.,12200.,altitude);
    // Start near the midpoint after a cut. A fixed per-pixel scramble keeps
    // temporal undersampling from forming diagonal interference patterns.
    float scramble=hash(vec3(gl_FragCoord.xy,.37));
    float jitter=mix(.5,fract(scramble+uJitter),uHistory>0.?1.:.16);
    float first=b,mean=0.,opacity=0.;
    vec3 color=vec3(0.);

    float invN=1./float(uSteps);
    float bend=nearWeight*.88;
    bool dry=uClimate>=2;
    float phase=uAnimation.y;
    float angle=uAnimation.x*12./uRadius;
    vec3 driftSun=axialDrift(sun,angle);
    float cachedT=-1000., shade=0., edgeLight=0.;
    vec3 eye=uCloudEye*uRadius;
    // The thin high layer uses its own analytic intersection so it survives
    // sparsely sampled orbital views and never steals steps from the lower deck.
    vec2 high=sphereInterval(uCloudEye,ray,1.+uCloudTop*.87);
    float cirrus=(high.x>0.?high.x:high.y)*uRadius;
    float veil=0.;
    vec3 gauze=vec3(0.);
    if(high.y>high.x && cirrus>a && cirrus<b && !dry) {
      vec3 p=normalize(eye+ray*cirrus);
      vec3 drift=bankPoint(p,uRadius,uSeed,uAnimation.x*1.85);
      float w=cloudNoiseAt(drift/5100.);
      float trail=cloudNoiseAt(drift*vec3(.00025,.0013,.00027)+w*3.);
      veil=smoothstep(.51,.84,w*.58+trail*.42)*.21;
      gauze=mix(vec3(.032,.054,.096),vec3(.91,.934,1.),smoothstep(-.13,.37,dot(p,sun)));
    }
    // Clip the largely empty upper atmosphere on normal flights.
    float maximum=mix(4900.,8750.,smoothstep(.02,.85,stormAt(normalize(eye),phase)));
    vec2 cap=sphereInterval(uCloudEye,ray,uGroundRadius+maximum/uRadius);
    float start=max(a,cap.x*uRadius);
    // Limit empty travel at tangency. Give high orbits enough range to
    // reach the limb and keep the near-view sample spacing continuous.
    float stop=min(min(b,cap.y*uRadius),start+35500.+2.7*altitude);
    float previous=start;
    if(stop>start){
      for(int i=0;i<24;i++) {
        if(i>=uSteps || opacity>.986)break;
        float f=float(i+1)*invN;
        float endpoint=mix(start,stop,mix(f,f*f,bend));
        float ds=endpoint-previous;
        float t=previous+ds*jitter;
        previous=endpoint;
        vec3 point=eye+ray*t;
        float radius=length(point);
        float h=radius-uGroundRadius*uRadius;
        vec3 p=point/radius;
        float storm=stormAt(p,phase);
        vec3 column=bankPoint(p,uRadius,uSeed,uAnimation.x);
        float bank=cloudBank(column);
        // Thin illuminated haze where the sun reaches below the cloud base.
        float mu=dot(p,sun);
        if(h<1700. && t<16000. && mu>.045 && alignment>.26 && !dry){
          vec3 caster=normalize(point+sun*((2250.-h)/mu));
          float gap=1.-bankShadow(caster,uRadius,uSeed,uAnimation,uClouds);
          float scatter=gap*(1.-opacity)*min(ds,1600.)*.000030;
          opacity+=scatter*.47;
          mean+=t*scatter*.47;
          if(scatter>.012)first=min(first,t);
          color+=vec3(1.,.844,.63)*scatter*alignment*smoothstep(.045,.2,mu);
        }
        if(bank+.30*uClouds+storm*.185<.327 && !dry)continue;
        // Rotate height and light into the same frame as the wind. Adding an
        // unrotated radial vector shears every bank as the planet turns.
        vec3 q=column+axialDrift(p,angle)*(h-2250.)*.96;
        float layer,fall;
        float night=1.-smoothstep(-.35,-.03,mu);
        float d=bankDensity(q,h,bank,storm,night,layer,fall);
        float haze=fall*(dry?.00031:uClimate==1?.00014:.000082);
        float mist=(1.-smoothstep(80.,660.,h))*storm*smoothstep(.43,.75,bank);
        float optical=d*(dry?.00066:.00125)*(1.-night*.53)+haze+mist*.000125;
        if(optical<.000001)continue;
        float alpha=1.-exp(-optical*min(ds,3700.));
        float highSun=mu+sqrt(max(0.,2.*h/uRadius));
        float day=mix(smoothstep(-.16,.33,mu),smoothstep(-.04,.18,highSun),.63);
        float warm=1.-smoothstep(.06,.43,mu);
        // Trace a short cone through the illuminated side. Reuse the column for
        // broad attenuation and omit fine erosion and repeated climate queries.
        if(t-cachedT>240.+jitter*200.) {
          vec3 offset=driftSun*(620.+320.*layer);
          float nearby=lobes((q+offset)*.0032).y;
          float outer=lobes((q+offset*2.7)*.0032).y;
          shade=smoothstep(.26,.65,nearby)*.69+smoothstep(.26,.72,outer)*.31;
          edgeLight=clamp(.65-nearby+.5*(.56-outer),0.,1.);
          cachedT=t;
        }
        float shelter=(1.-layer)*(.77+d*.34+storm*.54);
        float light=exp(-(shelter+.16)*(.54+shade*5.7)/(.76+max(mu,0.)));
        light=clamp(light*.83+edgeLight*.44,0.,1.);
        float silver=pow(1.-d,1.3)*(.26*rim+1.4*forward);
        float ambient=.53+layer*.47;
        vec3 sky=mix(vec3(.045,.099,.205),vec3(.41,.58,.82),light)*ambient;
        sky=mix(sky,vec3(.09,.056,.17)*ambient,warm*.78);
        vec3 direct=mix(vec3(1.,.945,.84),vec3(1.65,.445,.087),warm);
        vec3 lit=sky*(.83-storm*.31)+direct*(light*.84+silver)*uStarlight;
        if(uClimate==1)lit=mix(lit,vec3(.47,.65,.83),.14);
        if(dry)lit*=uClimate==3?vec3(.42,.292,.286):vec3(1.2,.681,.32);
        float moon=max(0.,dot(p,uLocalBounce.xyz))*uLocalBounce.w;
        vec3 blue=vec3(.018,.04,.092)*(.48+light*1.6+layer*.56)+vec3(.39,.61,.92)*moon*(.31+layer);
        lit=mix(blue,lit,day);
        if(uClimate==3)lit+=vec3(.65,.064,.009)*storm*max(0.,1.-layer*2.)*bank;
        if(uClimate==0)lit+=vec3(.47,.67,1.)*uFlash*storm*smoothstep(.57,.78,bank)*(.12+d)*layer;
        float air=1.-exp(-max(0.,t-a)*.000034);
        vec3 aerial=mix(vec3(.265,.50,.71),vec3(.74,.32,.19),warm);
        lit=mix(lit,aerial*day+vec3(.009,.015,.029),air*.49);
        float contribution=alpha*(1.-opacity);
        if(contribution>.012)first=min(first,t);
        mean+=t*contribution;
        color+=lit*contribution;
        opacity+=contribution;
      }
    }
    if(veil>.001) {
      bool above=cirrus<first;
      float amount=veil*(above?1.:1.-opacity);
      float retain=above?1.-veil:1.;
      color=color*retain+gauze*amount;
      mean=mean*retain+cirrus*amount;
      opacity=opacity*retain+amount;
      first=min(first,cirrus);
    }
    // Retain a reprojection location even when a jittered ray misses a
    // thin wisp. Throwing those samples away produces a crawling stipple.
    if(opacity<.003) {
      mean=mix(a,b,.36);
      first=mean;
    }else mean/=opacity;
    // Diffuse upward emission onto the bank once per ray, not once per step.
    if(opacity>.003 && uCityCount>0){
      vec3 radial=normalize(eye+ray*mean);
      color+=vec3(.39,.14,.037)*urbanLight(radial,uRadius)*opacity;
    }
    // A trace of low fog cannot carry an entire distant cloud tower in
    // front of a ridge. Bias the test toward the optically dominant bank.
    first=mix(min(first,mean),mean,.76*(1.-smoothstep(600.,2100.,altitude)));
    distances=log2(1.+vec2(first,mean))/21.;
    vec4 result=vec4(color,opacity);
    if(uHistory>.0) {
      vec3 lastRay=ray*mean+(uCloudEye-uLastEye)*uRadius;
      vec3 projected=uHistoryProjection*lastRay;
      vec2 uv=projected.xy/max(.01,projected.z)*.5+.5;
      if(projected.z>0. && all(lessThan(abs(uv-.5),vec2(.498)))) {
        vec4 old=texture(uLastColor,uv);
        old.rgb=old.rgb*old.rgb*2.;
        vec2 z=texture(uLastDepth,uv).rg;
        float error=abs(z.y*21.-log2(1.+length(lastRay)));
        float shift=length(uCloudEye-uLastEye)*uRadius/max(mean,350.);
        float trust=1.-smoothstep(.001,.043,shift)*smoothstep(.16,1.3,error);
        if(old.a>.02) distances=mix(distances,z,trust*uHistory*.87);
        result=mix(result,old,trust*uHistory);
      }
    }
    radiance=vec4(sqrt(max(result.rgb*.5,vec3(0.))),result.a);
  }
`;
