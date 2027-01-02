// Classic script so a checkout works directly from file:// without fetching JSON.
(() => {
  const $ = (id) => document.getElementById(id);
  const { crew, pilot } = JSON.parse($('inventory').textContent);
  const people = [pilot, ...crew];
  const dialog = document.querySelector('dialog');
  const media = 'verification/milestone-13/';
  // Vite mounts public/ at the server root. Direct file and static checkout URLs keep it.
  const files = document.querySelector('script[src="/@vite/client"]')
    ? '/assets/'
    : '../public/assets/';
  const photo = (c) =>
    c === pilot ? `${media}pilot-face.webp` : `${files}characters/${c.folder}/portrait.webp`;
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const esc = (s) =>
    String(s)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  const radio = (c) => c.dialogue.some((d) => d.location === 'Crew radio');
  const sites = (c) => c.dialogue.map((d) => d.location).filter((s) => s !== 'Crew radio');
  const lines = (c) => new Set(c.dialogue.flatMap((d) => d.lines.map((l) => l.id))).size;
  const complete = (c) => c.plan.every((clip) => c.model?.clips.includes(clip));
  const status = (c) =>
    sites(c).length ? 'In person' : radio(c) ? 'Crew radio' : c.model ? '3D reference' : 'Portrait';
  const moods = ['neutral', 'happy', 'serious', 'angry', 'stressed'];
  const metrics = {
    'Portrait sets': () => true, // Every indexed profile passed characterRoster's still and loop checks.
    '3D models': (c) => !!c.model,
    'Skeletal rigs': (c) => !!c.model?.joints,
    'Animation sets': complete,
    'Crew radio': radio,
    'In person': (c) => sites(c).length > 0,
    'Voice profile': (c) => !!c.voice,
    'Fleet role': (c) => c.roles.length > 0,
    'Gear notes': (c) => !!c.gear,
  };
  const views = [
    'Gallery',
    'Animation matrix',
    'Equipment',
    'Voices & dialogue',
    'Gameplay',
    'Missing assets',
  ];
  const review = {
    design: 'Design approved',
    shape: 'Model matches portrait',
    movement: 'Motion reviewed',
    gear: 'Equipment fit',
    dialogue: 'Dialogue reviewed',
    voice: 'Voice approved',
    sync: 'Speech sync tested',
    story: 'Story & relationships',
    routine: 'NPC routine tested',
    world: 'In-world visit',
    multiplayer: 'Multiplayer tested',
    qa: 'Final QA',
  };
  const storageKey = 'event-horizon.character-reviews.v1';
  const storageError = () => {
    $('storage').textContent = 'Storage unavailable. Reviews last until reload.';
    $('saveState')?.replaceChildren('Storage unavailable. Reviews last until reload.');
  };
  const notes = new Map();
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
    for (const c of people) {
      const row = saved[c.id];
      if (row && typeof row === 'object') notes.set(c.id, row);
    }
  } catch {
    storageError();
  }
  function save() {
    $('reset').disabled = !notes.size;
    try {
      if (notes.size) localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(notes)));
      else localStorage.removeItem(storageKey);
    } catch {
      storageError();
    }
  }
  $('reset').disabled = !notes.size;
  $('reset').onclick = () => {
    if (confirm('Clear all personal character reviews and notes in this browser?')) {
      notes.clear();
      save();
      render();
    }
  };
  const takes = new Map();
  let active = views[0];
  let selected = null;
  let filtered = [];
  let release = () => {};
  const factions = [...new Set(crew.map((c) => c.faction))];
  $('counts').textContent = `${crew.length} characters · ${factions.length} factions`;
  $('art').innerHTML = ['pip', 'miso', 'juniper', 'gravel', 'glint']
    .map((id) => crew.find((c) => c.id === id))
    .filter(Boolean)
    .map((c) => `<span><img src="${photo(c)}" alt=""></span>`)
    .join('');
  function options(id, title, list) {
    $(id).add(new Option(title, ''));
    for (const value of list) $(id).add(new Option(cap(value), value));
  }
  options('faction', 'All factions', factions);
  options('status', 'All stages', [...new Set(crew.map(status))]);
  options(
    'gap',
    'Missing…',
    Object.keys(metrics).filter((key) => crew.some((c) => !metrics[key](c))),
  );
  const toolbar = (labels, attr) =>
    labels
      .map((label) => `<button type="button" data-${attr}="${esc(label)}">${esc(label)}</button>`)
      .join('');
  $('views').innerHTML = toolbar(views, 'view');
  $('metrics').innerHTML = Object.entries(metrics)
    .slice(0, 6)
    .map(([label, test]) => {
      const n = crew.filter(test).length;
      return `<button class="metric" data-coverage="${label}">${label}
      <div><strong>${n}</strong> / ${crew.length}<small>${Math.round((n / crew.length) * 100)}%</small></div>
      <progress value="${n}" max="${crew.length}" aria-label="${label}"></progress></button>`;
    })
    .join('');
  let coverage = '';
  $('metrics').onclick = (e) => {
    const key = e.target.closest('button')?.dataset.coverage;
    if (!key) return;
    coverage = coverage === key ? '' : key;
    $('gap').value = '';
    render();
  };
  $('views').onclick = (e) => {
    if (!e.target.dataset.view) return;
    active = e.target.dataset.view;
    render();
  };
  $('filters').onsubmit = (e) => e.preventDefault();
  $('filters').oninput = (e) => {
    if (e.target.id === 'gap') coverage = '';
    render();
  };
  $('filters').onreset = () => {
    coverage = '';
    setTimeout(render, 0);
  };
  function card(c) {
    return `<button class="card" data-id="${c.id}">
      <span class="face"><img src="${photo(c)}" loading="lazy" alt="">
        <span class="tag ${sites(c).length || radio(c) ? 'ok' : c.model ? '' : 'warn'}">${status(c)}</span></span>
      <span class="info"><strong>${esc(c.name)}</strong><span class="meta">${esc(c.species)}</span>
        <small>${esc(c.role)}</small></span></button>`;
  }
  function table(headers, cells, matrix = false) {
    return `<div class="table" tabindex="0" role="region" aria-label="${esc(active)}">
      <table class="${matrix ? 'matrix' : ''}"><thead><tr><th>Character</th>
      ${headers.map((h) => `<th><span>${esc(h)}</span></th>`).join('')}</tr></thead>
      <tbody>${filtered
        .map(
          (c) => `<tr><td><button class="row" data-id="${c.id}">
      <img src="${photo(c)}" alt="" loading="lazy">${esc(c.name)}</button></td>
      ${cells(c)
        .map((v) => `<td>${v}</td>`)
        .join('')}</tr>`,
        )
        .join('')}</tbody></table></div>`;
  }
  const clipsFor = (c) => [...new Set([...c.plan, ...(c.model?.clips ?? [])])];
  function matrix() {
    const columns = [...new Set(filtered.flatMap(clipsFor))];
    return table(
      columns,
      (c) =>
        columns.map((clip) => {
          const label = esc(`${c.name} · ${clip}`);
          if (c.model?.clips.includes(clip))
            return `<button data-id="${c.id}" data-clip="${esc(clip)}" title="${label}" aria-label="Inspect ${label}">✓</button>`;
          return c.plan.includes(clip)
            ? `<span class="warn" title="${label} missing" aria-label="Missing">○</span>`
            : '<span class="sub" aria-label="Outside plan">–</span>';
        }),
      true,
    );
  }
  const missing = (c) => Object.keys(metrics).filter((key) => !metrics[key](c));
  const count = (c) =>
    `${c.plan.filter((name) => c.model?.clips.includes(name)).length} / ${c.plan.length}`;
  const audioCount = (c) => takes.get(c.id)?.length ?? 0;
  function context() {
    switch (active) {
      case 'Animation matrix':
        return '<p class="legend"><span class="ok">✓ Embedded clip</span> · <span class="warn">○ Missing</span> · – Outside plan. Select a check to inspect. Plans for characters without models are provisional.</p>';
      case 'Equipment':
        return `<div class="panel"><div class="row"><button data-id="pilot">Pilot wardrobe ↗</button>
          ${Object.values(pilot.suits)
            .map((s) => esc(s.name))
            .join(' · ')}</div>
          <p class="sub">Crew accessories are part of the model. Gear descriptions are curated from the art and Blender recipes.</p></div>`;
      case 'Voices & dialogue':
        return `<div class="panel"><div class="row"><strong>Voice lab auditions</strong>
          <button id="load">Choose takes folder…</button><span class="meta" role="status" id="takeCount">${[...takes.values()].flat().length} local takes</span>
          <a href="milestones/milestone-13.9.md">Lab guide ↗</a></div>
          <p class="sub">Choose the voice lab’s takes directory to match WAVs to dialogue. Files stay in this tab. The game uses captions. Voice assignments and auditions are separate from in-game playback.</p></div>`;
      case 'Gameplay':
        return '<p class="legend">Named contacts, fleet agents, wing partners and contract providers. Background residents use separate routines.</p>';
      case 'Missing assets':
        return `<div class="row">${Object.entries(metrics)
          .map(([key, test]) => {
            const n = filtered.filter((c) => !test(c)).length;
            return n
              ? `<button class="chip" data-gap="${key}" aria-pressed="${$('gap').value === key}">${key} · ${n}</button>`
              : '';
          })
          .join(
            '',
          )}</div><p class="sub">Gaps describe current coverage. Some roles and assets may be optional for a character.</p>`;
      default:
        return '';
    }
  }
  function content() {
    if (!filtered.length)
      return '<div class="panel">No matching characters. <button id="clear">Clear filters</button></div>';
    switch (active) {
      case 'Animation matrix':
        return matrix();
      case 'Equipment':
        return table(['Species', 'Built-in gear', 'Model'], (c) => [
          esc(c.species),
          esc(c.gear ?? 'No notes'),
          c.model ? 'Available' : 'Missing',
        ]);
      case 'Voices & dialogue':
        return table(['Sample line', 'Scripted lines', 'Voice profile', 'Auditions'], (c) => [
          esc(c.sampleLine),
          lines(c),
          esc(c.voice?.id ?? 'Unassigned'),
          audioCount(c),
        ]);
      case 'Gameplay':
        return table(['Role', 'Crew radio', 'In person', 'Fleet & contracts'], (c) => [
          esc(c.role),
          radio(c) ? 'Yes' : '—',
          esc(sites(c).join(' · ') || '—'),
          esc(c.roles.join(' · ') || '—'),
        ]);
      case 'Missing assets':
        return table(['Coverage gaps', 'Planned clips present'], (c) => [
          esc(missing(c).join(' · ') || 'None'),
          count(c),
        ]);
      default:
        return `<div class="gallery">${filtered.map(card).join('')}</div>`;
    }
  }
  function render() {
    const q = $('query').value.toLowerCase().trim();
    filtered = crew.filter(
      (c) =>
        (!$('faction').value || c.faction === $('faction').value) &&
        (!$('status').value || status(c) === $('status').value) &&
        (!coverage || metrics[coverage](c)) &&
        (!$('gap').value || !metrics[$('gap').value](c)) &&
        (active !== 'Missing assets' || missing(c).length) &&
        [c.name, c.id, c.faction, c.species, c.role, c.disposition, c.gear, ...sites(c), ...c.roles]
          .join(' ')
          .toLowerCase()
          .includes(q),
    );
    for (const b of $('views').children) b.setAttribute('aria-pressed', b.dataset.view === active);
    for (const b of $('metrics').children)
      b.setAttribute('aria-pressed', b.dataset.coverage === coverage);
    $('heading').textContent =
      (active === 'Gallery' ? 'Character gallery' : active) + (coverage ? ` · ${coverage}` : '');
    $('results').textContent = `${filtered.length} of ${crew.length} characters`;
    $('context').innerHTML = context();
    $('content').innerHTML = content();
    if ($('clear')) $('clear').onclick = () => $('filters').reset();
    if ($('load')) $('load').onclick = loadTakes;
  }

  // Keep the voice cache outside the checkout. Only the chosen directory is read.
  function loadTakes() {
    const input = document.createElement('input');
    input.type = 'file';
    input.webkitdirectory = true;
    input.onchange = async () => {
      const files = new Map(Array.from(input.files, (file) => [file.name, file]));
      const found = new Map();
      for (const [name, file] of files) {
        if (!/^[a-f0-9]{64}\.json$/.test(name) || file.size > 65536) continue;
        const wav = files.get(name.replace('.json', '.wav'));
        if (!wav) continue;
        try {
          const take = JSON.parse(await file.text());
          const c = crew.find((person) => person.id === take.speaker);
          const line = c?.dialogue.flatMap((d) => d.lines).find((l) => l.id === take.line);
          if (!line || name !== `${take.key}.json` || wav.size !== take.bytes) continue;
          const items = found.get(c.id) ?? [];
          items.push({
            wav,
            label: [
              line.id,
              take.model,
              take.voice,
              take.performance && `Take ${take.performance.take} (seed ${take.performance.seed})`,
            ]
              .filter(Boolean)
              .join(' · '),
            caption: take.text,
            changed: line.text !== take.text,
          });
          found.set(c.id, items);
        } catch {
          /* Ignore unrelated files in the chosen folder. */
        }
      }
      takes.clear();
      for (const entry of found) takes.set(...entry);
      render();
      if ($('takeCount'))
        $('takeCount').textContent += takes.size
          ? ' · ' +
            crew
              .filter(audioCount)
              .map((c) => c.name)
              .join(', ')
          : ' · No matching WAV and JSON pairs';
    };
    input.click();
  }
  function wardrobe(c) {
    const combinations = Object.values(c.options).reduce((n, a) => n * a.length, 1);
    return `<div class="split">
      <section class="panel"><h3>Wardrobe · ${combinations} combinations</h3>
        ${Object.entries(c.options)
          .map(([k, v]) => `<p><b>${cap(k)}</b> · ${esc(v.join(', '))}</p>`)
          .join('')}</section>
      <section class="panel"><h3>On-foot equipment</h3><p>${esc(c.gear)}</p><h3>Environmental equipment</h3>
        ${Object.values(c.suits)
          .map(
            (s) =>
              `<p><b>${esc(s.name)}</b> · ${[s.sealed && 'Sealed', s.insulated && 'Insulated', `${Math.round(s.runFactor * 100)}% run speed`].filter(Boolean).join(' · ')}</p>`,
          )
          .join('')}</section>
    </div><section class="panel"><h3>Boarding · ${c.ships.length} hulls</h3>
      <p>${esc(c.ships.map(cap).join(' · '))}</p><p class="meta">${esc(c.ports.join(' · '))}</p>
      <a href="${media}run-jump.mp4">Run and jump reel ↗</a></section>`;
  }
  function biography(c) {
    return `<div class="split">
      <section class="panel"><h3>Gameplay</h3>
        <p>In person · ${esc(sites(c).join(', ') || 'No named contact')}</p>
        <p>Radio · ${radio(c) ? 'Available' : 'No crew call'}</p>
        <p>Fleet · ${esc(c.roles.join(', ') || 'No assigned role')}</p>
        ${radio(c) ? `<p><a href="${media}crew-radio.mp4">Crew radio example ↗</a></p>` : ''}
      </section>
      <section class="panel"><h3>Equipment & assets</h3>
        <p>${esc(c.gear || 'No equipment notes recorded.')}</p>
        <p class="meta">1 portrait · 5 expressions · 7 loops</p>
        <p><a href="${files}characters/${c.folder}/profile.json">Character profile ↗</a></p>
      </section></div>`;
  }
  function speech(c) {
    return `<details ${active === 'Voices & dialogue' || audioCount(c) ? 'open' : ''}>
      <summary>Voice & dialogue · ${lines(c)} unique lines · ${audioCount(c)} auditions</summary>
      <p>${c.voice ? esc(`${c.voice.id} · ${c.voice.pace}× · ${c.voice.delivery}`) : 'No voice profile assigned.'}</p>
      <p class="meta">Captions in game · Portrait loops use a generic speech rhythm.</p>
      <div id="audio"></div>
      ${c.dialogue
        .map(
          (d) =>
            `<h3>${esc(d.location)}</h3>${d.lines
              .map(
                (l) =>
                  `<p class="meta">${esc(l.id)} · ${esc(l.mood)}</p><p>${l.question ? `<b>${esc(l.question)}</b> ` : ''}${esc(l.text)}</p>`,
              )
              .join('')}`,
        )
        .join('')}
      </details>`;
  }
  function libraryUrl(c, clip) {
    const root = location.protocol === 'file:' ? 'http://127.0.0.1:43170/' : '../';
    const query = new URLSearchParams({ realm: 'assets', tab: 'models', asset: `crew-${c.id}` });
    if (clip) query.set('clip', clip);
    return `${root}?${query}`;
  }
  function modelSection(c) {
    const solo = c.id === 'kulula' || c.id === 'guga';
    const artwork =
      c === pilot ? 'canine-lineup.webp' : solo ? `${c.id}.jpg` : `roster-${c.faction}.jpg`;
    const reel = solo
      ? c.id
      : c.faction === 'dogs'
        ? c === pilot || sites(c).length
          ? 'canine-motion'
          : 'crew-lineups'
        : c.model?.source === 'assets-source/bears.py'
          ? 'bears'
          : null;
    return `<section class="panel">
      <h3>3D model · ${count(c)} planned clips present</h3>
      ${
        c.model
          ? `<p class="meta">${c.model.joints} joints · ${c.model.clips.length} clips · ${c.model.triangles.toLocaleString('en-US')} triangles</p>
        <div class="tools row">
          <a id="library" href="${esc(libraryUrl(c))}">Asset Library ↗</a>
          <a href="${files}${c.model.file}" download>GLB ↓</a>
          <a href="../${c.model.source}">Blender recipe ↗</a>
          <a href="${media}${artwork}">Compare artwork ↗</a>
          ${reel ? `<a href="${media}${reel}.mp4">Motion reel ↗</a>` : ''}
        </div>`
          : '<p class="sub">No production model. The movement plan below is provisional.</p>'
      }
      <div class="tools row" id="clips">${clipsFor(c)
        .map((clip) =>
          c.model?.clips.includes(clip)
            ? `<button data-motion="${esc(clip)}">${esc(clip)}</button>`
            : `<span class="warn">○ ${esc(clip)}</span>`,
        )
        .join('')}</div>
      ${
        c.model
          ? `<p class="notice" id="previewHint">${
              location.protocol === 'file:'
                ? 'Compare artwork offline or run npm run dev and select a clip for the live viewer.'
                : 'Select a clip for an interactive 3D preview.'
            }</p><div id="stage"></div>`
          : ''
      }
    </section>`;
  }
  function reviews(c) {
    const saved = notes.get(c.id) ?? {};
    return `<details><summary id="reviewTitle"></summary>
      <div class="checks">${Object.entries(review)
        .map(
          ([id, label]) =>
            `<label><input type="checkbox" data-review="${id}" ${saved[id] === true ? 'checked' : ''}> ${label}</label>`,
        )
        .join('')}</div>
      <p><label for="notes">Notes and outstanding work</label></p>
      <textarea id="notes" rows="3" maxlength="4000">${esc(saved.notes ?? '')}</textarea>
      <p class="meta" id="saveState">Saved in this browser. Reviews do not change asset coverage.</p></details>`;
  }
  function reviewCount(c) {
    const done = Object.keys(review).filter((k) => notes.get(c.id)?.[k] === true).length;
    $('reviewTitle').textContent = `Personal review · ${done} / ${Object.keys(review).length}`;
  }
  $('detail').oninput = (e) => {
    const key = e.target.dataset.review || e.target.id;
    if (key !== 'notes' && !Object.hasOwn(review, key)) return;
    const entry = notes.get(selected.id) ?? {};
    const value = key === 'notes' ? e.target.value : e.target.checked;
    if (value) entry[key] = value;
    else delete entry[key];
    if (Object.keys(entry).length) notes.set(selected.id, entry);
    else notes.delete(selected.id);
    reviewCount(selected);
    save();
  };
  function portrait(c, action) {
    const mood = action.toLowerCase();
    const loop = ['idle', 'laugh'].includes(mood);
    const talk = mood.startsWith('talk-');
    const file = loop || talk ? `animations/${mood}` : `expressions/${mood}`;
    $('portrait').src =
      action === 'Portrait' ? photo(c) : `${files}characters/${c.folder}/${file}.webp`;
    for (const b of $('expressions').querySelectorAll('button'))
      b.setAttribute('aria-pressed', b.dataset.expression === action);
    $('portrait').alt = `${c.name} · ${action}`;
  }
  function inspect(c, clip) {
    release();
    selected = c;
    const player = c === pilot;
    $('next').disabled = $('previous').disabled = player || filtered.length < 2;
    $('detailLabel').textContent = player
      ? 'Player · Separate from roster'
      : `${cap(c.faction)} / ${status(c)}`;
    $('detail').innerHTML = `<div class="intro">
      <img id="portrait" src="${photo(c)}" alt="${esc(c.name)}">
      <div><h2 id="name">${esc(c.name)}</h2>
      <span class="meta">${player ? 'Border collie · Customizable pilot' : esc([c.species, c.role, cap(c.disposition)].join(' · '))}</span>
      ${
        player
          ? '<p>The flight pilot has a separate wardrobe and suit selection. A radio portrait can be chosen independently.</p>'
          : `<p>${esc(c.bio)}</p><p class="quote">“${esc(c.sampleLine)}”</p>
        <div id="expressions"><div class="row tools">${toolbar(['Portrait', ...moods.map(cap)], 'expression')}</div>
        <div class="row tools">${toolbar(['Idle', 'Laugh', ...moods.map((m) => `Talk-${m}`)], 'expression')}</div></div>`
      }
      </div></div>
      ${player ? wardrobe(c) : biography(c) + speech(c)}
      ${modelSection(c)}${reviews(c)}`;
    reviewCount(c);
    const urls = [];
    if (!player) {
      portrait(c, 'Portrait');
      for (const item of takes.get(c.id) ?? []) {
        const label = document.createElement('p');
        label.textContent =
          item.label +
          (item.changed ? ` · Caption differs “${item.caption}”` : ' · Caption matches');
        const audio = document.createElement('audio');
        audio.controls = true;
        audio.setAttribute('aria-label', item.label);
        audio.onplay = () => {
          for (const other of $('audio').querySelectorAll('audio')) {
            if (other !== audio) other.pause();
          }
        };
        audio.preload = 'none';
        audio.src = URL.createObjectURL(item.wav);
        urls.push(audio.src);
        $('audio').append(label, audio);
      }
    }
    const controller = new AbortController();
    let preview;
    release = () => {
      controller.abort();
      preview?.dispose();
      for (const audio of $('detail').querySelectorAll('audio')) audio.pause();
      for (const url of urls) URL.revokeObjectURL(url);
    };
    async function motion(name) {
      $('library').href = libraryUrl(c, name);
      for (const b of $('clips').querySelectorAll('button'))
        b.setAttribute('aria-pressed', b.dataset.motion === name);
      if (location.protocol === 'file:') {
        $('stage').innerHTML =
          `<p class="notice"><a href="http://127.0.0.1:43170/docs/character-tracker.html#${c.id}/${encodeURIComponent(name)}">Open ${esc(name)} in Vite ↗</a></p>`;
        $('stage').scrollIntoView({ block: 'nearest' });
        return;
      }
      if (preview) {
        preview.select(name);
        $('stage').scrollIntoView({ block: 'nearest' });
        return;
      }
      $('previewHint').hidden = true;
      const node = $('stage');
      node.textContent = 'Loading model…';
      try {
        const { viewer } = await import('./viewer.ts');
        if (controller.signal.aborted || preview) return;
        preview = viewer(node, files + c.model.file, c.faction === 'bears', photo(c), c.name);
        preview.select($('clips').querySelector('[aria-pressed=true]').dataset.motion);
      } catch {
        if (!controller.signal.aborted)
          node.textContent = 'Live preview requires Vite and WebGL 2. Use Compare artwork above.';
      }
    }
    $('detail').onclick = (e) => {
      if (e.target.dataset.expression) portrait(c, e.target.dataset.expression);
      if (e.target.dataset.motion) motion(e.target.dataset.motion);
    };
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    if (clip && c.model?.clips.includes(clip)) {
      $('clips').scrollIntoView({ block: 'center' });
      motion(clip);
    }
  }
  function move(step) {
    inspect(filtered[(filtered.indexOf(selected) + step + filtered.length) % filtered.length]);
  }
  $('previous').onclick = () => move(-1);
  $('next').onclick = () => move(1);
  $('close').onclick = () => dialog.close();
  dialog.onclose = () => {
    if (dialog.open) return;
    release();
    release = () => {};
    $('detail').replaceChildren();
    $('detail').onclick = null;
    selected = null;
    if (location.hash) history.replaceState(null, '', location.href.split('#')[0]);
  };
  $('pilot').onclick = () => inspect(pilot);
  document.querySelector('main').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.id)
      inspect(
        people.find((c) => c.id === b.dataset.id),
        b.dataset.clip,
      );
    if (b?.dataset.gap) {
      coverage = '';
      $('gap').value = $('gap').value === b.dataset.gap ? '' : b.dataset.gap;
      render();
    }
  });
  render();
  const [id, motion] = location.hash.slice(1).split('/');
  const initial = people.find((c) => c.id === id);
  if (initial)
    inspect(
      initial,
      initial.model?.clips.find((name) => encodeURIComponent(name) === motion),
    );
})();
