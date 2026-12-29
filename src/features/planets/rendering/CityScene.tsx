import { useFrame } from '@react-three/fiber';
import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  BoxGeometry,
  type BufferGeometry,
  CircleGeometry,
  Color,
  DataTexture,
  type Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  type MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  RGBAFormat,
  type ShaderMaterial,
  Vector3,
} from 'three';
import type { BuildingInstance } from '@/engine/planetary/buildingTemplates';
import { selectCityBlocks } from '@/engine/planetary/cityLayout';
import { hasMarina } from '@/engine/planetary/cityPlan';
import { destroyed } from '@/engine/planetary/cityState';
import { bodyRotation, surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import {
  ENVIRONMENT_ART,
  type EnvironmentArt,
  environmentArt,
} from '@/engine/planetary/environmentArt';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import { foundationRadius } from '@/engine/planetary/foundations';
import { urbanPlan } from '@/engine/planetary/urbanPlan';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
import { traceRendering } from '@/engine/rendering/renderDiagnostics';
import {
  focalPixels,
  projectedRadius,
  smoothLod as smoothRange,
} from '@/engine/rendering/renderLod';
import { lightSurface } from '@/engine/rendering/surfaceLighting';
import { terminalAt } from '@/engine/stations/pelagosTerminals';
import { rime } from '@/engine/stations/rime';
import { stationPose } from '@/engine/stations/stationGeometry';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { FlightSession } from '@/features/flight/FlightSession';
import { SurfaceInspectionContext } from '@/features/planets/rendering/surfaceInspection';
import { RimeSurvey } from '@/features/stations/RimeSurvey';
import { TerminalScene } from '@/features/stations/TerminalScene';
import { useRotationEnabled } from '@/hooks/useRotationEnabled';
import { useSceneStore } from '@/stores/sceneStore';
import { BUILDING_TEMPLATES, createBuildingGeometry } from './buildingGeometry';
import { CityFootprint } from './CityFootprint';
import { Marina, ParkRows, PavingGeometry, ScorchedLots } from './CityLandscape';
import { CityLights, type GridLighting } from './CityLights';
import { cityCircuits, districtCircuit, gridDrill, gridSupply } from './cityCircuits';
import { cityConstruction, disposeConstruction, roadMatrix } from './cityConstruction';
import { CityGlow, populateGlow, updateGlow } from './cityGlow';
import { cityShadowFragment, cityShadowVertex, finishCityGround } from './cityGround';
import { cityInRange, DistrictResidency, occupiedDistricts } from './districtResidency';
import { instanceSelection } from './inspectionInstances';
import type { PlanetGeneration } from './PlanetGeneration';
import type { CityRenderLayout } from './planetGenerationJobs';
import { createAnchorLighting } from './stellarLighting';
import { UrbanDistrict } from './UrbanDistrict';
import { UrbanTransit } from './UrbanTransit';
import { urbanSite } from './urbanBuildings';
import { urbanFinish } from './urbanFinish';
import { reserveVisualBytes, visualMetrics } from './visualBudget';

const palettes = {
  towers: '#b2b5a8',
  domes: '#c4a37b',
  habitats: '#b4c8ce',
  industrial: '#96918a',
  modules: '#a0a4a8',
};
type Kit = Map<string, BufferGeometry>;
function kitKey(city: SettlementDefinition) {
  return urbanSite(city.id) ?? city.style;
}
function kitGeometry(kit: Kit, key: string) {
  const geometry = kit.get(key);
  if (!geometry) throw new Error(`Missing building geometry: ${key}`);
  return geometry;
}
function BuildingBatch({
  capacity,
  buildings,
  city,
  session,
  geometry,
  art,
  representation,
  districtWeights,
  grid,
}: {
  capacity: number;
  buildings: readonly BuildingInstance[];
  city: SettlementDefinition;
  session: FlightSession;
  geometry: BufferGeometry;
  art: EnvironmentArt;
  representation: 'upgrade' | 'underlay';
  districtWeights: ReadonlyMap<string, number>;
  grid: GridLighting;
}) {
  const mesh = useRef<InstancedMesh>(null),
    material = useRef<MeshStandardMaterial>(null);
  const palette = ENVIRONMENT_ART[art];
  const light = useContext(FlightLightingContext);
  const hangar = buildings[0]?.template === 'hangar';
  const site = geometry.hasAttribute('skin') ? urbanSite(city.id) : undefined;
  const observer = useContext(SurfaceInspectionContext);
  const selectedMode = useSceneStore((state) => state.labDebugMode);
  const debug =
    import.meta.env.DEV &&
    (selectedMode ?? new URLSearchParams(location.search).get('environmentDebug')) === 'city-lod';
  const appearance = useMemo(
    () => ({
      scale: { value: 1 },
      range: { value: 0 },
      detail: { value: 0 },
    }),
    [],
  );
  const inspection = import.meta.env.DEV && session.realm.metadata.id === 'structure-lab';
  const mask = useMemo(() => (inspection ? instanceSelection([]) : null), [inspection]);
  useLayoutEffect(() => {
    if (mask)
      mask.ids = buildings.map((b) => (b.template === 'observatory' ? 'helios-observatory' : b.id));
  }, [buildings, mask]);
  const district = useMemo(() => {
    const bytes = new Uint8Array(capacity * 4);
    const texture = new DataTexture(bytes, capacity, 1, RGBAFormat);
    return { bytes, texture, filter: { value: 0 } };
  }, [capacity]);
  const accent = useMemo(() => ({ value: new Color(palette.trim) }), [palette]);
  const planting = useMemo(() => ({ value: new Color(palette.canopy) }), [palette]);
  useLayoutEffect(() => {
    const object = mesh.current;
    if (!object) return;
    const matrix = new Matrix4(),
      p = new Vector3(),
      q = new Quaternion(),
      scale = new Vector3(),
      color = new Color(),
      paint = new Color(palette.construction),
      roofTrim = new Color(palette.trim);
    buildings.forEach((building, i) => {
      matrix.compose(
        p.fromArray(building.center),
        q.fromArray(building.orientation ?? [0, 0, 0, 1]),
        scale.fromArray(building.size),
      );
      object.setMatrixAt(i, matrix);
      object.setColorAt(
        i,
        site
          ? color
              .setRGB(1, 0.964 + building.variant * 0.006, 0.935 + building.variant * 0.009)
              .multiplyScalar(0.92 + building.variant * 0.018)
          : color
              .set(
                building.districtId === 'industry'
                  ? '#d59051'
                  : building.districtId === 'research'
                    ? '#74c5c8'
                    : building.districtId === 'civic'
                      ? '#d6f1f0'
                      : palettes[city.style],
              )
              .lerp(paint, 0.26)
              .lerp(roofTrim, building.landmark ? 0.3 : building.variant * 0.052)
              .multiplyScalar(0.87 + building.variant * 0.035),
      );
    });
    object.instanceMatrix.needsUpdate = true;
    if (object.instanceColor) object.instanceColor.needsUpdate = true;
    object.count = buildings.length;
    object.computeBoundingSphere();
    return light?.visibility.mount(
      object,
      `${city.id}/${buildings[0]?.template}/${representation}`,
      district.texture,
    );
  }, [buildings, city, palette, site, light, representation, district]);
  useEffect(() => {
    const object = mesh.current,
      ownedMaterial = material.current;
    const release = reserveVisualBytes(capacity * (19 * 4 + 4));
    return () => {
      object?.dispose();
      ownedMaterial?.dispose();
      district.texture.dispose();
      release?.();
    };
  }, [district, capacity]);
  useFrame(({ camera, size }) => {
    if (!mesh.current || !(camera instanceof PerspectiveCamera)) return;
    const distance =
      session.renderWorld.positions
        .get(city.id)
        ?.distanceTo(observer?.position ?? session.viewerPosition) ?? Infinity;
    appearance.scale.value = focalPixels(size.height, camera.projectionMatrix.elements[5]);
    {
      let changed = false;
      for (let i = 0; i < buildings.length; i++) {
        const building = buildings[i];
        if (!building) continue;
        const weight =
          building.landmark || building.blockId.startsWith('spaceport-')
            ? 1
            : (districtWeights.get(building.blockId) ?? 0);
        const byte = Math.round(weight * 255);
        const index = i * 4;
        const circuit = districtCircuit(building.districtId);
        if (district.bytes[index] !== byte || district.bytes[index + 1] !== circuit) {
          district.bytes[index] = byte;
          district.bytes[index + 1] = circuit;
          changed = true;
        }
      }
      if (changed) district.texture.needsUpdate = true;
    }
    appearance.range.value = 1 - smoothRange(68000, 104000, distance);
    const quality = useSceneStore.getState().graphics.cityDetail;
    appearance.detail.value = 1 - smoothRange(10500, 16700, distance / quality);
    mesh.current.visible =
      appearance.range.value > 0 && (representation !== 'upgrade' || appearance.detail.value > 0);
  });
  return (
    <instancedMesh
      ref={mesh}
      args={[geometry, undefined, capacity]}
      dispose={null}
      userData={inspection ? { districtFilter: district.filter, mask } : {}}
    >
      <meshStandardMaterial
        ref={material}
        color="#ffffff"
        vertexColors={geometry.hasAttribute('color')}
        roughness={0.85}
        metalness={0.08}
        onBeforeCompile={(shader) => {
          lightSurface(shader, grid.incident);
          if (inspection) {
            mask?.compile(shader);
            shader.uniforms.uInspectionDistrict = district.filter;
            shader.fragmentShader =
              'uniform float uInspectionDistrict;\n' +
              shader.fragmentShader.replace(
                '#include <clipping_planes_fragment>',
                `#include <clipping_planes_fragment>
              if(uInspectionDistrict>0. && abs(vCircuit-uInspectionDistrict)>.5)discard;`,
              );
          }
          shader.uniforms.uCityNight = grid.night;
          shader.uniforms.uSupply = grid.supply;
          shader.uniforms.uFaction = grid.faction;
          shader.uniforms.uCityScale = appearance.scale;
          shader.uniforms.uCityRange = appearance.range;
          shader.uniforms.uCityDetail = appearance.detail;
          shader.uniforms.uDistrict = { value: district.texture };
          shader.uniforms.uCityPaint = accent;
          shader.uniforms.uPlanting = planting;
          shader.vertexShader = shader.vertexShader
            .replace(
              '#include <common>',
              '#include <common>\nuniform float uCityScale; uniform sampler2D uDistrict; varying float vCityPixels,vDistrict,vCircuit; varying vec3 vFacade,vFacadeNormal,vDimensions;',
            )
            .replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
vFacadeNormal=normal;
vec3 cityCenter=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
vec3 citySize=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
vDimensions=citySize;
vFacade=transformed*citySize;
vCityPixels=uCityScale*max(citySize.y,max(citySize.x,citySize.z)*.55)/max(1.,length(cityCenter-cameraPosition));
vec2 record=texelFetch(uDistrict,ivec2(gl_InstanceID,0),0).rg;
vDistrict=record.r;
vCircuit=round(record.g*255.);`,
            );
          shader.fragmentShader = shader.fragmentShader
            .replace(
              '#include <common>',
              `#include <common>
${cityCircuits}
uniform float uCityNight,uCityRange,uCityDetail,uFaction;
varying float vCityPixels,vDistrict,vCircuit;
uniform vec3 uCityPaint,uPlanting;
varying vec3 vFacade,vFacadeNormal,vDimensions;
float panelLine(float coordinate,float interval,float width){
  float pos=coordinate/interval;
  float aa=clamp(fwidth(pos),.001,.48);
  float edge=min(fract(pos),1.-fract(pos));
  return (1.-smoothstep(width-aa,width+aa,edge))*(1.-smoothstep(.20,.45,aa));
}`,
            )
            .replace(
              '#include <alphatest_fragment>',
              `#include <alphatest_fragment>
float coverage=uCityRange*smoothstep(.72,1.9,vCityPixels);
float detail=vDistrict*uCityDetail*smoothstep(8.,24.,vCityPixels);
float mask=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
if(mask>=coverage) discard;
${representation === 'upgrade' ? 'if(mask>=detail) discard;' : representation === 'underlay' ? 'if(mask<detail) discard;' : ''}
`,
            );
          if (site && !debug) {
            urbanFinish(shader, site);
            return;
          }
          shader.fragmentShader = shader.fragmentShader
            .replace(
              '#include <color_fragment>',
              `#include <color_fragment>
float roof=smoothstep(.55,.82,vFacadeNormal.y);
float wall=1.-smoothstep(.52,.81,abs(vFacadeNormal.y));
float across=abs(vFacadeNormal.x)>.5?vFacade.z:vFacade.x;
float first=panelLine(across,6.,.036), second=panelLine(vFacade.y,4.4,.045);
float joints=max(first,second)*wall;
float roofing=max(panelLine(vFacade.x,6.8,.051),panelLine(vFacade.z,6.8,.051))*roof;
float windowAA=clamp(fwidth(across)*.18,.004,.24);
float column=smoothstep(.21-windowAA,.21+windowAA,fract(across/5.))
  *(1.-smoothstep(.82-windowAA,.82+windowAA,fract(across/5.)));
float row=smoothstep(.34,.44,fract(vFacade.y/6.))*(1.-smoothstep(.69,.78,fract(vFacade.y/6.)));
float windowArea=wall*row*column*(1.-smoothstep(.14,.24,windowAA));
float section=floor(across/11.9)+floor(vFacade.y/12.3)*19.;
float pixel=max(fwidth(vFacade.y),fwidth(across));
float anodize=mix(1.,.80+.23*fract(sin(section*21.78)*349.7),1.-smoothstep(2.,6.,pixel));
float trimBand=roof*panelLine(vFacade.x,21.,.12) + wall*panelLine(vFacade.y,12.,.11);
float planter=roof * smoothstep(.63,.74,fract(vFacade.x/24.)) *
  (1.-smoothstep(.88,.96,fract(vFacade.x/24.))) * smoothstep(.49,.70,fract(vFacade.z/14.));
diffuseColor.rgb*=anodize*(1.-joints*.23-roofing*.20);
diffuseColor.rgb=mix(diffuseColor.rgb,uCityPaint,min(.68,trimBand*.60));
${debug ? `diffuseColor.rgb=vec3(${representation === 'upgrade' ? '.16,.74,.34' : representation === 'underlay' ? '.92,.57,.22' : '.22,.46,.88'});` : ''}
diffuseColor.rgb=mix(diffuseColor.rgb,uPlanting,planter*.68);
float storey=clamp(vFacade.y/vDimensions.y+.5,0.,1.);
float tower=smoothstep(56.,132.,vDimensions.y);
float levels=1.-smoothstep(1.2,6.,pixel);
float band=mix(.55,smoothstep(.15,.26,fract(storey*round(vDimensions.y/8.))),levels);
float glass=wall*mix(.21,.98,tower)*band;
float tone=fract(vDimensions.x*.197+vDimensions.y*.331);
vec3 sky=mix(vec3(.11,.33,.41),vec3(.34,.45,.57),tone);
vec3 pane=mix(vec3(.009,.027,.059),sky,pow(storey,1.3));
float frame=wall*panelLine(across,18.,.065);
glass*=1.-frame*.93;
float gallery=wall*panelLine(vFacade.y,35.,.047);
pane*=1.-gallery*.64;
diffuseColor.rgb=mix(diffuseColor.rgb,pane,glass);
diffuseColor.rgb*=.5+storey*.65;
float spine=wall*panelLine(across,28.,.038);
diffuseColor.rgb+=spine*vec3(.12,.17,.18);
vec2 top=abs(vFacade.xz/vDimensions.xz);
float family=fract(vDimensions.x*.197+vDimensions.y*.331);
float solarPanel=step(.73,family)*roof*(1.-smoothstep(.2,.26,top.y))*smoothstep(.04,.08,top.x)*(1.-smoothstep(.31,.36,top.x));
float terrace=step(family,.32)*roof*(1.-smoothstep(.26,.32,max(top.x,top.y)));
float service=step(.32,family)*step(family,.73)*roof;
float helipad=service*(1.-smoothstep(.014,.028,abs(length(top)-.26)));
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.21,.115),terrace*.84);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.12,.17,.22),service*.77);
diffuseColor.rgb+=vec3(.62,.44,.17)*helipad;
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.048,.125,.192),.84*solarPanel);
diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.39,.58,.75),windowArea*.68);
${
  hangar
    ? `
vec2 opening=vec2(abs(across)/vDimensions.x,storey);
float entrance=step(.99,abs(vFacadeNormal.z))*step(opening.x,.395)*step(opening.y,.62);
float rim=max(step(.363,opening.x),step(.573,opening.y));
float hazard=step(.48,fract((across+vFacade.y)/8.));
vec3 shutter=vec3(.064,.12,.17)*(1.-panelLine(vFacade.y,3.,.12)*.65);
diffuseColor.rgb=mix(diffuseColor.rgb,mix(shutter,mix(vec3(.04),vec3(.9,.48,.08),hazard),rim),entrance);
`
    : ''
}`,
            )
            .replace(
              '#include <emissivemap_fragment>',
              `#include <emissivemap_fragment>
float power=circuitPower(vCircuit);
float floorIndex=floor(vFacade.y/6.);
float seed=tone*367.;
float occupied=step(.38,fract(sin(floorIndex*12.+floor(across/5.)*31.+seed)*437.));
float office=step(.26,fract(sin(floorIndex+seed)*431.));
float farPane=wall*mix(.015,.033,tower);
float skyline=step(.49,fract(sin(floor(across/13.)*41.+floor(vFacade.y/10.)*7.+seed)*213.));
float groups=wall*skyline*(.08+.07*office)*smoothstep(.55,1.52,pixel);
farPane=mix(groups,farPane,smoothstep(3.,7.,pixel));
float nearPane=wall*row*column*occupied*office;
${hangar ? 'nearPane*=1.-entrance;farPane*=1.-entrance;' : ''}
float windows=mix(nearPane,farPane,smoothstep(1.05,2.4,pixel));
vec3 lamp=districtLight(vCircuit);
vec3 trim=mix(lamp,vec3(.09,.84,1.),tower*.84);
if(vCircuit>3.5 && vCircuit<4.5)trim=mix(trim,vec3(1.,.12,.26),uFaction);
float crown=wall*smoothstep(.885,.9,storey)*(1.-smoothstep(.918,.935,storey));
float lit=uCityNight*power;
totalEmissiveRadiance+=lamp*windows*(.012*power+lit*1.65);
totalEmissiveRadiance+=mix(vec3(.17,.61,.90),trim,uCityNight)*crown*(.15+.64*tower)*power;

totalEmissiveRadiance+=lit*trim*(gallery*.09+spine*.09+helipad*.7);
totalEmissiveRadiance+=uCityNight*(1.-power)*vec3(.4,.032,.006)*crown*.22;`,
            );
        }}
        customProgramCacheKey={() =>
          `city-facade/${representation}/${Number(debug)}/${hangar}/${site}/${inspection}`
        }
      />
    </instancedMesh>
  );
}
function City({
  body,
  city,
  session,
  kit,
  allowDetail,
  generation,
}: {
  body: CelestialDefinition;
  city: SettlementDefinition;
  session: FlightSession;
  kit: Kit;
  allowDetail: boolean;
  generation: PlanetGeneration;
}) {
  const root = useRef<Group>(null),
    roads = useRef<InstancedMesh>(null),
    shadows = useRef<InstancedMesh>(null),
    shadowPaint = useRef<ShaderMaterial>(null),
    footprint = useRef<ShaderMaterial>(null);
  const [active, setActive] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [intact, setLayout] = useState<CityRenderLayout | null>(null);
  const inspection = useContext(SurfaceInspectionContext);
  const [districts] = useState(() => new DistrictResidency());
  const roadPaint = useRef<MeshStandardMaterial>(null);
  const pavementPaint = useRef<MeshStandardMaterial>(null);
  const art = environmentArt(body);

  const scratch = useMemo(() => {
    const frame = tangentFrame(surfaceDirection(city.latitude, city.longitude));
    return {
      position: new Vector3(),
      rotation: new Quaternion(),
      local: surfaceDirection(city.latitude, city.longitude),
      frame: new Quaternion(frame.x, frame.y, frame.z, frame.w),
      sun: new Vector3(),
      up: new Vector3(),
      pilot: new Vector3(),
      lastPilot: new Vector3(),
      lead: new Vector3(),
      inverse: new Quaternion(),
    };
  }, [city]);
  const animate = useRotationEnabled();
  const source = useContext(CityGlow).get(city);
  // The footprint batch already carries the intact building transforms. Inset the
  // opaque proxy to leave façades and roof trim outside their own occluder.
  const blockShadow = useMemo(() => new BoxGeometry(0.86, 0.95, 0.86), []);
  useEffect(() => () => blockShadow.dispose(), [blockShadow]);
  const daylight = useMemo(() => ({ value: 1 }), []);
  const roofLight = useMemo(() => new Color(), []);
  const viewer = useContext(FlightLightingContext);
  const anchor = useMemo(
    () => createAnchorLighting(session.renderWorld, body.id, viewer),
    [session, body, viewer],
  );
  const grid = useMemo<GridLighting>(
    () => ({
      incident: anchor.light,
      supply: { value: 1 },
      night: { value: 0 },
      time: { value: 0 },
      faction: { value: 0 },
    }),
    [anchor],
  );
  const inspectCity = import.meta.env.DEV && session.realm.metadata.id === 'structure-lab';
  const basin = city.id === 'pelagos-regional-2' ? city.radius * 0.64 : undefined;
  const surveyed = !!city.survey;
  const ground = useMemo(
    () => ({
      road: finishCityGround(true, grid, basin, surveyed),
      lot: finishCityGround(false, grid, basin, surveyed),
      localSun: new Vector3(),
    }),
    [grid, basin, surveyed],
  );
  const roadway = useMemo(() => {
    const geometry = new PlaneGeometry().rotateX(-Math.PI / 2).translate(0, 0.5, 0);
    if (surveyed && basin !== undefined && intact)
      geometry.setAttribute(
        'spansWater',
        new InstancedBufferAttribute(
          Uint8Array.from(intact.roads, (r) => (r.bridge ? 1 : 0)),
          1,
        ),
      );
    return geometry;
  }, [intact, surveyed, basin]);
  useEffect(() => () => roadway.dispose(), [roadway]);
  const outline = useMemo(() => {
    if (city.survey) return null;
    const geometry = new CircleGeometry(city.radius * 0.98, 48),
      positions = geometry.getAttribute('position');
    for (let i = 1; i < positions.count; i++) {
      const x = positions.getX(i),
        y = positions.getY(i),
        angle = Math.atan2(-y, x),
        scale = foundationRadius(city, angle) / city.radius;
      positions.setXY(i, x * scale, y * scale);
    }
    return geometry;
  }, [city]);
  useEffect(() => () => outline?.dispose(), [outline]);
  const station = session.renderWorld.definition.stations?.find(
    (s) => s.id === `${city.id}-spaceport`,
  );
  const terminal = station && terminalAt(station.id);
  const state = station?.cityState;
  const available = useMemo(() => (intact ? gridSupply(intact, state) : 1), [intact, state]);
  const drill =
    session.developerTools && session.scenario?.id === 'capital-blackout' && hasMarina(city);
  const layout = useMemo(
    () =>
      !state || !intact
        ? intact
        : { ...intact, buildings: intact.buildings.filter((b) => !destroyed(state, b.id)) },
    [intact, state],
  );
  useLayoutEffect(() => {
    if (source && city.survey && layout)
      populateGlow(source, city, body.radius + city.elevation, layout);
  }, [source, city, body.radius, layout]);
  const ruins = useMemo(
    () => (state ? intact?.buildings.filter((b) => destroyed(state, b.id)) : undefined),
    [intact, state],
  );
  const roadMask = useMemo(
    () =>
      inspectCity && layout ? instanceSelection(layout.roads.map((_, i) => `street/${i}`)) : null,
    [inspectCity, layout],
  );
  const lots = inspectCity && layout ? layout.paving.sources : null;
  const structure = useMemo(
    () =>
      surveyed && active && intact
        ? cityConstruction(city, intact, inspectCity, grid.incident)
        : null,
    [active, city, intact, inspectCity, surveyed, grid],
  );
  useLayoutEffect(() => {
    if (!structure || !viewer) return;
    const remove: (() => void)[] = [];
    for (const [i, node] of structure.children.entries()) {
      if (!(node instanceof InstancedMesh)) continue;
      const size = node.geometry.index?.count ?? node.geometry.getAttribute('position').count;
      if (size * node.count >= 3 * 4096)
        remove.push(viewer.visibility.mount(node, `${city.id}/construction/${i}`, 'placements'));
    }
    return () => {
      for (const release of remove) release();
    };
  }, [structure, viewer, city]);
  useEffect(() => {
    if (!structure) return;
    const release = reserveVisualBytes(structure.userData.bytes ?? 0);
    return () => {
      disposeConstruction(structure);
      release?.();
    };
  }, [structure]);
  const urban = urbanPlan(city);
  const showLandmark = hasMarina(city) && (!state || layout?.buildings.some((b) => b.landmark));
  const loaded = !!showLandmark;
  useEffect(() => {
    if (layout) return;
    let cancel: (() => void) | undefined;
    const schedule = () => {
      const world = session.renderWorld;
      const distance =
        world.positions.get(city.id)?.distanceTo(inspection?.position ?? session.viewerPosition) ??
        Infinity;
      // Only request remote survey footprints as their planet approaches
      // visibility. Keep the existing shorter horizon for ordinary settlements.
      if (cancel || distance > (city.survey ? body.radius * 8 + 100000 : 170000)) return;
      let failed = false;
      const requested = generation.request(
        `${city.id}/layout`,
        distance < 24000 ? 1.65 : distance > 170000 ? 5 : 3.5,
        city.survey ? { kind: 'city', city, body } : { kind: 'city', city },
        (response) => {
          if (response.result.kind === 'city') setLayout(response.result.layout);
        },
        () => {
          cancel = undefined;
          failed = true;
        },
      );
      if (!failed) cancel = requested;
    };
    schedule();
    const timer = setInterval(schedule, 250);
    return () => {
      clearInterval(timer);
      cancel?.();
    };
  }, [body, city, session, generation, layout, inspection]);
  useEffect(() => {
    if (!layout) return;
    let previous = performance.now();
    const update = () => {
      const now = performance.now();
      const elapsed = Math.min(0.25, (now - previous) / 1000);
      previous = now;
      const world = session.renderWorld,
        center = world.positions.get(city.id),
        distance = center?.distanceTo(inspection?.position ?? session.viewerPosition) ?? Infinity;
      const eyeRadius =
        world.positions.get(body.id)?.distanceTo(inspection?.position ?? session.viewerPosition) ??
        Infinity;
      setActive((previous) => cityInRange(city, body, distance, eyeRadius, previous));
      let next: string[] = [];
      if (distance < 18000 && allowDetail && center) {
        bodyRotation(body, world.time, scratch.rotation).multiply(scratch.frame);
        scratch.inverse.copy(scratch.rotation).invert();
        scratch.pilot
          .copy(inspection?.focus ?? session.viewerPosition)
          .sub(center)
          .applyQuaternion(scratch.inverse);
        next = city.survey
          ? occupiedDistricts(layout, scratch.pilot)
          : selectCityBlocks(layout, scratch.pilot.x, scratch.pilot.z);
        scratch.lead.subVectors(scratch.pilot, scratch.lastPilot);
        scratch.lastPilot.copy(scratch.pilot);
        if (scratch.lead.lengthSq() < 500 ** 2) {
          scratch.lead
            .multiplyScalar(0.55 / Math.max(0.1, elapsed))
            .clampLength(0, 850)
            .add(scratch.pilot);
          const ahead = city.survey
            ? occupiedDistricts(layout, scratch.lead)
            : selectCityBlocks(layout, scratch.lead.x, scratch.lead.z);
          next = [...new Set([...next.slice(0, 9), ...ahead, ...next.slice(9)])].slice(0, 16);
        }
      }
      const resident = districts.update(next, elapsed);
      if (inspection && allowDetail) inspection.blocks = resident;
      setSelected((old) =>
        old.length === resident.length && old.every((key, i) => key === resident[i])
          ? old
          : resident,
      );
    };
    update();
    const timer = setInterval(update, 125);
    return () => {
      clearInterval(timer);
      if (inspection && allowDetail) inspection.blocks = [];
    };
  }, [body, city, session, layout, scratch, allowDetail, districts, inspection]);
  const groups = useMemo(() => {
    return BUILDING_TEMPLATES.map((template) => {
      const buildings = (layout?.buildings ?? []).filter(
        (b) => b.template === template && !(loaded && template === 'observatory'),
      );
      return { template, buildings };
    });
  }, [layout, loaded]);
  const batches = useMemo(() => {
    const keys = new Set(selected);
    return groups.map(({ template, buildings }) => {
      const detailed = buildings.filter(
        (b) => keys.has(b.blockId) || b.landmark || b.blockId.startsWith('spaceport-'),
      );
      return { template, buildings, detailed };
    });
  }, [selected, groups]);
  useEffect(() => {
    const count = selected.length;
    visualMetrics.cityBlocks += count;
    if (count) traceRendering('district-change', `${city.id}/${count}`);
    return () => {
      visualMetrics.cityBlocks -= count;
    };
  }, [city.id, selected]);
  useLayoutEffect(() => {
    if (!active || !layout || !roads.current) return;
    const matrix = new Matrix4(),
      p = new Vector3(),
      q = new Quaternion(),
      scale = new Vector3();
    if (shadows.current) {
      layout.buildings.forEach((building, i) => {
        matrix.compose(
          p.fromArray(building.center),
          q.fromArray(building.orientation ?? [0, 0, 0, 1]),
          scale.fromArray(building.size),
        );
        shadows.current?.setMatrixAt(i, matrix);
      });
      shadows.current.instanceMatrix.needsUpdate = true;
    }
    const asphalt = new Color();
    layout.roads.forEach((road, i) => {
      roadMatrix(road, matrix);
      roads.current?.setMatrixAt(i, matrix);
      roads.current?.setColorAt(
        i,
        asphalt.set(Math.min(road.size[0], road.size[2]) > 20 ? '#233b4a' : '#344350'),
      );
    });
    roads.current.instanceMatrix.needsUpdate = true;
    if (roads.current.instanceColor) roads.current.instanceColor.needsUpdate = true;
    roads.current.computeBoundingSphere();
    const release = reserveVisualBytes(
      layout.buildings.length * 64 +
        (76 + (surveyed && basin !== undefined ? 1 : 0)) * layout.roads.length,
    );
    return () => release?.();
  }, [layout, active, surveyed, basin]);
  // Update the rotating port frame after the flight and walking cameras,
  // before Rime samples local distances. An origin rebase must not drop
  // the glass bridge to its opaque approach model for a frame.
  const frameOrder = station?.id === rime.id ? -1 : 0;
  useFrame(({ camera, size }) => {
    const object = root.current,
      world = session.renderWorld,
      center = world.positions.get(body.id);
    if (!object || !center) return;
    bodyRotation(body, world.time, scratch.rotation);
    scratch.up.copy(scratch.local).applyQuaternion(scratch.rotation);
    scratch.position
      .copy(scratch.local)
      .multiplyScalar(body.radius + city.elevation)
      .applyQuaternion(scratch.rotation)
      .add(center);
    object.visible =
      scratch.position.distanceTo(inspection?.position ?? session.viewerPosition) < body.radius * 8;
    if (!object.visible) {
      object.position.set(0, 0, 0);
      return;
    }
    object.position.copy(scratch.position).sub(session.origin.position);
    object.quaternion.copy(scratch.rotation).multiply(scratch.frame);
    const star = world.definition.bodies.find((b) => b.kind === 'star'),
      sun = star && world.positions.get(star.id);
    if (sun) daylight.value = scratch.sun.copy(sun).sub(center).normalize().dot(scratch.up);
    const wing =
      station && session.visit?.station?.port.station === station.id
        ? session.visit.station.wing
        : undefined;
    const reserve =
      wing?.emergency() ??
      (import.meta.env.DEV &&
        session.realm.metadata.id === 'structure-lab' &&
        session.scenario?.reserveLights &&
        station);
    grid.supply.value = reserve
      ? 0
      : available * (drill ? gridDrill(world.time - (session.scenarioTime ?? 0)) : 1);
    grid.faction.value = Number(state?.owner === 'Vesper');
    grid.time.value = animate ? world.time : 0;
    grid.night.value = 1 - smoothRange(-0.095, 0.185, daylight.value);
    anchor.update(
      world,
      scratch.position,
      viewer,
      session.exploration.jump.coverage,
      0,
      animate,
      grid.supply.value * grid.night.value,
    );
    // The orbital meshes project horizontal roofs. Use the same attenuated ray as their batches.
    const incident = anchor.light;
    const cosine = Math.max(0, scratch.up.dot(incident.uStarDirection.value));
    roofLight
      .copy(incident.uStarColor.value)
      .multiplyScalar((cosine * incident.uStarIntensity.value) / Math.PI)
      .add(incident.uSkyFill.value);
    if (footprint.current?.uniforms.uRoof) footprint.current.uniforms.uRoof.value = roofLight;
    if (source) updateGlow(source, city, grid.night.value, grid.supply.value);
    if (footprint.current?.uniforms.uSupply)
      footprint.current.uniforms.uSupply.value = grid.supply.value;
    ground.localSun
      .copy(scratch.sun)
      .applyQuaternion(scratch.inverse.copy(object.quaternion).invert());
    if (footprint.current?.uniforms.uDay) footprint.current.uniforms.uDay.value = daylight.value;
    if (footprint.current?.uniforms.uOrbit) {
      const distance = object.position.distanceTo(camera.position);
      footprint.current.uniforms.uOrbit.value = smoothRange(32000, 85000, distance);
    }
    if (camera instanceof PerspectiveCamera) {
      const focal = focalPixels(size.height, camera.projectionMatrix.elements[5]);
      const distance = object.position.distanceTo(camera.position);
      if (structure) {
        // Keep the continuous beds and bearings, drop only subpixel hardware.
        const near = Math.max(0, distance - city.radius);
        for (const node of structure.children) {
          const radius = node.userData.detailRadius;
          if (radius)
            node.visible = projectedRadius(radius, near, focal) > (node.visible ? 0.51 : 0.78);
        }
      }
      const roadWeight = smoothRange(0.07, 0.45, projectedRadius(14, distance, focal));
      if (shadows.current && shadowPaint.current) {
        const { uFade, uLocalSun } = shadowPaint.current.uniforms;
        const fade = 1 - smoothRange(46000, 76000, distance);
        if (uFade) uFade.value = fade;
        if (uLocalSun) uLocalSun.value.copy(ground.localSun);
        shadows.current.visible = fade > 0;
      }
      if (roadPaint.current) roadPaint.current.opacity = roadWeight;
      if (pavementPaint.current)
        pavementPaint.current.opacity = smoothRange(
          0.07,
          0.42,
          projectedRadius(24, distance, focal),
        );
    }
  }, frameOrder);
  return (
    <group
      userData-profileGroup={import.meta.env.DEV && 'city'}
      ref={root}
      name={`lab:station:${city.id}-spaceport`}
    >
      {city.survey && layout && (
        <CityFootprint layout={layout} grid={grid} city={city} roofLight={roofLight} />
      )}
      {outline && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]}>
          <primitive object={outline} attach="geometry" />
          <shaderMaterial
            ref={footprint}
            transparent
            depthWrite={false}
            uniforms={{
              uDay: { value: 1 },
              uRoof: { value: roofLight },
              uOrbit: { value: 0 },
              uGrid: { value: city.radius / 200 },
              uSupply: { value: 1 },
            }}
            vertexShader={`#include <common>
          #include <logdepthbuf_pars_vertex>
          varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          #include <logdepthbuf_vertex>
          }`}
            fragmentShader={`#include <logdepthbuf_pars_fragment>
          uniform vec3 uRoof; uniform float uDay,uGrid,uOrbit,uSupply;varying vec2 vUv;void main(){
          #include <logdepthbuf_fragment>
          vec2 p=(vUv-.5)*uGrid;
          vec2 lanes=vec2(length(vUv-.5)*12.,atan(p.y,p.x)*2.54648);
          vec2 f=fract(lanes);float streets=step(.88,f.x)+step(.91,f.y);
          float blocks=step(.3,fract(sin(dot(floor(lanes),vec2(12.4,71.9)))*43217.));
          float night=1.-smoothstep(-.15,.2,uDay),edge=1.-smoothstep(.4,.5,length(vUv-.5));
          vec3 paint=mix(uRoof*vec3(.29,.34,.29),vec3(1.,.63,.25),night);
          float mass=mix(.29 + streets*.13 + blocks*.13,(streets*.47+blocks*.13)*uSupply,night);
          gl_FragColor=vec4(paint,uOrbit*edge*mass);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          }`}
          />
        </mesh>
      )}
      {(active || allowDetail) && station?.id === rime.id && station.ports[0] && (
        <RimeSurvey session={session} grid={grid} z={station.ports[0].position[2]} />
      )}
      {(active || allowDetail) && terminal && station?.ports[0] && (
        <TerminalScene
          port={terminal}
          session={session}
          grid={grid}
          z={station.ports[0].position[2]}
        />
      )}
      {active && layout && <CityLights grid={grid} city={city} layout={layout} />}
      {structure && <primitive object={structure} dispose={null} />}
      {active && layout && urban && (
        <>
          <UrbanDistrict plan={urban} landmark={loaded} grid={grid} generation={generation} />
          <UrbanTransit city={city} session={session} />
        </>
      )}
      {active &&
        allowDetail &&
        layout &&
        layout.rows.length > 0 &&
        (body.archetype === 'temperate' || body.archetype === 'oceanic') && (
          <ParkRows rows={layout.rows} hillside={surveyed} />
        )}
      {active && ruins && ruins.length > 0 && <ScorchedLots lots={ruins} />}
      {active && hasMarina(city) && <Marina city={city} grid={grid} />}
      {active &&
        batches.map(
          ({ template, buildings, detailed }) =>
            buildings.length > 0 && (
              <group key={template}>
                <BuildingBatch
                  capacity={buildings.length}
                  buildings={buildings}
                  city={city}
                  session={session}
                  geometry={kitGeometry(kit, `${kitKey(city)}/${template}/proxy`)}
                  art={art}
                  districtWeights={districts.weights}
                  representation="underlay"
                  grid={grid}
                />
                {detailed.length > 0 && (
                  <BuildingBatch
                    capacity={buildings.length}
                    buildings={detailed}
                    city={city}
                    session={session}
                    geometry={kitGeometry(kit, `${kitKey(city)}/${template}`)}
                    art={art}
                    districtWeights={districts.weights}
                    representation="upgrade"
                    grid={grid}
                  />
                )}
              </group>
            ),
        )}
      {active && layout && (
        <mesh name="lab:roads" userData={lots ? { sources: lots } : {}}>
          <PavingGeometry paving={layout.paving} />
          <meshStandardMaterial
            ref={pavementPaint}
            vertexColors
            onBeforeCompile={ground.lot}
            customProgramCacheKey={() => `district${basin}/${surveyed}`}
            alphaHash
            roughness={1}
          />
        </mesh>
      )}
      {active && layout && (
        <instancedMesh
          name="lab:roads"
          userData={roadMask ? { mask: roadMask } : {}}
          ref={roads}
          args={[roadway, undefined, layout.roads.length]}
        >
          <meshStandardMaterial
            ref={roadPaint}
            onBeforeCompile={
              roadMask
                ? (shader, renderer) => {
                    ground.road(shader, renderer);
                    roadMask.compile(shader);
                  }
                : ground.road
            }
            customProgramCacheKey={() =>
              (roadMask ? 'street-inspection' : 'street') + basin + surveyed
            }
            alphaHash
            roughness={1}
          />
        </instancedMesh>
      )}
      {active && layout && (
        <instancedMesh
          userData={{ starRadius: city.radius, starCaster: 2, starProxy: blockShadow }}
          ref={shadows}
          frustumCulled={false}
          args={[undefined, undefined, layout.buildings.length]}
        >
          <planeGeometry />
          <shaderMaterial
            ref={shadowPaint}
            transparent
            depthWrite={false}
            onBeforeCompile={(shader) => {
              shader.uniforms.uStarProjection = grid.incident.uStarProjection;
              shader.uniforms.uStarMap = grid.incident.uStarMap;
            }}
            vertexShader={cityShadowVertex}
            fragmentShader={cityShadowFragment}
            uniforms={{
              uLocalSun: { value: ground.localSun },
              uFade: { value: 0 },
              uSurveyed: { value: Number(surveyed) },
            }}
          />
        </instancedMesh>
      )}
      {active && station && (
        <SurfaceTraffic session={session} stationId={station.id} seed={city.seed} />
      )}
    </group>
  );
}
/** Distant non-solid traffic only; it never enters exclusive pad or final approach volumes. */
function SurfaceTraffic({
  session,
  stationId,
  seed,
}: {
  session: FlightSession;
  stationId: string;
  seed: number;
}) {
  const mesh = useRef<InstancedMesh>(null);
  const scratch = useMemo(
    () => ({
      matrix: new Matrix4(),
      position: new Vector3(),
      scale: new Vector3(6, 2, 14),
      rotation: new Quaternion(),
      axis: new Vector3(0, 1, 0),
    }),
    [],
  );
  const observer = useContext(SurfaceInspectionContext);
  useFrame(() => {
    if (!mesh.current) return;
    const station = session.renderWorld.definition.stations?.find((s) => s.id === stationId);
    if (!station) return;
    const pose = stationPose(session.renderWorld, station);
    mesh.current.visible =
      pose.position.distanceTo(observer?.position ?? session.viewerPosition) > 14000;
    for (let i = 0; i < 3; i++) {
      const angle = session.renderWorld.time * 0.018 + seed + (i * Math.PI * 2) / 3;
      scratch.position.set(Math.cos(angle) * 1600, 850 + i * 110, Math.sin(angle) * 1600);
      scratch.rotation.setFromAxisAngle(scratch.axis, -angle);
      scratch.matrix.compose(scratch.position, scratch.rotation, scratch.scale);
      mesh.current.setMatrixAt(i, scratch.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, 3]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#7999a4" emissive="#ad7134" emissiveIntensity={0.5} />
    </instancedMesh>
  );
}
export function CityScene({
  session,
  generation,
}: {
  session: FlightSession;
  generation: PlanetGeneration;
}) {
  const world = session.renderWorld;
  const observer = useContext(SurfaceInspectionContext);
  const nearestCity = useCallback(() => {
    let id: string | null = null,
      distance = 18000;
    for (const body of world.definition.bodies)
      for (const city of body.settlements ?? []) {
        const next =
          world.positions.get(city.id)?.distanceTo(observer?.position ?? session.viewerPosition) ??
          Infinity;
        if (next < distance) {
          distance = next;
          id = city.id;
        }
      }
    return id;
  }, [world, session, observer]);
  const [detailedCity, setDetailedCity] = useState(nearestCity);
  useEffect(() => {
    const timer = setInterval(() => setDetailedCity(nearestCity()), 250);
    return () => clearInterval(timer);
  }, [nearestCity]);
  const kit = useMemo(() => {
    const geometries: Kit = new Map();
    const types = new Map<string, SettlementDefinition>();
    for (const body of world.definition.bodies)
      for (const city of body.settlements ?? []) types.set(kitKey(city), city);
    for (const [key, city] of types)
      for (const template of BUILDING_TEMPLATES) {
        geometries.set(
          `${key}/${template}`,
          createBuildingGeometry(template, city.style, false, city.id),
        );
        geometries.set(
          `${key}/${template}/proxy`,
          createBuildingGeometry(template, city.style, true, city.id),
        );
      }
    return geometries;
  }, [world]);
  useEffect(() => {
    const bytes = [...kit.values()].reduce(
      (sum, geometry) =>
        sum +
        (geometry.index?.array.byteLength ?? 0) +
        Object.values(geometry.attributes).reduce(
          (n, attribute) => n + attribute.array.byteLength,
          0,
        ),
      0,
    );
    const release = reserveVisualBytes(bytes);
    return () => {
      for (const geometry of kit.values()) geometry.dispose();
      release?.();
    };
  }, [kit]);
  return (
    <>
      {world.definition.bodies.flatMap((body) =>
        (body.settlements ?? []).map((city) => (
          <City
            key={city.id}
            body={body}
            city={city}
            session={session}
            kit={kit}
            allowDetail={city.id === detailedCity}
            generation={generation}
          />
        )),
      )}
    </>
  );
}
