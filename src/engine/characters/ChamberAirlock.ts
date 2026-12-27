// Only the empty test cell changes pressure. The outer bulkhead is permanent.
export const cabinPressure = 101;
export const vacuumPressure = 0;
// Clearance around the entire travel of both shutter leaves, including the pilot's reach.
export const shutterZone = { halfWidth: 3.65, edge: -7.6 };
const pumpRate = cabinPressure / 2.5;

export class ChamberAirlock {
  pressure: number = vacuumPressure;
  private target: number = vacuumPressure;
  private opening = false;
  travel = 0;
  get inner() {
    if (this.opening) return this.travel === 1 ? 'Open' : 'Opening';
    return this.travel === 0 ? 'Sealed' : 'Closing';
  }

  get sealed() {
    return this.inner === 'Sealed';
  }

  readonly outerOpen = false;
  notice = 'Test cell ready to fill';

  get pump() {
    if (this.pressure === this.target) return 'Idle';
    return this.target > this.pressure ? 'Filling' : 'Venting';
  }

  cycle() {
    if (!this.sealed) {
      this.notice = 'Denied · close inner door before pumping';
      return;
    }
    this.target = this.target === cabinPressure ? vacuumPressure : cabinPressure;
    this.notice = 'Both doors sealed';
  }

  toggleInner(supported: boolean) {
    if (this.opening) {
      this.opening = false;
      this.notice = this.sealed ? 'Inner sealed · ready to vent' : 'Closing inner door';
    } else if (this.pump !== 'Idle' || this.pressure !== cabinPressure) {
      this.notice = 'Denied · equalize with cabin first';
    } else if (!supported) {
      this.notice = 'Denied · return to deck first';
    } else {
      this.opening = true;
      this.notice = 'Opening inner door';
    }
  }

  testOuter() {
    if (!this.sealed) this.notice = 'Denied · inner door open';
    else if (this.pump !== 'Idle') this.notice = 'Denied · pressure changing';
    else if (this.pressure !== vacuumPressure) this.notice = 'Denied · pressure mismatch';
    else this.notice = 'Interlock · vacuum outside · hatch sealed';
    return false;
  }

  step(dt: number, x: number, z: number) {
    if (this.inner === 'Opening' || this.inner === 'Closing') {
      if (Math.abs(x) < shutterZone.halfWidth && z < shutterZone.edge) {
        this.notice = 'Motor stopped · clear the striped area';
        return;
      }
    }
    if (this.opening && this.travel < 1) {
      this.notice = 'Opening inner door';
      this.travel = Math.min(1, this.travel + dt * 1.5);
      if (this.travel === 1) this.notice = 'Inner open · outer bulkhead locked';
    } else if (!this.opening && this.travel > 0) {
      this.notice = 'Closing inner door';
      this.travel = Math.max(0, this.travel - dt * 1.5);
      if (this.travel === 0) this.notice = 'Inner sealed · ready to vent';
    }
    if (this.pressure === this.target) return;
    const change = pumpRate * dt;
    this.pressure += Math.max(-change, Math.min(change, this.target - this.pressure));
    if (this.pressure === this.target) {
      this.notice =
        this.pressure === cabinPressure
          ? 'Equalized · inner door ready'
          : 'Cell evacuated · outer locked';
    }
  }
}
