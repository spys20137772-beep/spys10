import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeMaterials } from './textures.js?v=1797497594';
import { buildLevel } from './level.js?v=1797497594';
import { buildProps } from './props.js?v=1797497594';
import { Player } from './player.js?v=1797497594';
import { Flashlight } from './flashlight.js?v=1797497594';
import { Monster } from './monster.js?v=1797497594';
import { AudioEngine, loadMusic } from './audio.js?v=1797497594';
import { Post } from './post.js?v=1797497594';
import { Director } from './director.js?v=1797497594';
import { Input } from './input.js?v=1797497594';
import { Progress } from './progress.js?v=1797497594';

window.__mainReady = true;
const $ = (id) => document.getElementById(id);
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

// ---------------- settings ----------------
const DEF = { quality: isTouch ? 'low' : 'high', reduceFlicker: false, checkMode: false, bright: isTouch ? 1.25 : 1.0, sens: 1.0, vol: 0.9 };
let settings = { ...DEF };
try { settings = { ...DEF, ...JSON.parse(localStorage.getItem('gt_settings') || '{}') }; } catch (e) {}
const save = () => { try { localStorage.setItem('gt_settings', JSON.stringify(settings)); } catch (e) {} };

function bindOpts() {
  const seg = (id, key, conv) => {
    const el = $(id);
    const sync = () => el.querySelectorAll('button').forEach((b) => b.classList.toggle('on', String(b.dataset.v) === String(conv ? (settings[key] ? 1 : 0) : settings[key])));
    el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; settings[key] = conv ? b.dataset.v === '1' : b.dataset.v; save(); sync(); applyLive(); });
    sync();
  };
  seg('optQ', 'quality'); seg('optF', 'reduceFlicker', true); seg('optC', 'checkMode', true);
  const rng = (id, key) => { const el = $(id); el.value = settings[key]; el.addEventListener('input', () => { settings[key] = +el.value; save(); applyLive(); }); };
  rng('optB', 'bright'); rng('optS', 'sens'); rng('optV', 'vol');
}
bindOpts();
if (isTouch) $('ctrlHint').textContent = '왼쪽 드래그 이동 · 오른쪽 드래그 시점 · 버튼으로 손전등/조사/달리기 · 가로 화면';

let G = null; // running game
function applyLive() {
  if (titleMusic) titleMusic.g.gain.setTargetAtTime(0.5 * settings.vol, titleMusic.ctx.currentTime, 0.1);
  const note = $('checkNote');
  if (note) note.textContent = settings.checkMode
    ? '확인 모드 켬: 무작위 공포 연출이 꺼지고, 점프 스케어는 3초 카운트다운 뒤 작은 소리로, 섬광·추격 없이 나와요. 괴물이 잡지 않아요.'
    : '확인 모드 끔: 버튼을 누르면 실제와 똑같이 나와요 (큰 소리, 섬광, 추격).';
  if (!G) return;
  G.renderer.toneMappingExposure = 1.15 * settings.bright;
  G.input.sens = settings.sens;
  G.audio.setVolume(settings.vol);
  G.flash.reduceFlicker = settings.reduceFlicker;
}

function fail(msg) {
  $('err').innerHTML = msg; $('err').classList.add('show');
}

// ---------------- title music (starts on the first touch: browsers block sound before that) ----------------
const manifestP = fetch('assets/manifest.json?v=1797497594').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
let titleMusic = null;
let starting = false;
async function startTitleMusic() {
  if (titleMusic || G || starting) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = window.__ac || (window.__ac = new AC({ latencyHint: 'interactive' }));
    ctx.resume();
    titleMusic = { ctx, g: ctx.createGain(), src: null };
    titleMusic.g.gain.value = 0; titleMusic.g.connect(ctx.destination);
    const buf = await loadMusic(ctx, 'title', await manifestP);
    if (G || starting || !titleMusic) return;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(titleMusic.g); src.start();
    titleMusic.src = src;
    titleMusic.g.gain.setTargetAtTime(0.5 * settings.vol, ctx.currentTime, 1.2);
  } catch (e) { console.warn(e); }
}
function stopTitleMusic() {
  if (!titleMusic) return;
  const tm = titleMusic; titleMusic = null;
  tm.g.gain.setTargetAtTime(0, tm.ctx.currentTime, 0.4);
  setTimeout(() => { try { tm.src && tm.src.stop(); } catch (e) {} }, 2500);
}
for (const ev of ['pointerdown', 'click', 'touchend']) $('title').addEventListener(ev, startTitleMusic);
addEventListener('keydown', startTitleMusic, { once: true });
manifestP.then((mf) => { if (mf.credits) $('credit').textContent = mf.credits; });
applyLive();

// ---------------- boot ----------------
$('start').addEventListener('click', async () => {
  // iOS Safari only unlocks audio inside the gesture itself
  try { const AC = window.AudioContext || window.webkitAudioContext; window.__ac = window.__ac || new AC({ latencyHint: 'interactive' }); window.__ac.resume(); } catch (e) {}
  starting = true;
  stopTitleMusic();
  if (isTouch) {
    try { await document.documentElement.requestFullscreen?.(); } catch (e) {}
    try { await screen.orientation?.lock?.('landscape'); } catch (e) {}
  }
  $('title').classList.remove('show');
  $('load').classList.add('show');
  try { await boot(); } catch (e) { console.error(e); fail('시작하지 못했어요: ' + (e && e.message ? e.message.replace(/</g, '&lt;') : e)); }
});

async function loadManifest() { return manifestP; }

async function boot() {
  const prog = (a, txt) => { $('loadBar').style.width = Math.round(a * 100) + '%'; if (txt) $('loadTxt').textContent = txt; };
  const Q = settings.quality;
  const canvas = $('c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  if (!renderer.capabilities.isWebGL2) throw new Error('WebGL2가 필요합니다.');
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15 * settings.bright;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = Q === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  const scale = Q === 'high' ? Math.min(devicePixelRatio, 1.5) : Q === 'mid' ? Math.min(devicePixelRatio, 1.25) * 0.85 : Math.min(devicePixelRatio, 2) * 0.5;
  renderer.setPixelRatio(scale);
  renderer.setSize(innerWidth, innerHeight, false);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  scene.fog = new THREE.FogExp2(0x020304, 0.07);
  const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 90);

  const manifest = await loadManifest();
  prog(0.02, '텍스처 생성 중…');
  const M = await makeMaterials(renderer, Q, (a) => prog(0.02 + a * 0.45), manifest);
  const level = buildLevel(scene, M, Q);
  const props = buildProps(scene, level, M, Q);
  for (const t of props.throwables) level.interact.push({ kind: 'throwable', tkind: t.kind, obj: t.obj, pos: t.pos, label: t.label });

  prog(0.5, '괴물 불러오는 중…');
  const loader = new GLTFLoader();
  const loadGLB = (url) => new Promise((res, rej) => loader.load(url, res, (e) => e.total && prog(0.5 + (e.loaded / e.total) * 0.2), rej));
  let gltf;
  if (manifest.monster) { try { gltf = await loadGLB(manifest.monster); } catch (e) { console.warn('custom monster failed', e); } }
  if (!gltf) {
    // temp model ships as a JS module (the artifact host doesn't serve .glb); a local copy is used when self-hosting
    const lod = Q === 'low' ? 'low' : 'high';
    try { gltf = await loadGLB(`assets/models/monster_temp_${lod}.glb`); }
    catch (e) {
      const b64 = (lod === 'low' ? await import('../assets/models/monster_temp_low.glb.js?v=1797497594') : await import('../assets/models/monster_temp_high.glb.js?v=1797497594')).default;
      const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      gltf = await new Promise((res, rej) => loader.parse(bin.buffer, '', res, rej));
    }
    gltf.isTemp = true;
  }

  prog(0.72, '소리 만드는 중…');
  const audio = new AudioEngine();
  await audio.init((a) => prog(0.72 + a * 0.25), manifest);
  audio.setVolume(settings.vol);

  const input = new Input(canvas, { touchZone: $('tz'), stick: $('stick'), knob: $('knob'), bFlash: $('bFlash'), bUse: $('bUse'), bRun: $('bRun'), bPause: $('bPause'), bCrouch: $('bCrouch'), bThrow: $('bThrow'), bBreath: $('bBreath') });
  input.sens = settings.sens;
  const player = new Player(camera, level);
  const flash = new Flashlight(scene, camera, Q, { reduceFlicker: settings.reduceFlicker });
  const monster = new Monster(scene, gltf, audio, level);
  const post = new Post(renderer, scene, camera, Q, [flash.beam, flash.dust, level.glass, props.shafts]);
  const workLight = new THREE.PointLight(0xfff2e0, 0, 14, 1.6);   // check mode: lights the creature up
  scene.add(workLight);

  const resize = () => {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.fov = w / h < 1.4 ? 80 : 72; camera.updateProjectionMatrix();
    post.setSize(w, h, renderer.getPixelRatio());
    flash.setPixelScale(h * renderer.getPixelRatio() / 220);
  };
  addEventListener('resize', resize);
  resize();

  // ---- reflections: capture the moonlit corridor once into an environment map (glossy floor, glass) ----
  prog(0.96, '반사 굽는 중…');
  {
    const cubeRT = new THREE.WebGLCubeRenderTarget(Q === 'low' ? 64 : 128, { type: THREE.HalfFloatType });
    const cubeCam = new THREE.CubeCamera(0.1, 80, cubeRT);
    cubeCam.position.set(0, 1.3, -21);
    const hidden = [flash.beam, flash.dust, props.shafts, level.glass];
    hidden.forEach((o) => { o.userData._v = o.visible; o.visible = false; });
    flash.spot.intensity = 0;
    cubeCam.update(renderer, scene);
    hidden.forEach((o) => { o.visible = o.userData._v; });
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromCubemap(cubeRT.texture).texture;
    scene.environmentIntensity = 1.0;
    level.hemi.intensity = 0.1;
    pm.dispose(); cubeRT.dispose();
  }

  // ---- compile shaders up front (avoids a hitch the first time the creature appears) ----
  prog(0.98, '준비 중…');
  monster.holder.visible = true; monster.placeAt(new THREE.Vector3(0, 0, -3), Math.PI);
  player.update(0.016, { move: { x: 0, y: 0 }, look: { x: 0, y: 0 }, run: false });
  flash.update(0.016, player, 0);
  renderer.compile(scene, camera);
  post.render(0);
  monster.hide();

  // ---------------- game object ----------------
  const blockersBase = level.staticBlockers;
  const game = {
    renderer, scene, camera, level, player, flash, monster, audio, post, input, settings,
    blockers: () => { const b = blockersBase.slice(); for (const d of level.doors) if (d.open < 0.5) b.push(d.collider); return b; },
    subtitle, fxFlash: (v) => { flashV = Math.max(flashV, v); },
    // anything loud: the creature hears it if it's within the radius
    noise: (pos, radius) => { if (radius > 0) monster.hear(pos, radius); },
  };
  G = game; window.__G = game; // debug handle
  const director = new Director(game);
  const progress = new Progress(game);
  game.progress = progress; game.footVolMul = 1;
  game.showObjective = () => {
    const el = $('obj'); el.textContent = progress.objective() ? '목표: ' + progress.objective() : '';
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  };
  game.ending = (secs) => {
    blackTarget = 1;
    setTimeout(() => showEnding(secs), 1400);
  };
  game.director = director;

  // subtitles
  let subT = 0;
  function subtitle(text, dur = 3.5) {
    const el = $('sub'); el.textContent = text; el.style.opacity = text ? 1 : 0; subT = dur;
  }
  let flashV = 0, blackV = 1;

  player.onStep = (run, crouch) => {
    const p = new THREE.Vector3(player.pos.x, 0.05, player.pos.z);
    audio.play(run ? 'run' : 'step', { vol: run ? 0.5 : crouch ? 0.1 : 0.32, rate: 0.92 + Math.random() * 0.16, wet: 0.45, pos: p, ref: 2 });
    game.noise(p, run ? 13 : crouch ? 0 : 3.5);
  };

  monster.onCaught = () => {
    const m = monster;
    if (player.hidden) leaveHide(true);
    if (progress.unlocking) progress.endUnlock();
    player.locked = true;
    player.lookOverride = { target: new THREE.Vector3(m.pos.x, 1.75, m.pos.z), k: 14 };
    const mild = settings.checkMode;
    if (!audio.groups || !audio.groups.scream || !audio.groups.scream.alive) audio.play('scream', { vol: mild ? 0.25 : 1.2, wet: 0.2 });
    audio.play('crunch', { vol: mild ? 0.2 : 1, wet: 0.1, delay: 0.35 });
    player.shake = mild ? 0.2 : 1.2;
    director.onCaught();
    setTimeout(() => { blackTarget = 1; }, 450);
    setTimeout(() => {
      m.hide();
      player.reset(); player.locked = false;
      if (progress.stage === 'escape') { progress.escapeChaseStarted = false; m.outdoor = false; }
      flash.battery = Math.max(flash.battery, 0.35);
      audio.restore(false);
      blackTarget = 0;
      subtitle('…아직 안 끝났어.', 3);
    }, 2900);
  };
  let blackTarget = 0;

  // story beats (stage 1)
  const story = { phone: false };
  function interact() {
    if (player.hidden) return { exit: true };
    const cam = camera.position; const f = new THREE.Vector3(); camera.getWorldDirection(f);
    let place = null;
    for (const pl of level.hidePlaces) {
      const d = Math.hypot(pl.enter.x - player.pos.x, pl.enter.z - player.pos.z);
      const v = pl.cam.clone().setY(pl.kind === 'desk' ? 0.5 : 1.1).sub(cam);
      if (d < 1.0 && v.normalize().dot(f) > 0.55) { place = pl; break; }
    }
    let best = null, bd = 1e9;
    for (const it of level.interact) {
      if (it.done) continue;
      const d = it.pos.clone().sub(cam); const dist = d.length();
      if (dist > 2.0) continue;
      const dot = d.normalize().dot(f);
      if (dot < 0.86) continue;
      const score = dist * (2 - dot);
      if (score < bd) { bd = score; best = it; }
    }
    // doors
    let door = null;
    for (const d of level.doors) {
      const p = new THREE.Vector3(-level.CW, 1.1, d.z - d.open * 0.95 + 0.42);
      const v = p.clone().sub(cam); const dist = v.length();
      if (dist < 1.9 && v.normalize().dot(f) > 0.8 && (!best || dist < bd)) { door = d; }
    }
    if (place && !best) return { place };
    return { item: best, door };
  }

  // ---------------- hiding ----------------
  let breath = 1, holding = false, holdT = 0, gaspLock = 0, held = null, projectiles = [];
  const HIDE_STATES = ['chase', 'stalk', 'patrol', 'investigate', 'search'];
  function enterHide(pl) {
    blackV = Math.max(blackV, 0.85);
    if (monster.active && HIDE_STATES.includes(monster.state)) {
      // were you seen getting in?
      if (monster.canSee(player, flash, game.blockers())) monster.hideSeen = pl;
      if (monster.state === 'chase') monster.lastKnown.copy(pl.enter);
    } else monster.hideSeen = null;
    pl.wasOn = flash.on; flash.forcedOff = true;
    player.hidden = pl; player.yaw = pl.yaw; player.pitch = 0; player.crouch = false;
    if (pl.kind === 'locker') { audio.play(audio.has('locker') ? 'locker1' : 'locker', { pos: pl.cam, vol: 0.5 }); game.noise(pl.cam, 3); pl.target = 0; pl.pivot.visible = false; }
    $(pl.kind === 'locker' ? 'slats' : 'deskov').style.display = 'block';
  }
  function leaveHide(forced) {
    const pl = player.hidden; if (!pl) return;
    player.hidden = null; flash.forcedOff = false;
    player.pos.set(pl.enter.x, 0, pl.enter.z);
    player.yaw = pl.yaw + Math.PI; player.pitch = 0;
    if (pl.kind === 'locker') { pl.pivot.visible = true; pl.target = 1; setTimeout(() => { pl.target = 0; }, 900); if (!forced) { audio.play(audio.has('locker') ? 'locker0' : 'locker', { pos: pl.cam, vol: 0.5 }); game.noise(pl.cam, 3); } }
    $('slats').style.display = 'none'; $('deskov').style.display = 'none';
    breath = 1; holding = false;
    if (monster.hideSeen === pl) monster.hideSeen = null;
  }
  function use(t) {
    if (t.exit) { leaveHide(false); return; }
    if (t.place) { enterHide(t.place); return; }
    if (t.door) {
      const d = t.door; d.target = d.target > 0.5 ? 0 : 1;
      audio.play(audio.has('slide') ? (d.target > 0.5 ? 'slide0' : 'slide1') : 'slide', { pos: new THREE.Vector3(-level.CW, 1, d.z), vol: 0.6, rate: 1.0 });
      game.noise(new THREE.Vector3(-level.CW, 0, d.z), 7);
      return;
    }
    const it = t.item; if (!it) return;
    if (it.kind === 'throwable') {
      if (held) { subtitle('이미 하나 들고 있어. (G로 던지기)', 2); return; }
      it.done = true; it.obj.visible = false; held = it;
      audio.play('pickup', { vol: 0.6 });
      return;
    }
    if (it.kind === 'battery') {
      it.done = true; it.obj.visible = false;
      flash.battery = Math.min(1, flash.battery + 0.5);
      audio.play('pickup', { vol: 0.7 });
      batShow = 4;
    } else if (it.kind === 'phone') {
      it.done = true; it.obj.visible = false; it.light.intensity = 0;
      story.phone = true;
      audio.play('pickup', { vol: 0.7 });
      subtitle('찾았다. 이제 나가자.', 3);
      director.at(3.2, () => {
        audio.play('slam', { pos: new THREE.Vector3(0, 1.2, level.Z_IN), vol: 1.6, ref: 6, rolloff: 0.6, wet: 0.9 });
        director.at(9, () => subtitle('뭔가 돌아다녀. 소리 내지 말자… 앉으면(C) 조용히 움직일 수 있어.', 4.5));
        player.shake = 0.35;
        director.at(1.6, () => subtitle('…방금 그거, 정문이야?', 3.5));
        director.startHunt();
        progress.stage = 'keys'; progress.spawnKeys(); game.showObjective();
      });
    } else if (it.kind === 'gate') {
      progress.gate();
    } else if (it.kind === 'key') {
      progress.pickKey(it);
    }
  }

  // ---------------- loop ----------------
  let state = 'play', last = performance.now(), time = 0, fpsAcc = 0, fpsN = 0, showFps = false;
  let batShow = 3, lowBatSaid = false;
  let phoneBuzzT = 4;
  let breathT = 0, doorCreakT = 0, breathNoise = 0;

  $('load').classList.remove('show');
  $('hud').classList.add('show');
  if (isTouch) $('touch').classList.add('on');
  input.enabled = true; input.lock();
  audio.startAmbience();
  setTimeout(() => { blackTarget = 0; }, 300);
  director.at(2.2, () => subtitle('폰만 찾고 바로 나가자.', 3.5));
  director.at(3.0, () => game.showObjective());

  function showEnding(secs) {
    const el = $('ending'); el.classList.add('show');
    $('hud').classList.remove('show'); $('touch').classList.remove('on');
    input.unlock();
    const mm = Math.floor(secs / 60), ss = Math.floor(secs % 60);
    $('endTime').textContent = `걸린 시간 ${mm}분 ${String(ss).padStart(2, '0')}초`;
    audio.duck(0.25);
    const cv = $('endCanvas'), c = cv.getContext('2d');
    const W = cv.width = cv.clientWidth * devicePixelRatio, H = cv.height = cv.clientHeight * devicePixelRatio;
    const win = []; const bx = W * 0.55, by = H * 0.38, bw = W * 0.3, bh = H * 0.36;
    for (let r = 0; r < 6; r++) for (let k = 0; k < 9; k++) win.push([bx + bw * (0.06 + k * 0.105), by + bh * (0.12 + r * 0.14)]);
    const lit = win[(Math.random() * win.length) | 0];
    let t0 = performance.now();
    (function draw() {
      const t = (performance.now() - t0) / 1000;
      const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#04050a'); g.addColorStop(0.7, '#0b0f1a'); g.addColorStop(1, '#020203');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      c.fillStyle = 'rgba(190,200,230,0.8)'; c.beginPath(); c.arc(W * 0.2, H * 0.2, H * 0.03, 0, 7); c.fill();
      c.fillStyle = '#020203'; c.beginPath(); c.moveTo(0, H * 0.8);
      for (let x = 0; x <= W; x += W / 40) c.lineTo(x, H * 0.76 - Math.sin(x / W * 5) * H * 0.03); c.lineTo(W, H); c.lineTo(0, H); c.fill();
      c.fillStyle = '#050608'; c.fillRect(bx, by, bw, bh); c.fillRect(bx + bw * 0.42, by - bh * 0.18, bw * 0.16, bh * 0.2);
      c.fillStyle = '#0a0c10'; c.fillRect(bx + bw * 0.47, by - bh * 0.15, bw * 0.06, bh * 0.12); c.fillRect(bx + bw * 0.44, by - bh * 0.11, bw * 0.12, bh * 0.04); // the cross
      for (const [x, y] of win) { c.fillStyle = '#0d1016'; c.fillRect(x, y, bw * 0.06, bh * 0.08); }
      if (t > 2.2) {
        const a = Math.min(1, (t - 2.2) * 1.5) * (0.85 + 0.15 * Math.sin(t * 7) * Math.sin(t * 2.3));
        c.fillStyle = `rgba(255,214,140,${a})`; c.fillRect(lit[0], lit[1], bw * 0.06, bh * 0.08);
        const rg = c.createRadialGradient(lit[0] + bw * 0.03, lit[1] + bh * 0.04, 1, lit[0] + bw * 0.03, lit[1] + bh * 0.04, bw * 0.12);
        rg.addColorStop(0, `rgba(255,200,120,${0.35 * a})`); rg.addColorStop(1, 'rgba(255,200,120,0)'); c.fillStyle = rg; c.fillRect(lit[0] - bw * 0.1, lit[1] - bh * 0.1, bw * 0.26, bh * 0.28);
        $('endNext').style.opacity = Math.min(1, (t - 3.2));
      }
      if ($('ending').classList.contains('show')) requestAnimationFrame(draw);
    })();
  }
  $('endRetry').addEventListener('click', () => location.reload());

  const pauseEl = $('pause'), optsEl = document.querySelector('.opts');
  function setPause(p) {
    if (p && state === 'play') {
      state = 'pause'; pauseEl.classList.add('show'); $('pauseOpts').replaceWith(optsEl); optsEl.id = 'pauseOpts'; audio.suspend(); input.unlock();
    } else if (!p && state === 'pause') {
      state = 'play'; pauseEl.classList.remove('show'); audio.resume(); input.lock(); last = performance.now();
    }
  }
  $('resume').addEventListener('click', () => setPause(false));

  // ---------------- check-mode tests ----------------
  let show = null; // { t, i }
  const SHOW = [['idle', '대기'], ['walk', '걷기'], ['run', '달리기'], ['scream', '비명'], ['lunge', '덮치기']];
  function endShow() {
    if (!show) return;
    show = null; workLight.intensity = 0; level.hemi.intensity = 0.1; scene.fog.density = 0.07;
    monster.hide(); subtitle('', 0.1);
    document.querySelector('#tests [data-t=show]').classList.remove('on');
  }
  function runTest(t) {
    const mild = settings.checkMode;
    if (t !== 'show') endShow();
    const f = new THREE.Vector3(); camera.getWorldDirection(f); f.y = 0; f.normalize();
    if (t === 'show') {
      if (show) { endShow(); return; }
      show = { t: 0, i: 0 };
      document.querySelector('#tests [data-t=show]').classList.add('on');
      const p = player.pos.clone().addScaledVector(f, 3.2);
      p.x = Math.max(-level.CW + 0.4, Math.min(level.CW - 0.4, p.x));
      monster.placeAt(p, Math.atan2(-f.x, -f.z));
      monster.setState('showcase'); monster.play('idle', 0.01);
      workLight.intensity = 9; level.hemi.intensity = 1.0; scene.fog.density = 0.02;
      subtitle('괴물 보기: 대기 — 버튼을 다시 누르면 끝', 4);
    } else if (t === 'mimic') { director.tryMimic() || subtitle('앞쪽에 착각 지점이 없어요. 복도 안쪽을 보고 다시 눌러 주세요.', 3); }
    else if (t === 'dart') { if (!flash.on) flash.toggle(); director.tryDart() || subtitle('손전등을 켜고 복도 방향을 보고 다시 눌러 주세요.', 3); }
    else if (t === 'door') { director.openDoorBehind() ? subtitle('뒤쪽 문 하나가 열렸어요. 돌아봐 주세요.', 3) : subtitle('뒤쪽에 열 수 있는 문이 없어요.', 3); }
    else if (t === 'scare') { director.quietUntil = 0; director.jumpScare({ mild, chase: !mild }); }
    else if (t === 'chase') {
      const back = player.pos.clone().addScaledVector(f, -9);
      back.z = Math.max(level.Z_END + 1, Math.min(level.Z_IN - 1, back.z)); back.x = 0;
      monster.placeAt(back, Math.atan2(player.pos.x - back.x, player.pos.z - back.z));
      monster.setState('chase'); monster.stateT = 0.7; monster.lastKnown.copy(player.pos);
      subtitle(mild ? '추격 확인 — 뒤에서 달려와요. 확인 모드라 잡지 않아요.' : '뒤에서 달려와요. 도망치거나 빛을 비추세요!', 3.5);
    } else if (t === 'caught') {
      const p = player.pos.clone().addScaledVector(f, 0.9);
      monster.placeAt(p, Math.atan2(-f.x, -f.z));
      monster.setState('catch');
      if (mild) subtitle('잡히는 장면 확인 (작은 소리)', 2);
      monster.onCaught();
    } else if (t === 'search') {
      if (!player.hidden) { subtitle('먼저 사물함이나 교탁 밑에 숨은 다음 눌러 주세요.', 3); return; }
      const pl = player.hidden;
      const p = pl.enter.clone(); p.z += (pl.enter.z < -30 ? 7 : -7);
      monster.placeAt(p, 0); monster.active = true;
      monster.lastKnown.copy(pl.enter); monster.hideSeen = null;
      monster.searchList = [{ p: pl.enter.clone(), place: pl }]; monster.setState('search'); monster.waitT = 0;
      subtitle(settings.checkMode ? '괴물이 숨은 곳 앞까지 와요. 숨을 참아 보세요.' : '', 3);
    } else if (t === 'fps') { showFps = !showFps; $('fps').style.display = showFps ? 'block' : 'none'; }
  }
  document.querySelectorAll('#tests button').forEach((b) => b.addEventListener('click', () => {
    setPause(false);
    const t = b.dataset.t;
    setTimeout(() => runTest(t), t === 'fps' ? 0 : 500);
  }));
  $('applyQ').addEventListener('click', () => location.reload());
  canvas.addEventListener('click', () => { if (state === 'play' && !input.locked) input.lock(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPause(true); });

  function frame(now) {
    requestAnimationFrame(frame);
    let dt = Math.min(0.05, (now - last) / 1000); last = now;
    fpsAcc += dt; fpsN++;
    if (fpsAcc > 0.5) { if (showFps) $('fps').textContent = Math.round(fpsN / fpsAcc) + ' fps'; fpsAcc = 0; fpsN = 0; }
    const inp = input.frame();
    if (inp.pressed.has('pause')) setPause(state === 'play');
    else if (inp.pressed.has('unlocked') && state === 'play') setPause(true);
    if (state !== 'play') return;
    time += dt;

    if (inp.pressed.has('flash') && !player.locked) { flash.toggle(); audio.play('click', { vol: 0.6, wet: 0.1 }); }
    if (inp.pressed.has('debug0')) runTest('fps');
    if (show) {
      show.t += dt;
      workLight.position.set(player.pos.x, 2.6, player.pos.z).lerp(monster.pos, 0.35); workLight.position.y = 2.6;
      if (show.t > 3.6) {
        show.t = 0; show.i = (show.i + 1) % SHOW.length;
        const [clip, label] = SHOW[show.i];
        monster.play(clip, 0.3);
        subtitle('괴물 보기: ' + label + ' — 버튼을 다시 누르면 끝', 3.6);
      }
    }
    // chase music
    if (monster.state === 'chase' && audio.musicName !== 'chase') audio.playMusic('chase', settings.checkMode ? 0.2 : 0.55, 0.4);
    else if (monster.state !== 'chase' && audio.musicName === 'chase') audio.stopMusic(3);
    if (!isTouch) {
      if (inp.pressed.has('debug1')) runTest('mimic');
      if (inp.pressed.has('debug2')) runTest('dart');
      if (inp.pressed.has('debug3')) runTest('scare');
      if (inp.pressed.has('debug4')) runTest('door');
      if (inp.pressed.has('debug5')) runTest('show');
    }

    if (inp.pressed.has('crouch') && !player.hidden && !player.locked) { player.crouch = !player.crouch; $('bCrouch').textContent = player.crouch ? '일어서기' : '앉기'; }
    if (inp.pressed.has('throw') && held && !player.hidden && !player.locked) {
      const f = new THREE.Vector3(); camera.getWorldDirection(f);
      const o = held.obj; o.visible = true;
      o.position.copy(camera.position).addScaledVector(f, 0.35);
      projectiles.push({ it: held, vel: f.clone().multiplyScalar(9).add(new THREE.Vector3(0, 2.2, 0)), spin: new THREE.Vector3(Math.random() * 12, Math.random() * 12, 0), hit: false, rest: 0 });
      held = null;
    }
    player.update(dt, inp);
    progress.update(dt, inp);
    player.staminaSec = progress.stage === 'escape' ? 16 : 7;
    if (progress.unlocking) {
      $('breath').style.display = 'block';
      $('breathFill').style.width = Math.round(progress.unlockP / 3 * 100) + '%';
      $('breathTxt').textContent = `자물쇠 ${Math.min(3, Math.floor(progress.unlockP) + 1)}/3 — ${isTouch ? '조사 버튼' : 'E'}를 누르고 있기`;
    }
    // breath: hold it while hiding; too long and you gasp
    gaspLock = Math.max(0, gaspLock - dt);
    const wantHold = !!player.hidden && inp.breath && gaspLock <= 0;
    if (wantHold) { holding = true; holdT += dt; breath -= dt / 7; if (breath <= 0) { breath = 0; holding = false; gaspLock = 2.5; audio.play('gasp', { vol: 0.9, wet: 0.1 }); game.noise(camera.position, 7); breathNoise = 3; } }
    else { if (holding && holdT > 2) audio.play(audio.has('pbreath') ? 'pbreath' : 'pout', { vol: 0.4, wet: 0.05 }); holding = false; holdT = 0; breath = Math.min(1, breath + dt / 3.5); }
    breathNoise = Math.max(0, breathNoise - dt * 0.8);
    const quietBreath = holding ? 0 : 0.35 + (1 - player.stamina) * 1.8 + director.fear * 0.5 + (1 - breath) * 0.6;
    game.breathNoise = Math.max(breathNoise, player.hidden ? quietBreath : 0);
    $('breath').style.display = player.hidden || progress.unlocking ? 'block' : 'none';
    if (!progress.unlocking) $('breathFill').style.width = Math.round(breath * 100) + '%';
    if (!progress.unlocking) $('breathTxt').textContent = holding ? '숨 참는 중…' : gaspLock > 0 ? '헉…' : isTouch ? '숨 참기 버튼을 누르고 있기' : 'Space를 누르고 있으면 숨 참기';
    if (isTouch) {
      $('bBreath').style.display = player.hidden ? 'flex' : 'none';
      $('bThrow').style.display = held && !player.hidden ? 'flex' : 'none';
      for (const id of ['bRun', 'bCrouch', 'bFlash']) $(id).style.display = player.hidden ? 'none' : 'flex';
    }
    $('held').textContent = held ? (held.tkind === 'chalk' ? '분필 상자' : '빈 병') + (isTouch ? ' — 던지기 버튼' : ' — G로 던지기') : '';
    $('held').style.opacity = held ? 1 : 0;
    // noise traps: broken glass, empty cans
    for (const tr of props.traps) {
      tr.cool = Math.max(0, tr.cool - dt);
      const d = Math.hypot(player.pos.x - tr.pos.x, player.pos.z - tr.pos.z);
      if (tr.kind === 'glass' && d < tr.r && player.moving && tr.cool <= 0 && !player.hidden) {
        tr.cool = player.crouch ? 1.2 : 0.5;
        audio.play('glass', { pos: new THREE.Vector3(player.pos.x, 0.05, player.pos.z), vol: player.crouch ? 0.25 : 0.8 });
        game.noise(player.pos, player.crouch ? 3 : 11);
      }
      if (tr.kind === 'can') {
        if (d < tr.r && player.moving && tr.cool <= 0 && !player.hidden) {
          tr.cool = 0.8;
          const k = player.crouch ? 0.4 : 1.5;
          tr.vel.set(player.vel.x * k + (Math.random() - 0.5), 0, player.vel.z * k + (Math.random() - 0.5));
          audio.play('can', { pos: tr.pos.clone(), vol: player.crouch ? 0.25 : 0.85 });
          game.noise(tr.pos, player.crouch ? 2 : 10);
        }
        if (tr.vel.lengthSq() > 0.0004) {
          tr.pos.addScaledVector(tr.vel, dt); tr.vel.multiplyScalar(Math.max(0, 1 - dt * 1.8));
          if (Math.abs(tr.pos.x) > level.CW - 0.05) { tr.vel.x *= -0.5; tr.pos.x = Math.sign(tr.pos.x) * (level.CW - 0.05); }
          tr.obj.rotation.z += tr.vel.length() * dt * 25;
        }
      }
    }
    // thrown objects
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const pj = projectiles[i], o = pj.it.obj;
      pj.vel.y -= 9.8 * dt;
      o.position.addScaledVector(pj.vel, dt);
      o.rotation.x += pj.spin.x * dt; o.rotation.y += pj.spin.y * dt;
      let impact = false;
      if (o.position.y < 0.03) { o.position.y = 0.03; pj.vel.y *= -0.3; pj.vel.x *= 0.6; pj.vel.z *= 0.6; impact = true; }
      if (o.position.y > level.CH - 0.05) { pj.vel.y = -Math.abs(pj.vel.y) * 0.4; impact = true; }
      for (const b of level.staticColliders) {
        if (o.position.x > b.x0 && o.position.x < b.x1 && o.position.z > b.z0 && o.position.z < b.z1 && o.position.y < 2.9) {
          const dx = Math.min(o.position.x - b.x0, b.x1 - o.position.x), dz = Math.min(o.position.z - b.z0, b.z1 - o.position.z);
          if (dx < dz) { pj.vel.x *= -0.4; o.position.x += o.position.x - b.x0 < b.x1 - o.position.x ? -dx - 0.01 : dx + 0.01; }
          else { pj.vel.z *= -0.4; o.position.z += o.position.z - b.z0 < b.z1 - o.position.z ? -dz - 0.01 : dz + 0.01; }
          impact = true; break;
        }
      }
      if (impact && !pj.hit) {
        pj.hit = true;
        const bottle = pj.it.tkind === 'bottle';
        audio.play(bottle ? 'bottle' : 'clank', { pos: o.position.clone(), vol: 1.0, wet: 0.7 });
        game.noise(o.position, bottle ? 18 : 14);
        if (bottle) { o.visible = false; projectiles.splice(i, 1); continue; }
      }
      if (pj.hit && pj.vel.lengthSq() < 0.3 && o.position.y <= 0.035) {
        pj.rest += dt;
        if (pj.rest > 0.4) { o.rotation.set(0, Math.random() * 6, 0); o.position.y = 0.025; pj.it.done = false; projectiles.splice(i, 1); }
      }
    }
    // locker doors
    for (const pl of level.lockerDoors) { pl.open += (pl.target - pl.open) * Math.min(1, dt * 7); pl.pivot.rotation.y = -1.5 * pl.open; }
    const target = interact();
    const pr = $('prompt');
    const gi = level.interact.find((x) => x.kind === 'gate'); if (gi) { gi.label = progress.stage === 'unlock' ? '자물쇠 풀기 (누르고 있기)' : '정문'; gi.done = progress.stage === 'escape' || progress.stage === 'ending'; }
    const label = progress.unlocking ? '' : target.exit ? '나오기' : target.place ? target.place.label : target.door ? (target.door.target > 0.5 ? '문 닫기' : '문 열기') : target.item ? target.item.label : '';
    const needClick = !isTouch && !input.locked;
    pr.textContent = needClick ? '화면을 클릭하면 시점을 움직일 수 있어요' : label ? (isTouch ? label : '[E] ' + label) : ''; pr.style.opacity = (needClick || label) && !player.locked ? 1 : 0;
    if (inp.pressed.has('use') && !player.locked) use(target);

    flash.update(dt, player, time);
    director.update(dt);
    monster.update(dt, {
      player, camera, flash, blockers: game.blockers(), stalkDist: director.stalkDist,
      chaseSpeed: progress.stage === 'escape' ? 4.6 : 4.45 + director.tension * 0.35, footVol: 0.9 * game.footVolMul, noCatch: settings.checkMode, breathNoise: game.breathNoise || 0,
      onHidden: () => {}, onChaseEnd: () => director.onChaseEnd(),
    });

    // doors animate
    for (const d of level.doors) {
      const prev = d.open;
      d.open += (d.target - d.open) * Math.min(1, dt * 3.2);
      d.group.position.z = d.z - d.open * 0.95;
      if (Math.abs(prev - d.open) > 0.002) doorCreakT = 0.3;
    }
    // flickering ceiling lights
    for (const fl of level.flick) {
      fl.t -= dt;
      if (fl.t <= 0) { fl.on = Math.random() < (fl.on ? 0.25 : 0.7) ? !fl.on : fl.on; fl.t = fl.on ? 0.3 + Math.random() * 3 : 0.03 + Math.random() * 0.2; }
      const v = fl.on ? 1 : 0.02;
      fl.light.intensity = fl.base * v * (0.92 + Math.random() * 0.08);
      fl.mat.emissiveIntensity = fl.base > 0 ? 1.2 * v : 0;
    }
    // phone beacon
    const ph = level.interact.find((i) => i.kind === 'phone');
    if (!ph.done) {
      phoneBuzzT -= dt;
      const pulse = Math.max(0, Math.sin(time * 1.7)) ** 6;
      ph.light.intensity = 0.25 + pulse * 0.6;
      ph.screen.material.color.setRGB(0.12 + pulse * 0.35, 0.18 + pulse * 0.45, 0.3 + pulse * 0.7);
      if (phoneBuzzT <= 0) { phoneBuzzT = 7 + Math.random() * 4; audio.play('buzz', { pos: ph.pos, vol: 0.9, ref: 1.2, wet: 0.6 }); }
    }
    // player breathing when exhausted or scared
    breathT -= dt;
    const pant = (1 - player.stamina) * 1.2 + director.fear * 0.6;
    if (pant > 0.35 && breathT <= 0 && !holding) {
      breathT = 1.9 - Math.min(1.1, pant * 0.8);
      if (audio.has('pbreath')) audio.play('pbreath', { vol: 0.15 + pant * 0.3, wet: 0.05, rate: 0.95 + Math.random() * 0.1 });
      else { audio.play('pin', { vol: 0.12 + pant * 0.25, wet: 0.05 }); audio.play('pout', { vol: 0.1 + pant * 0.22, wet: 0.05, delay: breathT * 0.45 }); }
    }
    // battery HUD
    if (flash.battery < 0.25) batShow = Math.max(batShow, 0.5);
    if (flash.battery < 0.15 && !lowBatSaid) { lowBatSaid = true; subtitle('배터리가… 얼마 안 남았어.', 3); }
    if (flash.battery > 0.3) lowBatSaid = false;
    batShow -= dt;
    $('bat').style.opacity = batShow > 0 ? 1 : 0;
    $('batFill').style.width = Math.round(flash.battery * 100) + '%';
    $('batTxt').textContent = Math.round(flash.battery * 100) + '%';

    if (subT > 0) { subT -= dt; if (subT <= 0) $('sub').style.opacity = 0; }

    audio.listener(camera);
    // fx
    flashV = Math.max(0, flashV - dt * 3.5);
    blackV += (blackTarget - blackV) * Math.min(1, dt * (blackTarget > blackV ? 5 : 1.2));
    $('black').style.opacity = 0;
    const u = post.u;
    u.uFlash.value = flashV; u.uBlack.value = blackV;
    u.uCA.value = 0.0012 + director.fear * 0.003 + player.shake * 0.006;
    u.uGrain.value = 0.065 + director.fear * 0.04;
    u.uDesat.value = director.fear * 0.15;
    post.render(time);
  }
  requestAnimationFrame(frame);
}
