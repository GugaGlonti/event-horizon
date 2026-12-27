import { randomInt } from 'node:crypto';
import { mkdir, readFile, realpath } from 'node:fs/promises';
import { createServer, type IncomingMessage } from 'node:http';
import { homedir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { roster } from '../../src/engine/fleet/career';
import { BatchRunner } from './batch';
import { isScripted, refreshDialogue } from './catalogue';
import { castRevision, castVoices, checkTake, compare, rosterChecks, thresholds } from './identity';
import { choose, exportApproved, readLibrary } from './library';
import { mlxReady, supportsMlx } from './mlx';
import { download, installed, modelById, models } from './models';
import { production, publish, reviewQueue, verifyPublished } from './production';
import {
  auditionTakes,
  generate,
  history,
  lines,
  profiles,
  readTake,
  roleAuditions,
  takeFile,
  validKey,
} from './takes';

const root = fileURLToPath(new URL('../../', import.meta.url));
const gameVoices = join(root, 'public', 'assets', 'voices');
const port = 43179;
const host = `127.0.0.1:${port}`;

async function body(request: IncomingMessage) {
  if (
    request.headers.origin !== `http://${host}` ||
    request.headers['content-type'] !== 'application/json'
  )
    throw new Error('Use the local lab to submit requests.');
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > 8192) throw new Error('Request too large.');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
}

function serve(home: string) {
  const batches = new BatchRunner(home);
  async function libraryView() {
    const state = await readLibrary(home);
    const revision = castRevision(state.cast);
    try {
      const checks = rosterChecks(await castVoices(home, state.cast));
      return { ...state, revision, checks };
    } catch (error) {
      return {
        ...state,
        revision,
        checks: [],
        error: error instanceof Error ? error.message : 'Unable to check cast.',
      };
    }
  }
  const files = new Map([
    ['/', ['tools/voice-lab/index.html', 'text/html']],
    ['/casting.js', ['tools/voice-lab/casting.js', 'text/javascript']],
    ['/studio.js', ['tools/voice-lab/studio.js', 'text/javascript']],
    ['/production.js', ['tools/voice-lab/production.js', 'text/javascript']],
    ['/lab.css', ['tools/voice-lab/lab.css', 'text/css']],
    ['/lab.js', ['tools/voice-lab/lab.js', 'text/javascript']],
    ['/font.ttf', ['public/assets/fonts/ShareTechMono-Regular.ttf', 'font/ttf']],
    ...Object.entries(roster)
      .filter(([id]) => lines.some((l) => l.speaker === id))
      .map(([id, person]): [string, [string, string]] => [
        `/portrait/${id}`,
        [`public/assets/characters/${person.folder}/portrait.webp`, 'image/webp'],
      ]),
  ] as [string, [string, string]][]);
  let job: { name: string; progress: number | null } | null = null;
  const watching = new Set<string>();
  let watchError = '';
  async function queue(input: unknown, resume = false) {
    const { state, finished } = await batches.start(input, resume);
    finished.catch((error) => console.error('Unable to persist the batch', error));
    return state;
  }
  // Opt in per speaker for this server session. Never displace a paused or failed job.
  async function regenerate() {
    if (!watching.size || job || batches.active) return;
    job = { name: 'Checking for dialogue changes', progress: null };
    try {
      const last = await batches.status();
      if (last && last.status !== 'complete') return;
      refreshDialogue();
      watchError = '';
      for (const speaker of watching) {
        const { rows } = await production(home, gameVoices, speaker);
        const only = rows.filter((r) => r.render && r.state === 'Outdated').map((r) => r.id);
        if (!only.length) continue;
        await queue({
          kind: 'cast',
          speaker,
          only,
          count: 1,
          screen: installed(home, modelById('whisper')),
        });
        break;
      }
    } catch (error) {
      watchError = error instanceof Error ? error.message : 'Automatic regeneration failed.';
    } finally {
      job = null;
    }
  }
  setInterval(regenerate, 5000).unref();
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
    );
    if (req.headers.host !== host || req.headers['sec-fetch-site'] === 'cross-site') {
      res.writeHead(403).end();
      return;
    }
    const path = req.url ?? '';
    const json = (data: unknown, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(data));
    };
    try {
      if (req.method === 'GET') {
        const file = files.get(path);
        if (file) {
          const bytes = await readFile(join(root, file[0]));
          res.writeHead(200, { 'Content-Type': file[1] }).end(bytes);
          return;
        }
        if (path === '/job') return json(job);
        if (path === '/batch') return json(await batches.status());
        if (path.startsWith('/production?')) {
          if (!job && !batches.active) refreshDialogue();
          const speaker = new URL(path, `http://${host}`).searchParams.get('speaker') ?? '';
          const { rows, revision, withdrawn } = await production(home, gameVoices, speaker);
          return json({
            rows,
            revision,
            withdrawn,
            lines,
            profiles,
            watching: watching.has(speaker),
            watchError,
            batch: await batches.status(),
          });
        }
        if (path.startsWith('/history?')) {
          const params = new URL(path, `http://${host}`).searchParams;
          const line = params.get('line') || undefined;
          const offset = z.coerce
            .number()
            .int()
            .min(0)
            .parse(params.get('offset') ?? 0);
          const subset = params.get('subset');
          if (subset === 'auditions')
            return json(await auditionTakes(home, params.get('speaker') ?? ''));
          const library = await readLibrary(home);
          if (subset === 'review') {
            const queue = await reviewQueue(home);
            const selected = lines.filter(
              (l) => l.speaker === params.get('speaker') && (!line || l.id === line),
            );
            const keys = new Set(selected.flatMap((l) => queue[l.id] ?? []));
            for (const pin of library.cast) {
              if (pin.speaker === params.get('speaker')) keys.add(pin.key);
            }
            for (const a of library.approved) {
              if (selected.some((l) => l.id === a.line)) keys.add(a.key);
            }
            return json(await history(home, line, offset, keys));
          }
          const keys =
            subset === 'batch' || subset === 'flagged'
              ? new Set((await batches.status())?.keys ?? [])
              : subset === 'approved'
                ? new Set(library.approved.map((a) => a.key))
                : subset === 'cast'
                  ? new Set(library.cast.map((a) => a.key))
                  : undefined;
          return json(await history(home, line, offset, keys, subset === 'flagged'));
        }
        if (path === '/lab') {
          if (!job && !batches.active) refreshDialogue();
          return json({
            lines,
            profiles,
            auditions: await roleAuditions(home),
            home,
            models: models.map((m) => ({
              id: m.id,
              name: m.name,
              bytes: m.bytes,
              voices: m.voices,
              direction: m.direction,
              role: m.role,
              card: m.card,
              notes: m.notes,
              installed: installed(home, m),
              mlx: !!m.snapshot,
              supported: !m.snapshot || supportsMlx,
            })),
            mlxReady: mlxReady(home),
            library: await libraryView(),
            thresholds,
            batch: await batches.status(),
          });
        }
        const key = path.slice(1, -4);
        if (path.endsWith('.wav') && validKey.test(key)) {
          const data = await readFile(takeFile(home, key, 'wav'));
          res
            .writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': data.length })
            .end(data);
          return;
        }
      }
      if (
        req.method !== 'POST' ||
        ![
          '/download',
          '/generate',
          '/batch',
          '/pause',
          '/resume',
          '/discard',
          '/choose',
          '/compare',
          '/check',
          '/export',
          '/publish',
          '/watch',
          '/regenerate',
        ].includes(path)
      ) {
        res.writeHead(404).end();
        return;
      }
      const input = await body(req);
      if (path === '/watch') {
        const { speaker, enabled } = z
          .strictObject({ speaker: z.string(), enabled: z.boolean() })
          .parse(input);
        if (enabled) {
          if (!lines.some((l) => l.speaker === speaker && isScripted(l.id)))
            throw new Error('No scripted dialogue.');
          watching.add(speaker);
        } else watching.delete(speaker);
        watchError = '';
        return json({ enabled });
      }
      if (path === '/pause') {
        batches.pause();
        return json({ stopping: true });
      }
      if (job || batches.active) return json({ error: 'Another job is running.' }, 409);
      job = { name: 'Updating the studio', progress: null };
      try {
        if (path !== '/discard' && path !== '/download') refreshDialogue();
        if (path === '/publish') {
          const { speaker, revision, line } = z
            .strictObject({
              speaker: z.string(),
              revision: z.string().regex(validKey),
              line: z.string().min(1).optional(),
            })
            .parse(input);
          return json(await publish(home, gameVoices, speaker, revision, line));
        }
        if (path === '/regenerate') {
          const { speaker, count, seed, screen, outdated } = z
            .strictObject({
              speaker: z.string(),
              count: z.int().min(1).max(50),
              seed: z.int().optional(),
              screen: z.boolean(),
              outdated: z.boolean().default(false),
            })
            .parse(input);
          const { rows } = await production(home, gameVoices, speaker);
          const only = rows
            .filter((row) => row.render && (!outdated || row.state === 'Outdated'))
            .map((row) => row.id);
          if (!only.length) throw new Error('No missing or outdated lines ready to render.');
          return json(await queue({ kind: 'cast', speaker, only, count, seed, screen }), 202);
        }
        if (path === '/choose') {
          await choose(home, input);
          return json(await libraryView());
        }
        if (path === '/compare') {
          const key = z.string().regex(validKey);
          const { left, right } = z.strictObject({ left: key, right: key }).parse(input);
          return json(await compare(home, left, right));
        }
        if (path === '/check') {
          const { key } = z.strictObject({ key: z.string().regex(validKey) }).parse(input);
          const take = await readTake(home, key);
          if (!take) throw new Error('Missing or damaged take.');
          const voices = await castVoices(home, (await readLibrary(home)).cast);
          return json(await checkTake(home, take, voices));
        }
        if (path === '/export')
          return json(
            await exportApproved(
              home,
              z.strictObject({ speaker: z.string() }).parse(input).speaker,
            ),
          );
        if (path === '/discard') {
          await batches.discard();
          return json(null);
        }
        if (path === '/batch' || path === '/resume') {
          return json(await queue(input, path === '/resume'), 202);
        }
        if (path === '/download') {
          const model = modelById(z.strictObject({ model: z.string() }).parse(input).model);
          const active = { name: `Downloading ${model.name}`, progress: 0 };
          job = active;
          await download(home, model, (bytes, stage) => {
            active.progress = Math.floor((100 * bytes) / model.bytes);
            active.name = stage ?? `Downloading ${model.name}`;
            if (bytes === model.bytes) active.name = `Verifying ${model.name}`;
          });
          return json({ installed: true });
        }
        job = { name: 'Generating locally', progress: null };
        return json(await generate(home, input));
      } finally {
        job = null;
      }
    } catch (error) {
      json({ error: error instanceof Error ? error.message : 'Voice lab error.' }, 400);
    }
  });
  server.listen(port, '127.0.0.1', () =>
    console.log(`Voice lab → http://${host}\nLocal files → ${home}`),
  );
  server.on('error', (error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

async function main() {
  if (process.argv[2] === 'verify') {
    console.log(`Verified ${await verifyPublished(gameVoices)} published voice clips.`);
    return;
  }
  const folder = resolve(
    process.env.EH_VOICE_HOME || join(homedir(), '.cache', 'event-horizon', 'voices'),
  );
  const check = (path: string) => {
    if ((path + sep).startsWith(root)) throw new Error('Set EH_VOICE_HOME outside the project.');
  };
  check(folder);
  await mkdir(folder, { recursive: true });
  const home = await realpath(folder);
  check(home);
  const [command, id, modelId, voice, ...args] = process.argv.slice(2);
  if (!command) return serve(home);
  if (command === 'batch' && id) {
    const { values } = parseArgs({
      args: process.argv.slice(4),
      options: { takes: { type: 'string' }, seed: { type: 'string' }, line: { type: 'string' } },
    });
    const result = await fetch(`http://${host}/batch`, {
      method: 'POST',
      headers: { Origin: `http://${host}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'cast',
        speaker: id,
        count: Number(values.takes ?? 20),
        seed: values.seed === undefined ? undefined : Number(values.seed),
        line: values.line,
      }),
    }).catch(() => {
      throw new Error('Start npm run voices in another terminal first.');
    });
    const batch = (await result.json()) as { error?: string; keys: string[] };
    if (!result.ok) throw new Error(batch.error);
    console.log(`Queued ${batch.keys.length} takes on http://${host}. Keep that server running.`);
    return;
  }
  if (command === 'list') {
    for (const m of models)
      console.log(m.id, installed(home, m) ? 'ready' : 'download', m.voices.join(', '));
    for (const line of lines) console.log(line.id, line.text);
    return;
  }
  if (command === 'download' && id) {
    const model = modelById(id);
    await download(home, model, () => {});
    console.log(`${model.name} ready in ${home}`);
    return;
  }
  if (command === 'generate' && id && modelId && voice) {
    const model = modelById(modelId);
    const { values } = parseArgs({
      args,
      options: {
        direction: { type: 'string' },
        description: { type: 'string' },
        takes: { type: 'string' },
        seed: { type: 'string' },
      },
    });
    if (!model.direction && args.length)
      throw new Error('Acting options require qwen3-design or qwen3-custom.');
    if (model.direction && !values.direction)
      throw new Error('Provide --direction for this model.');
    const count = z.coerce
      .number()
      .int()
      .min(1)
      .max(50)
      .parse(values.takes ?? 1);
    const seed = values.seed === undefined ? randomInt(100_000_000) : Number(values.seed);
    if (model.direction) console.log('Batch seed', seed);
    for (let i = 1; i <= count; i++) {
      const { take, cached } = await generate(home, {
        line: id,
        model: modelId,
        voice,
        performance: model.direction
          ? { direction: values.direction, description: values.description, seed, take: i }
          : undefined,
      });
      console.log(cached ? 'Cached' : 'Generated', takeFile(home, take.key, 'wav'));
      console.log('Manifest', takeFile(home, take.key, 'json'));
    }
    return;
  }
  throw new Error(
    'Use npm run voices or append -- list | download MODEL | batch SPEAKER [--takes N] | generate LINE MODEL VOICE [--direction TEXT --description TEXT --takes 1..50 --seed NUMBER]',
  );
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
