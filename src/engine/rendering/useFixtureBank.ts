import { type RefObject, useContext, useLayoutEffect } from 'react';
import type { Object3D } from 'three';
import type { FixtureBank } from './fixtureLighting';
import { FlightLightingContext } from './flightLighting';

export function useFixtureBank(bank: FixtureBank, frame: RefObject<Object3D | null>) {
  const field = useContext(FlightLightingContext);
  useLayoutEffect(() => {
    if (field && frame.current) return field.fixtures.mount(bank, frame.current);
  }, [field, bank, frame]);
}
