import { useRef } from 'react';

// Return focus to the scene after mouse selection, keeping keyboard navigation intact.
export function useLabSelect() {
  const pointer = useRef(false);
  return {
    onPointerDown: () => {
      pointer.current = true;
    },
    onKeyDown: () => {
      pointer.current = false;
    },
    onChangeCapture: (event: React.ChangeEvent<HTMLSelectElement>) => {
      if (pointer.current) event.currentTarget.blur();
    },
  };
}
