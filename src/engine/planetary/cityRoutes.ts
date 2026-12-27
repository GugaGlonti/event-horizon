import type { SettlementDefinition } from './environmentTypes';
import {
  gateway,
  iceEntranceLength,
  Network,
  type Alignment as Node,
  portApproach,
} from './growthNetwork';
import type { GrowthOptions } from './urbanGrowth';
import type { UrbanPlan } from './urbanPlan';

// Survey control points retain the old public rights of way at the east gates.
// In between, the network selects a contour and grades successive road sections.
export function cityRoutes(city: SettlementDefinition, p: UrbanPlan, options: GrowthOptions) {
  const n = new Network(city, options);
  // Keep the principal approaches on the perimeter of the civic landmark.
  const capital = p.profile === 'helios';
  const radius = capital ? 165 : 70;
  const south: Node = [0, radius],
    left: Node = [-radius, 0],
    right: Node = [radius, 0],
    top: Node = [0, -radius];
  const ne: Node = [radius, -radius],
    nw: Node = [-radius, -radius];
  n.trace(
    [south, [radius, radius], right, ne, top, nw, left, [-radius, radius], south],
    capital ? 20 : 9,
    1,
    'civic',
  );
  const port = portApproach(p);
  const east = gateway(city, 0),
    west = gateway(city, Math.PI),
    north = gateway(city, -Math.PI / 2);
  const main: Node = [0, p.pad - 336];
  const approach: Node = [port[0], p.pad + 75];
  n.trace([approach, port], 8, 1, 'spaceport');
  if (p.profile === 'rime') {
    // Pass between the thermal enclosures. The original straight run would have
    // crossed the ground floors of two labs on the way out of the gardens.
    n.trace([port, [port[0], p.pad - 396], [0, p.pad - 396], main], 9, 1, 'spaceport');
  } else n.trace([port, main], 9, 1, 'spaceport');
  if (p.profile === 'helios') {
    const junction: Node = [0, 720],
      university: Node = [-380, -730],
      ridge: Node = [735, -1050];
    const historic: Node = [-1470, -345],
      eastGate: Node = [1460, 0, 0];
    n.trace([main, junction, [0, 377], south], 32, 1, 'civic');
    // Climb to the business district on the ridge, then descend to the
    // level eastern entrance. Keep the existing crosswalk and return lane.
    n.trace([right, [560, 0], [960, 0], eastGate, east], 26, 1, 'industry');
    n.trace([left, [-735, -94], historic, west], 23, 1, 'habitat', 20);
    n.trace([nw, university, [-440, -1380], north], 20, 2, 'research', 28);
    n.trace([ne, [465, -501], ridge, [940, -1810], [1440, -2030]], 24, 2, 'civic', 16);
    n.trace([university, [-1150, -1150], [-1800, -930], historic], 14, 2, 'habitat', 33);
    n.trace([university, [-770, -1570], [-1540, -1830], [-1930, -1610]], 11, 4, 'habitat', 22);
    n.trace([ridge, [1490, -1170], [1720, -545], eastGate], 17, 3, 'industry', 19);
    n.trace([ridge, [135, -1080], university], 13, 3, 'research', 28);
    n.trace(
      [eastGate, [1540, 566], [1480, 1160], [900, 1340], [670, 920], junction],
      21,
      2,
      'industry',
      14,
    );
    n.trace([junction, [460, 560], [880, 390], [1160, 455], [1540, 566]], 12, 3, 'civic', 20);
    n.trace([main, [610, 1200], [900, 1340]], 16, 3, 'spaceport');
    // Two walks follow opposite sides of the retained marina, leaving the basin open.
    n.trace([junction, [-210, 628], [-472, 444], [-574, 150], [-735, -94]], 17, 2, 'civic', 9);
    n.trace(
      [
        historic,
        [-1470, 180],
        [-1430, 549],
        [-1220, 915],
        [-931, 1200],
        [-690, 1400],
        [-691, 1640],
        [-500, 1730],
      ],
      17,
      2,
      'habitat',
      8,
    );
    n.trace(
      [
        [-1430, 549],
        [-1850, 792],
        [-2130, 1500],
        [-1950, 1910],
      ],
      12,
      4,
      'habitat',
      24,
    );
    n.trace([[940, -1810], [478, -2000], [135, -1900], north], 10, 4, 'research', 22);
    n.trace(
      [
        [900, 1340],
        [1100, 1680],
        [1510, 1870],
        [1680, 1670],
        [1480, 1160],
      ],
      12,
      4,
      'habitat',
      18,
    );
    // The intercity route leaves Helios to the south. Wrap the last
    // approach lane after its 380 m glide, before joining the regional link.
    n.trace(
      [[-500, 1730], [-411, 1960], [-230, 2080], gateway(city, Math.PI / 2)],
      12,
      4,
      'habitat',
      11,
    );
  } else if (p.profile === 'haven') {
    // The fixed passenger deck and canal locks form the first settlement.
    n.trace([main, [0, 216], south], 14, 1, 'civic');
    for (const s of [-1, 1]) {
      const root: Node = [s * 70, 0],
        gate = s > 0 ? east : west;
      const outlet: Node = [s * 853, 0];
      // Keep through traffic on the upper shore. The two towpaths join
      // beyond the water, while regional roads turn onto a level entrance.
      const bend: Node = [s * 880, -271];
      const entry: Node = [gate[0] - s * 108, 0, gate[2]];
      n.trace([gate, entry, [s * 994, -127], bend], 12, 2, 'civic');
      for (const v of [-1, 1]) {
        const row = [76, 190, 427, 710, 840].map((x): Node => [s * x, v * 24]);
        n.trace([root, ...row, outlet], 8, 1, 'civic');
      }
      for (const x of [190, 427, 710])
        n.trace(
          [
            [x * s, -24],
            [x * s, 24],
          ],
          7,
          1,
          'civic',
        );
      // Share each climb along the canal bank. Crossing the contours head-on
      // from every lock left the road far below the neighbourhood it served.
      const c: Node = [s * 400, -350],
        d: Node = [s * 712, -635],
        crest: Node = s < 0 ? [-736, -191] : [649, -166];
      n.trace(
        [[s * 190, -24], [s * 250, -69, 6], [s * 465, -104], [s * 591, -130], crest, c],
        11,
        2,
        s < 0 ? 'habitat' : 'research',
        4,
      );
      n.trace([c, d, [s * 1080, -850]], 11, 2, s < 0 ? 'habitat' : 'research', 16);
      n.trace([crest, bend], 9, 2, 'research', 9);
      n.trace([bend, [s * 900, -496], d], 9, 3, 'research', 16);
      n.trace([c, [s * 282, -655], [s * 389, -925], [s * 715, -1010], d], 9, 3, 'habitat', 21);
      n.trace([[s * 122, -332], c], 9, 2, 'civic', 12);
      const ridge: Node = s < 0 ? [-832, 217] : [710, 173];
      n.trace(
        [[s * 190, 24], [s * 265, 66], [s * 544, 119], [s * 681, 135], ridge],
        11,
        2,
        s > 0 ? 'industry' : 'habitat',
        4,
      );
      n.trace(
        [ridge, [s * 505, 285], [s * 622, 458], [s * 866, 500], [s * 948, 256], ridge],
        11,
        2,
        s > 0 ? 'industry' : 'habitat',
        11,
      );
      n.trace(
        [
          [s * 622, 458],
          s < 0 ? [-765, 569] : [695, 670],
          s < 0 ? [-892, 642] : [840, 786],
          s < 0 ? [-1055, 578] : [1075, 621],
          [s * 866, 500],
        ],
        9,
        4,
        'habitat',
        15,
      );
    }
    n.trace(
      [
        [-269, 910],
        [-320, 919],
        [-424, 902],
        [-532, 922],
        [-649, 899],
        [-735, 835],
      ],
      9,
      2,
      'habitat',
      6,
    );
    n.trace(
      [
        [-832, 217],
        [-743, 318],
        [-866, 500],
      ],
      8,
      4,
      'research',
      13,
    );
    n.trace(
      [
        [190, 24],
        [212, 291],
        [199, 499],
        [130, 625],
        [130, p.pad + 75],
      ],
      11,
      2,
      'spaceport',
      5,
    );
    n.trace(
      [
        [-190, 24],
        [-211, 280],
        [-222, 416],
        [-261, 694],
        [-269, 910],
        [-222, 952],
      ],
      9,
      2,
      'habitat',
      8,
    );
    n.trace(
      [
        [0, 216],
        [-211, 280],
      ],
      8,
      2,
      'civic',
    );
    const fork: Node = [0, -435];
    n.trace([[-122, -332], fork, [122, -332]], 9, 3, 'civic', 7);
    n.trace([fork, [80, -748], north], 9, 3, 'research', 12);
  } else {
    // Elevated heat main and a sequence of valley switchbacks down to the
    // glacier. The elevated west lookout stays above the drainage below.
    n.trace([main, [0, 223], south], 14, 1, 'civic');
    const col: Node = [214, -170];
    n.trace([ne, col], 13, 1, 'civic');
    // The heat main, industrial spur and research route meet on the ice.
    // Share their levels before fitting the climbs on either side.
    const foundry: Node = [720, -298],
      works: Node = [919, -535],
      relay: Node = [643, -609],
      crossing: Node = [102, -564],
      terrace: Node = [-418, -553],
      bend: Node = [-837, -838];
    const descent: Node[] = [
      col,
      [473, -296],
      foundry,
      [788, -299],
      [965, -392],
      [942, -525],
      works,
      [743, -616],
      relay,
      [328, -582],
      crossing,
      [-328, -530],
      terrace,
      [-721, -629],
      [-842, -767],
      bend,
      [-833, -906],
      [-673, -1004],
      [-292, -1068],
      [236, -979],
      [547, -878],
    ];
    n.trace(descent, 13, 1, 'industry', 6);
    // Valley floor, drilling crescent and the lower inhabited terrace follow
    // the exposed ice. Approaches from the east and west reach these directly.
    const eastBank: Node = [east[0] - iceEntranceLength, 0, east[2]];
    const eastYard: Node = [691, -475],
      westBank: Node = [-690, -315];
    n.trace(
      [[547, -878], relay, eastYard, foundry, [745, -148], [897, -38], eastBank, east],
      12,
      1,
      'industry',
    );
    n.trace([[236, -979], north], 9, 2, 'research', 7);
    n.trace(
      [eastYard, [260, -401], [-209, -339], westBank, [-883, -115], west],
      12,
      2,
      'habitat',
      11,
    );
    n.trace([[260, -401], crossing, [-165, -756], [236, -979]], 10, 2, 'research', 10);
    // Traverse the contours between the two low passes, giving the west
    // branch enough run to climb back to the inhabited terrace.
    n.trace(
      [
        [-209, -339],
        [-241, -496],
        terrace,
        [-464, -729],
        [-627, -774],
        bend,
        [-1047, -889],
        [-1065, -646],
        [-984, -396],
        [-810, -454],
        westBank,
      ],
      10,
      3,
      'research',
      12,
    );
    n.trace(
      [westBank, [-527, 2], [-695, 145], [-899, 227], [-953, 522], [-818, 869]],
      10,
      3,
      'habitat',
      10,
    );
    n.trace(
      [
        [745, -148],
        [678, 183],
        [528, 440],
        [685, 689],
        [788, 969],
      ],
      11,
      2,
      'habitat',
      17,
    );
    n.trace(
      [
        [528, 440],
        [510, 770],
        [594, 1035],
        [788, 969],
      ],
      9,
      4,
      'habitat',
      18,
    );
    n.trace([[691, -475], works, [1085, -579], [1070, -809], [547, -878]], 9, 4, 'industry', 8);
    // Short upper streets are on the same thermal shelf as the listening post.
    n.trace(
      [
        [0, 223],
        [210, 229],
        [320, 341],
        [300, 476],
        [210, 474],
        [202, p.pad - 396],
        [0, p.pad - 396],
      ],
      12,
      2,
      'research',
      5,
    );
    n.trace(
      [
        [210, 229],
        [365, 132],
        [426, 72],
        [500, -64],
        [610, -145],
      ],
      10,
      3,
      'research',
      7,
    );
    n.trace(
      [
        // Stay above the ice drainage at the west lookout.
        [-228, 164],
        [-285, 23, -6],
        [-438, -42, -7],
        [-498, -155, -9],
      ],
      10,
      3,
      'habitat',
      9,
    );
    n.trace(
      [
        [0, 223],
        [-228, 164],
        [-401, 267],
        [-382, 407],
        [port[0], p.pad - 396],
      ],
      10,
      2,
      'habitat',
      7,
    );
  }
  // Subdivide one extension per site. The grid reconnects at its far end,
  // while the two branches stop independently at the lower-cost shoulders.
  if (options.pattern !== 'local') {
    const [x, z]: Node = capital ? [1490, -1170] : p.profile === 'haven' ? [900, -496] : [678, 183];
    const spacing = capital ? 170 : 98;
    const anchor: Node = [x, z];
    if (options.pattern === 'grid') {
      const a: Node = [x + spacing, z],
        b: Node = [x + spacing * 2, z];
      n.trace(
        [anchor, a, b, [b[0], z + spacing], [a[0], z + spacing], [x, z + spacing], anchor],
        9,
        3,
        'industry',
      );
      n.trace([a, [a[0], z + spacing]], 8, 4, 'industry');
    } else {
      const fork: Node = [x + spacing, z + 0.41 * spacing];
      n.trace([anchor, fork, [x + 1.93 * spacing, z + 1.74 * spacing]], 9, 3, 'industry', 8);
      n.trace([fork, [x + 2.55 * spacing, z - 0.52 * spacing]], 8, 4, 'industry', 10);
    }
  }
  return n.fit();
}
