import assert from 'node:assert/strict';

// For a single frame, read the actual hull materials on submission. A program
// may be shared by both ships, so querying only its final values loses a pilot.
async function sampleHulls() {
  const gl = document.querySelector('canvas[data-engine]').getContext('webgl2');
  const next = () => new Promise((resolve) => requestAnimationFrame(resolve));
  await next();
  const hulls = [];
  const drawElements = gl.drawElements;
  const drawArrays = gl.drawArrays;
  const observe = () => {
    const program = gl.getParameter(gl.CURRENT_PROGRAM);
    const read = (name) => {
      const location = gl.getUniformLocation(program, name);
      if (!location) return null;
      const value = gl.getUniform(program, location);
      return ArrayBuffer.isView(value) ? Array.from(value) : value;
    };
    const frame = read('uEngineFrame');
    const marker = read('uHullLamps[0]');
    if (!frame && !marker) return;
    let offset = frame?.slice(12, 15);
    if (!offset) {
      // Legacy hulls have no socket frame. Undo the rigid view transform.
      const view = read('viewMatrix');
      const mv = read('modelViewMatrix');
      offset = [0, 4, 8].map(
        (k) =>
          view[k] * (mv[12] - view[12]) +
          view[k + 1] * (mv[13] - view[13]) +
          view[k + 2] * (mv[14] - view[14]),
      );
    }
    const sample = {
      offset,
      paint: read('diffuse'),
      emission: read('emissive'),
      marker: marker ?? read('uEngineMounts[0]'),
      tint: read('uHullTint'),
      star: read('uStarIntensity'),
      direction: read('uStarDirection'),
      fill: read('uSkyFill'),
      lamps: read('uLampCount'),
    };
    if (!hulls.some((h) => JSON.stringify(h) === JSON.stringify(sample))) hulls.push(sample);
  };
  try {
    gl.drawElements = (...args) => {
      observe();
      drawElements.apply(gl, args);
    };
    gl.drawArrays = (...args) => {
      observe();
      drawArrays.apply(gl, args);
    };
    await next();
  } finally {
    delete gl.drawElements;
    delete gl.drawArrays;
  }
  const { network, worldSeconds, rendering, position, model } = window.eventHorizonLab.status();
  return {
    worldSeconds,
    position,
    model,
    contacts: network.contacts,
    origin: rendering.origin,
    exposure: rendering.exposure,
    hulls,
  };
}

export async function compareNetworkLighting(pilots) {
  // Shared Solara arrival faces -Z with consecutive berths 90 m apart on X.
  // Turn only the chase cameras so each draw contains both ships.
  await Promise.all(
    pilots.map(async (page) => {
      await page.waitForFunction(
        () => window.eventHorizonLab.status().network.contacts.length === 1,
      );
      const sign = await page.evaluate(() => {
        const { network, position } = window.eventHorizonLab.status();
        return Math.sign(network.contacts[0].position[0] - position[0]);
      });
      await page.mouse.move(680, 380);
      await page.mouse.down();
      await page.mouse.move(680 + sign * 185, 380, { steps: 5 });
      await page.mouse.up();
    }),
  );
  const samples = await Promise.all(pilots.map((page) => page.evaluate(sampleHulls)));
  const [a, b] = samples;
  const distance = (p, q) => Math.hypot(...p.map((x, i) => x - q[i]));
  const at = (viewer, ship) =>
    viewer.hulls.filter(
      (h) =>
        distance(
          h.offset.map((x, i) => x + viewer.origin[i]),
          ship.position,
        ) < 8,
    );
  assert.ok(Math.abs(a.worldSeconds - b.worldSeconds) < 1, JSON.stringify(samples));
  for (const [local, other] of [
    [a, b],
    [b, a],
  ]) {
    const [remote] = local.contacts;
    assert.ok(distance(remote.position, other.position) < 2);
    assert.equal(remote.model, other.model);
    const paint = (h) => JSON.stringify([h.paint, h.emission, h.tint, h.marker, h.lamps]);
    assert.ok(
      at(local, other).some(
        (h) =>
          h.marker &&
          h.paint &&
          h.star > 0 &&
          at(other, other).some(
            (g) =>
              paint(g) === paint(h) &&
              Math.abs(h.star - g.star) < 0.01 &&
              distance(h.direction, g.direction) < 0.001 &&
              distance(h.fill, g.fill) < 0.01,
          ),
      ),
      JSON.stringify(samples),
    );
  }
  return samples;
}
