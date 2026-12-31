/**
 * Optional browser QA. Set PLAYWRIGHT_MODULE to an installed Playwright module.
 * Run from the checkout being captured, with its Vite instance pointed at PORT.
 */

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';
import { Quaternion, Vector3 } from 'three';
import { engageDocking } from './engageDocking.mjs';

const [url, port, output, label, suite = 'all'] = process.argv.slice(2);
if (!url || !port || !output || !label || !process.env.PLAYWRIGHT_MODULE)
  throw new Error(
    'Usage: PLAYWRIGHT_MODULE=<path> node scripts/capturePlanetaryViews.mjs <url> <QA port> <output> <label> [all|style|surface|travel|autopilot|ecosystem|facilities|details|benchmark|benchmark-forest|benchmark-motion|descent|environment-views|environment-flight|environment-debug|environment-archetypes|environment-boundary|coastline-views|seamless-stations|seamless-multiplayer|seamless-memory|seamless-city|seamless-atmosphere]',
  );
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE);
await mkdir(output, { recursive: true });

const qa = spawn('./node_modules/.bin/tsx', ['scripts/planetaryVerification.ts'], {
  env: { ...process.env, SERVER_PORT: port },
  stdio: ['pipe', 'pipe', 'inherit'],
});
const lines = createInterface({ input: qa.stdout });
let browser;

function qaLine(predicate) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      lines.off('line', listener);
      reject(new Error('Timed out waiting for the local QA authority.'));
    }, 14000);
    function listener(line) {
      if (!predicate(line)) return;
      clearTimeout(timeout);
      lines.off('line', listener);
      resolve(line);
    }
    lines.on('line', listener);
  });
}

try {
  await qaLine((line) => line.includes('QA authority'));
  browser = await chromium.launch({
    ...(process.env.CHROME_EXECUTABLE ? { executablePath: process.env.CHROME_EXECUTABLE } : {}),
    args: ['--use-angle=metal', '--enable-webgl'],
  });
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: Number(process.env.CAPTURE_DPR ?? 1.5),
    reducedMotion: 'reduce',
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) errors.push(message.text());
  });
  page.setDefaultTimeout(22000);
  async function connectPilot(pilot, callsign) {
    await pilot.bringToFront();
    await pilot.goto(url);
    await pilot.getByRole('button', { name: /^(Enter|Resume) Main Universe$/ }).click();
    await pilot.getByText('Flight active', { exact: true }).waitFor();
    await pilot.keyboard.press('Escape');
    await pilot.getByRole('tab', { name: 'Multiplayer', exact: true }).click();
    await pilot.getByRole('textbox', { name: 'Guest callsign' }).fill(callsign);
    await pilot.getByRole('button', { name: 'Connect multiplayer', exact: true }).click();
    await pilot.getByText('Network: online', { exact: true }).waitFor();
    await pilot.keyboard.press('Escape');
  }
  await connectPilot(page, 'Planetary QA');
  const ready = page.getByRole('button', { name: 'Open map' });
  await delay(1000);
  const renderer = await page.evaluate(() => {
    const gl = document.querySelector('canvas').getContext('webgl2');
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  });
  const quality = process.env.CAPTURE_QUALITY;
  if (quality) {
    await page.keyboard.press('Escape');
    await page.getByRole('tab', { name: 'Graphics' }).click();
    await page.getByRole('combobox', { name: 'Planetary detail' }).selectOption(quality);
    await page.keyboard.press('Escape');
    await delay(1200);
  }
  const riverRain =
    suite === 'seamless-multiplayer' &&
    process.env.QA_SURFACE_SCENARIO === 'river' &&
    process.env.QA_RIVER_RAIN === '1';
  const result = { renderer, quality, errors, scenes: {} };
  const save = () => writeFile(join(output, `${label}.json`), JSON.stringify(result, null, 2));
  const send = (command) => qa.stdin.write(`${command}\n`);
  async function waitForTelemetry(read, matches, description, timeout = 35000) {
    const deadline = Date.now() + timeout;
    let state;
    do {
      state = await read();
      if (matches(state)) return state;
      await delay(50);
    } while (Date.now() < deadline);
    throw new Error(`Timed out waiting for ${description}. Last value: ${JSON.stringify(state)}.`);
  }
  const sampleStats = () =>
    page
      .evaluate(async () => {
        const { useRenderStatsStore } = await import('/src/stores/renderStatsStore.ts');
        const {
          drawCalls,
          triangles,
          patches,
          cache,
          generationMs,
          visualMiB,
          sceneryInstances,
          sceneryCells,
          scenery,
          cityBlocks,
          geometries,
          textures,
          workerFailures,
        } = useRenderStatsStore.getState();
        return {
          drawCalls,
          triangles,
          patches,
          cache,
          generationMs,
          visualMiB,
          sceneryInstances,
          sceneryCells,
          scenery,
          cityBlocks,
          geometries,
          textures,
          workerFailures,
        };
      })
      .catch(() => undefined);
  const frameRun = async () => {
    const perf = await page.context().newCDPSession(page);
    await perf.send('Performance.enable');
    const before = await perf.send('Performance.getMetrics');
    const frames = await page.evaluate(async () => {
      const diagnostics = await import('/src/stores/renderStatsStore.ts').catch(() => null);
      const flight = await import('/src/stores/flightStore.ts').catch(() => null);
      const peaks = {
        drawCalls: 0,
        triangles: 0,
        visualMiB: 0,
        workerMs: 0,
        patches: 0,
        cache: 0,
        sceneryInstances: 0,
        sceneryCells: 0,
        sceneryPending: 0,
        sceneryCache: 0,
        sceneryMissing: 0,
        sceneryGenerationMs: 0,
        sceneryLatencyMs: 0,
        sceneryBatchMs: 0,
        sceneryDropped: 0,
        workerFailures: 0,
        speedMetresPerSecond: 0,
      };
      const unsubscribe = diagnostics?.useRenderStatsStore.subscribe((state) => {
        peaks.drawCalls = Math.max(peaks.drawCalls, state.drawCalls);
        peaks.triangles = Math.max(peaks.triangles, state.triangles);
        peaks.visualMiB = Math.max(peaks.visualMiB, state.visualMiB);
        peaks.workerMs = Math.max(peaks.workerMs, state.generationMs);
        peaks.patches = Math.max(peaks.patches, state.patches);
        peaks.cache = Math.max(peaks.cache, state.cache);
        peaks.sceneryInstances = Math.max(peaks.sceneryInstances, state.sceneryInstances);
        peaks.sceneryCells = Math.max(peaks.sceneryCells, state.sceneryCells);
        if (state.scenery) {
          peaks.sceneryPending = Math.max(peaks.sceneryPending, state.scenery.pending);
          peaks.sceneryCache = Math.max(peaks.sceneryCache, state.scenery.cache);
          peaks.sceneryMissing = Math.max(peaks.sceneryMissing, state.scenery.missing);
          peaks.sceneryGenerationMs = Math.max(
            peaks.sceneryGenerationMs,
            state.scenery.generationMs,
          );
          peaks.sceneryLatencyMs = Math.max(peaks.sceneryLatencyMs, state.scenery.latencyMs);
          peaks.sceneryBatchMs = Math.max(peaks.sceneryBatchMs, state.scenery.batchMs);
          peaks.sceneryDropped = Math.max(peaks.sceneryDropped, state.scenery.dropped);
        }
        peaks.workerFailures = Math.max(peaks.workerFailures, state.workerFailures);
        peaks.speedMetresPerSecond = Math.max(
          peaks.speedMetresPerSecond,
          flight?.useFlightStore.getState().telemetry.speed ?? 0,
        );
      });
      const canvas = document.querySelector('canvas');
      const gl = canvas.getContext('webgl2');
      const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
      const queries = [];
      const gpu = [];
      let sampleNext = false;
      let activeQuery;
      const methods = [
        'drawArrays',
        'drawElements',
        'drawArraysInstanced',
        'drawElementsInstanced',
      ];
      if (timer) {
        for (const method of methods) {
          const draw = gl[method];
          gl[method] = function (...args) {
            if (sampleNext && !activeQuery && queries.length < 3) {
              sampleNext = false;
              const query = gl.createQuery();
              if (query) {
                activeQuery = query;
                gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
                // Three submits its canvas draw synchronously in one animation-frame callback.
                // End the sample when that callback has submitted its last draw.
                queueMicrotask(() => {
                  if (activeQuery !== query) return;
                  gl.endQuery(timer.TIME_ELAPSED_EXT);
                  queries.push(query);
                  activeQuery = undefined;
                });
              }
            }
            return draw.apply(this, args);
          };
        }
      }
      const pollGpu = () => {
        if (!timer) return;
        const disjoint = gl.getParameter(timer.GPU_DISJOINT_EXT);
        for (let i = queries.length - 1; i >= 0; i--) {
          const query = queries[i];
          if (!disjoint && !gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) continue;
          if (!disjoint) {
            const ms = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
            if (ms > 0) gpu.push(ms);
          }
          gl.deleteQuery(query);
          queries.splice(i, 1);
        }
      };
      const frames = [];
      let previous = 0;
      const start = performance.now();
      let visible = true;
      await new Promise((resolve) => {
        function frame(now) {
          visible &&= document.visibilityState === 'visible';
          if (previous) frames.push(now - previous);
          previous = now;
          if (frames.length % 8 === 0) pollGpu();
          if (timer && frames.length % 30 === 0) sampleNext = true;
          if (now - start < 60000) requestAnimationFrame(frame);
          else resolve();
        }
        requestAnimationFrame(frame);
      });
      unsubscribe?.();
      pollGpu();
      if (timer) {
        if (activeQuery) {
          gl.endQuery(timer.TIME_ELAPSED_EXT);
          gl.deleteQuery(activeQuery);
          activeQuery = undefined;
        }
        for (const method of methods) delete gl[method];
        for (const query of queries) gl.deleteQuery(query);
      }
      const elapsed = frames.reduce((sum, interval) => sum + interval, 0);
      frames.sort((a, b) => a - b);
      gpu.sort((a, b) => a - b);
      const at = (p) => frames[Math.min(frames.length - 1, Math.floor(frames.length * p))];
      const slowest = frames.slice(-Math.max(1, Math.ceil(frames.length * 0.01)));
      const lowOnePercent =
        (1000 * slowest.length) / slowest.reduce((sum, frame) => sum + frame, 0);
      return {
        count: frames.length,
        fps: (frames.length * 1000) / elapsed,
        lowOnePercent,
        p50: at(0.5),
        p95: at(0.95),
        p99: at(0.99),
        max: at(1),
        valid: visible && at(1) < 250,
        width: canvas.width,
        height: canvas.height,
        gpuTimerAvailable: Boolean(timer),
        gpuSamples: gpu.length,
        gpuP50Ms: gpu[Math.floor(gpu.length * 0.5)],
        gpuP95Ms: gpu[Math.floor(gpu.length * 0.95)],
        ...(diagnostics ? { peaks } : {}),
      };
    });
    const after = await perf.send('Performance.getMetrics');
    await perf.detach();
    const metric = (sample, name) => sample.metrics.find((entry) => entry.name === name)?.value;
    const startCpu = metric(before, 'TaskDuration');
    const endCpu = metric(after, 'TaskDuration');
    const mainThreadMsPerFrame =
      startCpu !== undefined && endCpu !== undefined
        ? (1000 * (endCpu - startCpu)) / frames.count
        : undefined;
    return { ...frames, mainThreadMsPerFrame };
  };
  async function screenshot(name) {
    await page.screenshot({
      path: join(output, `${label}-${name}.jpg`),
      type: 'jpeg',
      quality: 90,
      scale: 'css',
    });
  }
  async function shot(command, name = command.replaceAll(' ', '-'), benchmark = false) {
    if (suite !== 'seamless-memory') send(riverRain ? 'time 70630' : 'time 30');
    const placed = qaLine(
      (line) =>
        /^(Fixture |Survey view: |Celestial view: )/.test(line) || line.endsWith('fixture ready.'),
    );
    send(command);
    await placed;
    await delay(4200);
    const stats = await sampleStats();
    if (stats && stats.drawCalls === 0) {
      await screenshot(`${name}-diagnostic`);
      await save();
      throw new Error(`The renderer did not settle for ${name}. ${errors.slice(-4).join(' ')}`);
    }
    await screenshot(name);
    result.scenes[name] = { stats };
    if (benchmark && process.env.CAPTURE_BENCHMARK !== '0')
      result.scenes[name].frames = await frameRun();
    await save();
    console.log(label, name, result.scenes[name]);
  }
  async function jump(system) {
    await page.bringToFront();
    await page.getByRole('main').focus();
    const staged = qaLine((line) => line.startsWith('Fixture deep'));
    if (suite !== 'seamless-memory') send('time 38');
    send('deep');
    await staged;
    await delay(1400);
    await page.keyboard.press('m');
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Galaxy', exact: true }).click();
    await dialog.getByRole('button', { name: `Select ${system}`, exact: true }).click();
    await dialog.getByRole('button', { name: 'GO', exact: true }).click();
    const destination = page.getByText(`Local space : ${system}`, { exact: true });
    const respawn = page.getByRole('button', { name: 'Respawn', exact: true });
    await destination.or(respawn).waitFor({ timeout: 90000 });
    assert.ok(await destination.isVisible(), `The pilot was destroyed before reaching ${system}.`);
    await ready.waitFor({ timeout: 90000 });
    await page.waitForFunction(
      () => !document.querySelector('[aria-label="Open map"]')?.disabled,
      null,
      { timeout: 90000 },
    );
  }

  if (suite === 'autopilot') {
    const navigation = page.getByRole('region', { name: 'Navigation target' });
    const readAuthority = async (system) => {
      const status = qaLine((line) => {
        if (!line.startsWith('{"system"')) return false;
        const state = JSON.parse(line);
        return state.system === system && state.pilots.length > 0;
      });
      send('status');
      return JSON.parse(await status);
    };
    const staged = qaLine((line) => line === 'Celestial view: solara/solara-star/low');
    send('view solara-star low');
    await staged;
    const source = await readAuthority('solara');
    const [startX, startY, startZ] = source.pilots[0].flight.position;
    await waitForTelemetry(
      () =>
        page.evaluate(async () => {
          const { useExplorationStore } = await import('/src/stores/explorationStore.ts');
          return useExplorationStore.getState().chart.ship;
        }),
      ([x, y, z]) => Math.hypot(x - startX, y - startY, z - startZ) < 10,
      'the browser to receive the staged flight position',
    );

    await page.keyboard.press('KeyM');
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Galaxy', exact: true }).click();
    await dialog.getByRole('button', { name: 'Select Vesper', exact: true }).click();
    await dialog.getByRole('button', { name: 'GO', exact: true }).click();
    // Release the automatically engaged route to exercise manual lock and re-engagement.
    await navigation.getByRole('button', { name: 'Release autopilot', exact: true }).waitFor();
    await page.keyboard.press('s');
    await page.keyboard.press('s');
    await navigation.getByText('Position hold', { exact: false }).waitFor();
    await page.keyboard.press('Tab');
    await navigation.getByRole('button', { name: 'Release autopilot', exact: true }).waitFor();
    await page.keyboard.press('Tab');
    await navigation.getByRole('button', { name: 'Lock launch waypoint', exact: true }).waitFor();
    const waypoint = page
      .getByRole('list', { name: 'Navigation markers' })
      .locator('[data-contact="departure:launch-waypoint"]:not([hidden])');
    async function checkWaypoint(lock, color) {
      const marker = waypoint.and(page.locator(`[data-lock="${lock}"]`));
      const glyph = marker.locator('svg:visible');
      await glyph.waitFor();
      assert.equal(await glyph.evaluate((element) => getComputedStyle(element).color), color);
    }
    const viewport = page.viewportSize();
    await page.setViewportSize({ width: 1024, height: 680 });
    await checkWaypoint('none', 'rgb(172, 234, 202)');
    await screenshot('waypoint-ready');
    await page.setViewportSize(viewport);
    await page.keyboard.press('Tab');
    await navigation.getByRole('button', { name: 'Engage autopilot', exact: true }).waitFor();
    await checkWaypoint('manual', 'rgb(101, 226, 236)');
    await screenshot('waypoint-locked');
    await page.keyboard.press('Tab');
    await navigation.getByRole('button', { name: 'Release autopilot', exact: true }).waitFor();
    await checkWaypoint('auto', 'rgb(217, 250, 134)');
    const planned = await waitForTelemetry(
      () => readAuthority('solara'),
      (state) => {
        const { autopilot, flight } = state.pilots[0];
        const point = autopilot?.path[0];
        if (!point) return false;
        const bearing = new Vector3()
          .fromArray(point)
          .sub(new Vector3().fromArray(flight.position));
        const forward = new Vector3(0, 0, -1).applyQuaternion(
          new Quaternion().fromArray(flight.orientation),
        );
        return forward.dot(bearing.normalize()) > 0.98;
      },
      'autopilot to steer toward the waypoint',
    );
    assert.ok(planned.pilots[0].flight.selectedThrottle > 0);
    await page.keyboard.down('KeyS');
    let throttle;
    try {
      const powered = await waitForTelemetry(
        () => readAuthority('solara'),
        (state) =>
          state.pilots[0].autopilot?.phase === 'flying' &&
          state.pilots[0].flight.selectedThrottle < planned.pilots[0].flight.selectedThrottle,
        'the authority to apply pilot throttle while autopilot steers',
      );
      throttle = powered.pilots[0].flight.selectedThrottle;
    } finally {
      await page.keyboard.up('KeyS');
    }
    await screenshot('waypoint');

    await waitForTelemetry(
      () =>
        page.evaluate(async () => {
          const { useMultiplayerStore } = await import('/src/stores/multiplayerStore.ts');
          const { useExplorationStore } = await import('/src/stores/explorationStore.ts');
          const { useFlightStore } = await import('/src/stores/flightStore.ts');
          const network = useMultiplayerStore.getState();
          return {
            connected: network.status === 'online',
            roomSystem: network.systemId,
            renderedSystem: useExplorationStore.getState().systemId,
            flightPhase: useFlightStore.getState().phase,
          };
        }),
      ({ connected, roomSystem, renderedSystem, flightPhase }) =>
        connected &&
        roomSystem === 'vesper' &&
        renderedSystem === 'vesper' &&
        flightPhase === 'flying',
      'the pilot to resume flight in Vesper',
      90000,
    );
    const arrival = await readAuthority('vesper');
    assert.equal(arrival.pilots[0].id, source.pilots[0].id);
    assert.equal(arrival.pilots[0].autopilot, null);
    await screenshot('arrival');
    result.scenes.autopilot = {
      source: source.system,
      start: source.pilots[0].flight.position,
      route: planned.pilots[0].autopilot.path,
      throttleBeforeInput: planned.pilots[0].flight.selectedThrottle,
      throttleAfterInput: throttle,
      destination: arrival.system,
    };
  }
  if (suite === 'seamless-atmosphere') {
    for (const stage of ['cloud-above', 'cloud-inside', 'cloud-below'])
      await shot(`survey ${stage}`, stage);
    await shot('weather', 'local-weather');
    await jump('Aether');
    for (const light of ['day', 'dusk', 'night', 'dawn']) await shot(light, `city-${light}`);
  }
  if (suite === 'seamless-city') {
    await shot('city-approach', 'capital-from-above');
    await page.getByRole('main').focus();
    const samples = [];
    await page.keyboard.down('w');
    try {
      for (let frame = 1; frame <= 8; frame++) {
        if (frame === 5) await page.keyboard.up('w');
        if (frame === 7) await page.keyboard.down('s');
        await delay(940);
        await screenshot(`capital-flight-${frame}`);
        const telemetry = await page.evaluate(async () => {
          const { useFlightStore } = await import('/src/stores/flightStore.ts');
          const { usePlanetaryStore } = await import('/src/stores/planetaryStore.ts');
          return {
            speed: useFlightStore.getState().telemetry.speed,
            altitude: usePlanetaryStore.getState().readout?.altitude,
          };
        });
        samples.push({ frame, ...telemetry, stats: await sampleStats() });
      }
    } finally {
      await page.keyboard.up('w');
      await page.keyboard.up('s');
    }
    result.scenes.capital = { samples };
    await save();
    assert.ok(
      samples.some(({ speed }) => speed > 300),
      'Capital approach must cover ground under normal flight input.',
    );
  }
  if (suite === 'seamless-stations') {
    const guidance = page.getByRole('region', { name: 'Landing guidance' });
    const transitions = [];
    const phaseNow = () =>
      page.evaluate(async () => {
        const { useStationStore } = await import('/src/stores/stationStore.ts');
        const { useFlightStore } = await import('/src/stores/flightStore.ts');
        const dock = useStationStore.getState().readout;
        return {
          phase: dock?.phase,
          station: dock?.stationId,
          port: dock?.portId,
          distance: dock?.captureDistance,
          notice: useFlightStore.getState().notice,
        };
      });
    const phase = async (target) =>
      waitForTelemetry(
        phaseNow,
        (current) => {
          const previous = transitions.at(-1);
          if (current.phase !== previous?.phase || current.notice !== previous?.notice)
            transitions.push(current);
          return current.phase === target;
        },
        `docking phase ${target}`,
      );
    for (const [fixture, name] of [
      ['station', 'orbital'],
      ['city', 'surface'],
    ]) {
      await shot(fixture, `${name}-approach`);
      transitions.length = 0;
      await page.bringToFront();
      await page.getByRole('main').focus();
      try {
        await engageDocking(page, fixture === 'city' ? 'Port Helios' : 'Solara Orbital');
        await phase('landed');
        await screenshot(`${name}-docked`);
        await page.keyboard.press('Tab');
        await phase('taking-off');
        await screenshot(`${name}-undocking`);
        await phase('none');
        result.scenes[name] = {
          docked: true,
          undocked: true,
          departure: await sampleStats(),
          transitions: [...transitions],
        };
        await save();
      } catch (error) {
        const status = qaLine((line) => line.startsWith('{"system"'));
        send('status');
        const authority = JSON.parse(await status);
        result.scenes[name] = {
          transitions: [...transitions],
          authority: authority.pilots.map(({ docking }) => docking),
        };
        await save();
        await screenshot(`${name}-diagnostic`);
        throw error;
      }
    }
    assert.ok(await guidance.isVisible());
  }
  if (suite === 'seamless-memory') {
    const visits = [];
    const approaches = { Vesper: 'view rime low', Aether: 'view serein low', Solara: 'city' };
    await shot('view cairn low', 'initial-approach');
    for (const system of ['Vesper', 'Aether', 'Solara', 'Vesper', 'Solara', 'Vesper']) {
      try {
        await jump(system);
        await shot(approaches[system], `visit-${visits.length + 1}-${system.toLowerCase()}`);
        await delay(1500);
        visits.push({ system, stats: await sampleStats() });
        result.scenes.memory = { visits };
        await save();
      } catch (error) {
        const status = await page.evaluate(async () => {
          const { useExplorationStore } = await import('/src/stores/explorationStore.ts');
          const { systemId, jump, error } = useExplorationStore.getState();
          return { systemId, jump, error };
        });
        result.scenes.memory = { visits, failedAt: system, status };
        await save();
        await screenshot('memory-diagnostic');
        throw error;
      }
    }
  }
  if (suite === 'seamless-multiplayer') {
    const observer = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'reduce',
    });
    observer.on('pageerror', (error) => errors.push(error.message));
    observer.on('console', (message) => {
      if (['error', 'warning'].includes(message.type())) errors.push(message.text());
    });
    try {
      await connectPilot(observer, 'Surface Observer');
      await observer.keyboard.press('Escape');
      await observer.getByRole('tab', { name: 'Graphics', exact: true }).click();
      await observer.getByRole('combobox', { name: 'Planetary detail' }).selectOption('low');
      await observer.keyboard.press('Escape');
      await page.bringToFront();
      const start = process.env.QA_SURFACE_SCENARIO === 'river' ? 'river' : 'low';
      await shot(start, 'high-client');
      const read = (client) =>
        client.evaluate(async () => {
          const { useSceneStore } = await import('/src/stores/sceneStore.ts');
          const { usePlanetaryStore } = await import('/src/stores/planetaryStore.ts');
          const { useRenderStatsStore } = await import('/src/stores/renderStatsStore.ts');
          const { readout } = usePlanetaryStore.getState();
          return {
            preset: useSceneStore.getState().celestialQuality,
            body: readout?.bodyId,
            weather: readout?.weather,
            altitude: readout?.altitude,
            terrain: useRenderStatsStore.getState().patches,
          };
        });
      const high = await read(page);
      await observer.bringToFront();
      await delay(3000);
      const low = await read(observer);
      await observer.screenshot({ path: join(output, `${label}-low-client.jpg`), type: 'jpeg' });
      const paired = qaLine(
        (line) => line.startsWith('{"system"') && JSON.parse(line).pilots.length === 2,
      );
      send('status');
      const authority = JSON.parse(await paired);
      result.scenes.multiplayer = {
        start,
        high,
        low,
        authority: {
          system: authority.system,
          pilots: authority.pilots.map(({ name, health, docking }) => ({ name, health, docking })),
        },
      };
      await save();
      assert.equal(high.preset, 'high');
      assert.equal(low.preset, 'low');
      assert.equal(high.body, 'pelagos');
      assert.equal(low.body, high.body);
      if (riverRain) {
        assert.equal(high.weather?.kind, 'rain');
        assert.equal(low.weather?.kind, 'rain');
        assert.ok(high.weather.intensity > 0.9 && low.weather.intensity > 0.9);
        assert.ok(Math.abs(high.weather.intensity - low.weather.intensity) < 0.05);
      }
      assert.ok(Math.abs(high.altitude - low.altitude) < 3);
      assert.ok(high.terrain > low.terrain);
    } finally {
      await observer.close();
    }
  }
  if (suite === 'environment-archetypes') {
    async function fly(command) {
      const name = command.replaceAll(' ', '-');
      await shot(command);
      await page.getByRole('main').focus();
      await page.keyboard.down('w');
      try {
        await delay(1900);
      } finally {
        await page.keyboard.up('w');
      }
      const speed = await page.evaluate(async () => {
        const { useFlightStore } = await import('/src/stores/flightStore.ts');
        return useFlightStore.getState().telemetry.speed;
      });
      assert.ok(speed > 65, `The pilot must fly at ${name}. Received ${speed} m/s.`);
      await page.keyboard.down('e');
      try {
        await delay(650);
      } finally {
        await page.keyboard.up('e');
      }
      await screenshot(`${name}-flight`);
      result.scenes[name].flight = { speed, stats: await sampleStats() };
      await save();
    }
    await fly('view lyra ground');
    await fly('view cairn low');
    await jump('Vesper');
    await shot('view nacre ring');
    await fly('view rime low');
    await jump('Aether');
    await fly('view pyra low');
    await fly('view serein ecosystem');
    await jump('Solara');
    await fly('forest');
  }
  if (suite === 'environment-boundary') {
    await shot('survey forest-edge', 'boundary-start');
    await page.getByRole('main').focus();
    const probe = () =>
      page.evaluate(async () => {
        const { useFlightStore } = await import('/src/stores/flightStore.ts');
        const { usePlanetaryStore } = await import('/src/stores/planetaryStore.ts');
        const { speed, heading } = useFlightStore.getState().telemetry;
        return { speed, heading, altitude: usePlanetaryStore.getState().readout?.altitude ?? 0 };
      });
    const samples = [];
    async function record(key, duration, name) {
      const trace = [await probe()];
      await page.keyboard.down(key);
      try {
        for (let elapsed = 0; elapsed < duration; elapsed += 200) {
          await delay(Math.min(200, duration - elapsed));
          trace.push(await probe());
        }
      } finally {
        await page.keyboard.up(key);
      }
      const altitudes = trace.map(({ altitude }) => altitude);
      samples.push({
        name,
        ...(await probe()),
        minAltitude: Math.min(...altitudes),
        maxAltitude: Math.max(...altitudes),
        stats: await sampleStats(),
      });
      await screenshot(name);
    }
    const start = await probe();
    await record('e', 850, 'stationary-turn');
    await record('q', 800, 'reverse-turn');
    await record('r', 2700, 'climb-1');
    await record('v', 3600, 'descend-1');
    await record('r', 2700, 'climb-2');
    await record('v', 3600, 'descend-2');
    result.scenes.boundary = { start, samples };
    await save();
    const turn = Math.abs(((samples[0].heading - start.heading + 540) % 360) - 180);
    assert.ok(turn > 5 && samples[0].speed < 40, 'The pilot must turn while nearly stationary.');
    for (const [climb, descent] of [
      [samples[2], samples[3]],
      [samples[4], samples[5]],
    ]) {
      assert.ok(
        climb.altitude > climb.minAltitude + 15 && descent.altitude < descent.maxAltitude - 15,
        'Each reversal must produce a measurable climb and descent.',
      );
    }
  }
  if (suite === 'environment-debug') await shot('survey forest-edge', 'coverage');
  if (suite === 'environment-views') {
    for (const command of [
      'survey forest-high',
      'survey forest-floor',
      'survey ridge-valley',
      'city-approach',
      'survey pad-above',
    ])
      await shot(command);
  }
  if (suite === 'coastline-views')
    for (const view of ['sea-low', 'beach', 'lake', 'ridge-high'])
      await shot(`survey ${view}`, view);
  if (suite === 'environment-flight') {
    await shot('survey forest-edge', 'sequence-start');
    await page.bringToFront();
    await page.getByRole('main').focus();
    const samples = [];
    await page.keyboard.down('w');
    try {
      for (let i = 1; i <= 12; i++) {
        if (i === 4) await page.keyboard.up('w');
        if (i === 9) await page.keyboard.down('s');
        await delay(740);
        await screenshot(`flight-${String(i).padStart(2, '0')}`);
        const telemetry = await page.evaluate(async () => {
          const { useFlightStore } = await import('/src/stores/flightStore.ts');
          const { usePlanetaryStore } = await import('/src/stores/planetaryStore.ts');
          return {
            speed: useFlightStore.getState().telemetry.speed,
            altitude: usePlanetaryStore.getState().readout?.altitude,
          };
        });
        samples.push({ frame: i, ...telemetry, stats: await sampleStats() });
      }
    } finally {
      await page.keyboard.up('w');
      await page.keyboard.up('s');
    }
    result.scenes.sequence = { samples };
    await save();
    assert.ok(
      samples.some(({ speed }) => speed > 100),
      'Sequence must contain continuous flight.',
    );
  }
  if (suite === 'benchmark-forest') await shot('forest', 'forest', true);
  if (suite === 'benchmark') {
    await shot('orbit', 'orbit', true);
    await shot('forest', 'forest', true);
  }
  if (suite === 'benchmark' || suite === 'benchmark-motion') {
    await page.bringToFront();
    await page.getByRole('main').focus();
    send('deep');
    await delay(3500);
    const placed = qaLine((line) => line.startsWith('Fixture forest'));
    send('forest');
    await placed;
    await delay(200);
    const moving = frameRun();
    await page.keyboard.down('w');
    await delay(2600);
    await page.keyboard.up('w');
    await delay(10500);
    await page.keyboard.down('s');
    await delay(3000);
    await page.keyboard.up('s');
    result.scenes['streaming-flight'] = { frames: await moving, stats: await sampleStats() };
    await save();
    const speed = result.scenes['streaming-flight'].frames.peaks?.speedMetresPerSecond;
    if (speed !== undefined)
      assert.ok(speed > 100, `The pilot must fly through streamed terrain. Received ${speed} m/s.`);
    console.log(label, 'streaming-flight', result.scenes['streaming-flight']);
  }
  if (suite === 'descent') {
    await page.setViewportSize({ width: 1024, height: 768 });
    const graphics = page.getByRole('tab', { name: 'Graphics' });
    await page.keyboard.press('Escape');
    await graphics.click();
    const setting = page.getByRole('combobox', { name: 'Planetary detail' });
    for (const quality of ['low', 'ultra', 'custom', 'adaptive', 'high']) {
      await setting.selectOption(quality);
      if (quality === 'custom') {
        await page.getByRole('combobox', { name: 'Render resolution' }).selectOption('0');
        await page.getByRole('combobox', { name: 'Vegetation density' }).selectOption('1');
        await page.waitForFunction(() => document.querySelector('canvas')?.width < 800);
      }
      await page.keyboard.press('Escape');
      await delay(1100);
      await page.keyboard.press('Escape');
      await graphics.click();
      await setting.waitFor();
    }
    await page.getByRole('button', { name: 'Scanlines on' }).click();
    assert.equal(await page.locator('[data-scanlines]').count(), 0);
    await page.getByRole('button', { name: 'Scanlines off' }).click();
    assert.equal(await page.locator('[data-scanlines]').count(), 1);
    await page.keyboard.press('Escape');
    await page.keyboard.press('m');
    await page.getByRole('region', { name: 'Local system chart', exact: true }).waitFor();
    const chart = page.getByRole('dialog');
    await chart.waitFor();
    await page.keyboard.press('Tab');
    assert.equal(await chart.evaluate((dialog) => dialog.contains(document.activeElement)), true);
    await page.keyboard.press('Escape');
    await chart.waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 1024);
    await page.setViewportSize({ width: 1920, height: 1080 });
    const guidance = page.getByRole('region', { name: 'Landing guidance' });
    await shot(process.env.CAPTURE_DESCENT_START ?? 'orbit', 'descent-start');
    await page.bringToFront();
    await page.getByRole('main').focus();
    const flightState = () =>
      page.evaluate(async () => {
        const { usePlanetaryStore } = await import('/src/stores/planetaryStore.ts');
        const { useFlightStore } = await import('/src/stores/flightStore.ts');
        const planet = usePlanetaryStore.getState().readout;
        return {
          altitude: planet?.altitude,
          verticalSpeed: planet?.verticalSpeed,
          surface: planet?.phase,
          approach: planet?.approachStage,
          active: useFlightStore.getState().phase,
          focus: document.hasFocus(),
        };
      });
    try {
      await page.keyboard.down('v');
      await delay(6000);
      const state = await flightState();
      console.log('Continuous descent after six seconds', state);
      assert.ok(state.verticalSpeed < -8, 'The pilot must be descending under normal controls.');
      await guidance
        .getByText('Ground clearance', { exact: true })
        .or(page.getByRole('button', { name: /^Take off\b/i }))
        .first()
        .waitFor({ timeout: 95000 });
      await screenshot('continuous-final-approach');
      await page.keyboard.press('c');
      await page.getByRole('button', { name: /^Take off\b/i }).waitFor({ timeout: 65000 });
    } catch (error) {
      const state = await flightState();
      result.scenes.descent = { landed: false, state };
      await save();
      console.error('Continuous descent state', state, errors);
      await screenshot('descent-diagnostic');
      throw error;
    } finally {
      await page.keyboard.up('v');
    }
    await screenshot('continuous-landed-cockpit');
    await page.keyboard.press('Tab');
    await guidance.getByText('Takeoff in progress', { exact: false }).waitFor();
    await screenshot('continuous-takeoff');
    let returnAltitude;
    if (process.env.CAPTURE_DESCENT_RETURN_ORBIT === '1') {
      await waitForTelemetry(
        flightState,
        ({ surface }) => surface === 'flying',
        'ascent clearance',
      );
      await page.keyboard.down('r');
      try {
        const orbit = await waitForTelemetry(
          flightState,
          ({ altitude }) => altitude > 21000,
          'ascent above 21 km',
          115000,
        );
        returnAltitude = orbit.altitude;
        await screenshot('continuous-return-to-orbit');
      } finally {
        await page.keyboard.up('r');
      }
    }
    result.scenes.descent = {
      landed: true,
      takeoff: true,
      desktopControls: true,
      returnedToOrbit: returnAltitude !== undefined,
      returnAltitude,
      stats: await sampleStats(),
    };
  }
  if (suite === 'style') {
    for (const command of [
      'ridge',
      'survey ridge-valley',
      'forest',
      'survey forest-floor',
      'survey forest-edge',
      'survey ridge-high',
      'coast',
      'survey lake',
      'survey sea-low',
      'survey cloud-bank',
      'survey pad-above',
      'city-approach',
      'land',
      'view pelagos deep',
      'view pelagos entry',
      'view lyra ground',
      'view cairn low',
      'view solara-star deep',
      'view aureole deep',
    ])
      await shot(command);
  }
  if (suite === 'facilities') {
    await shot('survey meadow-floor');
    await shot('city');
    await shot('city-pad');
  }
  if (suite === 'details') await shot('survey cloud-bank', 'cloud-bank');
  if (suite === 'all' || suite === 'surface') {
    await shot('ridge');
    await shot('forest', 'forest', true);
    await shot('orbit', 'orbit', true);
    await shot('view pelagos deep');
    await shot('view pelagos orbit night');
    await shot('coast');
    for (const name of [
      'ridge-high',
      'ridge-valley',
      'ridge-peak',
      'ridge-ground',
      'forest-high',
      'forest-clearing',
      'forest-floor',
      'forest-edge',
      'sea-low',
      'beach',
      'lake',
      'cloud-above',
      'cloud-inside',
      'cloud-bank',
      'cloud-below',
      'pad-above',
    ])
      await shot(`survey ${name}`, name);
    await shot('weather', 'pelagos-overcast');
    await shot('city-approach');
    await shot('city-pad');
    await shot('land', 'final-approach');
    await page.keyboard.press('c');
    await delay(2800);
    await screenshot('landed-cockpit');
    await page.keyboard.press('c');
    await page.keyboard.press('c');
    await page.keyboard.press('c');
    await delay(2200);
    await screenshot('landed-chase');
    await page.keyboard.press('Tab');
    await delay(900);
    await screenshot('takeoff');
    for (const command of [
      'view lyra ground',
      'view cairn low',
      'view aureole deep',
      'view solara-star deep',
    ])
      await shot(command);
  }
  if (suite === 'ecosystem') {
    await jump('Aether');
    await shot('view serein ecosystem');
  }
  if (suite === 'all' || suite === 'travel') {
    await jump('Vesper');
    await shot('view nacre deep');
    await shot('view nacre orbit night');
    await shot('view rime low');
    await jump('Aether');
    await shot('view pyra low');
    for (const light of ['day', 'dawn', 'dusk']) await shot(light, `aether-${light}`);
    await shot('view serein orbit');
    await shot('view serein low');
    await shot('view serein ecosystem');
    await jump('Solara');
  }
  await save();
  if (errors.length) {
    console.error(errors);
    process.exitCode = 1;
  }
} finally {
  await browser?.close();
  qa.stdin.end('exit\n');
  lines.close();
}
