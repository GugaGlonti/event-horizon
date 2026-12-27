import type { MeshStandardMaterial } from 'three';
import { foundryRoom, loadingPier, oreBay } from '@/engine/stations/foundry';

// Sample the rock in three dimensions. A change of face, or a steep cut
// across a ledge, mustn't change the orientation of a mineral seam.
export const rockNoise = `
vec4 rockCells(vec3 c){
  vec4 h=dot(c,vec3(1.,157.,113.))+vec4(0.,1.,157.,158.);
  h=fract(h*.1031);
  h*=h+33.33;
  return fract(h*(h+h));
}
float rockField(vec3 p){
  vec3 c=floor(p), u=fract(p);
  u=u*u*(3.-2.*u);
  vec4 xy=mix(rockCells(c),rockCells(c+vec3(0.,0.,1.)),u.z);
  vec2 y=mix(xy.xz,xy.yw,u.x);
  return mix(y.x,y.y,u.y);
}
`;

const { left, right, ceiling, front } = oreBay;
export const fracturedOre = `
 vec3 dx=dFdx(p),dy=dFdy(p);
 float px=max(length(dx),length(dy));
 vec3 facet=normalize(cross(dx,dy));
 vec3 base=normalize(mix(n,facet,.36));
 // Fold a tilted bedding plane through a second, steeper joint set.
 vec3 bed=vec3(p.x-.33*p.z,1.52*p.y+.42*p.x+.16*p.z,p.z+.23*p.y);
 float mass=rockField(bed*.034);
 float fold=rockField(bed*.129+mass);
 float grain1=rockField(bed*.44+fold*.61);
 float grain2=rockField(bed*1.26+grain1*.34);
 float medium=1.-smoothstep(.48,2.1,px);
 float fine=1.-smoothstep(.13,.74,px);
 float grit=mix(.5,grain1,medium);
 float chips=mix(.5,grain2,fine);
 float joint=abs(fold-.51+.29*(grit-.5)+.1*(chips-.5));
 float crack=(1.-smoothstep(.005,.054+.019*px,joint))/(1.+px*.61);
 vec3 heights=vec3(1.7*abs(fold-.51)+mass,.51*abs(grain1-.4),.15*grain2);
 vec3 weights=vec3(1.,medium,fine);
 // Surface gradient in station metres, independent of the projection.
 vec3 tx=cross(dy,facet),ty=cross(facet,dx);
 vec3 grad=(tx*dot(dFdx(heights),weights)+ty*dot(dFdy(heights),weights))/max(.000001,dot(dx,tx));
 vec3 relief=normalize(base-1.24*grad);
 vec3 sun=normalize(vec3(.58,.87,.29));
 float light=max(0.,dot(relief,sun));
 float exposure=.22+.78*smoothstep(-.46,.21,dot(base,sun));
 float seam=smoothstep(.58,.85,mass*.61+grit*.39);
 vec3 mineral=mix(vec3(.72,.84,.96),vec3(1.19,.73,.47),seam);
 float fleck=smoothstep(.62,.85,chips+.17*grit-.08);
 float ore=(.43+.75*grit+.53*joint+fleck*.59)*(1.-.73*crack);
 vec3 key=vec3(.052,.073,.092)+vec3(1.17,1.12,1.09)*light*exposure;
 // Warm bounce along the steel collar and down the cut.
 vec2 arch=vec2(abs(p.x-${(left + right - 52) / 2}.)-${(right - left + 76) / 2}.,p.y-${ceiling + 17}.);
 float clearance=length(max(arch,0.))+min(max(arch.x,arch.y),0.);
 float spill=exp(-.066*abs(clearance)-.029*abs(p.z-${front}.));
 key+=vec3(.67,.293,.074)*spill*smoothstep(-22.,4.,p.y);
 outgoingLight=albedo*mineral*key*ore+outgoingLight*.077+vec3(.024,.022,.021)*rim*light;
`;

export const metalNoise = `
float grain(vec2 p){
  vec3 t=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  t+=dot(t,t.yzx+33.33);
  return fract((t.x+t.y)*t.z);
}
float field(vec2 p){
  vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(grain(i),grain(i+vec2(1.,0.)),f.x),mix(grain(i+vec2(0.,1.)),grain(i+1.),f.x),f.y);
}
`;

// Stains are in each part's own frame. Keep the warm paint visible through
// the oxide and restrict the brightest worn metal to chipped panel edges.
const patina = `
 float px=max(length(dFdx(q)),length(dFdy(q)));
 vec2 size=vec2(9.7,8.4);
 vec2 tile=floor(q/size);
 vec2 uv=mod(q,size);
 vec2 edge=min(uv,size-uv);
 float joint=min(edge.x,edge.y);
 float plate=grain(tile);
 float dirt=field(q*.127+17.1);
 float streak=field(q*vec2(.77,.063)+dirt*.32);
 float pits=mix(field(q*1.6),.5,smoothstep(.33,1.1,px));
 float grit=mix(field(q*5.7),.5,smoothstep(.09,.34,px));
 float seam=exp(-joint*2.);
 float run=exp(-.34*(size.y-uv.y))*(.12+streak);
 float stain=.33*dirt+.34*streak+.21*pits+.12*grit;
 float rust=smoothstep(.59,.78,stain+.13*run+.07*seam);
 float wear=smoothstep(.68,.89,.34*grit+.35*pits+.23*seam+.17*streak+.09*plate);
 float soot=smoothstep(.55,.88,1.-stain+.15*run);
 float groove=(1.-smoothstep(.021,.071+.48*px,joint))/(1.+px*2.);
 float bolt=1.-smoothstep(.067,.162+.29*px,length(edge-vec2(.36,.34)));
 float metal=smoothstep(.012,.13,albedo.r);
 vec3 faded=mix(albedo,vec3(dot(albedo,vec3(.3,.57,.13))),.24*dirt);
 vec3 oxide=mix(vec3(.054,.019,.009),vec3(.31,.089,.027),pits);
 vec3 paint=mix(faded,oxide,rust*.83*metal);
 paint=mix(paint,vec3(.42,.389,.326),wear*.59*metal);
 paint*=.66+.23*plate+.27*pits+.14*grit;
 paint*=(1.-.71*soot)*(1.-.32*run)*(1.-.71*groove-.42*bolt);
`;

export const weatheredSteel = `
 ${patina}
 // Close-range tread plate on the three landing tables. Fade the raised
 // diamonds before they are smaller than a pair of screen pixels.
 if(abs(p.y-(${foundryRoom.y}))<.002 && n.y>.95 && px<.055){
   vec2 tread=vec2(q.x+q.y,q.y-q.x)*6.;
   vec2 cell=abs(fract(tread)-.5);
   if(mod(dot(floor(tread),vec2(1.)),2.)>0.) cell=cell.yx;
   float relief=1.-smoothstep(.71,1.14,length(cell*vec2(2.6,9.)));
   vec2 jointSpan=abs(mod(q+vec2(1.,.75),vec2(2.,1.5))-vec2(1.,.75));
   float gap=1.-smoothstep(.006,.013+px,min(jointSpan.x,jointSpan.y));
   float coating=.79+.35*relief+.22*field(q*37.)-.43*gap;
   paint*=mix(coating,1.,smoothstep(.007,.05,px));
 }
 // Deposits collect below the silo rims, bands and loading-bay lintel.
 if(p.x < -130. && p.x > -234. && p.y>85. && p.y<136. && p.z<40.){
   float band=min(abs(p.y-111.),min(abs(p.y-118.),abs(p.y-134.)));
   paint*=1.-.52*exp(-band*.36)*(.52+streak);
   paint*=.86+.25*smoothstep(.24,.83,dirt);
 }
 float wash=exp(-abs(p.z-12.)*.012-abs(p.x-81.)*.015);
 vec3 key=vec3(.14,.143,.174)+vec3(1.2,1.03,.96)*slope+vec3(.72,.58,.41)*wash;
 key+=vec3(.75,.53,.27)*exp(-abs(p.y-7.)*.12-abs(p.x-42.)*.08);
 float inside=(1.-smoothstep(27.,60.,p.z))*(1.-smoothstep(96.,109.,abs(p.x-${(left + right) / 2}.)))*step(7.,p.y)*step(p.y,${ceiling}.);
 vec2 bulbs=mod(p.xz-vec2(3.,-112.)+vec2(14.5,7.5),vec2(29.,15.))-vec2(14.5,7.5);
 float pool=exp(-.18*length(bulbs)-.106*abs(p.y-${ceiling - 4}.));
 key=key*(1.-inside*.78)+vec3(3.2,1.73,.54)*pool*inside;
 key+=vec3(.44,.22,.074)*exp(-abs(p.y-83.)*.099)*inside;
 paint*=1.-.55*exp(-abs(p.y-90.)*.16)*smoothstep(42.,55.,p.z)*(1.-smoothstep(117.,129.,abs(p.x-72.)));
 vec2 posts=vec2(abs(p.x-${loadingPier.x}.)-${loadingPier.width / 2}.,mod(p.z-${loadingPier.front - 1}.+10.,20.)-10.);
 float edgeGlow=exp(-.31*length(vec3(posts,p.y+3.1)));
 float apron=smoothstep(-20.,25.,p.z)*(1.-smoothstep(0.,6.,posts.x));
 float under=(1.-smoothstep(-18.,-9.,p.y))*apron;
 key*=1.-under*.69;
 key+=vec3(5.1,2.36,.74)*edgeGlow;

 key+=vec3(1.,.51,.19)*exp(-.26*length(vec2(posts.x,p.y+35.)))*apron;
 vec3 ray=reflect(-normalize(localView),n);
 float sheen=pow(max(0.,dot(ray,normalize(vec3(.6,.81,.41)))),16.);
 float shine=(.17+.28*wear+.15*grit)*(1.-rust*.82)*(1.-soot*.83);
 outgoingLight=paint*key+outgoingLight*.18*(1.-under*.7)+vec3(1.,.876,.72)*shine*(.22*rim+sheen)*metal;
`;

// Moving gantries use metre geometry. Ships and bins use normalized meshes,
// so recover their scale before applying the same plate and corrosion pattern.
export const yardFinish: MeshStandardMaterial['onBeforeCompile'] = (shader) => {
  const local = 'varying vec3 yardP, yardN;\n';
  shader.vertexShader =
    local +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
    vec3 dimensions=vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));
    yardP=position*dimensions;
    yardN=normal/max(dimensions,vec3(.0001));`,
    );
  shader.fragmentShader =
    local +
    metalNoise +
    shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
    vec3 an=abs(yardN);
    vec2 q=an.z>max(an.x,an.y)?yardP.xy:(an.y>an.x?yardP.xz:yardP.zy);
    vec3 albedo=diffuseColor.rgb;
    ${patina}
    vec3 faceLight=inverseTransformDirection(normal,viewMatrix);
    float wrap=max(0.,dot(faceLight,normalize(vec3(-.72,.8,.44))));
    float body=smoothstep(.04,.18,albedo.r-albedo.g)*(1.-smoothstep(.14,.28,albedo.g));
    float bounce=smoothstep(-.4,.58,faceLight.y);
    vec3 fill=vec3(.27,.26,.29)+vec3(.67,.58,.54)*wrap+vec3(.16,.18,.21)*bounce;
    outgoingLight=outgoingLight*.32+paint*fill*(1.-.32*body);
    #include <opaque_fragment>`,
    );
};
