import assert from 'node:assert/strict';

// Only the isolated network replay reads GL. Retain the programs used by
// the last frames in the disposable context, never in the game client.
export function observeHullPrograms() {
  const programs = new Map();
  const prototype = WebGL2RenderingContext.prototype;
  const use = prototype.useProgram;
  prototype.useProgram = function (program) {
    if (program) programs.set(program, performance.now());
    return use.call(this, program);
  };
  window.readHullPrograms = () => {
    const gl = document.querySelector('canvas').getContext('webgl2');
    const hulls = [];
    for (const [program, time] of programs) {
      if (performance.now() - time > 1200 || !gl.isProgram(program)) continue;
      const read = (name) => {
        const location = gl.getUniformLocation(program, name);
        if (!location) return null;
        const value = gl.getUniform(program, location);
        return ArrayBuffer.isView(value) ? Array.from(value) : value;
      };
      const tint = read('uHullTint');
      if (!tint) continue;
      hulls.push({
        tint,
        paint: read('diffuse'),
        marker: read('uHullLamps[0]'),
        star: read('uStarIntensity'),
        direction: read('uStarDirection'),
        fill: read('uSkyFill'),
        lamps: read('uLampCount'),
      });
    }
    return hulls;
  };
}

export async function compareNetworkLighting(pilots) {
  await Promise.all(
    pilots.map((page) =>
      page.waitForFunction(
        () =>
          window.eventHorizonLab.status().network.contacts.length === 1 &&
          window.readHullPrograms().length > 0,
      ),
    ),
  );
  const samples = await Promise.all(
    pilots.map((page) =>
      page.evaluate(() => {
        const { network, worldSeconds, rendering, position, model } =
          window.eventHorizonLab.status();
        return {
          worldSeconds,
          position,
          model,
          contacts: network.contacts,
          exposure: rendering.exposure,
          hulls: window.readHullPrograms(),
        };
      }),
    ),
  );
  const [a, b] = samples;
  assert.ok(Math.abs(a.worldSeconds - b.worldSeconds) < 1, JSON.stringify(samples));
  for (const [local, other] of [
    [a, b],
    [b, a],
  ]) {
    const [remote] = local.contacts;
    assert.ok(Math.hypot(...remote.position.map((x, i) => x - other.position[i])) < 2);
    assert.equal(remote.model, other.model);
    assert.ok(
      local.hulls.some(
        (h) =>
          h.marker &&
          h.paint &&
          h.star > 0 &&
          other.hulls.some(
            (g) =>
              JSON.stringify([g.tint, g.paint, g.marker, g.lamps]) ===
                JSON.stringify([h.tint, h.paint, h.marker, h.lamps]) &&
              Math.abs(h.star - g.star) < 0.01 &&
              h.direction.every((x, i) => Math.abs(x - g.direction[i]) < 0.001) &&
              h.fill.every((x, i) => Math.abs(x - g.fill[i]) < 0.01),
          ),
      ),
      JSON.stringify(samples),
    );
  }
  return samples;
}
