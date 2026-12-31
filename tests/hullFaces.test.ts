import {
  BoxGeometry,
  DoubleSide,
  FrontSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  type WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { describe, expect, it } from 'vitest';
import { cullHullFaces, hullShells } from '@/features/assets/hullFaces';

describe('opaque flight hull culling', () => {
  it('welds seams but keeps cut, inward, and mixed shells two-sided', () => {
    const box = new BoxGeometry();
    expect(hullShells(box)).toHaveLength(1);
    expect(hullShells(box)).toBe(hullShells(box));
    expect(hullShells(new PlaneGeometry())).toBeNull();
    const inward = new BoxGeometry().scale(-1, 1, 1).translate(3, 0, 0);
    expect(hullShells(inward)).toBeNull();
    expect(hullShells(mergeGeometries([box, inward]))).toBeNull();
    const cut = new BoxGeometry();
    cut.setIndex(Array.from(cut.index?.array ?? []).slice(3));
    expect(hullShells(cut)).toBeNull();
  });

  it('checks individual parts, the near plane and animated transforms before each draw', () => {
    const geometry = mergeGeometries([
      new BoxGeometry().translate(-2, 0, 0),
      new BoxGeometry().translate(2, 0, 0),
    ]);
    const paint = new MeshStandardMaterial({ side: DoubleSide });
    cullHullFaces(paint);
    const eye = new PerspectiveCamera(60, 2, 0.1, 200);
    const panel = new Mesh(geometry, paint);
    const scene = new Scene();
    const group = new Group();
    function draw(x: number) {
      eye.position.x = x;
      eye.updateMatrixWorld();
      panel.updateMatrixWorld();
      paint.onBeforeRender({} as WebGLRenderer, scene, eye, geometry, panel, group);
      return paint.side;
    }
    expect(draw(0)).toBe(FrontSide);
    const version = paint.version;
    expect(draw(0.5)).toBe(FrontSide);
    expect(paint.version).toBe(version);
    expect(draw(1.43)).toBe(DoubleSide);
    expect(draw(-2)).toBe(DoubleSide);
    panel.scale.x = 2;
    panel.position.x = 2;
    expect(draw(-2)).toBe(DoubleSide);
    expect(draw(2)).toBe(FrontSide);
    expect(paint.shadowSide).toBe(DoubleSide);
    geometry.setDrawRange(3, 6);
    expect(draw(2)).toBe(DoubleSide);
    geometry.dispose();
    paint.dispose();
  });
});
