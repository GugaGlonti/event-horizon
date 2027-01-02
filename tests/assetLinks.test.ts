import { describe, expect, it } from 'vitest';
import {
  assetParams,
  type Inspection,
  inspectionKey,
  libraryFields,
  owner,
  readBrowser,
  structureOwner,
  switchActor,
} from '@/features/assets/assetLinks';
import { catalogueMetadata } from '@/features/assets/searchCatalogue';
import { readTestLink, testUrl } from '@/features/realms/testLinks';

const metadata = catalogueMetadata();
const empty = readBrowser(new URLSearchParams(), '');
const pip = {
  tab: 'characters',
  options: { actor: 'crew-pip', clip: 'Walk', mode: 'Profile', light: 'Night' },
} as const;
const preview = {
  tab: 'models',
  options: { asset: 'crew-pip', clip: 'Walk', mode: 'Materials', lod: 0 },
} as const;
const base = new URL('http://localhost/?verifyDpr=1&time=0&course=old&trialShip=tern#diagnostics');

describe('Asset Library links', () => {
  it('distinguishes empty modal search, catalogue selection and a clean home', () => {
    const home = testUrl(base, libraryFields(null, empty, null));
    expect(home.search).toBe('?verifyDpr=1&realm=assets');
    expect(home.hash).toBe('#diagnostics');
    const usage = testUrl(home, libraryFields(preview, empty, empty));
    expect(usage.searchParams.get('usage')).toBe('');
    expect(usage.searchParams.get('lod')).toBe('0');
    const selected = {
      ...empty,
      key: 'clip/crew-pip/Walk',
      kind: 'Animations',
      query: 'Pip / Walk',
      order: 'Locations',
      unused: true,
    } as const;
    const url = testUrl(usage, libraryFields(null, selected, null));
    expect(url.searchParams.has('usage')).toBe(false);
    expect(url.searchParams.has('asset')).toBe(false);
    expect(readBrowser(url.searchParams, url.searchParams.get('item') ?? '')).toEqual(selected);
    expect(readTestLink(url.searchParams)).toEqual({ kind: 'library', tab: 'all' });
  });
  it('validates filters independently and rejects impossible assembly sorting', () => {
    const stale = new URLSearchParams('assetFilter=missing&assetOrder=obsolete&assetUnused=true');
    expect(readBrowser(stale, '')).toEqual(empty);
    expect(
      readBrowser(new URLSearchParams('assetFilter=Assemblies&assetOrder=Lab+uses'), '').order,
    ).toBe('Name');
  });
  it('scopes architecture settings to the selected variant and part', () => {
    const options = { category: 'Kits', asset: '01', variant: 0, part: 'Frame' } as const;
    const key = owner({ tab: 'architecture', options });
    const target = { type: 'kit', id: '01', variant: 0, part: 'Frame' } as const;
    expect(structureOwner(target)).toBe(key);
    expect(structureOwner({ ...target, variant: 1 })).not.toBe(key);
    expect(structureOwner({ ...target, part: 'Floor' })).not.toBe(key);
  });
  it('keeps owner and compatible motion while restoring settings for the same owner only', () => {
    expect(inspectionKey(pip, metadata)).toBe('clip/crew-pip/Walk');
    expect(inspectionKey(preview, metadata)).toBe(inspectionKey(pip, metadata));
    expect(switchActor(pip, 'models', preview, metadata)?.params.get('lod')).toBe('0');
    expect(switchActor(preview, 'characters', pip, metadata)?.params.get('light')).toBe('Night');
    const other = {
      tab: 'models',
      options: { asset: 'meridian-peregrine', mode: 'Stress', count: 128 },
    } as const;
    expect(switchActor(pip, 'models', other, metadata)?.params.has('count')).toBe(false);
    expect(switchActor(other, 'characters', pip, metadata)).toBeUndefined();
    const gait = { ...pip, options: { ...pip.options, clip: 'Trot' } };
    const next = switchActor(gait, 'models', preview, metadata);
    expect(next?.missing).toBe(true);
    expect(next?.params.get('asset')).toBe('crew-pip');
    expect(next?.params.has('clip')).toBe(false);
  });
  it('preserves all category-specific identities and zero values', () => {
    const examples: [Inspection, string][] = [
      [
        {
          tab: 'architecture',
          options: { category: 'Kits', asset: '01', variant: 0, part: 'Frame' },
        },
        '01/0/Frame',
      ],
      [
        { tab: 'architecture', options: { category: 'Assemblies', asset: 'boarding', section: 0 } },
        'assembly/boarding',
      ],
      [
        {
          tab: 'architecture',
          options: {
            category: 'Space Stations',
            asset: 'eclipse',
            scope: 'all',
            bookmark: 'Observation window',
          },
        },
        'site/eclipse/all',
      ],
      [
        {
          tab: 'architecture',
          options: { category: 'Landing Spots', asset: 'orbital', port: 'hangar-1', bookmark: 0 },
        },
        'pad/orbital/hangar-1',
      ],
      [
        {
          tab: 'characters',
          options: { actor: 'crew-pilot', mode: 'Profile', course: 'survey-course' },
        },
        'scenario/survey-course',
      ],
    ];
    for (const [view, key] of examples) {
      expect(inspectionKey(view, metadata)).toBe(key);
      const params = assetParams(libraryFields(view, empty, null));
      for (const [k, v] of Object.entries(view.options)) expect(params.get(k)).toBe(String(v));
    }
  });
});
