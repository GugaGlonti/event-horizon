export const types = ['he', 'fire', 'emp', 'smoke', 'gravity', 'flash'] as const;
export type Throwable = (typeof types)[number];
export const grenades = {
  he: {
    name: 'High explosive',
    color: '#ff5149',
    fuse: 3,
    radius: 6,
    duration: 0,
    limit: 5,
    effect: '120 HP · Knockback',
  },
  fire: {
    name: 'Fire',
    color: '#ff8c35',
    fuse: 0,
    radius: 5,
    duration: 8,
    limit: 3,
    effect: 'Burn · 15 HP/s',
  },
  emp: {
    name: 'EMP',
    color: '#50edff',
    fuse: 0,
    radius: 10,
    duration: 6,
    limit: 3,
    effect: 'Disable energy weapons',
  },
  smoke: {
    name: 'Smoke',
    color: '#edf3f7',
    fuse: 1,
    radius: 8,
    duration: 12,
    limit: 3,
    effect: 'Break sightlines',
  },
  gravity: {
    name: 'Gravity',
    color: '#c08aff',
    fuse: 0,
    radius: 7,
    duration: 4,
    limit: 2,
    effect: 'Pull inward',
  },
  flash: {
    name: 'Flash',
    color: '#ffdf52',
    fuse: 1.5,
    radius: 8,
    duration: 4,
    limit: 3,
    effect: 'Dazzle · Muffle sound',
  },
} as const;
export function supplies(): Record<Throwable, number> {
  return {
    he: grenades.he.limit,
    fire: grenades.fire.limit,
    emp: grenades.emp.limit,
    smoke: grenades.smoke.limit,
    gravity: grenades.gravity.limit,
    flash: grenades.flash.limit,
  };
}
export function cycle(stock: Record<Throwable, number>, current: Throwable, direction: number) {
  const i = types.indexOf(current);
  for (let j = 1; j <= types.length; j++) {
    const id = types[(i + Math.sign(direction) * j + types.length) % types.length];
    if (id && stock[id]) return id;
  }
  return current;
}
