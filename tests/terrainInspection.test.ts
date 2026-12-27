import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { walkingPorts } from '@/engine/characters/walkingPorts';
import { sites } from '@/engine/realms/structureSites';
import TerrainInspection, {
  SurveyMetrics,
  surveySite,
} from '@/features/structures/TerrainInspection';
import { layers, scaleBar } from '@/features/structures/TerrainViewport';
import { type TerrainMetrics, terrainModes } from '@/features/structures/terrainSurvey';

describe('Terrain & Foundations', () => {
  it.each(sites)(
    'opens only city surveys and resolves $id through the active catalogue',
    (site) => {
      if (site.category !== 'Cities') {
        expect(() => surveySite(site)).toThrow('Missing city survey');
        return;
      }
      const { body, city } = surveySite(site);
      expect(body.id).toBe(walkingPorts[site.id].body);
      expect(`${city.id}-spaceport`).toBe(walkingPorts[site.id].station);
      const html = renderToStaticMarkup(
        createElement(TerrainInspection, {
          site,
          hidden: false,
          hide: vi.fn(),
          select: vi.fn(),
          close: vi.fn(),
        }),
      );
      expect(html).toContain('Terrain &amp; Foundations');
      expect(html.match(/data-layer=/g)).toHaveLength(8);
      expect(Object.keys(layers)).toEqual(terrainModes);
      for (const layer of terrainModes) expect(html).toContain(`data-layer="${layer}"`);
      expect(html).toContain('data-layer="complete" aria-pressed="true"');
      expect(html).toContain('Reset growth');
      expect(html).toContain('Regenerate');
      expect(html).not.toContain('Solara Orbital');
    },
  );
  it('separates land-use shares from overlapping cut and fill measurements', () => {
    const metrics: TerrainMetrics = {
      preserved: 8000,
      dryLand: 10000,
      extent: 120,
      actual: 2000,
      buildings: 1250,
      streets: 500,
      vegetation: 100,
      water: 100,
      other: 50,
      cut: 700,
      fill: 2000,
      graded: 2700,
      cutVolume: 701,
      fillVolume: 5175,
      threshold: 0.1,
      spacing: 12.5,
      cellSize: 2.4,
      buildingCount: 24,
    };
    const markup = renderToStaticMarkup(createElement(SurveyMetrics, { metrics }));
    expect(markup).toContain('≈ 2,000 m²');
    expect(markup).toContain('62.5%');
    expect(markup).toContain('80.0% preserved');
    expect(markup).toContain('2,700 m² graded');
    expect(markup).toContain('5,175 m³');
    expect(markup).toContain('0.10 m');
    expect(markup.match(/data-use=/g)).toHaveLength(5);
    expect(
      renderToStaticMarkup(createElement(SurveyMetrics, { metrics: { ...metrics, actual: 0 } })),
    ).not.toMatch(/NaN|Infinity/);
  });
  it('keeps scale in horizontal metres through close and city-wide zoom', () => {
    for (const scale of [0.001, 0.28, 1, 7.2, 45, 138.9]) {
      const { metres, width } = scaleBar(scale);
      expect(width).toBeGreaterThanOrEqual(47);
      expect(width).toBeLessThanOrEqual(120);
      expect(width * scale).toBeCloseTo(metres, 8);
    }
  });
});
