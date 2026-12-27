import { createContext } from 'react';

// A close component inspection may need an indoor batch outside its normal
// radius. Scope-wide summaries and camera movement do not request residency.
export const InspectionDetail = createContext<'interior' | 'relay' | 'exterior' | null>(null);
