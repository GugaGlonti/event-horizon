import { MathUtils, Vector3 } from '@/engine/math/linear';
import type { Box } from '@/engine/physics/capsule';
import { type Agenda, agendaAt } from './residentDay';
import type { ResidentPath } from './residentPath';
import { ResidentPose, type Round } from './residentRoutine';
import type { WalkingFrame } from './walkingScenery';

export type ResidentJob = Round['duty'] | 'porter' | 'visitor' | 'attendant';
export class ResidentContact {
  readonly id: `resident/${string}`;
  readonly verb = 'chat';
  readonly range = 2.45;
  readonly height = 0.53;
  readonly name: string;
  readonly label: string;
  readonly body: Box;
  readonly job: ResidentJob;
  readonly route: Round | undefined;
  agenda: Agenda = 'rounds';
  activity: ResidentPose['activity'] = 'rest';
  constructor(id: string, name: string, job: ResidentJob, body: Box, route?: Round) {
    this.id = `resident/${id}`;
    this.name = name;
    this.label = `Talk to ${name}`;
    this.job = job;
    this.body = body;
    this.route = route;
  }
}

// Keep the actual feet separate from the clock's ideal position. A conversation,
// queue or detour delays arrival. Work starts only after the worker reaches the post.
export class ResidentWalker {
  route: Round;
  readonly pose = new ResidentPose();
  readonly position = this.pose.position;
  readonly reserved = new Vector3();
  private readonly center = new Vector3();
  readonly contact: ResidentContact;
  private readonly corner = new Vector3();
  private readonly goal = new Vector3();
  private readonly next = new Vector3();
  private outward = true;
  private returningToPost = false;
  private bypass = false;
  private stopped = 0;
  private waiting = 0;
  private retry = 0;

  constructor(route: Round, time: number, hour: number) {
    this.route = route;
    this.contact = new ResidentContact(
      route.id,
      route.name,
      route.duty,
      { center: this.center, half: new Vector3(0.35, 0.38, 0.35) },
      route,
    );
    this.pose.sample(route, time);
    this.outward =
      this.pose.activity === 'walk' ||
      this.pose.activity === 'work' ||
      this.pose.activity === 'look';
    this.contact.agenda = agendaAt(route, hour);
    this.setGoal();
    if (this.contact.agenda !== 'rounds' && this.contact.agenda !== 'off duty')
      this.position.copy(this.goal);
    this.reserved.copy(this.position);
    this.updateBody();
  }
  updateBody() {
    this.center.copy(this.position);
    this.center.y += this.contact.body.half.y;
    this.contact.activity = this.pose.activity;
  }
  private setGoal() {
    const { agenda } = this.contact;
    const fraction =
      this.returningToPost || agenda === 'meal'
        ? 0
        : agenda === 'briefing'
          ? 0.5
          : agenda === 'handover'
            ? 1
            : this.outward
              ? 1
              : 0;
    this.goal.lerpVectors(this.route.start, this.route.end, fraction);
    this.bypass = false;
    this.stopped = this.waiting = this.retry = 0;
  }
  reframe(route: Round, before: WalkingFrame, after: WalkingFrame) {
    const inverse = after.rotation.clone().invert();
    const transform = (p: Vector3) =>
      p
        .applyQuaternion(before.rotation)
        .add(before.center)
        .sub(after.center)
        .applyQuaternion(inverse);
    transform(this.position);
    transform(this.reserved);
    transform(this.goal);
    if (this.bypass) transform(this.corner);
    const heading = this.next
      .set(Math.sin(this.pose.yaw), 0, Math.cos(this.pose.yaw))
      .applyQuaternion(before.rotation)
      .applyQuaternion(inverse);
    this.pose.yaw = Math.atan2(heading.x, heading.z);
    this.route = route;
    this.updateBody();
  }
  private face(angle: number, dt: number) {
    const difference = angle - this.pose.yaw;
    this.pose.yaw += MathUtils.clamp(
      Math.atan2(Math.sin(difference), Math.cos(difference)),
      -5 * dt,
      5 * dt,
    );
  }
  step(
    path: ResidentPath,
    dt: number,
    hour: number,
    night: boolean,
    speaking: boolean,
    squall = false,
  ) {
    const { position: p, pose, route, contact } = this;
    const pilot = path.player;
    pose.speed = 0;
    if (dt <= 0) return;
    this.reserved.copy(p);
    if (speaking && pilot) {
      pose.activity = 'converse';
      pose.headPitch = 0.1;
      this.face(Math.atan2(p.x - pilot.x, p.z - pilot.z), dt);
      this.updateBody();
      return;
    }
    const agenda = agendaAt(route, hour);
    // Keep watch patrols on duty. Deliveries and inspections return by
    // their existing collision-tested path, without teleporting or ending
    // an active conversation as a weather front arrives.
    const returning = squall && route.duty !== 'watch';
    if (contact.agenda !== agenda || returning !== this.returningToPost) {
      if (this.returningToPost !== returning) this.outward = !returning;
      this.returningToPost = returning;
      contact.agenda = agenda;
      this.setGoal();
    }
    const working = !returning && agenda === 'rounds';
    const patrol = route.duty === 'watch' || (route.duty === 'inspector' && night);
    pose.carrying = working && route.duty === 'courier' && this.outward && this.stopped < 1.4;
    pose.headPitch = 0;
    if (Math.hypot(this.goal.x - p.x, this.goal.z - p.z) < 0.02) {
      this.stopped += dt;
      const greeting = pilot && p.distanceToSquared(pilot) < 2.5 ** 2;
      const busy =
        !returning && ((working && this.outward) || agenda === 'briefing' || agenda === 'handover');
      pose.activity = greeting ? 'greet' : busy ? (patrol ? 'look' : 'work') : 'rest';
      const along = Math.atan2(route.start.x - route.end.x, route.start.z - route.end.z);
      this.face(
        greeting
          ? Math.atan2(p.x - pilot.x, p.z - pilot.z)
          : along +
              ((this.outward ? 1 : -1) * Math.PI) / 2 +
              (patrol ? 0.65 : 0.14) * Math.sin(this.stopped * 1.35),
        dt,
      );
      pose.headPitch = greeting ? 0.14 : pose.activity === 'work' || agenda === 'meal' ? -0.22 : 0;
      const pause = working
        ? this.outward
          ? patrol
            ? 5
            : route.duty === 'courier'
              ? 3
              : 7
          : 5
        : 13;
      if (!returning && (working || agenda === 'off duty') && this.stopped >= pause) {
        this.outward = !this.outward;
        this.setGoal();
      }
    } else this.walk(path, dt, working);
    this.updateBody();
  }
  private walk(path: ResidentPath, dt: number, working: boolean) {
    const { position: p, pose, goal, route, next } = this;
    this.retry = Math.max(0, this.retry - dt);
    if (this.bypass && Math.hypot(this.corner.x - p.x, this.corner.z - p.z) < 0.025)
      this.bypass = false;
    let target = this.bypass ? this.corner : goal;
    next.lerpVectors(p, target, Math.min(1, 1.35 / Math.max(0.001, p.distanceTo(target))));
    if (!path.clear(p, next, this)) {
      this.bypass = false;
      if (!this.retry) {
        this.bypass = path.detour(this, route, goal, this.corner);
        this.retry = 0.32 + (route.coat % 6) * 0.04;
      }
      if (!this.bypass) {
        pose.activity = 'wait';
        this.waiting += dt;
        if (
          !this.returningToPost &&
          this.waiting > 2.4 &&
          (working || this.contact.agenda === 'off duty')
        ) {
          this.outward = !this.outward;
          this.setGoal();
        }
        return;
      }
      target = this.corner;
    }
    this.waiting = 0;
    const dx = target.x - p.x,
      dz = target.z - p.z;
    const distance = Math.hypot(dx, dz);
    if (distance < 1e-5) return;
    const yaw = Math.atan2(-dx, -dz);
    this.face(yaw, dt);
    const speed = (working ? route.speed : 0.85) * Math.max(0, Math.cos(yaw - pose.yaw));
    const stride = Math.min(speed * dt, distance);
    pose.activity = this.outward ? 'walk' : 'return';
    pose.speed = stride / dt;
    pose.travel += stride;
    p.lerp(target, stride / distance);
    // Reserve a short stretch ahead. Other walkers see the committed step and
    // this intention, in stable ID order, before making their own decisions.
    this.reserved.lerpVectors(p, target, Math.min(1, 0.36 / distance));
  }
}
