import type { EnvironmentArt } from '@/engine/planetary/environmentArt';
import type { SceneryKind } from '@/engine/planetary/scenery';

type ModelIds = Partial<Record<SceneryKind, string>>;
const undergrowth: ModelIds = {
  shrub: 'willow-scrub',
  deadwood: 'fallen-alder',
  tuft: 'fescue',
  flowers: 'ridge-flowers',
};
export const sceneryModels: Record<EnvironmentArt, ModelIds> = {
  meadow: {
    broadleaf: 'river-alder',
    conifer: 'ridge-fir',
    rock: 'moraine-boulders',
    ...undergrowth,
  },
  orchard: {
    broadleaf: 'copper-hornbeam',
    conifer: 'ridge-fir',
    rock: 'moraine-boulders',
    ...undergrowth,
  },
  coast: { broadleaf: 'reef-palm', conifer: 'ridge-fir', rock: 'moraine-boulders', ...undergrowth },
  bloom: { broadleaf: 'lantern-bloom', rock: 'moraine-boulders', ...undergrowth },
  mesa: { rock: 'red-scree' },
  glacier: { rock: 'moraine-boulders', crystal: 'blue-seracs' },
  ember: { rock: 'basalt-outcrop' },
  regolith: { rock: 'moraine-boulders' },
};
