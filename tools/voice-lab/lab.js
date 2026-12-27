import { createStudio } from './studio.js';

let studio;
const el = (id) => document.getElementById(id);
const value = (id) => el(id).value;
const options = (id, entries) =>
  el(id).replaceChildren(...entries.map(([key, label]) => new Option(label, key)));
const status = (message, error = false) => {
  el('status').textContent = message;
  el('status').classList.toggle('error', error);
};

async function api(path, body) {
  const response = await fetch(
    path,
    body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : {},
  );
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

let lab;
const model = () => lab.models.find((m) => m.id === value('model'));
const line = () => lab.lines.find((l) => l.id === value('line'));
let playing;
function stop() {
  playing?.pause();
  playing = undefined;
}
function draw(canvas, peaks, fraction = 0) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const step = canvas.width / peaks.length;
  peaks.forEach((v, i) => {
    ctx.fillStyle = i / peaks.length < fraction ? '#ffc779' : '#6adeb8';
    const height = Math.max(2, v);
    ctx.fillRect(i * step, 50 - height / 2, step - 2, height);
  });
}
function player(row, take, index) {
  const source = lab.models.find((m) => m.id === take.model);
  const settings = take.performance;
  studio.decorate(row, take);
  const title = el('blind').checked
    ? `Take ${index + 1}`
    : [
        take.audition
          ? `Candidate ${take.audition.candidate} · ${take.audition.role}`
          : source?.name,
        source?.direction === 'design' ? null : take.voice,
        settings && !take.audition && `Take ${settings.take}`,
        take.reference && `Take ${take.reference.take}`,
      ]
        .filter(Boolean)
        .join(' / ');
  if (settings && !el('blind').checked) {
    const details = row.querySelector('.settings');
    details.hidden = false;
    details.querySelector('summary').textContent = take.audition
      ? settings.description
      : `Direction · seed ${settings.seed}`;
    details.querySelector('p').textContent = [
      take.audition ? `${source.name} · group seed ${settings.seed}.` : settings.description,
      settings.direction,
    ]
      .filter(Boolean)
      .join(' ');
    details.querySelector('button').onclick = () => {
      if (el('submit').disabled) return;
      studio.mode('experimental');
      el('speaker').value = take.speaker;
      selectSpeaker(take.line);
      el('model').value = source.id;
      source.selected = take.voice;
      el('profile').value = take.profile?.id ?? '';
      profile();
      el('text').value = take.text;
      count();
      el('pace').value = take.pace;
      pace();
      el('direction').value = settings.direction;
      if (settings.description) el('description').value = settings.description;
      el('seed').value = take.audition ? '' : settings.seed;
      el('amount').value = take.audition ? 1 : settings.take;
      selectModel();
      el('direction').focus();
      status(
        take.audition
          ? 'Brief loaded for a fresh reading. Cast the original recording to keep its voice.'
          : `Loaded through take ${settings.take}. Clear the seed for fresh takes.`,
      );
    };
  }
  row.querySelector('strong').textContent = title;
  row.querySelector('.quote').textContent = take.text;
  const meta = row.querySelector('small');
  meta.textContent = el('blind').checked
    ? take.line
    : [
        take.line,
        ...(take.reference
          ? [`ref ${take.reference.key.slice(0, 8)}`, `seed ${take.reference.seed}`]
          : []),
        take.profile?.id ?? 'default',
        `${take.pace}×`,
        `${take.generateMs} ms`,
        `${Math.round(take.peakKiB / 1024)} MiB`,
      ].join(' · ');
  const link = row.querySelector('a');
  link.href = `/${take.key}.wav`;
  link.download = `${take.line}-${take.model}-${take.voice}-${take.key.slice(0, 8)}.wav`;
  link.hidden = el('blind').checked;
  const canvas = row.querySelector('canvas');
  draw(canvas, take.peaks);
  const button = row.querySelector('.wave button');
  const time = row.querySelector('time');
  function label(play) {
    button.textContent = play ? '▶' : 'Ⅱ';
    button.setAttribute('aria-label', (play ? 'Play ' : 'Pause ') + title);
    if (play) time.textContent = `${take.duration.toFixed(1)}s`;
  }
  label(true);
  let audio;
  button.onclick = async () => {
    if (!audio) {
      audio = new Audio(link.href);
      audio.ontimeupdate = () => {
        draw(canvas, take.peaks, audio.currentTime / take.duration);
        if (!audio.paused) time.textContent = `${audio.currentTime.toFixed(1)}s`;
      };
      audio.onpause = () => label(true);
      audio.onended = () => draw(canvas, take.peaks);
    }
    if (!audio.paused) {
      stop();
      return;
    }
    stop();
    playing = audio;
    try {
      await audio.play();
      label(false);
    } catch {
      status('Cannot play this take. Check the local lab and generate again.', true);
    }
  };
}

function showTakes() {
  stop();
  const list = el('takes');
  list.replaceChildren();
  const roles = value('subset') === 'auditions';
  const takes = lab.takes.filter((t) =>
    roles ? t.speaker === value('speaker') : !el('filter').checked || t.line === value('line'),
  );
  el('total').textContent = `${takes.length} ${roles ? 'candidates' : 'takes'}`;
  const brief = roles && lab.auditions.find((g) => g.speaker === value('speaker'));
  el('brief').hidden = !brief;
  el('brief').textContent = brief ? (brief.bio ?? takes[0]?.performance?.direction ?? '') : '';
  if (!takes.length)
    list.textContent =
      lab.mode === 'production'
        ? 'No recordings for this selection. Render a take or choose another line.'
        : lab.mode === 'casting'
          ? 'No auditions yet. Select Design a voice to make your first candidate.'
          : 'Generate a take to hear it here.';
  takes.forEach((take, i) => {
    const row = el('row').content.firstElementChild.cloneNode(true);
    player(row, take, i);
    list.append(row);
  });
  list.scrollTop = 0;
}

// Rebuilding the list stops its players. Let a preview finish as new takes arrive.
function refreshAfterTake() {
  if (playing && !playing.paused) {
    playing.addEventListener('pause', refreshAfterTake, { once: true });
    return;
  }
  showTakes();
}

function pace() {
  el('rate').textContent = `${Number(value('pace')).toFixed(2)}×`;
}
function suggestedDirection() {
  const p = lab.profiles.find((item) => item.id === value('profile'));
  return `Sound ${line().mood}. ${p?.delivery ?? 'Speak naturally, as if talking to a friend.'}`.slice(
    0,
    320,
  );
}
function suggest() {
  el('direction').value = suggestedDirection();
}
function profile() {
  suggest();
  const p = lab.profiles.find((p) => p.id === value('profile'));
  el('delivery').textContent = p?.delivery ?? 'Use the model’s default delivery.';
  el('pace').value = p?.pace ?? 1;
  pace();
}
function count() {
  el('count').textContent = `${value('text').length} / 360`;
}
function script() {
  el('text').value = line().text;
  count();
}
function selectLine() {
  script();
  el('mood').textContent = line().mood;
  el('profile').value = line().profile ?? '';
  profile();
  studio.changeLine();
}
function selectSpeaker(preferred) {
  const name = value('speaker');
  if (value('subset') === 'auditions') {
    const group = lab.auditions.find((g) => g.speaker === name);
    if (group) preferred = group.line;
    else el('subset').value = 'all';
  }
  const entries = lab.lines.filter((l) => l.speaker === name);
  options(
    'line',
    entries.map((l) => [l.id, l.id]),
  );
  if (preferred && entries.some((l) => l.id === preferred)) el('line').value = preferred;
  el('portrait').hidden = name === 'resident';
  if (name !== 'resident') el('portrait').src = `/portrait/${name}`;
  selectLine();
}

function generateLabel() {
  const count = Number(value('amount'));
  return model().direction && count > 1 ? `Generate ${count} takes` : 'Generate take';
}
function selectModel() {
  const m = model();
  options(
    'voice',
    m.voices.map((v) => [v, v.replace('_', ' · ')]),
  );
  el('voice').value = m.selected;
  const design = m.direction === 'design';
  el('preset').hidden = design;
  el('design').hidden = !design;
  el('description').required = design && m.installed;
  el('acting').hidden = !m.direction;
  el('candidates').hidden = !m.direction || !m.installed;
  el('notes').hidden = !!m.direction;
  el('direction').required = !!m.direction && m.installed;
  el('seed').disabled = !m.direction || !m.installed;
  const size =
    m.bytes >= 1e9 ? `${(m.bytes / 1e9).toFixed(2)} GB` : `${(m.bytes / 1e6).toFixed(1)} MB`;
  el('card').href = m.card;
  el('size').textContent = `${m.installed ? 'Installed' : 'Download'} · ${size}`;
  el('terms').textContent = m.notes;
  el('submit').textContent = m.installed ? generateLabel() : `Download ${m.name} · ${size}`;
  el('submit').disabled = !m.supported;
  const n = lab.models.filter((item) => !item.role && item.installed && item.supported).length;
  el('compare').hidden = !m.installed || n < 2;
  el('compare').textContent = `Compare ${n} models`;
  if (!m.supported) status('MLX requires Apple Silicon and macOS 15 or newer.', true);
  else if (m.mlx && !lab.mlxReady)
    status('First download also installs the shared MLX runtime. Requires Python 3.12.');
  else status(m.id === 'piper' ? 'Piper Ryan uses a noncommercial dataset. Auditions only.' : '');
}

let cancelled = false;
el('cancel').onclick = () => {
  cancelled = true;
  el('cancel').hidden = true;
};

async function audition(compare) {
  if (value('subset') !== 'all') {
    el('subset').value = 'all';
    await studio.history();
  }
  const count = model().direction ? Number(value('amount')) : 1;
  const targets = compare
    ? lab.models.filter((m) => !m.role && m.installed && m.supported)
    : Array(count).fill(model());
  const direction = value('direction').trim();
  const description = value('description').trim();
  if (model().direction && !direction)
    throw new Error('Enter acting direction or use the profile suggestion.');
  if (model().direction === 'design' && !description)
    throw new Error('Describe the speaker for VoiceDesign.');
  const seed =
    !model().direction || value('seed') === ''
      ? crypto.getRandomValues(new Uint32Array(1))[0] % 100000000
      : Number(value('seed'));
  const failures = [];
  let saved = 0;
  let reused = 0;
  cancelled = false;
  el('cancel').hidden = targets.length < 2;
  for (const [index, m] of targets.entries()) {
    if (cancelled) break;
    const name = el('blind').checked ? 'Generating' : m.name;
    const start = performance.now();
    const update = () =>
      status(
        `${name} · ${index + 1} of ${targets.length} · ${((performance.now() - start) / 1000).toFixed(1)} s${cancelled ? ' · Stopping' : ''}`,
      );
    update();
    const timer = setInterval(update, 500);
    try {
      const { take, cached } = await api('/generate', {
        model: m.id,
        line: value('line'),
        voice: m.selected,
        text: value('text'),
        profile: value('profile') || null,
        pace: Number(value('pace')),
        performance: m.direction
          ? {
              direction: direction || suggestedDirection(),
              description:
                m.direction === 'design'
                  ? description || el('description').defaultValue
                  : undefined,
              seed,
              take: compare ? 1 : index + 1,
            }
          : undefined,
      });
      lab.takes = [take, ...lab.takes.filter((t) => t.key !== take.key)];
      if (cached) reused++;
      else saved++;
      refreshAfterTake();
    } catch (error) {
      failures.push(`${m.name} · ${error.message}`);
      if (!compare) break;
    } finally {
      clearInterval(timer);
    }
  }
  if (failures.length) status(failures.join('\n'), true);
  else
    status(
      `${cancelled ? 'Stopped. ' : ''}${saved} saved · ${reused} cached. ${compare ? 'One take per model.' : 'Press play to listen.'}`,
    );
}

el('form').onsubmit = async (event) => {
  event.preventDefault();
  const m = model();
  const fields = document.querySelectorAll(
    'form :is(button, input, select, textarea):enabled:not(#cancel)',
  );
  for (const field of fields) field.disabled = true;
  let timer;
  try {
    if (m.installed) {
      await audition(event.submitter === el('compare'));
    } else {
      status(`Downloading ${m.name}…`);
      timer = setInterval(
        () =>
          api('/job')
            .then((job) => {
              if (el('submit').disabled && job) status(`${job.name} · ${job.progress}%`);
            })
            .catch(() => {}),
        500,
      );
      await api('/download', { model: m.id });
      m.installed = true;
      if (m.mlx) lab.mlxReady = true;
      selectModel();
      status(`${m.name} installed. Choose a voice and generate a take.`);
    }
  } catch (error) {
    status(error.message, true);
  } finally {
    clearInterval(timer);
    el('cancel').hidden = true;
    for (const field of fields) field.disabled = false;
  }
};

el('voice').onchange = () => {
  model().selected = value('voice');
};
el('model').onchange = selectModel;
el('amount').onchange = () => {
  if (model().installed) el('submit').textContent = generateLabel();
};
el('suggest').onclick = suggest;
el('speaker').onchange = () => selectSpeaker();
el('line').onchange = () => {
  if (value('subset') === 'auditions') el('subset').value = 'all';
  selectLine();
};
el('text').oninput = count;
el('profile').onchange = profile;
el('pace').oninput = pace;

el('blind').onchange = showTakes;
el('reset').onclick = script;
window.addEventListener('pagehide', stop);
try {
  lab = await api('/lab');
  lab.takes = [];
  if (lab.auditions.length) {
    el('subset').add(new Option('Role auditions', 'auditions'), 0);
    el('subset').value = 'auditions';
  }
  const updateScript = ({ lines, profiles }) => {
    lab.lines = lines;
    lab.profiles = profiles;
    options('profile', [['', 'Default'], ...profiles.map((p) => [p.id, p.id])]);
    selectSpeaker(value('line'));
  };
  studio = createStudio({ lab, api, status, model, showTakes, stop, updateScript });
  el('subset').onchange = () =>
    value('subset') === 'auditions' ? selectSpeaker() : studio.history();
  options(
    'amount',
    Array.from({ length: 50 }, (_, i) => [i + 1, i + 1]),
  );
  el('amount').value = '3';
  for (const m of lab.models) m.selected = m.id === 'kokoro' ? 'am_puck' : m.voices[0];
  options('speaker', Array.from(new Map(lab.lines.map((l) => [l.speaker, l.name]))));
  options(
    'model',
    lab.models.filter((m) => !m.role).map((m) => [m.id, m.direction ? `Qwen3 ${m.name}` : m.name]),
  );
  options('profile', [['', 'Default'], ...lab.profiles.map((p) => [p.id, p.id])]);
  el('home').textContent = lab.home;
  const custom = lab.models.find(
    (m) => m.direction === 'custom' && !m.role && m.installed && m.supported,
  );
  if (custom) el('model').value = custom.id;
  selectSpeaker('pip.clocks');
  selectModel();
  studio.mode('casting');
  el('designMore').onclick = () => {
    const take = lab.takes.find(
      (t) => t.speaker === value('speaker') && t.performance?.description,
    );
    studio.mode('experimental');
    el('model').value = 'qwen3-design-bf16';
    el('description').value = take?.performance.description ?? '';
    el('direction').value = take?.performance.direction ?? suggestedDirection();
    selectModel();
    el('description').focus();
  };
} catch (e) {
  status(e.message, true);
}
