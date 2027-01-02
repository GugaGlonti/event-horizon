import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { GAME_CONFIG } from '@/features/flight/config';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useCombatStore } from '@/stores/combatStore';
import { useMouseStore } from '@/stores/mouseStore';
import type { ChaseOrbit } from './ChaseOrbit';

const radians = 0.003;
export function useMouseLook(session: FlightSession, orbit: ChaseOrbit) {
  const canvas = useThree((state) => state.gl.domElement);
  const flush = useRef<((dt: number) => void) | null>(null);
  useFrame((_, dt) => flush.current?.(dt), -4);

  useEffect(() => {
    type Owner = NonNullable<FlightSession['mouseOwner']>;
    let owner: Owner | null = null;
    let pending: Owner | null = null;
    let dx = 0,
      dy = 0;
    let disposed = false;
    const prefs = () => useMouseStore.getState().settings;

    let tab: Exclude<Owner, 'chase'> | null = null;
    let holdAim = false;
    let lastClick = -100;
    const toggle = (visit: Exclude<Owner, 'chase'>) =>
      visit.access.arsenal.throws.ready
        ? false
        : visit.access.arsenal.loadout.selected === 'rifle' &&
            visit.access.arsenal.bag.carried.rifle === 'rifle'
          ? prefs().scopeToggle
          : prefs().toggle;
    function tick() {
      const ctx = session.audioMix.context;
      const channel = session.audioMix.weapons;
      if (
        !useCombatStore.getState().sound ||
        !ctx ||
        !channel ||
        !prefs().switchVolume ||
        ctx.state !== 'running' ||
        ctx.currentTime - lastClick < 0.045
      )
        return;
      lastClick = ctx.currentTime;
      const tone = ctx.createOscillator(),
        gain = ctx.createGain();
      tone.type = 'triangle';
      tone.frequency.setValueAtTime(930, lastClick);
      tone.frequency.exponentialRampToValueAtTime(230, lastClick + 0.03);
      gain.gain.setValueAtTime(prefs().switchVolume * 0.001, lastClick);
      gain.gain.exponentialRampToValueAtTime(0.0001, lastClick + 0.045);
      tone.connect(gain).connect(channel);
      tone.onended = () => {
        tone.disconnect();
        gain.disconnect();
      };
      tone.start();
      tone.stop(lastClick + 0.05);
    }
    function finish(confirm = false) {
      if (!tab) return;
      const visit = tab;
      tab = null;
      const action =
        confirm && visit === session.mouseOwner
          ? visit.wheel.release(performance.now(), visit.access.inventoryAccess)
          : undefined;
      visit.wheel.cancel();
      if (visit.keys.blocked) visit.keys.clear();
      visit.keys.blocked = false;
      if (
        action &&
        !(
          (action === 'medshot' || action === 'adrenaline') &&
          visit.access.arsenal.unavailable(action)
        )
      )
        visit.keys.select(action);
      dx = dy = 0;
    }
    function advanceWheel() {
      if (!tab) return false;
      if (tab !== session.mouseOwner) {
        finish();
        return false;
      }
      if (!tab.wheel.update(performance.now())) return false;
      if (!tab.keys.blocked) {
        tab.keys.openWheel();
        dx = dy = 0;
      }
      return true;
    }
    function tabKey(e: KeyboardEvent) {
      if (e.code === 'Escape' && tab) {
        e.preventDefault();
        e.stopPropagation();
        finish();
        return;
      }
      if (tab?.wheel.open && ['KeyE', 'KeyF', 'Digit1', 'KeyR', 'Space', 'KeyQ'].includes(e.code)) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.code !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
      const visit = session.mouseOwner;
      if (
        !visit ||
        visit === 'chase' ||
        (e.target instanceof HTMLElement &&
          e.target.closest(
            'button,a,input,select,textarea,summary,[contenteditable=true],[aria-modal=true]',
          ))
      )
        return;
      e.preventDefault();
      if (e.repeat || tab) return;
      tab = visit;
      tab.wheel.press(
        performance.now(),
        prefs().wheelHold,
        tab.access.arsenal.bag,
        tab.access.inventoryAccess,
      );
    }
    function scroll(e: WheelEvent) {
      if (advanceWheel()) {
        e.preventDefault();
        const before = tab?.wheel.highlight;
        tab?.wheel.scroll(e.deltaY);
        if (tab?.wheel.highlight !== before) tick();
        return;
      }
      if (
        !owner ||
        owner === 'chase' ||
        owner !== session.mouseOwner ||
        !owner.keys.aiming ||
        !owner.access.arsenal.scoped
      )
        return;
      e.preventDefault();
      owner.zoom = Math.min(8, Math.max(2, owner.zoom * (e.deltaY < 0 ? 2 : 0.5)));
    }
    function clear() {
      finish();
      if (owner && owner !== 'chase') {
        owner.keys.clear();
        if (!session.multiplayer.enabled) owner.access.arsenal.cancelTrigger();
      }
      if (owner === 'chase') {
        session.releaseMouseFlight();
        orbit.reset();
      }
      owner = pending = null;
      dx = dy = 0;
      useMouseStore.setState({ capture: null });
    }
    function release() {
      clear();
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    }
    // A native mouse event can arrive between the browser granting capture and
    // dispatching pointerlockchange. Adopt that grant once, in either order.
    function acceptLock() {
      if (owner || document.pointerLockElement !== canvas) return;
      if (!pending || pending !== session.mouseOwner) return release();
      owner = pending;
      pending = null;
      if (owner !== 'chase') owner.shoulder = prefs().left ? -1 : 1;
      useMouseStore.setState({ capture: owner === 'chase' ? 'chase' : 'walking' });
    }
    function change() {
      if (document.pointerLockElement === canvas) acceptLock();
      else {
        // Browsers may consume Escape themselves without sending a keydown.
        const pause =
          !tab && owner && owner === session.mouseOwner && document.hasFocus() && !document.hidden;
        clear();
        if (pause) session.pauseFromPointerLoss();
      }
    }
    function denied() {
      if (!pending) return;
      clear();
      useMouseStore.setState({ capture: 'denied' });
    }
    function down(e: MouseEvent) {
      if (advanceWheel()) {
        e.preventDefault();
        return;
      }
      if (pending) acceptLock();
      if (!owner) {
        const next = session.mouseOwner;
        if (!next || pending || e.button !== 0 || (next === 'chase' && !prefs().chase)) return;
        e.preventDefault();
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        pending = next;
        try {
          Promise.resolve(canvas.requestPointerLock()).then(() => {
            if (disposed && document.pointerLockElement === canvas) document.exitPointerLock();
          }, denied);
        } catch {
          denied();
        }
        return;
      }
      if (owner !== session.mouseOwner || document.pointerLockElement !== canvas) return release();
      if (owner !== 'chase' && e.button === 0) {
        e.preventDefault();
        owner.keys.trigger();
      }
      if (owner !== 'chase' && e.button === 2) {
        e.preventDefault();
        holdAim = !toggle(owner);
        owner.keys.setAim(holdAim || !owner.keys.aiming);
      }
    }
    function up(e: MouseEvent) {
      if (!owner || owner === 'chase' || owner.keys.blocked) return;
      if (e.button === 0)
        owner.keys.releaseTrigger(
          owner.access.arsenal.active === 'melee' || owner.access.arsenal.model === 'nova',
        );
      if (e.button === 2 && holdAim) owner.keys.setAim(false);
    }
    function move(e: MouseEvent) {
      if (advanceWheel() && tab) {
        const before = tab.wheel.sector;
        tab.wheel.move(e.movementX, e.movementY, prefs().wheelGain / 100);
        if (tab.wheel.sector && before !== tab.wheel.sector) tick();
        return;
      }
      if (pending) acceptLock();
      if (!owner || owner !== session.mouseOwner || document.pointerLockElement !== canvas) return;
      const s = prefs();
      const gain =
        (s.look / 100) *
        (owner !== 'chase' && owner.keys.aiming
          ? owner.access.arsenal.scoped
            ? s.scopeGain / (100 * owner.zoom)
            : s.aim / 100
          : 1);
      dx += e.movementX * gain;
      dy += e.movementY * gain * (s.invert ? -1 : 1);
    }
    function key(e: KeyboardEvent) {
      if (!owner || e.repeat || owner !== session.mouseOwner) return;
      if (e.code === 'AltLeft' || e.code === 'AltRight') return release();
      if (owner === 'chase' && e.code === 'Home') {
        dx = dy = 0;
        orbit.reset();
      }
      if (owner !== 'chase' && e.code === 'KeyQ' && owner.keys.aiming) {
        e.preventDefault();
        owner.shoulder *= -1;
      }
    }
    flush.current = (dt) => {
      if (advanceWheel()) return;
      if ((owner || pending) && session.mouseOwner !== (owner ?? pending)) return release();
      if (!owner || (!dx && !dy)) return;
      const s = prefs();
      const weight = s.smoothing ? 1 - Math.exp(-32 * dt) : 1;
      const x = dx * weight,
        y = dy * weight;
      dx = Math.abs(dx - x) < 0.001 ? 0 : dx - x;
      dy = Math.abs(dy - y) < 0.001 ? 0 : dy - y;
      if (owner === 'chase') {
        orbit.begin();
        orbit.drag(x, y, session.currentModel?.chase ?? GAME_CONFIG.camera.chaseOffset);
        if (s.returnChase) orbit.release();
      } else owner.keys.look(-x * radians, y * radians);
    };
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    window.addEventListener('keydown', tabKey, { ...options, capture: true });
    window.addEventListener(
      'keyup',
      (e) => {
        if (e.code === 'Tab') finish(true);
      },
      options,
    );
    window.addEventListener('wheel', scroll, { ...options, passive: false });
    canvas.addEventListener('mousedown', down, options);
    window.addEventListener('mouseup', up, options);
    window.addEventListener('mousemove', move, options);
    window.addEventListener('keydown', key, options);
    window.addEventListener('blur', release, options);
    document.addEventListener(
      'focusin',
      (event) => {
        if (
          owner &&
          event.target instanceof HTMLElement &&
          event.target.closest('button, a, input, textarea, select, [contenteditable=true]')
        )
          release();
      },
      options,
    );
    document.addEventListener('visibilitychange', release, options);
    document.addEventListener('pointerlockchange', change, options);
    document.addEventListener('pointerlockerror', denied, options);
    return () => {
      disposed = true;
      listeners.abort();
      flush.current = null;
      release();
    };
  }, [canvas, orbit, session]);
}
