import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from 'three';
import { expect, it } from 'vitest';
import { detailRange, retire } from '@/features/structures/constructionShell';

it('uses hysteresis and releases only the departing geometry, never the finish', () => {
  expect(detailRange(40, 700, false)).toBe(false);
  expect(detailRange(40, 700, true)).toBe(true);
  expect(detailRange(50, 700, true)).toBe(false);
  expect(detailRange(96, 700, false, 280)).toBe(true);
  expect(detailRange(250, 700, true, 280)).toBe(false);
  const group = new Group(),
    g = new BoxGeometry(),
    m = new MeshBasicMaterial();
  let released = 0,
    materials = 0;
  g.addEventListener('dispose', () => released++);
  m.addEventListener('dispose', () => materials++);
  group.add(new Mesh(g, m), new Mesh(g, m));
  retire(group);
  expect(released).toBe(1);
  expect(materials).toBe(0);
  m.dispose();
});
