import {
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  ShaderLib,
  SphereGeometry,
  Vector3,
} from 'three';
import { describe, expect, it } from 'vitest';
import { applyViewAir, updateViewAir } from '@/engine/rendering/airPath';
import { AtmosphericBatch, effectOrder } from '@/engine/rendering/atmosphericBatch';
import {
  atmosphereRadius,
  celestialOrder,
  orbitalEffectOrder,
} from '@/engine/rendering/planetDepth';
import { createSurfaceLight, lightSurface } from '@/engine/rendering/surfaceLighting';
import { RenderOrigin } from '@/engine/world/RenderOrigin';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';
import { ribbonFragment, ribbonVertex } from '@/features/combat/weaponVisuals';
import { GAME_CONFIG } from '@/features/flight/config';
import { cityOverlayOrder } from '@/features/planets/rendering/CityLights';

function viewFromAir() {
  const system = SYSTEMS[0];
  const body = system?.bodies.find((b) => b.id === 'pelagos');
  if (!system || !body) throw new Error('Missing Pelagos.');
  const renderWorld = new SystemRuntime(system);
  const centre = renderWorld.positions.get(body.id);
  if (!centre) throw new Error('Missing centre.');
  const radius = atmosphereRadius(body);
  const camera = new PerspectiveCamera(60, 1, 0.1, GAME_CONFIG.camera.far);
  const eye = new Vector3().copy(centre);
  eye.y += radius - 2000;
  const origin = new RenderOrigin();
  origin.update(eye);
  origin.toRender(eye, camera.position);
  const high = camera.position.clone();
  high.y += 3000;
  const low = camera.position.clone();
  low.y += 500;
  const sky = celestialOrder(radius - 2000, camera.far, 'coverage');
  return { renderWorld, origin, camera, sky, high, low, body, centre, radius };
}

describe('combat effects seen through atmosphere', () => {
  it('keeps orbital jets, smoke and sparks ordered before the sky and leaves local lights alone', () => {
    const { renderWorld, origin, camera, high, low, sky } = viewFromAir();
    const orbital = orbitalEffectOrder(renderWorld, origin, camera, high.add(origin.position));
    const local = orbitalEffectOrder(renderWorld, origin, camera, low.add(origin.position));
    expect(effectOrder(orbital, 11)).toBeLessThan(effectOrder(orbital, 13));
    expect(effectOrder(orbital, 30)).toBeLessThan(sky);
    expect(effectOrder(local, 30)).toBe(30);
  });

  it('splits interleaved shots and trails without losing tint, then reuses one draw in space', () => {
    const view = viewFromAir();
    const { high, low, camera, sky } = view;
    const geometry = new InstancedBufferGeometry();
    const tail = new InstancedBufferAttribute(new Float32Array(16), 4);
    const head = new InstancedBufferAttribute(new Float32Array(16), 4);
    const tint = new InstancedBufferAttribute(new Float32Array(4), 1);
    geometry.setAttribute('aTail', tail);
    geometry.setAttribute('aHead', head);
    geometry.setAttribute('aTint', tint);
    const source = new Mesh(geometry);
    const batch = new AtmosphericBatch();
    function draw(points: Vector3[]) {
      geometry.instanceCount = points.length;
      points.forEach(({ x, y, z }, i) => {
        tail.setXYZW(i, x, y - 10, z, 1);
        head.setXYZW(i, x, y + 10, z, 2);
        tint.setX(i, 10 + i);
      });
      batch.update(source, view, camera, 29, 'aTail', 'aHead');
    }
    draw([high, high]);
    expect(source.renderOrder).toBeLessThan(sky);
    expect(source.children).toHaveLength(0);
    draw([high, low, high, low]);
    const split = source.children[0];
    if (!(split instanceof Mesh)) throw new Error('Expected two draws.');
    expect(split.renderOrder).toBeLessThan(sky);
    expect(split.material).toBe(source.material);
    expect(split.geometry.instanceCount).toBe(2);
    expect(split.geometry.getAttribute('aTint').array.slice(0, 2)).toEqual(
      new Float32Array([10, 12]),
    );
    expect(source.renderOrder).toBe(29);
    expect(geometry.instanceCount).toBe(2);
    expect(tint.array.slice(0, 2)).toEqual(new Float32Array([11, 13]));
    expect(tail.getY(0)).toBeCloseTo(low.y - 10);
    draw([]);
    expect(split.visible).toBe(false);
    draw([low, high]);
    expect(source.children[0]).toBe(split);
    expect(split.visible).toBe(true);
    camera.position.y += 2200;
    draw([high, high]);
    expect(source.renderOrder).toBe(29);
    expect(geometry.instanceCount).toBe(2);
    expect(split.visible).toBe(false);
    batch.dispose();
    expect(source.children).toHaveLength(0);
  });

  it('keeps shield hit attributes and charged coil colors with their transforms', () => {
    const view = viewFromAir();
    const { high, low, camera, sky } = view;
    const source = new InstancedMesh(new SphereGeometry(), new MeshBasicMaterial(), 2);
    const wave = new InstancedBufferAttribute(new Float32Array([3, 5]), 1);
    source.geometry.setAttribute('aWave', wave);
    source.setMatrixAt(0, new Matrix4().setPosition(high));
    source.setMatrixAt(1, new Matrix4().setPosition(low));
    source.setColorAt(0, new Color(1, 0, 0));
    source.setColorAt(1, new Color(0, 1, 0));
    const batch = new AtmosphericBatch();
    batch.update(source, view, camera, 17);
    const split = source.children[0];
    if (!(split instanceof InstancedMesh)) throw new Error('Missing orbital effects.');
    expect(split.renderOrder).toBeLessThan(sky);
    expect(split.count).toBe(1);
    expect(split.instanceMatrix.array[13]).toBeCloseTo(high.y);
    expect(split.instanceColor?.getX(0)).toBe(1);
    expect(split.geometry.getAttribute('aWave').getX(0)).toBe(3);
    expect(source.count).toBe(1);
    expect(source.instanceMatrix.array[13]).toBeCloseTo(low.y);
    expect(source.instanceColor?.getY(0)).toBe(1);
    expect(wave.getX(0)).toBe(5);
    batch.dispose();
  });
});

describe('viewing atmospheric objects from orbit', () => {
  it('uses the real eye across rebases and disables the path for local fog and airless views', () => {
    const { body, centre, radius, origin, camera } = viewFromAir();
    const light = createSurfaceLight();
    const eye = new Vector3().copy(centre);
    eye.y += radius + 18000;
    origin.toRender(eye, camera.position);
    updateViewAir(light, body, centre, origin.position, camera.position);
    expect(light.uPathRadius.value).toBe(body.radius);
    expect(light.uAirEye.value.y).toBeCloseTo((radius + 18000) / body.radius, 10);
    const order = cityOverlayOrder(light, camera.far, -4);
    expect(order).toBeGreaterThan(celestialOrder(radius + 18000, camera.far, 'sky'));
    expect(order).toBeLessThan(celestialOrder(radius + 18000, camera.far, 'clouds'));
    origin.update(eye);
    origin.toRender(eye, camera.position);
    updateViewAir(light, body, centre, origin.position, camera.position);
    expect(cityOverlayOrder(light, camera.far, -4)).toBeCloseTo(order, 12);
    updateViewAir(light, undefined, undefined, origin.position, camera.position);
    expect(light.uPathRadius.value).toBe(0);
    eye.y = centre.y + body.radius + 1000;
    origin.toRender(eye, camera.position);
    updateViewAir(light, body, centre, origin.position, camera.position);
    expect(cityOverlayOrder(light, camera.far, -4)).toBe(-4);
    expect(light.uPathRadius.value).toBe(0);
  });

  it('places low jets and shots beneath the clouds while orbiting shots stay in front', () => {
    const view = viewFromAir();
    const { body, centre, radius, origin, camera, high } = view;
    camera.position.y += 8000;
    const target = new Vector3().copy(centre);
    target.y += body.radius + 1800;
    const depth = orbitalEffectOrder(view.renderWorld, origin, camera, target);
    expect(depth).toBeGreaterThan(celestialOrder(radius + 6000, camera.far, 'sky'));
    expect(effectOrder(depth, 30)).toBeLessThan(
      celestialOrder(radius + 6000, camera.far, 'clouds'),
    );
    const low = origin.toRender(target, new Vector3());
    const geometry = new InstancedBufferGeometry();
    const points = new InstancedBufferAttribute(new Float32Array(8), 4);
    points.setXYZW(0, low.x, low.y, low.z, 6);
    points.setXYZW(1, high.x, high.y, high.z, 3);
    geometry.setAttribute('aCentre', points);
    geometry.instanceCount = 2;
    const mesh = new Mesh(geometry);
    const batch = new AtmosphericBatch();
    batch.update(mesh, view, camera, 12, 'aCentre');
    expect(mesh.renderOrder).toBe(12);
    expect(geometry.instanceCount).toBe(1);
    expect(points.getW(0)).toBe(3);
    expect(mesh.children[0]?.renderOrder).toBeCloseTo(effectOrder(depth, 12), 12);
    batch.dispose();
  });

  it('adds haze to solid surfaces only and attenuates additive light after colour conversion', () => {
    const light = createSurfaceLight();
    const hull = { ...ShaderLib.standard, uniforms: {} };
    lightSurface(hull, light);
    expect(hull.vertexShader).toContain('sampleViewAir(gl_Position)');
    expect(hull.fragmentShader).toContain('gl_FragColor.rgb*vAirThrough + vAirHaze');
    const shot = { uniforms: {}, vertexShader: ribbonVertex, fragmentShader: ribbonFragment };
    applyViewAir(shot, light, true);
    expect(shot.fragmentShader.indexOf('gl_FragColor.rgb *= vAirThrough')).toBeGreaterThan(
      shot.fragmentShader.indexOf('#include <colorspace_fragment>'),
    );
    const lamp = {
      uniforms: {},
      vertexShader: ribbonVertex,
      fragmentShader: 'void main(){gl_FragColor=vec4(1.);}',
    };
    applyViewAir(lamp, light, true);
    expect(lamp.fragmentShader).toContain('gl_FragColor.rgb *= vAirThrough');
    expect(lamp.fragmentShader).not.toContain('+ vAirHaze');
  });
});
