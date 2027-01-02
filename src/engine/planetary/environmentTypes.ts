/** Static, serializable environment contracts shared by rendering and authority. */
export type PlanetArchetype =
  | 'temperate'
  | 'desert'
  | 'oceanic'
  | 'frozen'
  | 'volcanic'
  | 'barren'
  | 'gas-giant';
export type Civilization = 'UNINHABITED' | 'OUTPOST' | 'COLONY' | 'DEVELOPED' | 'HIGHLY_URBANIZED';
export type WeatherKind = 'clear' | 'rain' | 'snow' | 'dust' | 'sandstorm' | 'ash';
export interface ClimateDefinition {
  readonly temperature: number;
  readonly moisture: number;
  readonly weather: readonly WeatherKind[];
  readonly period: number;
  /** Climate year in simulation seconds for worlds without a stellar orbit. */
  readonly year?: number;
  readonly windSpeed: number;
  readonly cloudCover: number;
}
export type Biome =
  | 'ocean'
  | 'lagoon'
  | 'lake'
  | 'river'
  | 'coast'
  | 'forest'
  | 'tropical forest'
  | 'taiga'
  | 'wetland'
  | 'alpine meadow'
  | 'scrub'
  | 'farmland'
  | 'alien grove'
  | 'tundra'
  | 'salt flat'
  | 'plains'
  | 'mountain'
  | 'polar'
  | 'dunes'
  | 'sandstone'
  | 'rock'
  | 'ice'
  | 'glacier'
  | 'basalt'
  | 'ash'
  | 'lava';
export interface SettlementDefinition {
  readonly id: string;
  readonly name: string;
  readonly kind: 'capital' | 'regional' | 'outpost';
  readonly purpose:
    | 'administration'
    | 'trade'
    | 'mining'
    | 'research'
    | 'agriculture'
    | 'industry'
    | 'military';
  readonly latitude: number;
  readonly longitude: number;
  readonly elevation: number;
  readonly survey?: import('./landSurvey').LandSurvey;
  readonly growth?: import('./urbanGrowth').GrowthOptions;
  /** Conservative navigation extent in metres. */
  readonly radius: number;
  readonly seed: number;
  readonly population: number;
  /** Explicit catalogue anchor; natural terrain may evolve around its engineered foundation. */
  readonly authored?: boolean;
  readonly style: 'towers' | 'domes' | 'habitats' | 'industrial' | 'modules';
}
export interface RestrictedZoneDefinition {
  readonly id: string;
  readonly name: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly radius: number;
  readonly ceiling: number;
}
