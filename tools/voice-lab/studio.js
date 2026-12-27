import { castingLibrary, describeIdentity } from './casting.js';

import { productionPanel } from './production.js';

const el = (id) => document.getElementById(id);
const value = (id) => el(id).value;
const seed = (id) => (value(id) === '' ? undefined : Number(value(id)));

export function createStudio({ lab, api, status, model, showTakes, stop, updateScript }) {
  let pageToken = 0;
  let polling;
  const running = () => lab.batch?.status === 'running';
  const lines = () => lab.lines.filter((l) => l.speaker === value('speaker'));
  const pins = () => lab.library.cast.filter((p) => p.speaker === value('speaker'));
  const installed = (role) => lab.models.some((m) => m.role === role && m.installed && m.supported);
  const name = () => lines()[0]?.name;
  const action = (fn) => async () => {
    try {
      await fn();
    } catch (error) {
      status(error.message, true);
    }
  };

  const library = castingLibrary({ lab, api, stop, running, choose, status });
  const production = productionPanel({
    lab,
    api,
    status,
    action,
    running,
    installed,
    renderCast,
    history,
    monitor,
    updateScript,
  });
  function mode(section) {
    lab.mode = section;
    el('editor').hidden = section !== 'experimental';
    el('castingPanel').hidden = section !== 'casting';
    el('productionPanel').hidden = section !== 'production';
    document.querySelector('main').dataset.mode = section;
    for (const id of ['casting', 'production', 'experimental'])
      el(id).setAttribute('aria-pressed', String(section === id));
    el('takeHeading').textContent =
      section === 'production' ? 'Review' : section === 'casting' ? 'Auditions' : 'Experiments';
    el('slot').value = 'default';
    el('filter').checked = true;
    const roles =
      section === 'casting' && lab.auditions.some((g) => g.speaker === value('speaker'));
    el('subset').value = roles ? 'auditions' : section === 'production' ? 'review' : 'all';
    el('subset')
      .querySelector('[value="auditions"]')
      ?.toggleAttribute('hidden', section !== 'casting');
    status('');
    monitor();
    lab.takes = [];
    showTakes();
    if (roles) el('speaker').dispatchEvent(new Event('change'));
    else changeLine();
  }

  async function history(append = false) {
    const token = ++pageToken;
    const roles = value('subset') === 'auditions';
    el('filter').parentElement.hidden = roles;
    const params = new URLSearchParams({
      speaker: value('speaker'),
      subset: value('subset'),
      line: el('filter').checked ? value('line') : '',
      offset: String(append ? lab.takes.length : 0),
    });
    try {
      const data = await api(`/history?${params}`);
      if (token !== pageToken) return;
      lab.takes = append ? [...lab.takes, ...data] : data;
      el('more').hidden = roles || data.length < 50;
      const scroll = el('takes').scrollTop;
      showTakes();
      if (append) el('takes').scrollTop = scroll;
    } catch (error) {
      status(error.message, true);
    }
  }
  function changeLine() {
    const moods = new Set(lines().map((l) => l.mood));
    el('slot').replaceChildren(
      new Option('Main voice', 'default'),
      ...Array.from(moods, (m) => new Option(m, m)),
    );
    if (lab.mode === 'production') {
      production.paint();
      production.refresh();
    }
    renderCast();
    return history();
  }
  function renderCast() {
    library.render();
    el('slot').disabled = library.locked(value('speaker'));
    el('candidates').disabled = running() || !library.ready();
    const pinned = pins();
    const main = pinned.find((p) => p.mood === 'default');
    el('castHelp').textContent = main
      ? `Base will use these recordings for ${name()}.`
      : `Listen to the candidates, then choose “Cast ${name()}”. You can change your pick until you lock the voice.`;
    el('castList').replaceChildren();
    for (const pin of pinned) {
      const row = document.createElement('div');
      row.className = 'pin';
      const text = document.createElement('span');
      text.textContent = `${pin.mood === 'default' ? 'Main' : pin.mood} · ${pin.key.slice(0, 8)}`;
      const listen = document.createElement('a');
      listen.textContent = 'Hear WAV ↗';
      listen.href = `/${pin.key}.wav`;
      listen.target = '_blank';
      listen.rel = 'noreferrer';
      const remove = document.createElement('button');
      remove.textContent = 'Release';
      remove.disabled = running() || library.locked(pin.speaker);
      remove.onclick = action(() => choose({ action: 'release', key: pin.key, mood: pin.mood }));
      row.append(text, listen, remove);
      el('castList').append(row);
    }
    el('castSummary').textContent = `${lab.library.locked.length} locked`;
    const total = ['needed', 'outdated'].includes(value('scope'))
      ? production.needed()
      : value('scope') === 'one'
        ? 1
        : lines().length;
    const count = Number(value('copies'));
    el('startBatch').textContent = `Start batch · ${total} × ${count} = ${total * count} takes`;
    el('startBatch').disabled =
      !main ||
      !total ||
      !installed('reference') ||
      !library.ready() ||
      !!lab.library.error ||
      (el('screen').checked && !installed('screen')) ||
      !!(lab.batch && lab.batch.status !== 'complete');
    const n = lab.library.approved.filter((a) => lines().some((l) => l.id === a.line)).length;
    el('approvals').textContent = `${n} local approval${n === 1 ? '' : 's'}`;
    el('export').disabled = !n || running();
    el('installs').replaceChildren();
    for (const m of lab.models.filter(
      (m) => m.role && !m.installed && (m.role === 'identity' || lab.mode === 'production'),
    )) {
      const button = document.createElement('button');
      button.disabled = !m.supported || running();
      button.textContent = m.supported
        ? `Download ${m.name} · ${(m.bytes / 1e9).toFixed(2)} GB`
        : 'Requires Apple Silicon';
      button.onclick = action(async () => {
        button.disabled = true;
        status(`Downloading ${m.name}…`);
        try {
          await api('/download', { model: m.id });
          m.installed = true;
          lab.mlxReady = true;
          renderCast();
          status(`${m.name} installed.`);
        } finally {
          button.disabled = false;
        }
      });
      el('installs').append(button);
    }
  }

  async function choose(input) {
    lab.library = await api('/choose', input);
    if (input.action === 'cast' && lab.mode !== 'casting') mode('casting');
    await production.refresh(true);
    monitor();
    renderCast();
    const top = el('takes').scrollTop;
    if (['approved', 'cast'].includes(value('subset'))) await history();
    else showTakes();
    el('takes').scrollTop = top;
    status('Selection saved locally.');
  }

  function decorate(row, take) {
    if (el('blind').checked) return;
    const box = row.querySelector('.identity');
    const check = row.querySelector('.checkVoice');
    const paint = () => {
      const report = take.identity;
      const stale = report && report.revision !== lab.library.revision;
      box.hidden = !report;
      box.textContent = stale
        ? 'Cast changed · recheck voice'
        : report
          ? describeIdentity(report)
          : '';
      box.classList.toggle('alert', !!(stale || report?.flags.length));
      check.disabled = running() || !library.ready();
      check.textContent = report ? 'Recheck' : 'Check voice';
    };
    paint();
    check.onclick = action(async () => {
      check.disabled = true;
      try {
        take.identity = await api('/check', { key: take.key });
      } finally {
        paint();
      }
    });
    row.querySelector('.compareVoice').onclick = () => library.open(take);
    const review = row.querySelector('.review');
    if (take.review) {
      review.hidden = false;
      review.classList.toggle('flagged', !!take.review.flags.length);
      review.querySelector('summary').textContent =
        take.review.flags.join(' · ') || 'No transcript or timing flags';
      review.querySelector('p').textContent = `Whisper heard “${take.review.transcript}”`;
    }
    const line = lab.lines.find((l) => l.id === take.line && l.speaker === take.speaker);
    if (!line) return;
    const cast = row.querySelector('.cast');
    const approve = row.querySelector('.approve');
    const approved = lab.library.approved.some((a) => a.key === take.key);
    const mood = value('slot') || 'default';
    const picked = pins().some((p) => p.key === take.key && p.mood === mood);
    cast.hidden =
      lab.mode === 'production' || !take.performance || take.speaker !== value('speaker');
    const locked = library.locked(take.speaker);
    cast.disabled = locked || picked || running() || !library.ready();
    if (!library.ready()) cast.title = 'Download CAM++ under Casting first';
    cast.classList.toggle('chosen', picked);
    cast.textContent =
      locked && !picked
        ? 'Locked'
        : picked
          ? 'Cast ✓'
          : mood === 'default'
            ? `Cast ${line.name}`
            : `Use for ${mood}`;
    cast.onclick = action(() => choose({ action: 'cast', key: take.key, mood }));
    approve.hidden =
      lab.mode !== 'production' ||
      (!approved && (take.text !== line.text || take.mood !== line.mood));
    approve.textContent = approved
      ? 'Unapprove ✓'
      : lab.library.approved.some((a) => a.line === line.id)
        ? 'Replace approval'
        : 'Approve';
    approve.classList.toggle('chosen', approved);
    const slots = lab.library.cast.filter((p) => p.speaker === take.speaker);
    const pin = slots.find((p) => p.mood === take.mood) ?? slots.find((p) => p.mood === 'default');
    const used = take.reference ?? take;
    const wrongVoice = !pin || pin.key !== used.key || pin.checksum !== used.checksum;
    if (wrongVoice) approve.title = 'This recording does not use the selected voice';
    const profile = lab.profiles.find((p) => p.id === line.profile) ?? null;
    const stale = JSON.stringify(take.profile) !== JSON.stringify(profile);
    if (stale) approve.title = 'The script uses a different voice profile. Render a replacement.';
    approve.disabled = running() || (!approved && (wrongVoice || stale));
    approve.onclick = action(() =>
      choose({ action: approved ? 'unapprove' : 'approve', key: take.key }),
    );
    row.querySelector('.decisions').hidden = false;
  }

  function monitor() {
    const b = lab.batch;
    el('monitor').hidden = !b || (b.status === 'complete' && lab.mode === 'casting');
    clearTimeout(polling);
    if (b) {
      el('results').textContent = b.status === 'complete' ? 'Review last batch' : 'Review batch';
      el('progress').textContent =
        `${b.status.toUpperCase()} · ${b.line} · ${b.done}/${b.keys.length} · seed ${b.request.seed}${b.castRevision && b.castRevision !== lab.library.revision ? ' · Cast changed' : ` · ${b.flagged} flagged${b.identityFlags === undefined ? ' · Voice unchecked' : ` · ${b.identityFlags} voice alerts`}`} ${b.error}`;
      el('meter').max = b.keys.length;
      el('meter').value = b.done;
      el('pauseBatch').hidden = !running();
      el('resumeBatch').hidden = running() || b.status === 'complete';
      el('discardBatch').hidden = running() || b.status === 'complete';
      el('results').disabled = b.done === 0;
    }
    if (running()) polling = setTimeout(poll, 2000);
  }
  async function poll() {
    try {
      const b = await api('/batch');
      const changed = b?.status !== lab.batch?.status;
      lab.batch = b;
      monitor();
      if (changed) {
        if (b?.status === 'complete')
          status('Batch complete. Review the recordings and approve your favorites.');
        if (b?.status === 'paused')
          status('Batch paused. Resume continues from the saved recordings.');
        renderCast();
        await production.refresh(true);
        await history();
      }
    } catch {
      status('Server disconnected. Restart npm run voices to resume.', true);
      polling = setTimeout(poll, 5000);
    }
  }
  async function start(path, body) {
    lab.batch = await api(path, body);
    stop();
    monitor();
    production.paint();
    renderCast();
    showTakes();
    status('Batch runs on the local server. You may close this tab.');
  }
  el('batchForm').onsubmit = (event) => {
    event.preventDefault();
    const incremental = ['needed', 'outdated'].includes(value('scope'));
    action(() =>
      start(incremental ? '/regenerate' : '/batch', {
        kind: incremental ? undefined : 'cast',
        outdated: incremental ? value('scope') === 'outdated' : undefined,
        speaker: value('speaker'),
        line: value('scope') === 'one' ? value('line') : undefined,
        count: Number(value('copies')),
        seed: seed('batchSeed'),
        screen: el('screen').checked,
      }),
    )();
  };
  el('candidates').onclick = action(() =>
    start('/batch', {
      kind: 'candidates',
      line: value('line'),
      model: model().id,
      voice: value('voice'),
      text: value('text'),
      pace: Number(value('pace')),
      direction: value('direction'),
      description: model().direction === 'design' ? value('description') : undefined,
      profile: value('profile') || null,
      count: Number(value('amount')),
      seed: seed('seed'),
      screen: installed('screen'),
    }),
  );
  el('pauseBatch').onclick = action(async () => {
    await api('/pause', {});
    status('Pausing after the current take.');
  });
  el('resumeBatch').onclick = action(() => start('/resume', {}));
  el('discardBatch').onclick = action(async () => {
    lab.batch = await api('/discard', {});
    monitor();
    renderCast();
    el('subset').value = 'all';
    await history();
    status('Job discarded. Recordings kept.');
  });
  el('export').onclick = action(async () => {
    const result = await api('/export', { speaker: value('speaker') });
    status(`${result.count} WAVs and manifest saved in ${result.folder}`);
  });
  el('results').onclick = () => {
    const req = lab.batch.request;
    if (req.kind === 'cast') {
      el('speaker').value = req.speaker;
      mode('production');
      el('speaker').dispatchEvent(new Event('change'));
    }
    el('filter').checked = false;
    el('subset').value = 'batch';
    history();
  };
  el('more').onclick = () => history(true);
  el('filter').onchange = () => history();
  for (const section of ['casting', 'production', 'experimental'])
    el(section).onclick = () => mode(section);
  el('toProduction').onclick = () => mode('production');
  el('scope').onchange = renderCast;
  el('screen').onchange = renderCast;
  el('copies').oninput = renderCast;
  el('slot').onchange = showTakes;
  monitor();
  return { changeLine, decorate, mode, history };
}
