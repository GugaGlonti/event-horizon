import { z } from 'zod';
import { create } from 'zustand';

const preferences = z.object({
  autoReload: z.boolean().default(true),
  wheelHold: z.number().min(100).max(600).default(200),
  wheelGain: z.number().min(25).max(200).default(100),
  wheelSlow: z.boolean().default(true),
  scopeGain: z.number().min(10).max(150).default(65),
  scopeToggle: z.boolean().default(false),
  reducedFlash: z.boolean().default(false),
  blastShake: z.number().min(0).max(100).default(50),
  steady: z.boolean().default(false),
  switchVolume: z.number().min(0).max(100).default(45),
  look: z.number().min(10).max(200).default(100),
  aim: z.number().min(10).max(150).default(60),
  invert: z.boolean().default(false),
  smoothing: z.boolean().default(false),
  toggle: z.boolean().default(false),
  left: z.boolean().default(false),
  crosshair: z.boolean().default(true),
  chase: z.boolean().default(true),
  returnChase: z.boolean().default(true),
});
type Preferences = z.infer<typeof preferences>;
const key = 'event-horizon:mouse:v1';
function read() {
  try {
    return preferences.parse(JSON.parse(localStorage.getItem(key) ?? '{}'));
  } catch {
    return preferences.parse({});
  }
}

export const useMouseStore = create<{
  settings: Preferences;
  capture: 'walking' | 'chase' | 'denied' | null;
  change: (patch: Partial<Preferences>) => void;
}>((set, get) => ({
  settings: read(),
  capture: null,
  change(patch) {
    const settings = preferences.parse({ ...get().settings, ...patch });
    set({ settings });
    try {
      localStorage.setItem(key, JSON.stringify(settings));
    } catch {
      // Private browsing can restrict storage. Keep the current session usable.
    }
  },
}));
