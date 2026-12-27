import { surface } from './fabrication';

export const surfaceInputs = `
varying vec3 galleryPos;
varying vec4 part;
uniform vec3 uWarm;
uniform vec3 uSun;
uniform vec3 uRail;
uniform sampler2D uBrush;
#ifdef REFLECT_DECK
  uniform mat4 uFloorMatrix;
  uniform float uFloorLevel;
  uniform sampler2D uFloor;
  #ifdef SUNLIT
    uniform mat4 uPilotMatrix;
    uniform sampler2D uPilotMap;
    uniform float uPilotWeight;
  #endif
#endif
// Smooth finite falloff for the little recessed fixtures.
float glow(float distanceToSource, float radius) {
  float d=distanceToSource/radius;
  return 1./(1.+d*d);
}
`;

// Use the actual light and joint positions in metres. The part-space terms
// travel with a detached module in the exploded view and in its thumbnail.
export const surfaceLight = `
vec3 p=galleryPos;
vec3 local=part.xyz;
float x=abs(p.x);
float ax=abs(local.x);
float seam=abs(mod(p.z,4.)-2.);
float centre=2.-seam;
vec3 n=inverseTransformDirection(normal,viewMatrix);
vec3 v=normalize(cameraPosition-p);
vec3 ray=reflect(-v,n);
float grazing=1.-clamp(dot(n,v),0.,1.);
vec2 sheet=abs(n.y)>.65?p.xz:(abs(n.x)>.65?p.zy:p.xy);
vec3 grain=texture2D(uBrush,sheet*.8).rgb-.5;
float brush=grain.g*.5+grain.r*.32+grain.b*.31;
float toe=smoothstep(.0,.52,local.y);
float rim=grazing*grazing;

#ifdef PANES
  // The pane becomes more reflective at an angle. Two soft strips catch
  // the overhead light while the normal view through it stays clear.
  float streak=abs(local.y-.32*local.x-2.24-.48*ray.y);
  float catchLight=glow(streak,.06)+.36*glow(abs(streak-.16),.026);
  #ifdef GALLERY
    catchLight*=.36;
  #endif
  outgoingLight=vec3(.055,.122,.18)+outgoingLight*.38+uWarm*catchLight*1.35;
  diffuseColor.a=.078+rim*.28+.105*catchLight;
#else
  // Broad studio strips and thin grazing highlights on the rolled edges.
  float horizon=ray.y+.064*ray.x;
  float overhead=glow(abs(horizon-.48),.064)+.55*glow(abs(horizon-.55),.012);
  float windowBand=glow(abs(horizon-.12),.048);
  float breakUp=.49+.51*smoothstep(-.5,.4,cos(ray.x*14.+ray.z*9.));
  #ifdef METAL_SHEET
    outgoingLight*=.92+brush*.35;
    outgoingLight+=uWarm*rim*rim*.081;
    outgoingLight+=uWarm*(.12+rim)*(.43*overhead+.32*windowBand)*breakUp;
  #endif
  #ifdef ENAMEL
    outgoingLight*=.89+grain.b*.068;
    // Warm highlights under the shoulder of every rib and along the
    // wall opposite the windows. The frame casings use local coordinates.
    float acrossPlate=glow(abs(local.y-2.03+ray.y*.92),.119);
    float mullion=glow(abs(fract(.94*local.x+.89*ray.x)-.5),.074);
    outgoingLight+=uWarm*acrossPlate*(.051+.16*mullion)*(.64+.36*diffuseColor.r);
    // Narrow softbox reflections give porcelain curved edges a highlight
    // even when the studio environment is blurred by surface roughness.
    float softbox=glow(abs(horizon-.025+.013*grain.b),.019);
    float stripe=glow(abs(ray.x+.73+.022*grain.g),.021);
    outgoingLight+=uWarm*(softbox*.16+stripe*.28)*(.4+rim);
    outgoingLight+=vec3(.54,.65,.79)*glow(abs(ray.y-.725),.036)*uWarm.r*.38;
    outgoingLight+=uWarm*(.081+.41*rim)*(overhead+windowBand*.64)*breakUp;
    outgoingLight+=vec3(.13,.15,.18)*rim*rim*uWarm.r;
  #endif
  #ifdef UPHOLSTERY
    outgoingLight*=.84+.18*toe+.18*grain.r;
    outgoingLight+=diffuseColor.rgb*uWarm*rim*.76;
  #endif
  #ifndef DECK
    outgoingLight*=.62+.38*toe;
    if(part.w==${surface.arch}.){
      float crown=length(vec2(max(0.,ax-2.055),max(0.,local.y-3.05)));
      float groove=abs(crown-.489);
      float line=length(vec2(groove,abs(abs(local.z)-.155)));
      float y=local.y;
      float edgeShade=glow(abs(crown-.67),.017)+.72*glow(abs(crown-.93),.012);
      // Preserve the painted reveal between hot lens and enamel.
      if(crown>.51 && crown<.665 && y>.64){
        outgoingLight=outgoingLight*.63+diffuseColor.rgb*uWarm.r*.25;
      }
      float moulding=smoothstep(.69,.75,crown)*(1.-smoothstep(.88,.94,crown));
      outgoingLight*=1.-edgeShade*.64;
      outgoingLight*=.79+.21*moulding;
      outgoingLight+=uWarm*glow(abs(crown-.87),.026)*.088;
      outgoingLight+=uWarm*(1.46*glow(line,.012)+.034*glow(line,.055))*smoothstep(3.,3.09,y);
      float base=length(vec3(max(abs(ax-2.76)-.101,0.),y-.133,local.z-.218));
      outgoingLight+=uWarm*(1.18*glow(base,.052)+.078*glow(base,.21));
      // Highlight follows the outer radius of the pressure frame.
      float ridge=glow(abs(crown-.815+ray.y*.042),.008);
      outgoingLight+=uWarm*.52*ridge*(.65+.35*cos(ax*6.));
      float notch=glow(min(abs(crown-.904),abs(crown-.704)),.005);
      outgoingLight+=uWarm*.19*notch;
      float crest=glow(abs(local.y-3.59),.046)*(1.-smoothstep(2.13,2.42,ax));
      outgoingLight+=uWarm*crest*.072;
      outgoingLight*=.86+.14*smoothstep(.64,.83,crown);
      outgoingLight*=1.-.44*glow(abs(crown-.729),.037);
    }
    if(part.w==${surface.panel}.){
      float surround=length(vec2(max(ax-.764,0.),max(local.y-2.28,0.)));
      outgoingLight*=1.-.48*glow(abs(surround-.601),.042)-.31*glow(abs(surround-.344),.033);
      outgoingLight+=uWarm*.44*glow(length(vec2(max(0.,ax-.31),local.y-2.61)),.072);
      float line=abs(local.y-2.63);
      float side=glow(abs(ax-1.47),.069);
      outgoingLight*=1.-.26*side*glow(local.y-1.38,.29);
      outgoingLight+=uWarm*.105*glow(abs(local.y-2.83),.105)*smoothstep(.78,1.31,ax);
      outgoingLight*=1.-.52*glow(line,.007)*smoothstep(1.28,1.36,ax);
      outgoingLight+=uWarm*.29*glow(abs(surround-.552),.009);
      float reader=distance(local.xy,vec2(1.57,1.407));
      outgoingLight+=vec3(.018,.54,.097)*glow(reader,.048);
    }
    if(part.w==${surface.door}.){
      float pane=length(vec2(ax,max(abs(local.y-1.41)-.53,0.)));
      outgoingLight*=.64+.33*smoothstep(0.,.26,.5-ax);
      outgoingLight+=uWarm*.26*glow(abs(pane-.159),.017);
      if(pane<.15 && abs(local.z)>.122){
        float band=glow(abs(local.y-1.75),.057)+glow(abs(local.y-1.02),.043);
        float glint=glow(abs(local.x+.09-.032*ray.z),.018);
        outgoingLight=vec3(.016,.01,.006)+uWarm*(.078+band*1.33+.30*glint+.067*cos(local.x*32.+ray.z*5.));
      }
    }
    if(part.w==${surface.window}.){
      float sill=glow(abs(local.y-.245),.009);
      outgoingLight+=uWarm*.26*sill;
      outgoingLight+=uWarm*.28*glow(abs(local.y-3.804),.025);
    }
    if(part.w==${surface.seat}.){
      float seamShade=abs(fract((local.x+1.126)/.697)-.5);
      if(local.x<.61 && local.y<1.09){
        outgoingLight*=.83-.31*glow(seamShade,.064);
        outgoingLight+=uWarm*.15*glow(abs(local.y-.52),.019)*smoothstep(.2,.37,local.z);
      }
      float crevice=glow(abs(local.y-.57),.048)*(1.-smoothstep(-.08,.2,local.z));
      outgoingLight*=1.-.41*crevice;
      outgoingLight+=uWarm*.37*glow(distance(local.xy,vec2(1.135,.133)),.077);
      #ifdef SKYLIGHT
        if(local.y<.37 && local.x<.61 && local.y>.15) {
          float oak=texture2D(uBrush,vec2(local.y*.052,local.x*.75)).g;
          outgoingLight*=vec3(1.,.88,.75)*(.68+.65*oak);
        }
      #endif
      if(local.y>1.16 && diffuseColor.g>diffuseColor.r){
         outgoingLight*=.52+.71*smoothstep(1.31,2.25,local.y);
         outgoingLight+=vec3(.39,.21,.012)*rim*uWarm.r*smoothstep(1.4,2.3,local.y);
      }
    }
    if(part.w==${surface.ceiling}.){
      #ifdef ORBITAL
        float lamp=abs(length(local.xz)-1.035);
      #else
        float lamp=length(max(abs(local.xz)-vec2(1.02,.244),0.));
      #endif
      #ifndef SKYLIGHT
        outgoingLight+=uWarm*(.46*glow(lamp,.042)+.036*glow(lamp,.32));
      #endif
    }
  #endif
  #ifdef GALLERY
    float room=1.-smoothstep(3.,3.28,x);
    float roomY=p.y;
    #ifdef DECK
      roomY=local.y;
    #endif
    float upper=glow(roomY-3.54,.48);
    float lining=glow(x-2.83,.21);
    outgoingLight+=uWarm*.15*upper*lining*glow(centre,.56);
    #ifdef ORBITAL
      // Brass wall flutes and table lamps catch the pendant rings.
      float brassGlint=glow(p.y-1.54,.26)*glow(abs(centre-1.09),.48);
      outgoingLight+=uWarm*brassGlint*(.27+.64*rim)*smoothstep(2.12,2.69,x);
    #endif
    float baseShade=glow(seam,.29)*glow(abs(x-2.76),.44);
    float corner=glow(2.94-x,.19)*glow(p.y,.3);
    outgoingLight*=1.-room*(.54*baseShade+.34*corner+.18*glow(seam,.14));
    float pool=glow(centre,1.14)*glow(x,2.4);
    outgoingLight+=uWarm*(.037+.128*pool)*diffuseColor.rgb*room;
    #ifdef SUNLIT
      // Project the mullions and sill onto the floor and far wall. The
      // penumbra grows with distance from the left glazing.
      float across=clamp(p.x+2.96,0.,6.);
      float beam=p.z-.56*across;
      float blur=.014+.015*across;
      float split=abs(fract(beam+.5)-.5);
      float post=abs(mod(beam,4.)-2.);
      float sill=roomY+across*.42;
      float light=smoothstep(.012,.065+blur,split)*smoothstep(.18,.24+blur,post)
        *smoothstep(.18,.27+blur,sill)*(1.-smoothstep(3.43,3.8,sill));
      float incident=light*room;
      #ifdef SKYLIGHT
        float canopy=texture2D(uBrush,p.xz*vec2(.082,.14)).b;
        incident*=.63+.55*smoothstep(.39,.54,canopy);
      #endif
      outgoingLight*=1.-.28*room+uSun*incident*.81;
      outgoingLight+=uSun*incident*(.026+.115*diffuseColor.rgb);
    #endif
  #endif
  #ifdef DECK
    if(abs(local.y)<.004 && n.y>.8){
      float rail=abs(ax-1.72);
      float joint=min(abs(fract(local.z+.5)-.5),ax);
      float rough=texture2D(uBrush,local.xz*1.58).b-.5;
      float grit=rough*.55+brush*.42;
      float tile=cos(floor(local.z)*73.4+sign(local.x)*3.1);
      vec3 plate=outgoingLight*(.61+grit*.32+tile*.035);
      float channel=abs(ax-2.76);
      float base=abs(abs(local.z)-1.56);
      #ifdef REFLECT_DECK
        vec4 projected=uFloorMatrix*vec4(p,1.);
        vec2 uv=projected.xy/projected.w*.5+.5;
        vec2 ripple=vec2(brush*.003,grit*.013);
        vec3 mirror=textureLod(uFloor,uv+ripple,2.29+rough*.67).rgb;
        // The last capture may no longer cover the edge of a turning view.
        vec2 border=min(uv,1.-uv);
        float sameLevel=1.-smoothstep(.015,.26,abs(p.y-uFloorLevel));
        float coverage=sameLevel*smoothstep(0.,.044,min(border.x,border.y))*step(.01,projected.w);
        plate=mix(plate,mirror,coverage*(.081+.19*rim));
        plate+=uWarm*(.56*glow(channel,.094)*glow(base,.38)+.042*glow(centre,.68)*glow(x,1.4));
        #ifdef SUNLIT
          float glint=glow(ray.x+.46+grit*.085,.256);
          plate*=vec3(.64,.76,.91)+.17*incident;
          plate+=uSun*incident*(.022+glint*.478)*(.85+grit*.58);
          float scatter=glow(ray.x+.18+grit*.042,.088);
          plate+=uSun*scatter*incident*.192*smoothstep(.22,.74,rim);
          vec3 projectedPilot=(uPilotMatrix*vec4(p,1.)).xyz*.5+.5;
          float occlusion=1.-textureLod(uPilotMap,projectedPilot.xy,1.45).r;
          plate*=1.-sameLevel*uPilotWeight*incident*min(.66,occlusion*1.04);
        #endif
        #ifdef ORBITAL
          plate*=.67;
          plate+=vec3(.011,.026,.067)*glow(x-2.,.99)*uWarm.r;
        #endif
      #else
        float pool=glow(abs(local.x+ray.x*1.6+grit*.164)-.94,.119);
        plate*=.98;
        plate+=uWarm*(.22*pool*glow(centre,1.64)+.48*glow(channel,.067)*glow(base,.27));
      #endif
      plate*=.21+.79*smoothstep(.003,.014,joint);
      plate+=uWarm*.09*glow(abs(joint-.019),.005);
      plate+=vec3(.16,.18,.21)*rim*grain.g*.19*uWarm.r;
      // The rectangular roof lamps (or circular pendants) leave soft
      // vertical highlights, broken by the brushing on each plate.
      #ifdef REFLECT_DECK
        float shine=glow(abs(p.x+ray.x*1.1+grit*.12)-.83,.106);
        plate+=uWarm*(.049+.16*rim)*shine*glow(centre,.98);
        plate+=uWarm*.53*glow(channel,.074)*glow(abs(abs(local.z)-1.44),.21);
      #endif
      plate+=uRail*(.35*glow(rail,.065)+.036*glow(rail,.16));
      outgoingLight=plate;
    }
  #endif
#endif
`;
