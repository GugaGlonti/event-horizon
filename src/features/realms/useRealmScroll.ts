import { type KeyboardEvent, useLayoutEffect, useRef, useState } from 'react';

export function useRealmScroll(count: number) {
  const grid = useRef<HTMLDivElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const [view, setView] = useState({ start: true, end: true });

  useLayoutEffect(() => {
    const strip = grid.current;
    const range = slider.current;
    if (!strip || !range || !count) return;
    strip.scrollLeft = 0;

    // Keep pixel-level motion in the native slider. React only needs the scroll limits.
    let previous: typeof view | undefined;
    const sync = () => {
      const limit = strip.scrollWidth - strip.clientWidth;
      const left = Math.max(0, Math.min(strip.scrollLeft, limit));
      range.value = String(left);
      const start = left <= 1;
      const end = left >= limit - 1;
      if (start !== previous?.start || end !== previous.end) {
        previous = { start, end };
        setView(previous);
      }
    };
    const resize = () => {
      range.max = String(strip.scrollWidth - strip.clientWidth);
      range.style.setProperty('--thumb-width', `${(100 * strip.clientWidth) / strip.scrollWidth}%`);
      sync();
    };
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY))
        return;
      const unit =
        event.deltaMode === WheelEvent.DOM_DELTA_LINE
          ? 32
          : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
            ? strip.clientWidth
            : 1;
      const before = strip.scrollLeft;
      strip.scrollLeft += event.deltaY * unit;
      if (strip.scrollLeft !== before) event.preventDefault();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(strip);
    strip.addEventListener('scroll', sync);
    strip.addEventListener('wheel', wheel, { passive: false });
    return () => {
      observer.disconnect();
      strip.removeEventListener('scroll', sync);
      strip.removeEventListener('wheel', wheel);
    };
  }, [count]);

  function step(direction: -1 | 1) {
    const strip = grid.current;
    if (!strip) return;
    const cards = Array.from(strip.querySelectorAll('button')).filter(
      (card) => card.offsetTop === 0,
    );
    const target =
      direction === 1
        ? cards.find((card) => card.offsetLeft > strip.scrollLeft + 1)
        : cards.findLast((card) => card.offsetLeft < strip.scrollLeft - 1);
    strip.scrollTo({
      left: target?.offsetLeft ?? (direction === 1 ? strip.scrollWidth : 0),
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }

  return { grid, slider, view, step };
}

// Rows can have different lengths and sit in separately scrolling sections.
export function navigateCards(event: KeyboardEvent<HTMLButtonElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const card = event.currentTarget;
  const picker = card.closest('main');
  if (!picker) return;
  const cards = Array.from(picker.querySelectorAll<HTMLButtonElement>('[data-launch-id]'));
  const row = cards.filter(
    (other) => other.parentElement === card.parentElement && other.offsetTop === card.offsetTop,
  );
  const index = row.indexOf(card);
  let next: HTMLButtonElement | undefined;
  switch (event.key) {
    case 'Home':
      next = cards[0];
      break;
    case 'End':
      next = cards.at(-1);
      break;
    case 'ArrowLeft':
    case 'ArrowRight': {
      const step = event.key === 'ArrowLeft' ? -1 : 1;
      next = row[index + step];
      if (!next) {
        const direction = step === 1 ? cards : cards.toReversed();
        const adjacent = direction
          .slice(direction.indexOf(card) + 1)
          .find((other) => other.parentElement !== card.parentElement);
        if (adjacent) {
          const edge = cards.filter(
            (other) =>
              other.parentElement === adjacent.parentElement &&
              other.offsetLeft === adjacent.offsetLeft,
          );
          next = closest(edge, card, 'y');
        }
      }
      break;
    }
    case 'ArrowUp':
    case 'ArrowDown': {
      const section = cards.filter((other) => other.parentElement === card.parentElement);
      const tops = [...new Set(section.map((other) => other.offsetTop))];
      const top = tops[tops.indexOf(card.offsetTop) + (event.key === 'ArrowUp' ? -1 : 1)];
      next = closest(
        section.filter((other) => other.offsetTop === top),
        card,
        'x',
      );
      break;
    }
    default:
      return;
  }
  event.preventDefault();
  next?.focus({ preventScroll: true });
}

function closest(cards: HTMLButtonElement[], origin: HTMLElement, axis: 'x' | 'y') {
  const start = origin.getBoundingClientRect()[axis];
  const distance = (card: HTMLElement) => Math.abs(card.getBoundingClientRect()[axis] - start);
  return cards.sort((a, b) => distance(a) - distance(b))[0];
}
