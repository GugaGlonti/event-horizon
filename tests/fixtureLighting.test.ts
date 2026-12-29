import { Group, Vector3, Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import { FixtureBank, FixtureField, fixtureInputs } from '@/engine/rendering/fixtureLighting';
import { createSurfaceLight } from '@/engine/rendering/surfaceLighting';
import { gridDrill } from '@/features/planets/rendering/cityCircuits';

function scene() {
  const uniforms = fixtureInputs();
  const field = new FixtureField(uniforms);
  const frame = new Group();
  const bank = new FixtureBank('district');
  const release = field.mount(bank, frame);
  const eye = new Vector3();
  const tick = (level = 0, dt = 0.1) => field.update(eye, level, dt, frame);
  return { field, uniforms, frame, bank, eye, release, tick };
}
const lamp = { paint: '#ffffff', output: 1, range: 8 };
describe('Shared fixture field', () => {
  it('groups matching point sources and clears retiring lanes on a tier change', () => {
    const { bank, tick, uniforms, field } = scene();
    const aim = [0, -1, 0] as const;
    for (let i = 0; i < 6; i++) bank.add({ ...lamp, id: String(i), at: [i, 1, 0], aim });
    tick(2);
    tick(2);
    expect(uniforms.uPointGroup.value).toBe(true);
    expect(field.stats.output).toBe(6);
    tick(1);
    tick(1);
    expect(uniforms.uPointGroup.value).toBe(true);
    expect(field.stats.output).toBe(4);
    for (const color of uniforms.uLampPower.value.slice(4)) expect(color.lengthSq()).toBe(0);
    tick(0);
    tick(0);
    expect(uniforms.uPointGroup.value).toBe(false);
    field.clear();
    expect(uniforms.uPointGroup.value).toBe(false);
  });
  it('preserves individual receiver tests for shaped, occluded or mixed lamps', () => {
    for (const change of ['rooms', 'bounds', 'strip', 'ring', 'direction', 'range', 'frame']) {
      const { field, bank, tick, uniforms } = scene();
      const neighbor = new FixtureBank('neighbor');
      field.mount(neighbor, new Group());
      const point = { ...lamp, at: [0, 1, 0] as const };
      for (let i = 0; i < 3; i++) bank.add({ ...point, id: String(i) });
      if (change === 'rooms')
        bank.rooms = { centers: new Vector4(), size: new Vector4(0, 5, 8, 2) };
      (change === 'frame' ? neighbor : bank).add({
        ...point,
        id: 'other',
        ...(change === 'strip' ? { strip: 3 } : {}),
        ...(change === 'ring' ? { strip: -1 } : {}),
        ...(change === 'direction' ? { aim: [0, -1, 0] as const } : {}),
        ...(change === 'range' ? { range: 12 } : {}),
        ...(change === 'bounds'
          ? {
              bounds: [
                [-1, 0, -1],
                [1, 1, 1],
              ] as const,
            }
          : {}),
      });
      tick(1);
      expect(field.stats.active).toBe(4);
      expect(uniforms.uPointGroup.value, change).toBe(false);
    }
  });
  it('uses the same slots at remote anchors, with stable tie breaks and per-tier limits', () => {
    const light = createSurfaceLight();
    expect(createSurfaceLight(light).uLampPower).toBe(light.uLampPower);
    const { bank, field, tick, uniforms } = scene();
    for (let i = 11; i >= 0; i--)
      bank.add({
        ...lamp,
        id: String(i).padStart(2, '0'),
        at: [0, 1, 0],
        paint: i ? '#ff0000' : '#0000ff',
      });
    for (const level of [0, 1, 2, 3, 0]) {
      tick(level);
      tick(level);
      expect(field.stats.active).toBe(2 + 2 * level);
      expect(uniforms.uLampPower.value[0]?.z).toBe(1);
    }
    for (const v of uniforms.uLampPower.value.slice(2)) expect(v.lengthSq()).toBe(0);
  });
  it('rides out a small tie crossing then fades the outgoing and incoming lamps', () => {
    const { bank, field, eye, tick, uniforms } = scene();
    for (const x of [-4, 0, 4]) bank.add({ ...lamp, id: String(x), at: [x, 0, 0] });
    tick();
    tick();
    eye.x = 0.1;
    tick();
    expect(field.stats.changes).toBe(2);
    eye.x = 2;
    tick();
    expect(field.stats.output).toBe(1.5);
    expect(uniforms.uLampPosition.value[1]?.x).toBe(-4);
    tick();
    expect(uniforms.uLampPosition.value[1]?.x).toBe(4);
    expect(field.stats.output).toBe(1.5);
    tick();
    expect(field.stats.output).toBe(2);
  });
  it('tracks rotating strips through a rebase and drops hidden, unmounted and tunnel sources', () => {
    const { field, frame, bank, uniforms, tick, release, eye } = scene();
    bank.add({ ...lamp, id: 'platform', at: [0, 0, 0], strip: 100 });
    frame.rotation.y = Math.PI / 2;
    for (const offset of [1024, 0]) {
      frame.position.x = offset;
      frame.updateMatrixWorld();
      eye.set(80 + offset, 1, 0);
      tick();
      expect(field.stats.active).toBe(1);
      expect(
        eye.clone().applyMatrix4(uniforms.uLampFrame.value[0] ?? frame.matrixWorld).z,
      ).toBeCloseTo(80);
    }
    frame.visible = false;
    tick();
    expect(field.stats.active).toBe(0);
    frame.visible = true;
    tick();
    field.update(eye, 2, 0.1, frame, true);
    expect(field.stats.active).toBe(0);
    tick();
    release();
    tick();
    expect(field.stats.active).toBe(0);
    expect(uniforms.uLampPower.value[0]?.lengthSq()).toBe(0);
  });
  it('clips receiver bounds to the enclosure and never shares bounds between unrelated frames', () => {
    const { field, bank, tick, uniforms } = scene();
    bank.add({
      ...lamp,
      id: 'ring',
      at: [0, 1, 0],
      strip: -3,
      bounds: [
        [-20, 0, -20],
        [20, 5, 20],
      ],
    });
    tick();
    expect(uniforms.uSharedLampFrame.value).toBe(true);
    expect(uniforms.uFieldLow.value.toArray()).toEqual([-11, 0, -11]);
    expect(uniforms.uFieldHigh.value.toArray()).toEqual([11, 5, 11]);
    const second = new FixtureBank('neighbor');
    second.add({ ...lamp, id: 'rail', at: [0, 2, 0], strip: 12 });
    field.mount(second, new Group());
    tick();
    expect(uniforms.uSharedLampFrame.value).toBe(false);
    expect(uniforms.uLampMin.value[1]?.z).toBe(-20);
    field.clear();
    expect(uniforms.uFieldHigh.value.lengthSq()).toBe(0);
  });
  it('sheds districts in order and preserves independent guidance through the grid drill', () => {
    const { bank, tick, field } = scene();
    for (const circuit of [-5, 1, 5])
      bank.add({ ...lamp, id: String(circuit), at: [0, 0, 0], circuit });
    for (const [t, n] of [
      [0, 3],
      [10.5, 2],
      [13, 1],
      [26, 2],
      [30, 3],
    ] as const) {
      bank.supply = gridDrill(t);
      tick(2);
      tick(2);
      expect(field.stats.output).toBe(n);
      expect(field.stats.safety).toBe(1);
    }
  });
});
