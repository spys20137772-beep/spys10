import * as THREE from 'three';
import { segBlocked } from './level.js?v=1797497087';

const tmp = new THREE.Vector3();

// Fine skin detail (wrinkles, pores, sagging folds) computed from the rest-pose position,
// so it sticks to the skin while the mesh animates. Bump-maps the normal and varies roughness.
function addSkinDetail(mat) {
  mat.roughness = 0.5;
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vRest;
float sh3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float sn3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(sh3(i), sh3(i+vec3(1,0,0)), f.x), mix(sh3(i+vec3(0,1,0)), sh3(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(sh3(i+vec3(0,0,1)), sh3(i+vec3(1,0,1)), f.x), mix(sh3(i+vec3(0,1,1)), sh3(i+vec3(1,1,1)), f.x), f.y), f.z); }
float skinH(vec3 p){
  float w = 1.0 - abs(sn3(p * vec3(70.0, 260.0, 70.0)) * 2.0 - 1.0);   // horizontal creases
  float w2 = 1.0 - abs(sn3(p * vec3(150.0, 40.0, 150.0) + 7.0) * 2.0 - 1.0);
  float pores = sn3(p * 1400.0);
  float lumps = sn3(p * 38.0 + 3.0);
  return (w * w * 0.00035 + w2 * w2 * 0.0002 + pores * 0.00006 + lumps * 0.0006);
}
vec3 skinPerturb(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float fd){
  vec3 sx = dFdx(surf_pos), sy = dFdy(surf_pos);
  vec3 r1 = cross(sy, surf_norm), r2 = cross(surf_norm, sx);
  float det = dot(sx, r1) * fd;
  vec3 g = sign(det) * (dHdxy.x * r1 + dHdxy.y * r2);
  return normalize(abs(det) * surf_norm - g);
}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { float hh = skinH(vRest); normal = skinPerturb(-vViewPosition, normal, vec2(dFdx(hh), dFdy(hh)) * 1.6, faceDirection); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = clamp(roughnessFactor + (sn3(vRest * 60.0) - 0.5) * 0.35, 0.22, 0.9);`);
  };
  mat.needsUpdate = true;
}
const lerpAngle = (a, b, t) => { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * t; };

export class Monster {
  constructor(scene, gltf, audio, level) {
    this.audio = audio; this.level = level;
    const root = gltf.scene;
    // normalise height to ~2.1 m regardless of source model
    const box = new THREE.Box3().setFromObject(root);
    const h = box.max.y - box.min.y;
    const s = 2.12 / (h || 1);
    root.scale.setScalar(s);
    root.position.y = -box.min.y * s;
    this.holder = new THREE.Group();
    this.holder.add(root);
    scene.add(this.holder);
    this.isTemp = !!gltf.isTemp;
    root.traverse((o) => {
      if (o.isMesh || o.isSkinnedMesh) {
        o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => {
          m.envMapIntensity = 0.3;
          if (!this.isTemp) { if (m.color) m.color.multiplyScalar(0.55); if ('roughness' in m) m.roughness = Math.min(m.roughness, 0.55); return; }
          if (m.name === 'Skin') addSkinDetail(m);
          if (m.name === 'Wet') { m.roughness = 0.1; }
          if (m.name === 'Hair') { m.roughness = 0.68; m.color.setScalar(0.6); }
        });
      }
    });
    this.mixer = new THREE.AnimationMixer(root);
    const find = (re) => gltf.animations.find((a) => re.test(a.name));
    const clips = {
      idle: find(/idle|stand|breath/i) || gltf.animations[0],
      walk: find(/walk|crawl|creep/i) || find(/run/i) || gltf.animations[0],
      run: find(/run|sprint|chase/i) || find(/walk/i) || gltf.animations[0],
      lunge: find(/lunge|attack|grab|bite/i) || find(/scream|roar/i) || find(/run/i) || gltf.animations[0],
    };
    clips.scream = find(/scream|roar/i) || clips.lunge;
    clips.crawl = find(/crawl/i) || clips.run;
    this.actions = {};
    for (const k in clips) {
      const a = this.mixer.clipAction(clips[k]);
      if (k === 'lunge' || k === 'scream') { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; }
      a.enabled = true; a.setEffectiveWeight(0); a.play();
      this.actions[k] = a;
    }
    this.cur = 'idle'; this.actions.idle.setEffectiveWeight(1);
    this.bones = {};
    root.traverse((o) => {
      if (!o.isBone) return;
      const n = o.name.replace(/^mixamorig:?/i, '');
      if (/^head$/i.test(n)) this.bones.head = o;
      if (/^neck$/i.test(n)) this.bones.neck = o;
    });
    // hair chains (temp model): simulated so the wet hair hangs and swings with gravity
    const hb = {};
    root.traverse((o) => { const m = o.isBone && /^Hair(\d\d)_(\d)$/.exec(o.name); if (m) (hb[m[1]] ||= [])[+m[2]] = o; });
    this.hair = Object.values(hb).filter((c) => c.length === 4 && c.every(Boolean)).map((bones) => ({ bones, p: [], q: [], L: [], rest: [] }));
    this.hairReset = true;
    this.pos = this.holder.position;
    this.yaw = 0;
    this.state = 'off';
    this.holder.visible = false;
    this.speed = 0;
    this.exposure = 0;
    this.stepAcc = 0;
    this.lagStop = 0;
    this.stateT = 0;
    this.goal = new THREE.Vector3();
    this.unseenT = 0;
    this.seen = false;
    this.breathT = 3;
    this.twitchT = 1; this.twitch = new THREE.Quaternion();
    this.lightResist = 0.12;
    this.chaseLightResist = 0.9;
    this.onCaught = null;
    this.frozen = false;
    // autonomous hunting (Granny-style): patrol, hear, investigate, search hiding places
    this.active = false;
    this.wp = null;
    this.noiseTarget = new THREE.Vector3();
    this.lastKnown = new THREE.Vector3();
    this.hideSeen = null;
    this.searchList = [];
    this.waitT = 0; this.lostT = 0; this.offT = 0;
    const L = level;
    this.nodes = [];
    for (let z = L.Z_IN - 2; z > L.Z_END + 1; z -= 4.5) this.nodes.push(new THREE.Vector3((Math.random() - 0.5) * 1.6, 0, z));
    for (const r of L.rooms) { this.nodes.push(new THREE.Vector3(-4.2, 0, r.z0 - 2.2)); this.nodes.push(new THREE.Vector3(-7.5, 0, r.z0 - 6.8)); }
  }
  canSee(player, flash, blockers) {
    if (player.hidden) return false;
    const d = this.distTo(player.pos);
    if (segBlocked(this.pos.x, this.pos.z, player.pos.x, player.pos.z, blockers)) return false;
    if (flash.level > 0.3 && d < 22) return true;           // the beam gives you away from afar
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const dot = ((player.pos.x - this.pos.x) * fx + (player.pos.z - this.pos.z) * fz) / (d || 1);
    if (d < (player.crouch ? 2.6 : 4.5) && dot > -0.1) return true;
    return d < 1.5;
  }
  hear(pos, radius) {
    if (!this.active || !['patrol', 'investigate', 'search', 'off'].includes(this.state)) return false;
    if (this.distTo(pos) > radius) return false;
    this.noiseTarget.set(pos.x, 0, pos.z);
    if (this.state === 'off') { this.offT = Math.min(this.offT, 1.2); this.pendingNoise = true; return true; }
    this.setState('investigate'); this.waitT = 0;
    return true;
  }
  startChase(player) { this.lastKnown.copy(player.pos); this.lostT = 0; this.setState('chase'); this.stateT = 0.55; }
  beginSearch(player) {
    const L = this.level;
    const near = L.hidePlaces.filter((p) => p.enter.distanceTo(this.lastKnown) < 7).sort((a, b) => a.enter.distanceTo(this.lastKnown) - b.enter.distanceTo(this.lastKnown)).slice(0, 2);
    if (player.hidden && !near.includes(player.hidden) && player.hidden.enter.distanceTo(this.lastKnown) < 10) near.push(player.hidden);
    this.searchList = [{ p: this.lastKnown.clone(), place: null }, ...near.map((pl) => ({ p: pl.enter.clone(), place: pl }))];
    this.setState('search'); this.waitT = 0;
  }
  pickWaypoint(player, camera, blockers) {
    let best = null, bs = -1e9;
    for (let i = 0; i < 10; i++) {
      const n = this.nodes[(Math.random() * this.nodes.length) | 0];
      const dp = Math.hypot(n.x - player.pos.x, n.z - player.pos.z), dm = this.distTo(n);
      const score = -Math.abs(dp - 12) - dm * 0.15 + Math.random() * 4;
      if (score > bs && dm > 2) { bs = score; best = n; }
    }
    this.wp = best;
  }
  chest(out = tmp) { return out.set(this.pos.x, 1.35, this.pos.z); }
  play(name, fade = 0.25, timeScale = 1) {
    const a = this.actions[name];
    a.setEffectiveTimeScale(timeScale);
    if (this.cur === name) return;
    if (name === 'lunge' || name === 'scream') a.reset();
    a.enabled = true; a.setEffectiveWeight(1); a.crossFadeFrom(this.actions[this.cur], fade, false);
    this.cur = name;
  }
  setState(s) { if (this.state === 'off' && s !== 'off') this.hairReset = true; this.state = s; this.stateT = 0; this.exposure = 0; this.holder.visible = s !== 'off'; }
  hide() { this.setState('off'); this.offT = 7 + Math.random() * 9; }
  // come back out of a dark room the player isn't looking at
  reappear(player, camera, blockers) {
    const spots = this.level.hideSpots.slice().sort(() => Math.random() - 0.5);
    for (const s of spots) {
      if (Math.hypot(s.x - player.pos.x, s.z - player.pos.z) < 8) continue;
      this.placeAt(s, Math.PI / 2);
      if (this.inView(camera, blockers)) continue;
      this.setState(this.pendingNoise ? 'investigate' : 'patrol'); this.pendingNoise = false; this.wp = null; this.waitT = 0;
      return true;
    }
    this.offT = 2; return false;
  }
  placeAt(p, yaw) { this.pos.set(p.x, 0, p.z); this.yaw = yaw; this.holder.rotation.y = yaw; this.hairReset = true; }
  updateHair(dt) {
    if (!this.hair.length) return;
    this.holder.updateMatrixWorld(true);
    const G = -9.8 * dt * dt, damp = 0.93;
    const head = this.bones.head;
    const hc = new THREE.Vector3(0, 0.115, 0.0); head.localToWorld(hc);
    const neck = new THREE.Vector3(); (this.bones.neck || head).getWorldPosition(neck);
    const hr = 0.112 * this.holder.children[0].scale.x;
    const pq = new THREE.Quaternion(), qd = new THREE.Quaternion(), a = new THREE.Vector3(), d = new THREE.Vector3();
    for (const ch of this.hair) {
      const B = ch.bones;
      if (!ch.L.length) {
        for (let i = 0; i < 4; i++) {
          const nx = i < 3 ? B[i + 1].position : B[3].position;
          ch.rest[i] = nx.clone().normalize();
          ch.L[i] = nx.length() * this.holder.children[0].scale.x * (i < 3 ? 1 : 1);
        }
        for (let i = 0; i <= 4; i++) { ch.p[i] = new THREE.Vector3(); ch.q[i] = new THREE.Vector3(); }
      }
      B[0].getWorldPosition(ch.p[0]);
      if (this.hairReset) for (let i = 1; i <= 4; i++) { ch.p[i].copy(ch.p[i - 1]); ch.p[i].y -= ch.L[i - 1]; ch.q[i].copy(ch.p[i]); }
      for (let i = 1; i <= 4; i++) {
        const p = ch.p[i], q = ch.q[i];
        const vx = (p.x - q.x) * damp, vy = (p.y - q.y) * damp, vz = (p.z - q.z) * damp;
        q.copy(p); p.x += vx; p.y += vy + G; p.z += vz;
      }
      for (let it = 0; it < 3; it++) {
        for (let i = 1; i <= 4; i++) {
          d.subVectors(ch.p[i], ch.p[i - 1]); const l = d.length() || 1e-6;
          ch.p[i].copy(ch.p[i - 1]).addScaledVector(d, ch.L[i - 1] / l);
          // keep strands outside the skull and off the neck/chest
          d.subVectors(ch.p[i], hc); const dl = d.length();
          if (dl < hr) ch.p[i].addScaledVector(d, (hr - dl) / (dl || 1));
          d.subVectors(ch.p[i], neck); const nl = d.length();
          if (nl < 0.06) ch.p[i].addScaledVector(d, (0.06 - nl) / (nl || 1));
        }
      }
      for (let i = 0; i < 4; i++) {
        const bone = B[i];
        bone.parent.getWorldQuaternion(pq);
        a.copy(ch.rest[i]).applyQuaternion(pq);
        d.subVectors(ch.p[i + 1], ch.p[i]).normalize();
        qd.setFromUnitVectors(a, d);
        bone.quaternion.copy(pq).invert().multiply(qd).multiply(pq);
        bone.updateMatrixWorld(true);
      }
    }
    this.hairReset = false;
  }
  faceTo(p, k = 1) { const ty = Math.atan2(p.x - this.pos.x, p.z - this.pos.z); this.yaw = lerpAngle(this.yaw, ty, k); }
  inView(camera, blockers) {
    const c = this.chest(new THREE.Vector3());
    const v = c.clone().project(camera);
    if (v.z > 1 || Math.abs(v.x) > 1.08 || Math.abs(v.y) > 1.15) {
      // also check head/feet so partial visibility counts
      const hd = new THREE.Vector3(this.pos.x, 1.9, this.pos.z).project(camera);
      if (hd.z > 1 || Math.abs(hd.x) > 1.08 || Math.abs(hd.y) > 1.1) return false;
    }
    return !segBlocked(camera.position.x, camera.position.z, c.x, c.z, blockers);
  }
  distTo(p) { return Math.hypot(p.x - this.pos.x, p.z - this.pos.z); }
  // keep it inside walkable space (corridor + room interiors through door gaps)
  clampPos() {
    const L = this.level;
    if (this.outdoor && this.pos.z > L.Z_IN - 0.6) { this.pos.x = Math.max(-14, Math.min(14, this.pos.x)); this.pos.z = Math.min(L.YARD_Z, this.pos.z); return; }
    const inRoomX = this.pos.x < -L.CW - 0.05;
    if (!inRoomX) this.pos.x = Math.max(-L.CW + 0.3, Math.min(L.CW - 0.3, this.pos.x));
    this.pos.z = Math.max(L.Z_END + 0.5, Math.min(L.Z_IN - 0.4, this.pos.z));
  }
  moveTowards(target, speed, dt, turnK = 6) {
    const dx = target.x - this.pos.x, dz = target.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) { this.speed = 0; return d; }
    // door routing: from room to corridor (or back) go through nearest opening
    const L = this.level, inRoom = this.pos.x < -L.CW - 0.05, tInRoom = target.x < -L.CW - 0.05;
    let tx = target.x, tz = target.z;
    if (inRoom !== tInRoom) {
      let best = null, bd = 1e9;
      for (const dr of L.doors) { const dd = Math.abs(dr.z - this.pos.z) + Math.abs(dr.z - target.z); if (dd < bd) { bd = dd; best = dr; } }
      if (best && best.target < 0.5 && Math.abs(this.pos.z - best.z) < 2.2 && this.state !== 'off') {
        best.target = 1; this.audio.play('slide', { pos: new THREE.Vector3(-L.CW, 1, best.z), vol: 0.7, rate: 0.85 });
      }
      if (best && Math.abs(this.pos.z - best.z) > 0.25) { tx = inRoom ? -L.CW - 0.6 : -L.CW + 0.4; tz = best.z; }
      else if (best) { tx = inRoom ? -L.CW + 0.5 : -L.CW - 0.9; tz = best.z; }
    }
    const ex = tx - this.pos.x, ez = tz - this.pos.z, el = Math.hypot(ex, ez) || 1;
    const step = Math.min(speed * dt, el);
    this.pos.x += (ex / el) * step; this.pos.z += (ez / el) * step;
    this.yaw = lerpAngle(this.yaw, Math.atan2(ex, ez), Math.min(1, dt * turnK));
    this.speed = speed;
    this.stepAcc += step;
    return d;
  }
  footstep(stride, vol = 1) {
    if (this.stepAcc > stride) {
      this.stepAcc -= stride;
      const drag = Math.random() < 0.18 && this.state === 'stalk';
      this.audio.play(drag ? 'mdrag' : 'mstep', { pos: new THREE.Vector3(this.pos.x, 0.1, this.pos.z), vol: vol * (0.85 + Math.random() * 0.3), rate: 0.9 + Math.random() * 0.15, wet: 0.7, ref: this.footRef || 1.4 });
    }
  }
  // pick a place behind the player that the player can't see
  respawnBehind(player, camera, blockers, dist = 12) {
    const L = this.level;
    const f = new THREE.Vector3(); camera.getWorldDirection(f);
    const sgn = f.z <= 0 ? 1 : -1; // behind = opposite of facing along corridor
    for (let i = 0; i < 12; i++) {
      const d = dist + Math.random() * 4 - i * 0.6;
      const z = player.pos.z + sgn * d;
      if (z > L.Z_IN - 0.6 || z < L.Z_END + 0.6) continue;
      this.placeAt(new THREE.Vector3((Math.random() - 0.5) * 1.6, 0, z), sgn > 0 ? Math.PI : 0);
      this.holder.position.copy(this.pos);
      if (!this.inView(camera, blockers)) return true;
    }
    // fall back: a room behind a door
    const spots = L.hideSpots.slice().sort(() => Math.random() - 0.5);
    for (const s of spots) {
      this.placeAt(s, Math.PI / 2);
      if (!this.inView(camera, blockers) && this.distTo(player.pos) > 6) return true;
    }
    return false;
  }
  pickHide(player) {
    const L = this.level;
    // nearest hide spot that is further from the player than we are
    let best = null, bd = 1e9;
    for (const s of L.hideSpots) {
      const dm = this.distTo(s), dp = Math.hypot(s.x - player.pos.x, s.z - player.pos.z);
      if (dp < this.distTo(player.pos) - 0.5) continue;
      if (dm < bd) { bd = dm; best = s; }
    }
    if (!best) { const away = Math.sign(this.pos.z - player.pos.z) || 1; best = new THREE.Vector3(0, 0, this.pos.z + away * 15); }
    return best;
  }

  update(dt, g) {
    const { player, camera, flash, blockers } = g;
    this.stateT += dt;
    const lit = this.state !== 'off' && flash.isLit(this.chest(new THREE.Vector3()), blockers, 0.35)
      || (this.state !== 'off' && flash.isLit(new THREE.Vector3(this.pos.x, 1.85, this.pos.z), blockers, 0.35));
    const visible = this.state !== 'off' && this.inView(camera, blockers);
    this.lit = lit; this.visibleNow = visible;
    const dP = this.distTo(player.pos);

    switch (this.state) {
      case 'off':
        if (this.active) { this.offT -= dt; if (this.offT <= 0) this.reappear(player, camera, blockers); }
        break;
      case 'patrol': {
        if (!this.active) { this.hide(); break; }
        if (!this.wp || this.distTo(this.wp) < 0.6) this.pickWaypoint(player, camera, blockers);
        this.moveTowards(this.wp, 1.05, dt, 4);
        this.play('walk', 0.4, 0.85);
        this.footstep(0.82, g.footVol * 0.9);
        if (lit) { this.exposure += dt; if (this.exposure > this.lightResist) this.flee(player); break; }
        if (this.canSee(player, flash, blockers)) { this.lastKnown.copy(player.pos); dP < 6.5 ? this.startChase(player) : this.setState('stalk'); }
        this.breathe(dt, dP);
        break;
      }
      case 'investigate': {
        const d = this.distTo(this.noiseTarget);
        if (d > 0.7) { this.moveTowards(this.noiseTarget, 2.3, dt, 7); this.play('walk', 0.25, 1.6); this.footstep(0.9, g.footVol * 1.1); }
        else {
          this.waitT += dt; this.speed = 0; this.play('idle', 0.4);
          this.yaw += Math.sin(this.stateT * 1.7) * dt * 1.6;           // looking around
          if (this.waitT > 3.6) { this.lastKnown.copy(this.noiseTarget); this.beginSearch(player); }
        }
        if (lit) { this.exposure += dt; if (this.exposure > this.lightResist) this.flee(player); break; }
        if (this.canSee(player, flash, blockers)) { this.lastKnown.copy(player.pos); dP < 8 ? this.startChase(player) : this.setState('stalk'); }
        this.breathe(dt, dP);
        break;
      }
      case 'search': {
        const cur = this.searchList[0];
        if (!cur) { if (!this.active) { this.hide(); break; } this.setState('patrol'); this.wp = null; break; }
        const d = this.distTo(cur.p);
        if (d > 0.5) { this.moveTowards(cur.p, 1.6, dt, 6); this.play('walk', 0.3, 1.2); this.footstep(0.85, g.footVol); this.waitT = 0; }
        else {
          // stands right in front of the hiding place, breathing
          this.speed = 0; this.play('idle', 0.4); this.waitT += dt;
          if (cur.place) { const c = cur.place.cam; this.faceTo(c, dt * 4); }
          if (cur.place && player.hidden === cur.place && (g.breathNoise > 0.9 || this.hideSeen === cur.place) && this.waitT > 1.0) { this.pullOut(player); break; }
          if (this.waitT > (cur.place ? 3.8 : 2.0)) this.searchList.shift();
        }
        if (lit) { this.exposure += dt; if (this.exposure > this.lightResist) this.flee(player); break; }
        if (this.canSee(player, flash, blockers)) { this.lastKnown.copy(player.pos); this.startChase(player); }
        this.breathe(dt, dP, 1.3);
        break;
      }
      case 'pullout': {
        this.play('lunge', 0.08); this.speed = 0;
        if (player.hidden) this.faceTo(player.hidden.cam, 1);
        if (this.stateT > 0.45 && !this.pulled) { this.pulled = true; this.setState('catch'); this.onCaught && this.onCaught(); }
        break;
      }
      case 'stalk': {
        // follow behind, keeping to the dark. Moves while the player moves; stops a beat late.
        const f = new THREE.Vector3(); camera.getWorldDirection(f);
        if (player.moving) this.lagStop = 0.38 + Math.random() * 0.15;
        else this.lagStop -= dt;
        const goalD = g.stalkDist;
        this.goal.set(player.pos.x * 0.3, 0, player.pos.z + Math.sign(this.pos.z - player.pos.z || 1) * goalD);
        const moving = this.lagStop > 0 && Math.abs(dP - goalD) > 0.4;
        if (moving) {
          const sp = dP > goalD + 4 ? 2.4 : Math.min(2.0, Math.max(0.9, player.speed * 0.95));
          this.moveTowards(dP > goalD ? this.goal : this.goal, sp, dt);
          this.play('walk', 0.3, sp / 1.25);
          this.footstep(0.82, g.footVol);
        } else { this.speed = 0; this.play('idle', 0.5); this.faceTo(player.pos, dt * 2); }
        if (lit) { this.exposure += dt; if (this.exposure > this.lightResist) this.flee(player); }
        if (!visible) this.unseenT += dt; else this.unseenT = 0;
        this.breathe(dt, dP);
        break;
      }
      case 'flee': {
        const d = this.moveTowards(this.goal, 6.2, dt, 14);
        this.play(this.fleeCrawl ? 'crawl' : 'run', 0.12, this.fleeCrawl ? 1.5 : 1.25);
        this.footstep(1.4, 0.9);
        if ((!visible && this.stateT > 0.35 && dP > 5) || d < 0.3 || this.stateT > 4) { this.hide(); g.onHidden && g.onHidden(); }
        break;
      }
      case 'mimic': {
        // stands perfectly still in the dark. Light doesn't move it. Looking away does.
        this.play('idle', 0.01, 0.0001);
        if (lit || visible) this.seen = true;
        if (this.seen && !visible) { this.unseenT += dt; if (this.unseenT > 0.45) { this.hide(); g.onHidden && g.onHidden('mimic'); } }
        else this.unseenT = 0;
        if (dP < 3.2) { flash.flicker([[0.12, 0], [0.05, 1]]); this.hide(); g.onHidden && g.onHidden('mimic'); }
        break;
      }
      case 'dart': {
        const d = this.moveTowards(this.goal, 7.5, dt, 30);
        this.play('crawl', 0.05, 1.7);
        if (d < 0.2 || (this.stateT > 0.35 && !visible) || this.stateT > 1.6) { this.hide(); g.onHidden && g.onHidden('dart'); }
        break;
      }
      case 'scare': this.faceTo(player.pos, 1); break;
      case 'chase': {
        if (player.hidden) {
          if (this.hideSeen === player.hidden) {
            const d = this.moveTowards(player.hidden.enter, g.chaseSpeed, dt, 10); this.play('run', 0.15, 1.05); this.footstep(1.25, 1.3);
            if (d < 0.7) this.pullOut(player);
          } else { this.beginSearch(player); }
          break;
        }
        const sees = this.canSee(player, flash, blockers);
        if (sees) { this.lastKnown.copy(player.pos); this.lostT = 0; } else this.lostT += dt;
        if (this.lostT > 3.5 && dP > 7) { this.beginSearch(player); g.onChaseEnd && g.onChaseEnd('lost'); break; }
        const sp = this.stateT < 0.7 ? 0 : g.chaseSpeed;
        if (sp > 0) { this.moveTowards(sees ? player.pos : this.lastKnown, sp, dt, 10); this.play('run', 0.15, sp / 4.2); this.footstep(1.25, 1.3); }
        else { this.play('lunge', 0.05); this.faceTo(player.pos, 1); }
        if (lit && this.stateT > 0.7 && !this.lightImmune) {
          this.exposure += dt;
          if (this.exposure > this.chaseLightResist) { this.audio.play('scream', { pos: this.chest(new THREE.Vector3()), vol: 0.8, rate: 1.15 }); this.flee(player); g.onChaseEnd && g.onChaseEnd('light'); }
        } else this.exposure = Math.max(0, this.exposure - dt * 0.5);
        if (dP < 0.95 && this.stateT > 0.7) {
          if (g.noCatch) { this.hide(); g.onChaseEnd && g.onChaseEnd('check'); }
          else { this.setState('catch'); this.onCaught && this.onCaught(); }
        }
        this.breathe(dt, dP, 1.2);
        break;
      }
      case 'catch': this.play('lunge', 0.05); this.faceTo(player.pos, 1); break;
      case 'showcase': this.faceTo(player.pos, dt * 3); break;   // check mode: just stands in the light
    }
    if (this.state !== 'off') {
      this.clampPos();
      this.holder.rotation.y = this.yaw;
    }
    if (this.holder.visible) {
      this.mixer.update(this.frozen ? 0 : dt);
      // unnatural head twitches
      if (this.bones.head) {
        this.twitchT -= dt;
        if (this.twitchT < 0) {
          this.twitchT = this.state === 'mimic' ? 99 : 0.4 + Math.random() * 2.5;
          this.twitch.setFromEuler(new THREE.Euler((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.9));
        }
        this.bones.head.quaternion.multiply(this.twitch);
      }
      this.updateHair(this.frozen ? 0.0001 : Math.min(dt, 0.033));
    }
  }
  breathe(dt, dP, mult = 1) {
    this.breathT -= dt;
    if (this.breathT < 0) {
      this.breathT = 2.6 + Math.random() * 2.5;
      if (dP < 9) this.audio.play('mbreath', { pos: new THREE.Vector3(this.pos.x, 1.7, this.pos.z), vol: 0.45 * mult, rate: 0.85 + Math.random() * 0.2, ref: 1.0, rolloff: 1.6 });
    }
  }
  flee(player) {
    this.fleeCrawl = Math.random() < 0.45;
    this.goal.copy(this.pickHide(player));
    this.setState('flee');
  }
  pullOut(player) {
    this.pulled = false; this.setState('pullout');
    const pl = player.hidden; if (pl && pl.kind === 'locker') pl.target = 1;
    this.audio.play('scream', { pos: this.chest(new THREE.Vector3()), vol: 1.0, wet: 0.3 });
  }
}
