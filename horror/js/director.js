// Horror pacing: lots of false signals, rare real ones, one burst, then silence.
import * as THREE from 'three';

const R = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];

export class Director {
  constructor(game) {
    this.g = game;
    this.phase = 'explore';
    this.time = 0;
    this.huntT = 0;
    this.tension = 0;
    this.quietUntil = 0;
    this.fakeT = R(6, 12);
    this.realT = R(25, 40);
    this.queue = [];
    this.stalkDist = 13;
    this.scaring = false;
    this.mimicDone = 0;
    this.fear = 0;
    this.heartT = 0;
    this.lastBurst = -999;
  }
  at(delay, fn) { this.queue.push({ t: this.time + delay, fn }); }
  startHunt() {
    this.phase = 'hunt'; this.huntT = 0;
    const m = this.g.monster; m.active = true; if (m.state === 'off') m.offT = 12;
    this.quietUntil = this.time + 10;
    this.realT = 14;
  }
  quiet(sec) { this.quietUntil = Math.max(this.quietUntil, this.time + sec); }

  update(dt) {
    const g = this.g;
    this.time += dt;
    for (let i = this.queue.length - 1; i >= 0; i--) if (this.time >= this.queue[i].t) { const q = this.queue.splice(i, 1)[0]; q.fn(); }
    const m = g.monster, p = g.player;
    if (this.phase === 'hunt') this.huntT += dt;
    const quiet = this.time < this.quietUntil;
    // tension rises while hunting, falls during quiet periods
    const tgt = this.phase === 'hunt' ? Math.min(1, 0.25 + this.huntT / 240) : 0.08;
    this.tension += ((quiet ? tgt * 0.4 : tgt) - this.tension) * Math.min(1, dt * 0.2);
    this.stalkDist = 13 - this.tension * 7;
    g.audio.setTension(this.tension);

    // fear -> heartbeat (only when something is actually near/visible)
    const dP = m.state !== 'off' ? m.distTo(p.pos) : 99;
    let f = 0;
    if (m.state === 'chase') f = 1;
    else if (m.state !== 'off') f = Math.max(0, 1 - dP / 12) * (m.visibleNow ? 1 : 0.6);
    this.fear += (f - this.fear) * Math.min(1, dt * (f > this.fear ? 3 : 0.35));
    this.heartT -= dt;
    if (this.fear > 0.12 && this.heartT <= 0 && !this.scaring) {
      this.heartT = Math.max(0.45, 60 / (62 + this.fear * 95));
      g.audio.play(g.audio.has('heart') ? (this.fear > 0.6 ? 'heart1' : 'heart0') : 'heart', { vol: 0.25 + this.fear * 0.65, wet: 0 });
    }

    if (this.scaring) return;
    const check = g.settings.checkMode || (g.progress && ['unlock', 'escape', 'ending'].includes(g.progress.stage));

    // ---- false signals (far more common than real ones) ----
    this.fakeT -= dt;
    if (this.fakeT <= 0) {
      this.fakeT = quiet ? R(14, 26) : R(7, 16) * (1.2 - this.tension * 0.5);
      this.fakeSignal();
    }
    // ---- real signals ----
    if (quiet || check) return;
    this.realT -= dt;
    if (this.phase === 'explore') {
      if (this.realT <= 0 && this.mimicDone < 1 && m.state === 'off') { this.realT = R(40, 60); if (this.tryMimic()) this.mimicDone++; }
      return;
    }
    // hunt: the creature roams on its own (patrol / hears / searches). Now and then, while it is far away
    // and unseen, it is borrowed for an illusion: a still figure, something crossing the light, an opened door.
    if (this.huntT > 12 && this.realT <= 0 && (m.state === 'patrol' || m.state === 'off') && m.distTo(p.pos) > 16 && !m.visibleNow) {
      this.realT = R(30, 50);
      const r = Math.random();
      if (r < 0.3 && this.tryMimic()) return;
      if (r < 0.55 && this.tryDart()) return;
      if (r < 0.75 && this.openDoorBehind()) return;
    }
    // the burst
    if (!check && m.state === 'stalk' && !p.hidden && this.huntT > 50 && m.unseenT > 5 && m.distTo(p.pos) < 14 && this.time - this.lastBurst > 70) {
      if (Math.random() < dt / 10) this.jumpScare();
    }
  }

  fakeSignal() {
    const g = this.g, p = g.player.pos, L = g.level;
    const far = (min, max) => {
      const z = Math.max(L.Z_END + 1, Math.min(L.Z_IN - 1, p.z + (Math.random() < 0.5 ? -1 : 1) * R(min, max)));
      return new THREE.Vector3(R(-1.5, 1.5), R(0.2, 2.8), z);
    };
    const r = Math.random();
    if (r < 0.26) g.audio.play('creak', { pos: far(4, 16), vol: R(0.25, 0.6), rate: R(0.8, 1.15), wet: 0.8 });
    else if (r < 0.38) g.audio.play('knock', { pos: new THREE.Vector3(-4.5, 1.2, p.z + R(-12, 12)), vol: R(0.2, 0.45), wet: 0.9 });
    else if (r < 0.48) g.audio.play('drip', { pos: far(2, 8), vol: 0.5 });
    else if (r < 0.58) g.audio.play('rattle', { pos: new THREE.Vector3(1.7, 1.8, p.z + R(-6, 6)), vol: R(0.3, 0.6) });
    else if (r < 0.66) g.audio.play('thud', { pos: new THREE.Vector3(R(-2, 2), 4.5, p.z + R(-10, 10)), vol: R(0.4, 0.8), wet: 0.9 });
    else if (r < 0.74) g.audio.play('slide', { pos: new THREE.Vector3(-1.7, 1.0, p.z + (Math.random() < 0.5 ? -1 : 1) * R(10, 20)), vol: 0.35, wet: 0.9 });
    else if (r < 0.9 && this.phase === 'hunt') {
      // distant footsteps that just... stop
      const start = far(14, 22); const dir = Math.sign(p.z - start.z) * 0.8; const n = (R(3, 6)) | 0;
      for (let i = 0; i < n; i++) this.at(i * R(0.55, 0.7), () => g.audio.play('mstep', { pos: new THREE.Vector3(start.x, 0.1, start.z + dir * i), vol: 0.7, wet: 0.9 }));
    } else if (this.phase === 'hunt' && Math.random() < 0.5) {
      // a whisper right behind you
      const f = new THREE.Vector3(); g.camera.getWorldDirection(f);
      g.audio.play('whisper', { pos: g.camera.position.clone().addScaledVector(f, -0.8).add(new THREE.Vector3(R(-0.3, 0.3), 0.1, 0)), vol: 0.12, wet: 0.2, rolloff: 3 });
    } else g.audio.play('creak', { pos: far(6, 14), vol: 0.3, rate: 0.7, wet: 0.9 });
  }

  // stage 1: illusion — a still shape that isn't there when you look again
  tryMimic() {
    const g = this.g, p = g.player, m = g.monster;
    const f = new THREE.Vector3(); g.camera.getWorldDirection(f);
    const ahead = g.level.mimicSpots.filter((s) => {
      const d = s.pos.clone().sub(p.pos); const dist = Math.hypot(d.x, d.z);
      return dist > 8 && dist < 17 && (d.x * f.x + d.z * f.z) / dist > 0.6;
    });
    if (!ahead.length) return false;
    const s = pick(ahead);
    m.placeAt(s.pos, Math.atan2(p.pos.x - s.pos.x, p.pos.z - s.pos.z));
    if (g.flash.isLit(m.chest(new THREE.Vector3()), g.blockers())) return false;
    m.setState('mimic'); m.seen = false; m.unseenT = 0;
    return true;
  }
  // stage 2: something crosses the edge of the light
  tryDart() {
    const g = this.g, m = g.monster, cam = g.camera, L = g.level;
    if (g.flash.level < 0.5) return false;
    const f = new THREE.Vector3(); cam.getWorldDirection(f); f.y = 0; f.normalize();
    const right = new THREE.Vector3(-f.z, 0, f.x);
    const d = R(6.5, 9);
    const side = Math.random() < 0.5 ? -1 : 1;
    const edge = Math.tan(g.flash.angle) * d * 0.95;
    const start = cam.position.clone().addScaledVector(f, d).addScaledVector(right, side * edge * 0.6);
    start.y = 0;
    if (start.z > L.Z_IN - 1 || start.z < L.Z_END + 1) return false;
    start.x = Math.max(-L.CW + 0.3, Math.min(L.CW - 0.3, start.x));
    m.placeAt(start, 0);
    m.goal.copy(start).addScaledVector(right, side * 3.5); m.goal.x = Math.max(-L.CW - 2.5, Math.min(L.CW - 0.3, m.goal.x));
    // prefer escaping into a room if a door is near
    const door = L.doors.find((dr) => Math.abs(dr.z - start.z) < 2.5);
    if (door) { door.target = Math.max(door.target, 0.9); m.goal.set(-L.CW - 1.6, 0, door.z); }
    m.setState('dart');
    g.audio.play('mstep', { pos: start, vol: 0.6 });
    this.at(0.25, () => g.audio.play('mstep', { pos: m.pos.clone(), vol: 0.5 }));
    this.quiet(18);
    return true;
  }
  // stage 2: a door you passed is open now
  openDoorBehind() {
    const g = this.g, p = g.player;
    const f = new THREE.Vector3(); g.camera.getWorldDirection(f);
    const cands = g.level.doors.filter((d) => d.target < 0.2 && Math.abs(d.z - p.pos.z) > 5 && Math.abs(d.z - p.pos.z) < 18 && Math.sign(d.z - p.pos.z) !== Math.sign(f.z || -1));
    if (!cands.length) return false;
    const d = pick(cands);
    d.target = R(0.55, 0.95);
    if (Math.random() < 0.4) g.audio.play('slide', { pos: new THREE.Vector3(-1.7, 1, d.z), vol: 0.25, rate: 0.8 });
    return true;
  }

  // stage 3: silence -> flicker -> right in front of you -> chase
  // opts.mild (check mode): 3-2-1 countdown on screen, quiet, no white flash/shake, no chase afterwards
  jumpScare(opts = {}) {
    const g = this.g, m = g.monster, a = g.audio;
    if (this.scaring) return;
    const mild = !!opts.mild, chase = opts.chase ?? !mild;
    this.scaring = true; this.lastBurst = this.time;
    m.hide();
    let lead = 0;
    if (mild) { lead = 3; ['3', '2', '1'].forEach((n, i) => this.at(i, () => g.subtitle('점프 스케어 확인 — ' + n, 0.95))); }
    this.at(lead, () => {
      if (!mild) a.cut(); else a.duck(0.15);
      const silence = mild ? 0.2 : R(1.1, 1.7);
      this.at(silence, () => {
        g.flash.flicker(mild ? [[0.45, 0.3]] : [[0.08, 0], [0.05, 1], [0.32, 0]]);
        this.at(0.15, () => {
          // root 1 m away: the scream pose leans in so the gaping face ends up ~0.5 m from yours
          const f = new THREE.Vector3(); g.camera.getWorldDirection(f); f.y = 0; f.normalize();
          const pos = g.player.pos.clone().addScaledVector(f, 1.0);
          m.placeAt(pos, Math.atan2(-f.x, -f.z));
          m.setState('scare');
          m.play('scream', 0.01, mild ? 0.6 : 1);
          m.actions.scream.reset().play();
        });
        this.at(0.45, () => {
          if (mild) a.duck(1); else a.restore(true);
          const v = mild ? 0.22 : 1;
          // one roar, not two recordings on top of each other
          if (a.has('sting')) a.play('sting', { pos: m.chest(new THREE.Vector3()).clone(), vol: 1.2 * v, wet: 0.3, ref: 2 });
          else { a.play('sting', { vol: v, wet: 0.3 }); a.play('scream', { pos: m.chest(new THREE.Vector3()).clone(), vol: 1.1 * v, wet: 0.4, ref: 2 }); }
          if (!mild) { g.fxFlash(g.settings.reduceFlicker ? 0 : 0.5); g.player.shake = 1.0; this.fear = 1; }
        });
        this.at(mild ? 3.2 : 1.6, () => {
          this.scaring = false;
          g.subtitle('');
          if (chase) { m.setState('chase'); m.stateT = 0.35; }
          else { m.hide(); this.quiet(20); }
        });
      });
    });
  }
  onChaseEnd() { this.quiet(R(55, 75)); this.realT = R(25, 35); }
  onCaught() { this.quiet(45); this.realT = R(20, 30); }
}
