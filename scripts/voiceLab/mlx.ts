import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { release } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const requirements = fileURLToPath(
  new URL('../../tools/voice-lab/mlx-requirements.txt', import.meta.url),
);
const lock = createHash('sha256').update(readFileSync(requirements)).digest('hex').slice(0, 16);
export const mlxRuntime = `mlx-audio@0.6.13/${lock}`;
export const mlxWorker = fileURLToPath(
  new URL('../../tools/voice-lab/render_mlx.py', import.meta.url),
);
export const supportsMlx =
  process.platform === 'darwin' &&
  process.arch === 'arm64' &&
  Number(release().split('.')[0]) >= 24;

const environment = (home: string) => join(home, 'runtime', `mlx-${lock}`);
export const mlxPython = (home: string) => join(environment(home), 'bin', 'python');
export const mlxReady = (home: string) =>
  existsSync(mlxPython(home)) && existsSync(join(environment(home), '.ready'));

export async function prepareMlx(home: string) {
  if (!supportsMlx)
    throw new Error('These MLX models require Apple Silicon and macOS 15 or newer.');
  if (mlxReady(home)) return;
  const run = promisify(execFile);
  const dir = environment(home);
  try {
    await run('python3.12', ['-I', '-m', 'venv', dir], { timeout: 120_000 });
  } catch {
    throw new Error(
      'Install Python 3.12 with venv support and make python3.12 available on PATH, then retry.',
    );
  }
  const python = mlxPython(home);
  const install = [
    '-I',
    '-m',
    'pip',
    '--isolated',
    '--disable-pip-version-check',
    'install',
    '--only-binary=:all:',
    '--no-deps',
    '--quiet',
  ];
  // Python 3.12's bundled pip cannot parse the optional extras in mlx-audio.
  const pip =
    'https://files.pythonhosted.org/packages/81/58/267b69da183283de67d6f1567dca30b7725f556a5a96451a096e426097e4/pip-26.3.1-py3-none-any.whl#sha256=5a08f47025d7d2502ca1434017098ba9ad26ab253cbfde8065aa4accc0d22afb';
  await run(python, [...install, pip], { timeout: 120_000 });
  await run(python, [...install, '--require-hashes', '-r', requirements], { timeout: 900_000 });
  await run(python, ['-I', '-c', 'import mlx.core, mlx_audio.tts.utils, audiotsm'], {
    timeout: 120_000,
  });
  await writeFile(join(dir, '.ready'), mlxRuntime);
}
