import { useLayoutEffect, useRef, useState } from 'react';

export function useRealmScroll(count: number) {
  const row = useRef<HTMLDivElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const [view, setView] = useState({ first: 1, last: 1, start: true, end: true });

  useLayoutEffect(() => {
    const strip = row.current;
    const range = slider.current;
    if (!strip || !range || !count) return;
    // Equal-sized search results can replace every card without changing the count.
    const cards = strip.getElementsByTagName('button');
    strip.scrollLeft = 0;

    // Keep pixel-level motion in the native slider. React only needs the visible card numbers.
    let previous: typeof view | undefined;
    const sync = () => {
      const limit = strip.scrollWidth - strip.clientWidth;
      const left = Math.max(0, Math.min(strip.scrollLeft, limit));
      const right = left + strip.clientWidth;
      let first = 1;
      let last = count;
      for (const card of cards) {
        if (card.offsetLeft < left - 1) first++;
        if (card.offsetLeft + card.offsetWidth > right + 1) last--;
      }
      first = Math.min(first, count);
      last = Math.max(first, last);
      range.value = String(left);
      const start = left <= 1;
      const end = left >= limit - 1;
      if (
        first !== previous?.first ||
        last !== previous.last ||
        start !== previous.start ||
        end !== previous.end
      ) {
        previous = { first, last, start, end };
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
    const strip = row.current;
    if (!strip) return;
    const cards = Array.from(strip.querySelectorAll('button'));
    const target =
      direction === 1
        ? cards.find((card) => card.offsetLeft > strip.scrollLeft + 1)
        : cards.findLast((card) => card.offsetLeft < strip.scrollLeft - 1);
    strip.scrollTo({
      left: target?.offsetLeft ?? (direction === 1 ? strip.scrollWidth : 0),
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }

  return { row, slider, view, step };
}
