const el = (id) => document.getElementById(id);
const slot = (mood) => (mood === 'default' ? 'Main' : mood);
const score = (n) => n.toFixed(2);
const dialog = el('library');

export function describeIdentity(report, mainReference = false) {
  const { consistency, nearest, flags } = report;
  const own = mainReference
    ? null
    : consistency === null
      ? 'No main reference'
      : `Main ${score(consistency)}`;
  const other = nearest
    ? `Closest · ${nearest.speaker} (${slot(nearest.mood)}) ${score(nearest.score)}`
    : 'No other character cast';
  return [own, other, ...flags].filter(Boolean).join(' · ');
}

export function castingLibrary({ lab, api, stop, running, choose, status }) {
  const people = new Map(lab.lines.map((l) => [l.speaker, l.name]));
  const locked = (id) => lab.library.locked.includes(id);
  const ready = () => lab.models.some((m) => m.role === 'identity' && m.installed);
  const main = (id) => lab.library.cast.find((p) => p.speaker === id && p.mood === 'default');
  const label = (p) =>
    `${people.get(p.speaker) ?? p.speaker} · ${slot(p.mood)} · ${p.key.slice(0, 8)}`;
  const { minimum, similar, margin } = lab.thresholds;
  el('scoreGuide').textContent =
    `Higher scores mean more similar voices. Review main matches below ${score(minimum)}, other characters at ${score(similar)} or higher, and gaps below ${score(margin)}. These are listening aids, not probabilities.`;

  function lockButton(button, speaker) {
    const pin = main(speaker);
    const isLocked = locked(speaker);
    button.disabled = running() || !pin || (!isLocked && !ready());
    button.textContent = isLocked ? 'Unlock' : 'Lock voice';
    button.setAttribute('aria-label', `${button.textContent} · ${people.get(speaker)}`);
    button.onclick = async () => {
      button.disabled = true;
      try {
        await choose({ action: isLocked ? 'unlock' : 'lock', speaker, key: pin.key });
      } catch (error) {
        if (dialog.open) el('libraryStatus').textContent = error.message;
        else status(error.message, true);
        button.disabled = false;
      }
    };
  }

  function roster() {
    const list = el('roster');
    list.replaceChildren();
    el('libraryStatus').textContent = lab.library.error ?? '';
    const query = el('findVoice').value.trim().toLowerCase();
    const ordered = Array.from(people).sort(([a], [b]) => Number(!!main(b)) - Number(!!main(a)));
    el('castCount').textContent = `${people.size} speakers · ${lab.library.locked.length} locked`;
    for (const [speaker, name] of ordered) {
      if (!`${speaker} ${name}`.toLowerCase().includes(query)) continue;
      const row = document.createElement('div');
      row.className = 'member';
      if (speaker !== 'resident') {
        const image = document.createElement('img');
        image.src = `/portrait/${speaker}`;
        image.alt = '';
        image.width = 44;
        image.height = 44;
        row.append(image);
      } else row.append(document.createElement('span'));
      const title = document.createElement('strong');
      title.textContent = name;
      const state = document.createElement('small');
      state.textContent = locked(speaker) ? 'Locked' : main(speaker) ? 'Editable' : 'Uncast';
      title.append(state);
      const scores = document.createElement('div');
      const checks = lab.library.checks.filter((c) => c.speaker === speaker);
      if (!checks.length)
        scores.textContent = main(speaker) ? 'Check reference files' : 'Choose a directed audition';
      for (const check of checks) {
        const p = document.createElement('p');
        p.textContent = `${slot(check.mood)} · ${describeIdentity(check, check.mood === 'default')}`;
        p.classList.toggle('alert', !!check.flags.length);
        scores.append(p);
      }
      const lock = document.createElement('button');
      lock.type = 'button';
      lockButton(lock, speaker);
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.textContent = 'Open';
      edit.setAttribute('aria-label', `Open ${name}`);
      edit.onclick = () => {
        dialog.close();
        el('speaker').value = speaker;
        el('subset').value = lab.auditions.some((g) => g.speaker === speaker) ? 'auditions' : 'all';
        el('filter').checked = true;
        el('speaker').dispatchEvent(new Event('change'));
        el('casting').click();
      };
      row.append(title, scores, lock, edit);
      list.append(row);
    }
    if (!list.childElementCount) list.textContent = 'No matching characters.';
  }

  function render() {
    const id = el('speaker').value;
    el('lockBar').hidden = !main(id);
    el('lockState').textContent = locked(id) ? 'Voice locked · all references' : 'Voice editable';
    lockButton(el('lock'), id);
    const warnings = lab.library.checks.filter((c) => c.speaker === id).flatMap((c) => c.flags);
    el('castWarning').textContent = lab.library.error ?? [...new Set(warnings)].join(' · ');
    if (dialog.open) roster();
  }

  let sequence = 0;
  function reset() {
    sequence++;
    for (const id of ['leftAudio', 'rightAudio']) {
      const player = el(id);
      player.onloadedmetadata = null;
      player.pause();
      player.removeAttribute('src');
      player.load();
    }
  }
  function setClip(id, key) {
    const player = el(id);
    const clip =
      lab.library.checks.find((c) => c.key === key) ?? lab.takes.find((t) => t.key === key);
    player.nextElementSibling.textContent = clip?.text ?? '';
    const track = player.textTracks[0];
    track.mode = 'hidden';
    for (const cue of Array.from(track.cues ?? [])) track.removeCue(cue);
    player.onloadedmetadata = () => {
      if (clip) track.addCue(new VTTCue(0, clip.duration, clip.text));
    };
    if (key) player.src = `/${key}.wav`;
  }
  async function compare() {
    reset();
    const token = sequence;
    const left = el('leftVoice').value;
    const right = el('rightVoice').value;
    const result = el('similarity');
    setClip('leftAudio', left);
    setClip('rightAudio', right);
    result.classList.remove('alert');
    if (!left || !right || left === right) {
      result.textContent = 'Select two different recordings to compare.';
      return;
    }
    if (!ready() || running()) {
      result.textContent = running()
        ? 'Listen now or compare scores when the batch finishes.'
        : 'Download CAM++ under Casting for scoring.';
      return;
    }
    result.textContent = 'Comparing locally…';
    try {
      const data = await api('/compare', { left, right });
      if (token !== sequence) return;
      const alternatives = lab.auditions.some(
        (group) => group.keys.includes(left) && group.keys.includes(right),
      );
      if (alternatives) {
        result.classList.toggle('alert', data.score >= similar);
        result.textContent = `Similarity ${score(data.score)} · ${data.score >= similar ? 'Similar candidates' : 'Distinct candidates'}`;
        return;
      }
      const warn = data.sameSpeaker
        ? data.score < minimum
        : data.score >= similar || data.sharedPreset;
      result.classList.toggle('alert', warn);
      const verdict = data.sameSpeaker
        ? warn
          ? 'Different sound for one character'
          : 'Similar sound for one character'
        : warn
          ? 'Review possible overlap'
          : 'Distinct in this comparison';
      result.textContent = `Similarity ${score(data.score)} · ${verdict}${data.sharedPreset ? ' · Shared preset' : ''}`;
    } catch (error) {
      if (token === sequence) result.textContent = error.message;
    }
  }

  function open(take) {
    stop();
    el('findVoice').value = '';
    roster();
    el('roster').scrollTop = 0;
    const pins = lab.library.cast;
    const clips = new Map(pins.map((p) => [p.key, label(p)]));
    if (!el('blind').checked) {
      for (const t of lab.takes) {
        const voice = t.audition ? `Candidate ${t.audition.candidate}` : t.voice;
        if (t.audition && clips.has(t.key)) clips.set(t.key, `${clips.get(t.key)} · ${voice}`);
        else if (!clips.has(t.key)) clips.set(t.key, `${t.line} · ${voice} · ${t.key.slice(0, 8)}`);
      }
    }
    const a = take?.key ?? main(el('speaker').value)?.key ?? clips.keys().next().value;
    const b = main(take?.speaker)?.key;
    const other = pins.find((p) => p.key !== a && p.mood === 'default')?.key;
    for (const id of ['leftVoice', 'rightVoice']) {
      el(id).replaceChildren(...Array.from(clips, ([key, text]) => new Option(text, key)));
    }
    el('leftVoice').value = a ?? '';
    el('rightVoice').value =
      (b && b !== a ? b : other) ?? [...clips.keys()].find((k) => k !== a) ?? '';
    dialog.showModal();
    compare();
  }
  el('findVoice').oninput = roster;
  el('leftVoice').onchange = compare;
  el('rightVoice').onchange = compare;
  el('leftAudio').onplay = () => el('rightAudio').pause();
  el('rightAudio').onplay = () => el('leftAudio').pause();
  el('closeLibrary').onclick = () => dialog.close();
  el('libraryButton').onclick = () => open();
  dialog.onclose = reset;
  window.addEventListener('pagehide', reset);
  return { render, open, locked, ready };
}
