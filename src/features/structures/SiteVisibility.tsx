import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  type BufferGeometry,
  Color,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
} from 'three';
import {
  type Scope,
  sectionRange,
  selectedAreas,
  type Visibility,
} from '@/engine/realms/structureAreas';
import { districtCircuit } from '@/features/planets/rendering/cityCircuits';
import { type Filter, sourceMask } from './architectureMask';
import {
  constructionArea,
  geometryCount,
  guideSections,
  type SourceRange,
  solarOwner,
  urbanArea,
} from './architectureMetrics';

// Bind membership only during an inspection draw. Neither cached materials nor
// gameplay object visibility are changed between frames, even on a failed render.
function selection(areas: Scope[], area: Scope, station: string) {
  const whole = area.id === 'all';
  const members = selectedAreas(areas, area.id);
  const siteTag = `lab:station:${station}`;
  const circuit = area.district ? districtCircuit(area.district) : 0;
  const hidden: Object3D[] = [];
  const guides = new WeakMap<BufferGeometry, SourceRange[]>();
  const ranges = new Map<BufferGeometry, { start: number; count: number }>();
  const filters: { value: number }[] = [];
  const shade = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 2);
  const veil = new Mesh(
    new PlaneGeometry(2, 2),
    new MeshBasicMaterial({
      transparent: true,
      opacity: 0.76,
      color: '#081722',
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
    }),
  );
  veil.position.z = -1;
  shade.add(veil);
  const background = new Color('#081621');
  function filter(object: Object3D, local = false, part = '') {
    if (!object.visible) return;
    if (object.name.startsWith('lab:station:')) {
      local = object.name === siteTag;
      part = '';
    } else if (object.name === 'lab:visit') {
      local = true;
      part = station.endsWith('-spaceport') ? 'port' : 'hangar';
    } else if (object.name.startsWith('lab:')) part = object.name.slice(4);
    if ('isMesh' in object || 'isLine' in object || 'isPoints' in object || 'isSprite' in object) {
      let show =
        part === 'bounds' || (local && part !== 'environment' && (whole || members.has(part)));
      if (local && !whole && object instanceof Mesh) {
        const geometry: BufferGeometry = object.geometry;
        let sections: SourceRange[] | undefined = geometry.userData.sections;
        if (!sections && part === 'dock' && geometry.userData.sources) {
          sections = guides.get(geometry);
          if (!sections) {
            sections = guideSections(station, geometry.userData.sources);
            guides.set(geometry, sections);
          }
        }
        if (sections) {
          const range = sectionRange(sections, geometryCount(geometry), members);
          show = !!range;
          if (range) {
            ranges.set(geometry, { ...geometry.drawRange });
            geometry.setDrawRange(range.start, range.count);
          }
        }
        const filter = object.userData.districtFilter;
        if (filter && circuit) {
          filters.push(filter);
          filter.value = circuit;
          show = true;
        }
      }
      if (!show) {
        hidden.push(object);
        object.visible = false;
        return;
      }
    }
    for (const child of object.children) filter(child, local, part);
  }
  function restore() {
    for (const obj of hidden) obj.visible = true;
    hidden.length = 0;
    for (const [g, r] of ranges) g.setDrawRange(r.start, r.count);
    ranges.clear();
    for (const filter of filters) filter.value = 0;
    filters.length = 0;
  }
  return {
    filter,
    restore,
    shade,
    camera,
    background,
    dispose: () => {
      veil.geometry.dispose();
      veil.material.dispose();
    },
  };
}

export function SiteVisibility({
  areas,
  area,
  station,
  visibility,
  filter,
}: {
  areas: Scope[];
  area: Scope;
  station: string;
  visibility: Visibility;
  filter: Filter | null;
}) {
  const pass = useMemo(() => selection(areas, area, station), [areas, area, station]);
  const root = useThree((s) => s.scene);
  const mask = useMemo(() => {
    if (filter) return sourceMask(root, station, filter);
    if (area.district === 'civic') {
      const lots = new Set(area.boxes.map((b) => b.buildingId));
      return sourceMask(
        root,
        station,
        (id) => lots.has(id) || id === solarOwner || id === 'helios-observatory',
      );
    }
    const members = selectedAreas(areas, area.id);
    if (['roads', 'decks', 'foundations'].includes(area.id))
      return sourceMask(root, station, (id) => members.has(constructionArea(id) ?? ''));
    if (!area.street && !['marina', 'reef', 'research'].includes(area.id)) return null;
    // Venues share street batches. Select all their disjoint ranges on both
    // proxy and near geometry without making the worker a visibility dependency.
    const venues = new Set(area.street?.plan.venues.map((v) => v.id));
    return sourceMask(root, station, (id) => members.has(urbanArea(id, venues) ?? ''));
  }, [root, station, filter, area, areas]);
  useEffect(() => () => mask?.dispose(), [mask]);
  useEffect(() => pass.dispose, [pass]);
  useFrame(({ gl, scene, camera }) => {
    const clear = gl.autoClear,
      reset = gl.info.autoReset,
      bg = scene.background;
    try {
      if (filter ? filter.action === 'Highlight' : visibility === 'Highlighted') {
        // Keep the real depth buffer so foreground buildings still occlude the subject.
        gl.render(scene, camera);
        gl.autoClear = false;
        gl.info.autoReset = false;
        gl.render(pass.shade, pass.camera);
        scene.background = null;
      } else if (filter?.action !== 'Hide') scene.background = pass.background;
      if (mask) mask.before();
      else pass.filter(scene);
      gl.render(scene, camera);
    } finally {
      mask?.after();
      pass.restore();
      scene.background = bg;
      gl.autoClear = clear;
      gl.info.autoReset = reset;
    }
  }, 1);
  return null;
}
