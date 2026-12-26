import { z } from 'zod';

export const options = {
  coat: ['Slate', 'Cinnamon', 'Silver', 'Espresso'],
  markings: ['Blaze', 'Mask', 'Socks'],
  ears: ['Folded', 'Short'],
  harness: ['Lagoon', 'Rescue', 'Cobalt', 'Orchid'],
  badge: ['Gold', 'Chrome', 'Jade'],
  helmet: ['None', 'Flight cap'],
} as const;
export const appearance = z.object({
  version: z.literal(1),
  coat: z.enum(options.coat),
  markings: z.enum(options.markings),
  ears: z.enum(options.ears),
  harness: z.enum(options.harness),
  badge: z.enum(options.badge),
  helmet: z.enum(options.helmet).catch('None'),
});
export type Appearance = z.infer<typeof appearance>;
export const standard: Appearance = {
  version: 1,
  coat: 'Slate',
  markings: 'Blaze',
  ears: 'Folded',
  harness: 'Lagoon',
  badge: 'Gold',
  helmet: 'None',
};
