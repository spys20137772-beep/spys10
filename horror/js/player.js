import * as THREE from 'three';

export class Player {
  constructor(camera, level) {
    this.camera = camera;
    this.level = level;
    this.pos = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0;
    this.vel = new THREE.Vector3();
    this.radius = 0.28;
    this.eye = 1.62;
    this.stamina = 1;
    this.bob = 0; this.bobAmt = 0;
    this.speed = 0;
    this.moving = false;
    this.running = false;
    this.locked = false; // controls frozen (cutscene/caught)
    this.stepDist = 0;
    this.onStep = null;
    this.shake = 0;
    this.lookOverride = null; // {target:Vector3, k}
    this.crouch = false; this.eyeH = 1.62;
    this.hidden = null;       // hide place while hiding
    this.reset();
  }
  reset() {
    this.pos.copy(this.level.spawn);
    this.yaw = this.level.spawnYaw; this.pitch = 0;
    this.vel.set(0, 0, 0); this.stamina = 1;
    this.lookOverride = null;
    this.hidden = null; this.crouch = false;
  }
  colliders() {
    const list = this.level.staticColliders.slice();
    for (const d of this.level.doors) if (d.open < 0.6) list.push(d.collider);
    return list;
  }
  update(dt, inp) {
    if (this.hidden) {
      // peeking out of a locker / from under a desk: small look range, no movement
      const h = this.hidden;
      if (!this.locked) { this.yaw -= inp.look.x; this.pitch -= inp.look.y; }
      let dy = this.yaw - h.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      this.yaw = h.yaw + Math.max(-0.65, Math.min(0.65, dy));
      this.pitch = Math.max(-0.35, Math.min(0.3, this.pitch));
      this.vel.set(0, 0, 0); this.speed = 0; this.moving = false; this.running = false;
      this.stamina = Math.min(1, this.stamina + dt / 9);
      this.shake = Math.max(0, this.shake - dt * 2.5);
      const t = performance.now() * 0.001, s = this.shake * this.shake;
      this.camera.position.copy(h.cam);
      this.camera.position.y += Math.sin(t * 1.3) * 0.004;
      this.camera.rotation.set(this.pitch + Math.sin(t * 43) * 0.02 * s, this.yaw + Math.sin(t * 37) * 0.02 * s, Math.sin(t * 51) * 0.012 * s, 'YXZ');
      return;
    }
    if (!this.locked) {
      this.yaw -= inp.look.x;
      this.pitch -= inp.look.y;
      this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch));
    }
    const mv = this.locked ? { x: 0, y: 0 } : inp.move;
    const mag = Math.min(1, Math.hypot(mv.x, mv.y));
    const wantRun = inp.run && mag > 0.3 && mv.y > 0.2 && this.stamina > 0.05 && !this.locked && !this.crouch;
    if (wantRun) this.stamina = Math.max(0, this.stamina - dt / (this.staminaSec || 7));
    else this.stamina = Math.min(1, this.stamina + dt / (this.moving ? 11 : 6));
    this.running = wantRun && this.stamina > 0;
    const maxSpeed = this.running ? 4.9 : this.crouch ? 1.0 : 1.9;
    this.eyeH += ((this.crouch ? 1.0 : 1.62) - this.eyeH) * Math.min(1, dt * 8);
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const wish = fwd.multiplyScalar(mv.y).add(right.multiplyScalar(mv.x));
    if (wish.lengthSq() > 1) wish.normalize();
    wish.multiplyScalar(maxSpeed);
    const acc = mag > 0.05 ? 9 : 12;
    this.vel.x += (wish.x - this.vel.x) * Math.min(1, acc * dt);
    this.vel.z += (wish.z - this.vel.z) * Math.min(1, acc * dt);
    const step = this.vel.clone().multiplyScalar(dt);
    // axis-separated collision vs AABBs (xz)
    const cols = this.colliders(), r = this.radius;
    const hit = (x, z) => cols.some((b) => x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1);
    if (!hit(this.pos.x + step.x, this.pos.z)) this.pos.x += step.x; else this.vel.x = 0;
    if (!hit(this.pos.x, this.pos.z + step.z)) this.pos.z += step.z; else this.vel.z = 0;
    this.speed = Math.hypot(this.vel.x, this.vel.z);
    this.moving = this.speed > 0.25;
    // footsteps & bob
    this.stepDist += this.speed * dt;
    const stride = this.running ? 0.95 : this.crouch ? 0.5 : 0.72;
    if (this.stepDist > stride) { this.stepDist -= stride; this.onStep && this.onStep(this.running, this.crouch); }
    this.bobAmt += ((this.moving ? 1 : 0) - this.bobAmt) * Math.min(1, dt * 6);
    this.bob += dt * (this.running ? 11.5 : 7.4) * (this.moving ? 1 : 0.3);
    this.shake = Math.max(0, this.shake - dt * 2.5);

    // camera
    const cam = this.camera;
    const by = Math.abs(Math.sin(this.bob)) * (this.running ? 0.06 : 0.032) * this.bobAmt;
    const bx = Math.cos(this.bob) * (this.running ? 0.035 : 0.018) * this.bobAmt;
    cam.position.set(this.pos.x + Math.cos(this.yaw) * bx, this.eyeH + by * (this.crouch ? 0.4 : 1) - (this.running ? 0.03 : 0), this.pos.z - Math.sin(this.yaw) * bx);
    if (this.lookOverride) {
      const lo = this.lookOverride;
      const d = lo.target.clone().sub(cam.position);
      const ty = Math.atan2(-d.x, -d.z), tp = Math.atan2(d.y, Math.hypot(d.x, d.z));
      let dy = ty - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      this.yaw += dy * Math.min(1, dt * lo.k); this.pitch += (tp - this.pitch) * Math.min(1, dt * lo.k);
    }
    const s = this.shake * this.shake;
    const t = performance.now() * 0.001;
    cam.rotation.set(
      this.pitch + Math.sin(t * 43) * 0.02 * s + Math.sin(this.bob * 2) * 0.004 * this.bobAmt,
      this.yaw + Math.sin(t * 37) * 0.02 * s,
      Math.sin(this.bob) * 0.006 * this.bobAmt + Math.sin(t * 51) * 0.012 * s, 'YXZ');
  }
  forward(out = new THREE.Vector3()) { return this.camera.getWorldDirection(out); }
}
