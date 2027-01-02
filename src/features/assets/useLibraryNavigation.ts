import {
  type RefObject,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { characterStarts } from '@/engine/realms/characterLab';
import { type Appearance, readAppearance, standard } from '@/features/characters/pilotAppearance';
import type { AssetDestination, AssetTab } from '@/features/realms/launchDestinations';
import { readTestLink, writeTestLink } from '@/features/realms/testLinks';
import type { UsageTarget } from '@/features/structures/structureUsage';
import {
  assetParams,
  type BrowserSelection,
  correction,
  type Inspection,
  inspectionKey,
  libraryFields,
  owner,
  type ResultPosition,
  readBrowser,
  structureOptions,
  structureOwner,
  switchActor,
} from './assetLinks';
import type { RankingPosition } from './assetStatistics';
import { courses } from './crewMetadata';
import type { GameTest } from './gameTests';
import type { AssetTarget } from './usage';
import { type UsageSurvey, useUsageSurvey } from './useUsageSurvey';

const position = (): ResultPosition => ({ scroll: 0, focus: false });
type Origin = { query: string; position: ResultPosition; ranking?: string };
type LocalTest = { href: string; focus: string; stage?: boolean };
export type LibraryReturn = {
  survey: UsageSurvey;
  ranking: RankingPosition | undefined;
  searches: Map<string, { query: string; grouped: boolean }>;
  choices: Map<string, number>;
  memory: Map<string, Inspection>;
  results: { home: BrowserSelection; position: ResultPosition };
  stage: boolean;
  closeCourse?: boolean;
  notice: string;
  focus: string;
  replaceCourse?: string | undefined;
};
type Route = {
  local?: LocalTest | undefined;
  destination: AssetDestination;
  revision: number;
  tab: AssetTab;
  params: URLSearchParams;
  target: Extract<AssetTarget, { type: 'stage' | 'production' }> | undefined;
  view: Inspection | null;
  home: BrowserSelection;
  modal: BrowserSelection | null;
  position: ResultPosition;
  origin: Origin | undefined;
  write: 'restore' | 'replace' | 'push';
  notice: string;
};

function restore(
  destination: AssetDestination,
  revision: number,
  params = new URLSearchParams(location.search),
): Route {
  const tab = destination.kind === 'course' ? 'characters' : destination.tab;
  const usage = params.get('usage');
  const notice =
    params.has('tab') && params.get('tab') !== tab
      ? 'Unknown library tab. Showing the default catalogue.'
      : '';
  params.set('tab', tab);
  const saved = history.state?.assetPosition;
  const origin = history.state?.assetOrigin;
  return {
    destination,
    revision,
    tab,
    params,
    view: null,
    target: undefined,
    origin:
      typeof origin?.query === 'string' && Number.isFinite(origin.position?.scroll)
        ? {
            query: origin.query,
            ...(typeof origin.ranking === 'string' && { ranking: origin.ranking }),
            position: { scroll: origin.position.scroll, focus: origin.position.focus === true },
          }
        : undefined,
    home: readBrowser(params, params.get('item') ?? ''),
    modal: usage === null ? null : readBrowser(params, usage),
    write: 'restore',
    notice,
    position:
      saved && Number.isFinite(saved.scroll)
        ? { scroll: saved.scroll, focus: saved.focus === true }
        : position(),
  };
}

function sameInspector(view: Inspection, params: URLSearchParams) {
  return (
    view.tab === params.get('tab') &&
    Object.entries(view.options).every(([k, v]) => (params.get(k) ?? '') === String(v ?? ''))
  );
}

function historyIndex() {
  const { navigation } = window as Window & { navigation?: { currentEntry?: { index: number } } };
  return navigation?.currentEntry?.index;
}

export function useLibraryNavigation(
  destination: AssetDestination,
  leave: () => void,
  start: (id: string, resume: boolean, source: LibraryReturn) => void,
  historyGuard: RefObject<(() => boolean) | null>,
  source?: LibraryReturn,
) {
  const survey = useUsageSurvey(source?.survey);
  const { metadata } = survey.data;
  const [route, set] = useState(() => {
    const next = restore(destination, 0);
    if (source) {
      next.notice = source.notice;
      if (source.closeCourse) next.params.delete('course');
    }
    return next;
  });
  const [searches] = useState(
    () => source?.searches ?? new Map<string, { query: string; grouped: boolean }>(),
  );
  const [choices, setChoices] = useState(() => source?.choices ?? new Map<string, number>());
  const focus = useRef(source?.focus);
  const ranking = useRef(source?.ranking);
  const [draft, setDraft] = useState<Appearance>();
  const subview = useRef<(() => void) | null>(null);
  const spotDirty = useRef(false);
  const memory = useRef(source?.memory ?? new Map<string, Inspection>());
  const results = useRef<{ home: BrowserSelection; position: ResultPosition }>(
    source?.results ?? { home: route.home, position: route.position },
  );
  const { tab, revision, params, view, modal, home, origin } = route;
  const key = modal?.key ?? (view ? inspectionKey(view, metadata) : home.key);

  // The launcher owns popstate. Rehydrate only the active view, retaining the survey.
  if (route.destination !== destination) {
    const next = restore(destination, revision + 1);
    if (route.local?.href === location.href) focus.current = route.local.focus;
    if (view && sameInspector(view, next.params)) {
      next.view = view;
      next.revision = revision;
      next.params = params;
      next.target = route.target;
      next.origin ??= origin;
    }
    set(next);
  }
  const context = useMemo(
    () => ({
      params,
      escape: subview,
      spotDirty,
      structure: (target: UsageTarget) =>
        structureOptions(target, memory.current.get(`architecture/${structureOwner(target)}`)),
      publish(next: Inspection) {
        set((current) => {
          if (current.revision !== revision || current.tab !== next.tab) return current;
          const previous = current.view;
          const transient =
            previous?.tab === 'statistics' &&
            next.tab === 'statistics' &&
            previous.options.section === next.options.section &&
            previous.options.category === next.options.category &&
            previous.options.order === next.options.order;
          return {
            ...current,
            view: next,
            write: !previous ? current.write : current.local || transient ? 'replace' : 'push',
          };
        });
      },
    }),
    [params, revision],
  );

  useLayoutEffect(() => {
    if (route.destination !== destination || (tab !== 'all' && !view)) return;
    if (view) {
      memory.current.set(tab, view);
      const id = owner(view);
      if (id) memory.current.set(`${tab}/${id}`, view);
    } else if (!modal) results.current = { home, position: route.position };
    const fields = libraryFields(view, home, modal);
    if (route.write === 'restore') {
      const notice = route.notice || correction(params, assetParams(fields));
      if (notice && !route.notice) set((current) => ({ ...current, notice, write: 'replace' }));
    }
    writeTestLink(fields, route.write !== 'push', {
      assetOrigin: route.origin,
      assetModal: !!modal && !params.has('usage'),
    });
  }, [route, destination, tab, view, modal, home, params]);

  // Wait for the inspector to publish its validated options before focusing a
  // control. The results browser handles its own virtualized row and scroll.
  useEffect(() => {
    if (!view || modal || !focus.current) return;
    const frame = requestAnimationFrame(() => {
      const controls = document.querySelectorAll<HTMLElement>(
        '#assets-content button, #assets-content select',
      );
      const control = Array.from(controls).find(
        (el) =>
          (el.dataset.inspectorKey || el.getAttribute('aria-label') || el.textContent) ===
          focus.current,
      );
      control?.focus();
      focus.current = undefined;
    });
    return () => cancelAnimationFrame(frame);
  }, [view, modal]);
  const changedLook =
    draft && JSON.stringify(draft) !== JSON.stringify(readAppearance() ?? standard);
  useEffect(() => {
    function beforeUnload(event: BeforeUnloadEvent) {
      if (changedLook || spotDirty.current) event.preventDefault();
    }
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [changedLook]);
  function confirmLeave(discardLook = false) {
    if (!spotDirty.current && !(discardLook && changedLook)) return true;
    return window.confirm('Discard unsaved library edits and continue?');
  }
  // popstate fires after traversal. Keep the mounted editor if the user declines
  // a discard, including when a history entry would start a scenario directly.
  useLayoutEffect(() => {
    const href = location.href;
    const state = history.state;
    const index = historyIndex();
    historyGuard.current = () => {
      if (location.href === href) return true;
      const params = new URLSearchParams(location.search);
      const next = readTestLink(params);
      const library = next?.kind === 'library' || next?.kind === 'course';
      if (library && view && sameInspector(view, params)) return true;
      if (confirmLeave(!library)) return true;
      const current = historyIndex();
      if (index != null && current != null && index !== current) history.go(index - current);
      else history.pushState(state, '', href);
      return false;
    };
    return () => {
      historyGuard.current = null;
    };
  });
  function exit() {
    if (confirmLeave(true)) leave();
  }
  function capture(fallback = '') {
    if (modal || tab === 'all') {
      route.position.focus = true;
      snapshot();
      return '';
    }
    const el = document.activeElement;
    if (el instanceof HTMLSelectElement && el.closest('[aria-label="Test realm controls"]'))
      return 'Test controls';
    if (el instanceof HTMLElement && el.matches('button,select'))
      return el.dataset.inspectorKey || el.getAttribute('aria-label') || el.textContent || fallback;
    return fallback;
  }
  function launch(id: string, resume = false) {
    if (view?.tab === 'characters' && courses.some((course) => course.id === id)) {
      return open('characters', assetParams({ ...view.options, course: id }), undefined, '', {
        href: location.href,
        focus: capture(`scenario/${id}`),
        stage: true,
      });
    }
    if (
      !characterStarts.some((s) => s.id === id) ||
      (resume && id !== 'landed-p8') ||
      !confirmLeave(true)
    )
      return;
    start(id, resume, {
      survey: survey.data,
      ranking: ranking.current,
      searches,
      choices,
      memory: memory.current,
      results: results.current,
      focus: route.local?.focus ?? capture(`scenario/${id}`),
      stage: route.local ? !!route.local.stage : tab === 'characters' && !modal,
      notice: '',
      // Changing tests through the in-course chooser keeps the original caller.
      replaceCourse: route.local?.href,
    });
  }
  function play(test: GameTest) {
    if (test.kind === 'visit') return launch(test.id);
    open(test.kind, assetParams(test.options), undefined, '', {
      href: location.href,
      focus: capture('Test in Game'),
    });
  }
  function returnFromTest() {
    if (!route.local || !confirmLeave()) return;
    spotDirty.current = false;
    history.back();
  }
  // A related link opened via a counter has two callers. Escape returns
  // to the dialog while Back to ranking goes directly to the original row.
  const rankingOrigin = origin && new URLSearchParams(origin.ranking ?? origin.query);
  const fromRanking = rankingOrigin?.get('tab') === 'statistics';
  function snapshot(): Origin {
    const saved = { ...route.position };
    if (tab === 'all' || modal)
      history.replaceState({ ...history.state, assetPosition: saved }, '');
    return {
      query: assetParams(libraryFields(view, home, modal)).toString(),
      position: saved,
      ...(fromRanking && { ranking: rankingOrigin.toString() }),
    };
  }
  function open(
    next: AssetTab,
    options: URLSearchParams,
    target?: Route['target'] | UsageTarget,
    notice = '',
    local?: LocalTest,
  ) {
    const leavingPilot =
      next === 'characters' &&
      !!draft &&
      (target?.type === 'stage'
        ? target.actor !== 'crew-pilot'
        : options.get('actor') !== 'crew-pilot');
    if (!confirmLeave(leavingPilot)) return;
    if (leavingPilot) setDraft(undefined);
    const from = modal || tab === 'all' || (tab === 'statistics' && target) ? snapshot() : origin;
    options.set('tab', next);
    set({
      ...route,
      revision: revision + 1,
      tab: next,
      local,
      params: options,
      target: target?.type === 'stage' || target?.type === 'production' ? target : undefined,
      view: null,
      modal: null,
      home: results.current.home,
      position: next === 'all' ? results.current.position : position(),
      origin: next === 'all' || next === 'statistics' ? undefined : from,
      write: 'push',
      notice,
    });
  }
  function switchTo(next: AssetTab, intent?: 'stage') {
    if (tab === next) return;
    if (next === 'all') return open('all', new URLSearchParams());
    const id = view && owner(view);
    const pair = view && switchActor(view, next, memory.current.get(`${next}/${id}`), metadata);
    if (pair) {
      // The explicit stage action exits comparison while the tab can resume it.
      if (intent === 'stage' && pair.params.get('mode') === 'compare')
        pair.params.set('mode', 'Profile');
      return open(
        next,
        pair.params,
        undefined,
        pair.missing
          ? 'This action has no embedded clip. Showing the same character without playback.'
          : '',
      );
    }
    const last = memory.current.get(next);
    open(next, assetParams(last?.options ?? {}));
  }
  function navigate(target: AssetTarget) {
    if (target.type === 'visit') return launch(target.id);
    if (target.type === 'stage' && target.course && target.course !== 'motion-review') {
      return open(
        'characters',
        assetParams({ actor: target.actor, course: target.course, mode: 'Profile' }),
        undefined,
        '',
        { href: location.href, focus: capture() },
      );
    }
    if (target.type === 'kit' && target.walk) {
      return open('architecture', assetParams(context.structure(target)), target, '', {
        href: location.href,
        focus: capture(),
      });
    }
    if (target.type === 'production' || target.type === 'stage') {
      const next = target.type === 'stage' ? 'characters' : 'models';
      const id = target.type === 'stage' ? target.actor : target.id;
      const saved = memory.current.get(`${next}/${id}`);
      const options = assetParams(saved?.options ?? {});
      options.delete('course');
      options.delete('clip');
      if (target.type === 'production') {
        options.set('asset', id);
        if (target.clip) options.set('clip', target.clip);
      }
      open(next, options, target);
    } else {
      open('architecture', assetParams(context.structure(target)), target);
    }
  }
  function backToRanking() {
    if (!rankingOrigin) return;
    rankingOrigin.delete('usage');
    open('statistics', rankingOrigin);
  }
  function back() {
    if (route.local) return returnFromTest();
    if (tab === 'all') return exit();
    if (!origin) return switchTo('all');
    if (!confirmLeave()) return;
    const previous = new URLSearchParams(origin.query);
    const linked = readTestLink(previous);
    if (linked?.kind !== 'library' && linked?.kind !== 'course') return switchTo('all');
    set({
      ...restore(linked, revision + 1, previous),
      origin: origin.ranking ? { query: origin.ranking, position: position() } : undefined,
      destination,
      position: origin.position,
      write: 'push',
    });
  }
  function browse(next: BrowserSelection | null, push = false) {
    const dialog = !!modal || tab !== 'all';
    if (!next && !dialog) return;
    if (!next && history.state?.assetModal && modal) {
      history.back();
      return;
    }
    const missing =
      (modal ?? home).key &&
      next &&
      !next.key &&
      next.query === (modal ?? home).query &&
      next.kind === (modal ?? home).kind &&
      next.unused === (modal ?? home).unused;
    set({
      ...route,
      ...(dialog ? { modal: next } : { home: next ?? home }),
      position: dialog && !modal ? position() : route.position,
      write: push && !modal ? 'push' : 'replace',
      notice: missing ? `Unavailable asset “${(modal ?? home).key}”. Choose another result.` : '',
    });
  }
  const onEscape = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.key !== 'Escape' ||
      event.defaultPrevented ||
      event.repeat ||
      modal ||
      document.pointerLockElement ||
      document.querySelector('[data-walk],dialog[open]')
    )
      return;
    if (
      event.target instanceof HTMLElement &&
      event.target.matches('input:not([type=search]),textarea,select,[contenteditable=true]')
    )
      return;
    if (event.target instanceof HTMLInputElement && event.target.value) return;
    event.preventDefault();
    if (subview.current) subview.current();
    else back();
  });
  useEffect(() => {
    const handle = (e: KeyboardEvent) => onEscape(e);
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, []);
  return {
    route,
    play,
    choose: (key: string, index: number) =>
      setChoices((current) => new Map(current).set(key, index)),
    searches,
    choices,
    returnFromTest,
    key,
    survey,
    ranking,
    backToRanking: !route.local && tab !== 'statistics' && fromRanking ? backToRanking : undefined,
    context,
    draft,
    setDraft,
    exit,
    launch,
    back,
    switchTo,
    navigate,
    browse,
    dismiss: () => set({ ...route, notice: '', write: 'replace' }),
  };
}
