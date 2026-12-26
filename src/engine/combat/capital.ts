export const carrier = 'cv-daybreak';
export const destroyer = 'dd-halberd';
export const capitalTypes = {
  [carrier]: {
    asset: 'meridian-daybreak',
    name: 'Daybreak',
    crew: 184,
    bays: 2,
    span: 11,
    height: 21,
    engine: 99,
  },
  [destroyer]: {
    asset: 'cinder-halberd',
    name: 'Halberd',
    crew: 82,
    bays: 0,
    span: 19,
    height: 16,
    engine: 70,
  },
} as const;
