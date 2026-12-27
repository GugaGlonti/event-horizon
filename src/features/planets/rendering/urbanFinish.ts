import type { MeshStandardMaterial } from 'three';
import { skin, type UrbanSite } from './urbanBuildings';

type Shader = Parameters<MeshStandardMaterial['onBeforeCompile']>[0];

// Local metres keep the scale of doors, mullions and floor slabs independent
// of the size and orientation of the lot. The same finish is used on proxies.
export function urbanFinish(shader: Shader, site: UrbanSite) {
  shader.vertexShader =
    'attribute float skin; varying float vSkin;\n' +
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin=skin;');
  const rime = site === 'rime',
    haven = site === 'haven';
  shader.fragmentShader =
    'varying float vSkin;\n' +
    shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float wall=1.-smoothstep(.38,.77,abs(vFacadeNormal.y));
float across=abs(vFacadeNormal.x)>abs(vFacadeNormal.z)?vFacade.z:vFacade.x;
float level=vFacade.y+.5*vDimensions.y;
float heightRatio=clamp(level/vDimensions.y,0.,1.);
float section=round(vSkin);
float seed=fract(vDimensions.x*.197+vDimensions.y*.331);
float pixel=max(fwidth(across),fwidth(level));
float nearFade=1.-smoothstep(.9,4.2,pixel);
float aa=clamp(pixel*.12,.008,.18);
float rooms=wall*float(section==${skin.rooms}.);
float lobby=wall*float(section==${skin.lobby}.);
float shutters=wall*float(section==${skin.shutter}.);
float planting=float(section==${skin.plant}.);
float luminous=wall*float(section==${skin.strip}.);
float panels=float(section==${skin.collector}.);
float top=smoothstep(.55,.93,vFacadeNormal.y);
float storey=${rime ? '5.8' : haven ? '5.' : '5.3'};
vec2 grid=vec2(across/(${rime ? '4.2' : '3.8'}+seed*.8),level/storey);
vec2 unit=abs(fract(grid)-.5);
float reveals=1.-smoothstep(.082,.44,fract(grid.y));
float transom=max(panelLine(level,storey*.33333,.028),panelLine(across,1.56,.028));
float glazingBar=max(panelLine(across,1.82,.023),panelLine(level,2.52,.022));
float thin=1.-smoothstep(.16,.42,pixel);
float floorPlate=1.-smoothstep(.31-aa,.365+aa,unit.y);
float bays=1.-smoothstep(.39-aa,.461+aa,unit.x);
float uprights=panelLine(across,14.,${site === 'helios' ? '.069' : '.024'});
float ribbon=rooms*floorPlate*bays*(1.-uprights);
float windows=mix(rooms*${haven ? '.62' : '.45'}+lobby*.84,ribbon+lobby*bays,nearFade);
float tiles=max(panelLine(across,6.,.013),panelLine(level,4.,.012));
float metal=max(panelLine(vFacade.x,2.1,.035),panelLine(vFacade.z,1.3,.048));
float floorSeed=fract(sin(dot(floor(grid),vec2(13.13,71.73))+seed*92.)*354.81);
float sun=mix(.22,.96,smoothstep(.03,.94,heightRatio));
float blind=step(.73,floorSeed)*step(unit.y,.25)*thin;
vec3 reflection=mix(vec3(.019,.032,.044),${haven ? 'vec3(.081,.29,.26)' : rime ? 'vec3(.148,.224,.358)' : 'vec3(.125,.24,.307)'},sun);
reflection*=1.+(floorSeed-.52)*.64*nearFade;
reflection+=vec3(.131,.082,.041)*blind;
float frames=rooms*uprights;
float mullion=max(transom*lobby,glazingBar*rooms*.67);
float sideLight=clamp(.65+.35*dot(vFacadeNormal.xz,vec2(.75,.66)),.2,1.);
reflection*=sideLight*(.72+.28*fract(grid.y)*nearFade);
reflection*=1.-mullion*.74;
float awning=1.-smoothstep(.07,.38,1.-fract(grid.y));
reflection*=1.-awning*nearFade*.37;
vec3 base=diffuseColor.rgb;
base*=1.-tiles*.19*wall-top*metal*.13;
base*=.61+.39*smoothstep(.01,.42,heightRatio);
base*=1.-rooms*nearFade*reveals*.17;
base*=1.-lobby*nearFade*panelLine(across,1.56,.037)*.55;
base=mix(base,vec3(.965,.725,.436),.49*frames);
base=mix(base,reflection,windows);
float planks=panelLine(level,.67,.092);
base=mix(base,vec3(.124,.171,.207)*(1.-planks*.64),shutters);
base*=1.-panels*metal*.37;
base*=1.+planting*(.27*sin(vFacade.x*2.1)*cos(vFacade.z*1.78)+.17*floorSeed)*nearFade;
diffuseColor.rgb=base;
`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
float power=circuitPower(vCircuit);
float dusk=uCityNight;
float occupied=mix(.47,step(.34,floorSeed),nearFade);
float skyline=mix(.37,1.,smoothstep(.13,.21,fract(grid.y)));
float nearLight=(.52+.42*fract(grid.y)+.18*floorSeed)*skyline*(1.-mullion*.87);
float warm=windows*occupied*mix(.68,nearLight,nearFade);
vec3 lantern=mix(vec3(1.,.452,.124),districtLight(vCircuit),.16);
if(vCircuit>3.5 && vCircuit<4.5)lantern=mix(lantern,vec3(1.,.136,.064),uFaction*.78);
float rim=pow(1.-min(1.,abs(dot(normal,normalize(vViewPosition)))),3.);
float glint=panelLine(level,storey,.025);
float crown=rooms*glint*smoothstep(.78,.93,heightRatio);
totalEmissiveRadiance+=power*lantern*(warm*(${rime ? '.165' : '.048'}+dusk*1.89)+luminous*(.51+1.67*dusk)+crown*.62+lobby*.052+thin*lobby*(1.-mullion)*(.075+.08*floorSeed));
totalEmissiveRadiance+=vec3(1.,.089,.015)*(1.-power)*luminous*.11;
totalEmissiveRadiance+=(base*vec3(.29,.295,.316)+windows*(.33*reflection+rim*vec3(.18,.28,.37)))*(1.-.938*dusk);
`,
      );
}
