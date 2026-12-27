import { expedition, habitationWheel } from '@/engine/stations/expedition';
import { spanCatalogue, spanPlan } from '@/engine/stations/portFrames';
import { portSample } from '@/engine/stations/portModules';
import { passengerTerminal, spaceport } from '@/engine/stations/spaceport';
import { joinKits } from '@/engine/stations/structureKit';
import { structureTour } from '@/engine/stations/structureTour';

export const productionExamples = [
  ['boarding', 'Landing & Guidance', ['08']],
  ['reception', 'Passenger Reception', ['01', '03', '02', '06', '22']],
  ['medical', 'Medical Centre', ['22', '02', '14', '06']],
  ['engineering', 'Engineering Workshop', ['13', '07', '15', '18']],
  ['relay', 'Communications & Relay Centre', ['21', '06', '17', '07']],
  ['access', 'Public Access & Transit', ['19', '04', '21', '02']],
] as const;
export const assemblies = [
  {
    id: 'terminal',
    name: 'Passenger terminal',
    build: passengerTerminal,
    description:
      'From the hangar, follow the workshop and pressure lock into the passenger gallery and concourse. Use E near controls.',
  },
  {
    id: 'route',
    name: 'Connected tour · 9 kits',
    build: structureTour,
    description:
      'Choose your starting point. Walk forward through all nine kits. Use E near controls.',
  },
  {
    id: 'port',
    name: 'District spaceport · 17 kits',
    build: spaceport,
    description:
      'Choose a start, then Walkthrough or Noclip. E operates controls. Step inside the tram and press E to ride.',
  },
  {
    id: 'campus',
    name: 'Expedition campus',
    build: expedition,
    description:
      'Follow the street to Orbital Exchange, then climb to the cutter. Turn east for the frontier loop.',
  },
  {
    id: 'wheel',
    name: 'Habitation wheel',
    build: habitationWheel,
    description:
      'Eight linked sectors. Follow the curve to return to your starting point. Use the arrow keys to steer your view.',
  },
  ...productionExamples.map(([id, name, modules]) => ({
    id,
    name,
    description:
      id === 'boarding'
        ? 'Optional floor markings, approach lights, a number and a live occupancy signal. Use Kit 08 to inspect each piece.'
        : 'Choose a section to begin a walkthrough of the port components. Use the finish selector to compare installations.',
    build: () =>
      joinKits(
        modules.map((key) => {
          const span = spanCatalogue.find((s) => s.id === key);
          if (span) return spanPlan(span, false);
          return portSample(key);
        }),
      ),
  })),
];
