const el = (id) => document.getElementById(id);
const value = (id) => el(id).value;

export function productionPanel({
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
}) {
  let snapshot;
  let request = 0;
  let publishing = false;
  const active = () => lab.mode === 'production';
  function paint() {
    const data = snapshot?.speaker === value('speaker') ? snapshot : null;
    const rows = data?.rows ?? [];
    const ready = rows.filter((r) => r.state === 'Ready').length;
    const live = rows.filter((r) => r.state === 'Published').length;
    const main = lab.library.cast.some(
      (p) => p.speaker === value('speaker') && p.mood === 'default',
    );
    el('coverage').textContent = rows.length ? `${live} / ${rows.length} published` : '';
    el('productionHint').textContent = !data
      ? 'Checking recordings…'
      : !rows.length
        ? 'This sample is for auditions only. Only fixed dialogue can be published.'
        : !main
          ? 'Choose a main voice in Casting to start recording.'
          : '';
    el('lineList').replaceChildren();
    for (const row of rows) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.state = row.state;
      button.setAttribute('aria-pressed', String(row.id === value('line')));
      button.textContent = row.id;
      const label = document.createElement('span');
      label.textContent = row.state;
      button.append(label);
      button.title = row.reason || row.state;
      button.onclick = () => {
        el('subset').value = 'review';
        el('filter').checked = true;
        el('line').value = row.id;
        el('line').dispatchEvent(new Event('change'));
      };
      el('lineList').append(button);
    }
    const current = rows.find((r) => r.id === value('line'));
    el('caption').textContent = lab.lines.find((l) => l.id === value('line'))?.text ?? '';
    el('productionError').textContent = data?.watchError || current?.reason || '';
    el('publishing').hidden = !rows.length;
    el('watch').checked = data?.watching ?? false;
    el('watch').disabled =
      !data?.watching && (!main || !installed('reference') || !installed('identity'));
    const withdrawn = data?.withdrawn ?? [];
    el('withdraw').textContent = withdrawn.length
      ? `Publishing will remove outdated or unapproved clips for ${withdrawn.join(', ')}.`
      : '';
    el('ready').textContent = ready
      ? `${ready} ready to publish`
      : withdrawn.length
        ? `${withdrawn.length} to remove`
        : live
          ? `${live} already published`
          : 'Approve a take to publish';
    el('publish').disabled = publishing || running() || (!ready && !withdrawn.length);
    el('publish').textContent = !ready && withdrawn.length ? 'Remove from game' : 'Publish to game';
    el('scope').options[0].disabled = !rows.length;
    el('scope').options[1].disabled = !rows.length;
    if (data && !rows.length && ['needed', 'outdated'].includes(value('scope')))
      el('scope').value = 'one';
  }
  async function refresh(force = false) {
    if (!active()) return;
    const token = ++request;
    const speaker = value('speaker');
    try {
      const data = await api(`/production?speaker=${encodeURIComponent(speaker)}`);
      if (token !== request || !active() || speaker !== value('speaker')) return;
      const changed =
        data.batch?.status !== lab.batch?.status || data.batch?.keys[0] !== lab.batch?.keys[0];
      if (changed) {
        lab.batch = data.batch;
        monitor();
      }
      const updated =
        JSON.stringify(lab.lines) !== JSON.stringify(data.lines) ||
        JSON.stringify(lab.profiles) !== JSON.stringify(data.profiles);
      const old = snapshot;
      snapshot = { ...data, speaker };
      if (updated) updateScript(data);
      if (
        force ||
        changed ||
        updated ||
        old?.revision !== data.revision ||
        old?.speaker !== speaker ||
        old?.watching !== data.watching ||
        old?.watchError !== data.watchError
      ) {
        paint();
        renderCast();
        if (!updated && (changed || old?.revision !== data.revision)) await history();
      }
    } catch (error) {
      if (token !== request || !active()) return;
      snapshot = null;
      paint();
      renderCast();
      el('productionError').textContent = error.message;
    }
  }
  function needed() {
    if (snapshot?.speaker !== value('speaker')) return 0;
    return snapshot.rows.filter(
      (r) => r.render && (value('scope') !== 'outdated' || r.state === 'Outdated'),
    ).length;
  }
  el('watch').onchange = action(async () => {
    const speaker = value('speaker');
    const enabled = el('watch').checked;
    try {
      await api('/watch', { speaker, enabled });
      status(
        enabled
          ? `Watching ${speaker} for changes until server shutdown.`
          : `Stopped automatic regeneration for ${speaker}.`,
      );
    } finally {
      await refresh(true);
    }
  });
  el('publish').onclick = action(async () => {
    if (!snapshot || snapshot.speaker !== value('speaker') || publishing) return;
    const { speaker, revision, withdrawn } = snapshot;
    if (
      withdrawn.length &&
      !window.confirm(
        'Remove ' +
          withdrawn.join(', ') +
          ' from the game manifest? Local takes and approvals will be kept.',
      )
    )
      return;
    publishing = true;
    el('publish').disabled = true;
    try {
      const result = await api('/publish', { speaker, revision });
      status(`Published ${speaker} · ${result.count} clips in public/assets/voices/manifest.json`);
    } finally {
      publishing = false;
      await refresh(true);
    }
  });
  setInterval(() => {
    if (active() && !document.hidden) refresh();
  }, 4000);
  return { refresh, needed, paint };
}
