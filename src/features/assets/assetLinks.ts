import {
  createContext,
  type RefObject,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { type LinkFields, writeTestLink } from '@/features/realms/testLinks';

export const assetTabs = ['architecture', 'characters', 'models', 'statistics'] as const;
type Tab = (typeof assetTabs)[number];
export const UsageSelection = createContext<string | null>(null);
export const InitialAssetLink = createContext<RefObject<boolean> | null>(null);

export function option<T extends string>(choices: readonly T[], value: string | null) {
  return choices.find((item) => item === value);
}

export function indexIn(items: readonly unknown[], raw: string | null) {
  const index = Number(raw);
  return Number.isInteger(index) && index >= 0 && index < items.length ? index : 0;
}

export function useAssetParams(tab: Tab, category?: string) {
  const [params] = useState(() => {
    const query = new URLSearchParams(globalThis.location?.search);
    return query.get('tab') === tab && (!category || category === query.get('category'))
      ? query
      : new URLSearchParams();
  });
  return params;
}

export function useAssetLink(tab: Tab, values: LinkFields | null) {
  const initial = useContext(InitialAssetLink);
  const usage = useContext(UsageSelection);
  const last = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!initial || !values) {
      last.current = null;
      return;
    }
    const next = { realm: 'assets', tab, ...values, usage };
    const signature = JSON.stringify(next);
    if (last.current === signature) return;
    // Search results can redirect the freshly mounted catalogue in a layout effect.
    // Publish only the settled selection, never an intermediate default kit or actor.
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      last.current = signature;
      const current = new URLSearchParams(location.search);
      const replace = initial.current || (usage !== null && current.has('usage'));
      writeTestLink(next, replace);
      initial.current = false;
    });
    return () => {
      active = false;
    };
  }, [values, initial, tab, usage]);
}
