import { useFrame } from '@react-three/fiber';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  BoxGeometry,
  type BufferGeometry,
  CircleGeometry,
  Color,
  DataTexture,
  type Group,
  type InstancedMesh,
  Matrix4,
  type MeshStandardMaterial,
  PerspectiveCamera,
  Quaternion,
  RedFormat,
  type ShaderMaterial,
  Vector3,
} from 'three';
import type { BuildingInstance } from '@/engine/planetary/buildingTemplates';
import { selectCityBlocks } from '@/engine/planetary/cityLayout';
import { bodyRotation, surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import {
  ENVIRONMENT_ART,
  type EnvironmentArt,
  environmentArt,
} from '@/engine/planetary/environmentArt';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import { foundationRadius } from '@/engine/planetary/foundations';
import { traceRendering } from '@/engine/rendering/renderDiagnostics';
import {
  focalPixels,
  projectedRadius,
  smoothLod as smoothRange,
} from '@/engine/rendering/renderLod';
import { stationPose } from '@/engine/stations/stationGeometry';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useSceneStore } from '@/stores/sceneStore';
import { BUILDING_TEMPLATES, createBuildingGeometry } from './buildingGeometry';
import { DistrictResidency } from './districtResidency';
import type { PlanetGeneration } from './PlanetGeneration';
import type { CityRenderLayout } from './planetGenerationJobs';
import { reserveVisualBytes, visualMetrics } from './visualBudget';

const palettes = {
  towers: '#b2b5a8',
  domes: '#c4a37b',
  habitats: '#b4c8ce',
  industrial: '#96918a',
  modules: '#a0a4a8',
};
type Kit = Map<string, BufferGeometry>;
function kitGeometry(kit: Kit, key: string) {
  const geometry = kit.get(key);
  if (!geometry) throw new Error(`Missing building geometry: ${key}`);
  return geometry;
}
function BuildingBatch({
  buildings,
  city,
  session,
  geometry,
  art,
  representation,
  districtWeights,
  daylight,
}: {
  buildings: readonly BuildingInstance[];
  city: SettlementDefinition;
  session: FlightSession;
  geometry: BufferGeometry;
  art: EnvironmentArt;
  representation: 'base' | 'upgrade' | 'underlay';
  districtWeights: ReadonlyMap<string, number>;
  daylight: { value: number };
}) {
  const mesh = useRef<InstancedMesh>(null),
    material = useRef<MeshStandardMaterial>(null);
  const palette = ENVIRONMENT_ART[art];
  const selectedMode = useSceneStore((state) => state.labDebugMode);
  const debug =
    import.meta.env.DEV &&
    (selectedMode ?? new URLSearchParams(location.search).get('environmentDebug')) === 'city-lod';
  const appearance = useMemo(
    () => ({
      night: { value: 0 },
      scale: { value: 1 },
      range: { value: 0 },
      detail: { value: 0 },
    }),
    [],
  );
  const district = useMemo(() => {
    const bytes = new Uint8Array(512);
    const texture = new DataTexture(bytes, bytes.length, 1, RedFormat);
    return { bytes, texture };
  }, []);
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
        color
          .set(palettes[city.style])
          .lerp(paint, 0.58)
          .lerp(roofTrim, building.landmark ? 0.3 : building.variant * 0.033)
          .multiplyScalar(0.87 + building.variant * 0.035),
      );
    });
    object.instanceMatrix.needsUpdate = true;
    if (object.instanceColor) object.instanceColor.needsUpdate = true;
    object.count = buildings.length;
    object.computeBoundingSphere();
  }, [buildings, city, palette]);
  useEffect(() => {
    const object = mesh.current,
      ownedMaterial = material.current;
    const release = reserveVisualBytes(512 * 19 * 4);
    return () => {
      object?.dispose();
      ownedMaterial?.dispose();
      district.texture.dispose();
      release?.();
    };
  }, [district]);
  useFrame(({ camera, size }) => {
    if (!mesh.current || !(camera instanceof PerspectiveCamera)) return;
    const distance =
      session.exploration.world.positions.get(city.id)?.distanceTo(session.position) ?? Infinity;
    appearance.scale.value = focalPixels(size.height, camera.projectionMatrix.elements[5]);
    if (representation !== 'base') {
      let changed = false;
      for (let i = 0; i < buildings.length; i++) {
        const building = buildings[i];
        if (!building) continue;
        const weight =
          building.landmark || building.blockId.startsWith('spaceport-')
            ? 1
            : (districtWeights.get(building.blockId) ?? 0);
        const byte = Math.round(weight * 255);
        if (district.bytes[i] !== byte) {
          district.bytes[i] = byte;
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
    appearance.night.value = 1 - smoothRange(-0.15, 0.2, daylight.value);
  });
  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, 512]} dispose={null}>
      <meshStandardMaterial
        ref={material}
        color="#ffffff"
        vertexColors={geometry.hasAttribute('color')}
        roughness={0.85}
        metalness={0.08}
        onBeforeCompile={(shader) => {
          shader.uniforms.uCityNight = appearance.night;
          shader.uniforms.uCityScale = appearance.scale;
          shader.uniforms.uCityRange = appearance.range;
          shader.uniforms.uCityDetail = appearance.detail;
          shader.uniforms.uDistrict = { value: district.texture };
          shader.uniforms.uCityPaint = accent;
          shader.uniforms.uPlanting = planting;
          shader.vertexShader = shader.vertexShader
            .replace(
              '#include <common>',
              '#include <common>\nuniform float uCityScale; uniform sampler2D uDistrict; varying float vCityPixels,vDistrict; varying vec3 vFacade,vFacadeNormal;',
            )
            .replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
vFacade=position*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vFacadeNormal=normal;
vec3 cityCenter=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
vec3 citySize=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
vCityPixels=uCityScale*max(citySize.y,max(citySize.x,citySize.z)*.55)/max(1.,length(cityCenter-cameraPosition));
vDistrict=${representation === 'base' ? '1.' : 'texelFetch(uDistrict,ivec2(gl_InstanceID,0),0).r'};`,
            );
          shader.fragmentShader = shader.fragmentShader
            .replace(
              '#include <common>',
              `#include <common>
uniform float uCityNight,uCityRange,uCityDetail;
varying float vCityPixels,vDistrict;
uniform vec3 uCityPaint,uPlanting;
varying vec3 vFacade,vFacadeNormal;
float panelLine(float coordinate,float interval,float width){
  float pos=coordinate/interval;
  float aa=clamp(fwidth(pos),.001,.25);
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
            )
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
float anodize=.80+.23*fract(sin(section*21.78)*349.7);
float trimBand=roof*panelLine(vFacade.x,21.,.12) + wall*panelLine(vFacade.y,12.,.11);
float planter=roof * smoothstep(.63,.74,fract(vFacade.x/24.)) *
  (1.-smoothstep(.88,.96,fract(vFacade.x/24.))) * smoothstep(.49,.70,fract(vFacade.z/14.));
diffuseColor.rgb*=anodize*(1.-joints*.23-roofing*.20);
diffuseColor.rgb=mix(diffuseColor.rgb,uCityPaint,min(.68,trimBand*.60));
${debug ? `diffuseColor.rgb=vec3(${representation === 'upgrade' ? '.16,.74,.34' : representation === 'underlay' ? '.92,.57,.22' : '.22,.46,.88'});` : ''}
diffuseColor.rgb=mix(diffuseColor.rgb,uPlanting,planter*.68);
diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.39,.58,.75),windowArea*.68);`,
            )
            .replace(
              '#include <emissivemap_fragment>',
              `#include <emissivemap_fragment>
float occupied=step(.24,fract(sin(floor(vFacade.y/6.)*12.+floor(across/5.)*31.)*437.));
totalEmissiveRadiance+=vec3(.78,.68,.43)*windowArea*occupied*(.012+uCityNight*.44);
totalEmissiveRadiance+=diffuseColor.rgb*.022;`,
            );
        }}
        customProgramCacheKey={() => `city-facade/${representation}/${Number(debug)}`}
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
    pavements = useRef<InstancedMesh>(null),
    footprint = useRef<ShaderMaterial>(null);
  const [active, setActive] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [layout, setLayout] = useState<CityRenderLayout | null>(null);
  const [districts] = useState(() => new DistrictResidency());
  const roadPaint = useRef<MeshStandardMaterial>(null);
  const pavementPaint = useRef<MeshStandardMaterial>(null);
  const art = environmentArt(body);
  const detail = selected.length > 0;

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
  const daylight = useMemo(() => ({ value: 1 }), []);
  const outline = useMemo(() => {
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
  useEffect(() => () => outline.dispose(), [outline]);
  const station = session.exploration.world.definition.stations?.find(
    (s) => s.id === `${city.id}-spaceport`,
  );
  useEffect(() => {
    if (layout) return;
    let cancel: (() => void) | undefined;
    const schedule = () => {
      const world = session.exploration.world;
      const distance = world.positions.get(city.id)?.distanceTo(session.position) ?? Infinity;
      if (cancel || distance > 170000) return;
      let failed = false;
      const requested = generation.request(
        `${city.id}/layout`,
        distance < 24000 ? 1.65 : 3.5,
        { kind: 'city', city },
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
  }, [city, session, generation, layout]);
  useEffect(() => {
    if (!layout) return;
    let previous = performance.now();
    const update = () => {
      const now = performance.now();
      const elapsed = Math.min(0.25, (now - previous) / 1000);
      previous = now;
      const world = session.exploration.world,
        center = world.positions.get(city.id),
        distance = center?.distanceTo(session.position) ?? Infinity;
      setActive((previous) => distance < (previous ? 114000 : 106000));
      let next: string[] = [];
      if (distance < 18000 && allowDetail && center) {
        bodyRotation(body, world.time, scratch.rotation).multiply(scratch.frame);
        scratch.inverse.copy(scratch.rotation).invert();
        scratch.pilot.copy(session.position).sub(center).applyQuaternion(scratch.inverse);
        next = selectCityBlocks(layout, scratch.pilot.x, scratch.pilot.z);
        scratch.lead.subVectors(scratch.pilot, scratch.lastPilot);
        scratch.lastPilot.copy(scratch.pilot);
        if (scratch.lead.lengthSq() < 500 ** 2) {
          scratch.lead
            .multiplyScalar(0.55 / Math.max(0.1, elapsed))
            .clampLength(0, 850)
            .add(scratch.pilot);
          const ahead = selectCityBlocks(layout, scratch.lead.x, scratch.lead.z);
          next = [...new Set([...next.slice(0, 9), ...ahead, ...next.slice(9)])].slice(0, 16);
        }
      }
      const resident = districts.update(next, elapsed);
      setSelected((old) =>
        old.length === resident.length && old.every((key, i) => key === resident[i])
          ? old
          : resident,
      );
    };
    update();
    const timer = setInterval(update, 125);
    return () => clearInterval(timer);
  }, [body, city, session, layout, scratch, allowDetail, districts]);
  const batches = useMemo(() => {
    const keys = new Set(selected);
    const buildings = layout?.buildings ?? [];
    const detailed = detail
      ? buildings.filter(
          (b) => keys.has(b.blockId) || b.landmark || b.blockId.startsWith('spaceport-'),
        )
      : [];
    const ids = new Set(detailed.map((b) => b.id));
    const distant = buildings.filter((b) => !ids.has(b.id)).sort((a, b) => b.size[1] - a.size[1]);
    return {
      detailed: BUILDING_TEMPLATES.map((template) => ({
        template,
        buildings: detailed.filter((b) => b.template === template),
      })),
      distant,
      underlay: detailed,
    };
  }, [detail, selected, layout]);
  useEffect(() => {
    const count = selected.length;
    visualMetrics.cityBlocks += count;
    if (count) traceRendering('district-change', `${city.id}/${count}`);
    return () => {
      visualMetrics.cityBlocks -= count;
    };
  }, [city.id, selected]);
  useEffect(() => {
    if (!active || !layout || !roads.current) return;
    const matrix = new Matrix4(),
      p = new Vector3(),
      q = new Quaternion(),
      scale = new Vector3();
    layout.roads.forEach((road, i) => {
      matrix.compose(
        p.fromArray(road.center),
        q.fromArray(road.orientation),
        scale.fromArray(road.size),
      );
      roads.current?.setMatrixAt(i, matrix);
    });
    if (pavements.current) {
      const blocks = layout.blocks;
      blocks.forEach((block, i) => {
        matrix.compose(
          p.set(block.center[0], 0.05, block.center[2]),
          q.identity(),
          scale.set(block.size * 0.9, 0.06, block.size * 0.9),
        );
        pavements.current?.setMatrixAt(i, matrix);
      });
      pavements.current.count = blocks.length;
      pavements.current.instanceMatrix.needsUpdate = true;
      pavements.current.computeBoundingSphere();
    }
    roads.current.instanceMatrix.needsUpdate = true;
    roads.current.computeBoundingSphere();
  }, [layout, active]);
  useFrame(({ camera, size }) => {
    const object = root.current,
      world = session.exploration.world,
      center = world.positions.get(body.id);
    if (!object || !center) return;
    bodyRotation(body, world.time, scratch.rotation);
    scratch.up.copy(scratch.local).applyQuaternion(scratch.rotation);
    scratch.position
      .copy(scratch.local)
      .multiplyScalar(body.radius + city.elevation)
      .applyQuaternion(scratch.rotation)
      .add(center);
    object.visible = scratch.position.distanceTo(session.position) < body.radius * 8;
    if (!object.visible) {
      object.position.set(0, 0, 0);
      return;
    }
    object.position.copy(scratch.position).sub(session.origin.position);
    object.quaternion.copy(scratch.rotation).multiply(scratch.frame);
    const star = world.definition.bodies.find((b) => b.kind === 'star'),
      sun = star && world.positions.get(star.id);
    if (sun)
      daylight.value = scratch.sun.copy(sun).sub(scratch.position).normalize().dot(scratch.up);
    if (footprint.current?.uniforms.uDay) footprint.current.uniforms.uDay.value = daylight.value;
    if (footprint.current?.uniforms.uOrbit) {
      const distance = object.position.distanceTo(camera.position);
      footprint.current.uniforms.uOrbit.value = smoothRange(4100, 14000, distance);
    }
    if (camera instanceof PerspectiveCamera) {
      const focal = focalPixels(size.height, camera.projectionMatrix.elements[5]);
      const distance = object.position.distanceTo(camera.position);
      const roadWeight = smoothRange(0.2, 1.1, projectedRadius(9, distance, focal));
      if (roadPaint.current) roadPaint.current.opacity = roadWeight;
      if (pavementPaint.current)
        pavementPaint.current.opacity = smoothRange(1.2, 4.3, projectedRadius(14, distance, focal));
    }
  });
  return (
    <group ref={root}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.6, 0]}>
        <primitive object={outline} attach="geometry" />
        <shaderMaterial
          ref={footprint}
          transparent
          depthWrite={false}
          uniforms={{
            uDay: { value: 1 },
            uOrbit: { value: 0 },
            uGrid: { value: city.radius / 200 },
          }}
          vertexShader={`#include <common>
          #include <logdepthbuf_pars_vertex>
          varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          #include <logdepthbuf_vertex>
          }`}
          fragmentShader={`#include <logdepthbuf_pars_fragment>
          uniform float uDay,uGrid,uOrbit;varying vec2 vUv;void main(){
          #include <logdepthbuf_fragment>
          vec2 p=(vUv-.5)*uGrid;vec2 f=fract(p);float streets=step(.94,f.x)+step(.94,f.y);
          float blocks=step(.3,fract(sin(dot(floor(p),vec2(12.4,71.9)))*43217.));
          float night=1.-smoothstep(-.15,.2,uDay),edge=1.-smoothstep(.4,.5,length(vUv-.5));
          vec3 paint=mix(vec3(.29,.34,.29),vec3(1.,.63,.25),night);
          float mass=mix(.055 + streets*.07 + blocks*.04,streets*.30+blocks*.085,night);
          gl_FragColor=vec4(paint,uOrbit*edge*mass);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          }`}
        />
      </mesh>
      {active && batches.distant.length > 0 && (
        <BuildingBatch
          key="base"
          buildings={batches.distant}
          city={city}
          session={session}
          geometry={kitGeometry(kit, 'proxy')}
          art={art}
          districtWeights={districts.weights}
          representation="base"
          daylight={daylight}
        />
      )}
      {active && batches.underlay.length > 0 && (
        <BuildingBatch
          key="underlay"
          buildings={batches.underlay}
          city={city}
          session={session}
          geometry={kitGeometry(kit, 'proxy')}
          art={art}
          districtWeights={districts.weights}
          representation="underlay"
          daylight={daylight}
        />
      )}
      {batches.detailed.map(
        ({ template, buildings }) =>
          buildings.length > 0 && (
            <BuildingBatch
              key={template}
              buildings={buildings}
              city={city}
              session={session}
              geometry={kitGeometry(kit, `${city.style}/${template}`)}
              art={art}
              districtWeights={districts.weights}
              representation="upgrade"
              daylight={daylight}
            />
          ),
      )}
      {active && layout && (
        <instancedMesh ref={pavements} args={[undefined, undefined, layout.blocks.length]}>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial ref={pavementPaint} alphaHash color="#888b7e" roughness={1} />
        </instancedMesh>
      )}
      {active && layout && (
        <instancedMesh ref={roads} args={[undefined, undefined, layout.roads.length]}>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial ref={roadPaint} alphaHash color="#555a54" roughness={1} />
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
  useFrame(() => {
    if (!mesh.current) return;
    const station = session.exploration.world.definition.stations?.find((s) => s.id === stationId);
    if (!station) return;
    const pose = stationPose(session.exploration.world, station);
    mesh.current.visible = pose.position.distanceTo(session.position) > 14000;
    for (let i = 0; i < 3; i++) {
      const angle = session.exploration.world.time * 0.018 + seed + (i * Math.PI * 2) / 3;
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
  const world = session.exploration.world;
  const nearestCity = useCallback(() => {
    let id: string | null = null,
      distance = 18000;
    for (const body of world.definition.bodies)
      for (const city of body.settlements ?? []) {
        const next = world.positions.get(city.id)?.distanceTo(session.position) ?? Infinity;
        if (next < distance) {
          distance = next;
          id = city.id;
        }
      }
    return id;
  }, [world, session]);
  const [detailedCity, setDetailedCity] = useState(nearestCity);
  useEffect(() => {
    const timer = setInterval(() => setDetailedCity(nearestCity()), 250);
    return () => clearInterval(timer);
  }, [nearestCity]);
  const kit = useMemo(() => {
    const geometries: Kit = new Map([['proxy', new BoxGeometry(1, 1, 1)]]);
    const styles = new Set(
      world.definition.bodies.flatMap((body) => (body.settlements ?? []).map((city) => city.style)),
    );
    for (const style of styles)
      for (const template of BUILDING_TEMPLATES)
        geometries.set(`${style}/${template}`, createBuildingGeometry(template, style));
    return geometries;
  }, [world]);
  useEffect(() => {
    const bytes = [...kit.values()].reduce(
      (sum, geometry) =>
        sum +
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
