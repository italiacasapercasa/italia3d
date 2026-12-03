// Reel 81 "gratis" (lancio 03/12: il gioco è gratis, senza account). Base: reel 61 "passeggiata".
// rua (DA OGGI GRATIS / niente account) → mappa: tuffo su Roma + ricerca → editor → cammina con i @ → cambio look (streetwear, inverno,
// supereroe) → Vespa (⭐ PASS, senza prezzo) → cammina "0 €" → commenti (la più scritta domani a piedi) → segui → loop in rua.
// Gravar com ?natale=1. @ con anno 2006+ nel nome non appaiono (minori).
import * as THREE from 'three';
import { carregar } from '../js/dati.js';
import { Mappa } from '../js/mappa.js';
import { Citta, LOTE, QW, QH } from '../js/citta.js';
import { costruisci, animaAcc } from '../js/personaggio.js';
import { costruisciVeicolo, SEDUTO } from '../js/veicoli.js';
import { ALTURA_NIVEL } from '../js/modelli.js';
import { $, $$, clamp, suave, ressalto, fase, batida, esc, legenda, mostrar, pulo, carimbo, criaCarimbi, velo, toque, centro, copertina } from './kit.js';

const H = LOTE * 0.3;
const BASE = { c: 'donna', pelle: 1, capelli: 'coda', colCap: 4, maglia: 4, pant: 1, gonna: true };
const LOOK = [
  { ...BASE, acc: [] },
  { ...BASE, gonna: false, acc: ['felpa', 'cargo', 'sneakers', 'cappello_rovescio', 'catena'] },
  { ...BASE, gonna: false, acc: ['piumino', 'berretto', 'sciarpa', 'stivali_pelosi'] },
  { ...BASE, gonna: false, acc: ['supereroe', 'aura'] },
];
const MINORE = /(200[6-9]|201\d)/;

let D, mappa, citta, R, E, L, FOG0, stampi = [], TAGLI = [], IMP = [], toques = [], omini = [], vespa, scene = [];
const p = i => E[`p${i}`];

async function iniciar() {
  D = await carregar('video');
  mappa = new Mappa($('#mappa'), D.geo, D.rilievo, D.imagem, { gravacao: true });
  window.preparar = preparar; window.quadro = quadro; window.suoni = suoni;
}
const v3 = new THREE.Vector3();
function projetar(x, y, z) { v3.set(x, y, z).project(mappa.camera); return { x: (v3.x + 1) / 2 * 1080, y: (1 - v3.y) / 2 * 1920, ok: v3.z < 1 && v3.z > -1 }; }

// ---------- mappa: tuffo dall'Italia su Roma (cena "tocca il link, cerca la tua casa") ----------
function cameraMappa(t) {
  const b = D.geo.bbox, alt = b.z1 - b.z0, dP = mappa.distPais();
  const paese = (d, az) => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 - alt * 0.07, dist: dP * d, az, giu: 0.14 });
  const roma = (dist, az) => ({ x: L.x, z: L.z, dist, az, giu: 0.05 });
  const K = [[p(2), paese(1.0, -0.04)], [E.cerca, paese(0.8, 0.02)], [E.casa2 - 0.15, roma(6, 0.3)], [p(3), roma(0.8, 0.55)]];
  let i = 0; while (i < K.length - 2 && t >= K[i + 1][0]) i++;
  const [ta, A] = K[i], [tb, B] = K[i + 1], s = suave(clamp((t - ta) / (tb - ta))), l = (x, y) => x + (y - x) * s;
  const dist = Math.exp(l(Math.log(A.dist), Math.log(B.dist))), az = l(A.az, B.az), giu = l(A.giu, B.giu);
  const c = mappa.camera;
  c.fov = 35; c.near = FOG0.cn; c.far = FOG0.cf; mappa.scene.fog.near = FOG0.n; mappa.scene.fog.far = FOG0.f;
  mappa.az = az; mappa.dist = dist;
  mappa.alvo.x = l(A.x, B.x) - Math.sin(az) * giu * dist; mappa.alvo.z = l(A.z, B.z) - Math.cos(az) * giu * dist;
  mappa.mar.visible = true;
  mappa.atualizarCamera();
  ultimoAgg = null;
}

// ---------- rua ----------
let ultimoAgg = null;
function aggiorna(x, z) {
  if (ultimoAgg && Math.hypot(ultimoAgg.x - x, ultimoAgg.z - z) < 0.25) return;
  ultimoAgg = { x, z };
  mappa.alvo.set(x, L.hc, z); mappa.dist = 0.45;
  citta.atualizar(true);
}
function scena(t) { return scene.find(s => t >= s.t0 && t < s.t1) ?? scene[scene.length - 1]; }
function lookDi(t) { return t >= E.costume - 0.05 ? 3 : t >= E.quando - 0.05 ? 2 : t >= E.cambia - 0.02 ? 1 : 0; }
function cameraRua(t, sc) {
  const k = clamp((t - sc.t0) / (sc.t1 - sc.t0)), x = sc.A.x + (sc.B.x - sc.A.x) * k, z = sc.A.z + (sc.B.z - sc.A.z) * k;
  aggiorna(x, z);
  const c = mappa.camera;
  c.fov = 58; c.near = 0.0015; c.far = 9; mappa.mar.visible = false;
  mappa.scene.fog.near = 0.35; mappa.scene.fog.far = 2.6;
  const qual = sc.look ?? (t >= E.costume - 0.05 && t < p(7) ? 3 : t >= p(5) && t < p(7) ? lookDi(t) : 0);
  omini.forEach((o, i) => { o.visible = i === qual; });
  vespa.visible = !!sc.vespa;
  const o = omini[qual], a = o.userData, dir = Math.atan2(sc.B.x - sc.A.x, sc.B.z - sc.A.z);
  const andou = Math.hypot(sc.B.x - sc.A.x, sc.B.z - sc.A.z) * k, anda = sc.anda !== false && !sc.vespa;
  const pop = sc.pop ? ressalto(fase(t, sc.pop, 0.35)) : 1;
  o.scale.setScalar(Math.max(0.001, pop));
  if (sc.vespa) {
    vespa.position.set(x, L.hc + 0.0009, z); vespa.rotation.y = dir;
    for (const r of vespa.userData.ruote) r.rotation.x = andou / vespa.userData.raggio;
    const sed = SEDUTO.vespa;
    o.position.set(x + Math.sin(dir) * sed.z * H, L.hc + 0.0009 + sed.y * H, z + Math.cos(dir) * sed.z * H); o.rotation.y = dir;
    a.pe.rotation.x = -1.25; a.pd.rotation.x = -1.25; a.be.rotation.x = -1.1; a.bd.rotation.x = -1.1;
  } else {
    const fa = anda ? andou / (H * 0.55) : 0, sw = anda ? Math.sin(fa * Math.PI) * 0.7 : 0;
    o.position.set(x, L.hc + 0.0009 + (anda ? Math.abs(Math.sin(fa * Math.PI)) * H * 0.04 : 0), z);
    a.pe.rotation.x = sw; a.pd.rotation.x = -sw; a.be.rotation.x = -sw * 0.8; a.bd.rotation.x = sw * 0.8;
  }
  animaAcc(o, t * 1000);
  if (sc.primo) {   // de frente, girando devagar (editor e troca de look)
    const ang = sc.ang0 + (t - sc.t0) * (sc.giro ?? 0.25);
    o.rotation.y = ang;
    c.position.set(x + Math.sin(ang) * LOTE * 0.95, L.hc + LOTE * 0.42, z + Math.cos(ang) * LOTE * 0.95);
    c.lookAt(x, L.hc + LOTE * (sc.mira ?? 0.36), z);
  } else {
    if (!sc.vespa) o.rotation.y = dir;
    const yaw = sc.yaw, d = LOTE * (sc.d ?? 1.8), alt = LOTE * (sc.alt ?? (0.7 + 0.32 * 1.8));
    c.position.set(x + Math.sin(yaw) * d, L.hc + alt, z + Math.cos(yaw) * d);
    c.lookAt(x - Math.sin(yaw) * LOTE * 0.45, L.hc + H * 0.6, z - Math.cos(yaw) * LOTE * 0.45);
  }
  c.updateProjectionMatrix(); c.updateMatrixWorld(true);
  return { x, z };
}

// @ das casas perto (em cima do telhado)
function tags(t, pos, sc) {
  const out = [], usados = [];
  if (sc.tags && t >= sc.tags && !R.copertina) {
    const lista = L.casas.map(i => D.casas[i]).filter(c => !MINORE.test(c.conta) && Math.abs(c.x - pos.x) < LOTE * 8 && Math.abs(c.z - pos.z) < LOTE * 8)
      .map(c => [Math.hypot(c.x - pos.x, c.z - pos.z), c]).sort((a, b) => a[0] - b[0]);
    for (const [, c] of lista.slice(0, 40)) {
      if (out.length >= 6) break;
      const q = projetar(c.x, L.hc + LOTE * (ALTURA_NIVEL[c.livello] + 0.1), c.z);
      if (!q.ok || q.x < 60 || q.x > 1020 || q.y < 200 || q.y > 1250) continue;
      if (usados.some(([ux, uy]) => Math.abs(ux - q.x) < 260 && Math.abs(uy - q.y) < 70)) continue;
      usados.push([q.x, q.y]); out.push(`<div class="tg" style="left:${q.x.toFixed(0)}px;top:${q.y.toFixed(0)}px">@${esc(c.conta)}</div>`);
    }
  }
  const html = out.join(''), el = $('#tags'); if (el.innerHTML !== html) el.innerHTML = html;
}

const CORI = Array.from({ length: 16 }, (_, i) => ({ atraso: (i * 0.06) % 0.8, dx: ((i * 137) % 760) - 380, sobe: 520 + ((i * 89) % 420), giro: ((i * 53) % 60) - 30, em: ['🎉', '⭐', '✨', '🎈'][i % 4] }));
const LOOK_TXT = ['', '🧢 STREETWEAR', '❄️ INVERNO', '🦸 SUPEREROE'];

function quadro(t) {
  const naMappa = t >= p(2) && t < p(3);
  omini.forEach(o => { o.visible = false; }); vespa.visible = false;
  let pos = null, sc = null;
  if (naMappa) cameraMappa(t);
  else { sc = scena(t); pos = cameraRua(t, sc); }
  velo(t, TAGLI, IMP, R.copertina);
  stampi.forEach(([el, ini, fim, rot]) => carimbo(el, t, ini, fim, rot));
  if (sc) tags(t, pos, sc); else $('#tags').innerHTML = '';
  // coriandoli na abertura e no supereroe
  $$('#coriandoli i').forEach((el, i) => {
    const c = CORI[i], base = i % 2 ? E.costume : 0.05, dt = t - base - c.atraso, vis = dt > 0 && dt < 1.5 && !R.copertina;
    el.style.opacity = vis ? String(1 - fase(dt, 1.0, 0.5)) : '0';
    if (vis) el.style.transform = `translate(${500 + c.dx * suave(fase(dt, 0, 0.6))}px, ${1150 - c.sobe * suave(fase(dt, 0, 1.5))}px) rotate(${c.giro}deg) scale(${0.6 + 0.6 * ressalto(fase(dt, 0, 0.3))})`;
  });
  // busca
  const ce = $('#cerca'), tr = $('#trovata');
  if (naMappa && !R.copertina) {
    mostrar(ce, t, p(2) + 0.05, p(3), 30);
    const txt = 'la tua casa', n = Math.floor(clamp((t - E.cerca) / 0.5) * txt.length), sp = ce.querySelector('span');
    sp.textContent = t < E.cerca ? 'il tuo nome…' : txt.slice(0, Math.max(1, n)); sp.classList.toggle('ok', t >= E.cerca);
    if (t >= E.casa2) { pulo(tr, t, E.casa2); tr.style.opacity = String(1 - fase(t, p(3) - 0.2, 0.2)); } else tr.style.opacity = '0';
  } else { ce.style.opacity = '0'; tr.style.opacity = '0'; }
  // editor
  const ed = $('#editor');
  if (t >= p(3) && t < p(4) && !R.copertina) {
    mostrar(ed, t, p(3) + 0.05, p(4), 30);
    const donna = t >= E.tuo3;
    ed.querySelector('.u').classList.toggle('on', !donna); ed.querySelector('.d').classList.toggle('on', donna);
    ed.querySelector('.d').style.transform = `scale(${batida(t, E.tuo3)})`;
    $$('#editor .opz span').forEach((s, i) => s.classList.toggle('on', donna && i === (t >= E.personaggio ? 1 : 0)));
    const ci = t < E.personaggio + 0.2 ? 1 : Math.min(4, 1 + Math.floor((t - E.personaggio - 0.2) / 0.15));
    $$('#editor .sw i').forEach((s, i) => s.classList.toggle('on', i === ci));
  } else ed.style.opacity = '0';
  // look
  const lk = $('#look'), ql = lookDi(t);
  if (t >= E.cambia && t < p(7) && ql > 0 && !R.copertina) {
    lk.style.opacity = String(1 - fase(t, p(7) - 0.2, 0.2));
    const ti = [0, E.cambia, E.quando, E.costume][ql];
    lk.querySelector('b').textContent = LOOK_TXT[ql];
    lk.querySelector('b').style.transform = `scale(${0.5 + 0.5 * ressalto(fase(t, ti, 0.3))})`;
    lk.querySelector('em').style.transform = `scale(${batida(t, ti + 0.1)})`;
  } else lk.style.opacity = '0';
  // commenti
  const bu = $('#buio');
  bu.style.opacity = !R.copertina && t >= p(9) ? String(0.6 * fase(t, p(9), 0.3) * (t >= p(11) ? 1 - fase(t, R.durata - 0.5, 0.4) : 1)) : '0';
  const cm = $('#com');
  if (t >= p(9) && t < p(11) && !R.copertina) {
    mostrar(cm, t, p(9) + 0.03, p(11), 30);
    $$('#com .r').forEach((r, i) => { const ti = E.citta9 + i * 0.3; if (t >= ti) pulo(r, t, ti); else r.style.opacity = '0'; });
  } else cm.style.opacity = '0';
  // segui
  const sg = $('#segui');
  if (t >= p(11) && !R.copertina) {
    mostrar(sg, t, p(11) + 0.03, R.durata - 0.35, 30);
    const em = sg.querySelector('em'), ok = t >= E.seguici + 0.45;
    em.textContent = ok ? 'Segui già ✅' : 'Segui'; em.style.background = ok ? '#2E9B55' : '#3FA9F5'; em.style.transform = `scale(${batida(t, E.seguici + 0.45)})`;
  } else sg.style.opacity = '0';
  toque(t, toques);
  legenda(R, t);
  mappa.renderer.render(mappa.scene, mappa.camera);
  return true;
}

function suoni() {
  const s = [], add = (t, tipo, extra = {}) => s.push({ t, tipo, vol: 0.8, ...extra });
  add(0.02, 'stamp', { vol: 0.8 }); add(0.05, 'scintilla', { vol: 0.5 }); add(0.08, 'pop', { vol: 0.5, tono: 1.1 });
  CORI.forEach((c, i) => { if (i % 4 === 0) add(0.05 + c.atraso, 'pop', { vol: 0.22, tono: 1.3 + i * 0.02 }); });
  add(E.gratis, 'coin', { vol: 0.7 });
  add(E.niente, 'stamp', { vol: 0.6 }); add(E.codici, 'stamp', { vol: 0.6 });
  TAGLI.forEach(tc => { add(tc - 0.12, 'whoosh', { vol: 0.4, dur: 0.3 }); add(tc, 'pop', { vol: 0.28, tono: 0.75 }); });
  add(p(2) + 0.05, 'riser', { dur: Math.max(0.5, p(3) - p(2) - 0.1), vol: 0.3 });
  for (let k = 0; k < 11; k++) add(E.cerca + k * 0.045, 'tasto', { vol: 0.3 });
  add(E.casa2, 'ding', { vol: 0.6, tono: 1.25 });
  add(E.tuo3, 'select', { vol: 0.55 }); add(E.personaggio, 'select', { vol: 0.5, tono: 1.15 });
  for (let k = 0; k < 3; k++) add(E.personaggio + 0.2 + k * 0.15, 'tick', { vol: 0.3, tono: 1 + k * 0.1 });
  for (const sc of scene) if (sc.anda !== false && !sc.vespa && !sc.primo) for (let x = sc.t0 + 0.1; x < Math.min(sc.t1, p(9)) - 0.05; x += 0.27) add(x, 'tap', { vol: 0.16, tono: 0.75 + ((x * 7) % 1) * 0.1 });
  [E.cambia, E.quando, E.costume].forEach((ti, i) => { add(ti - 0.03, 'whoosh', { vol: 0.35, dur: 0.25 }); add(ti, 'pop', { vol: 0.6, tono: 1 + i * 0.12 }); });
  add(E.supereroe, 'scintilla', { vol: 0.6 });
  add(E.vespa - 0.05, 'whoosh', { vol: 0.55, dur: 0.5 }); add(E.pass, 'ding', { vol: 0.6, tono: 1.3 });
  add(E.zero, 'stamp', { vol: 0.7 }); add(E.euro, 'coin', { vol: 0.6 });
  for (let k = 0; k < 4; k++) add(E.citta9 + k * 0.3, 'pop', { vol: 0.45, tono: 1 + k * 0.08 });
  add(E.scritta, 'stamp', { vol: 0.6 }); add(E.domani, 'ding', { vol: 0.5, tono: 1.2 });
  add(E.seguici + 0.4, 'tap', { vol: 0.75 }); add(E.seguici + 0.5, 'ding', { vol: 0.6, tono: 1.3 });
  return s.filter(x => x.t >= 0 && x.t < R.durata - 0.05).sort((a, b) => a.t - b.t);
}

async function preparar(roteiro) {
  R = roteiro; E = R.eventi;
  await Promise.all(['900 104px Nunito', '900 60px Nunito', '800 40px Nunito', '700 30px Nunito'].map(f => document.fonts.load(f)));
  await document.fonts.ready;
  citta = new Citta(mappa, D);
  L = D.luoghi.find(l => l.nome === 'Roma');
  L.hc = citta.dadosCidade(L).hc;
  FOG0 = { n: mappa.scene.fog.near, f: mappa.scene.fog.far, cn: mappa.camera.near, cf: mappa.camera.far };
  omini = LOOK.map(pg => { const o = costruisci(pg, H); o.visible = false; mappa.scene.add(o); return o; });
  vespa = costruisciVeicolo('vespa', H); vespa.visible = false; mappa.scene.add(vespa);
  const rua = (j, i0, i1) => ({ A: { x: L.x + i0 * QW, z: L.z + (j + 0.5) * QH }, B: { x: L.x + i1 * QW, z: L.z + (j + 0.5) * QH } });
  const r1 = rua(-1, -0.42, -0.1), r3 = rua(-2, -1.8, -0.9), r6 = rua(-2, -0.4, 0.4), r8 = rua(-1, -0.1, 0.25);
  const fermo = (P) => ({ A: P, B: P, anda: false });
  scene = [
    { t0: 0, t1: p(2), ...r1, yaw: -Math.PI / 2 + 0.35, look: 0 },
    { t0: p(3), t1: p(4), ...fermo(r1.B), primo: true, ang0: -0.5, look: 0 },
    { t0: p(4), t1: p(5), ...r3, yaw: -Math.PI / 2 - 0.3, tags: E.cammina, look: 0 },
    { t0: p(5), t1: p(7), ...fermo(r3.B), primo: true, ang0: -Math.PI / 2 - 0.35, giro: 0.22, mira: 0.3 },
    { t0: p(7), t1: p(8), ...r6, yaw: -Math.PI / 2 + 0.25, vespa: true, look: 0, d: 1.7 },
    { t0: p(8), t1: R.durata + 1, ...r8, yaw: -Math.PI / 2 + 0.35, look: 0 },
  ];
  TAGLI = [p(2), p(3), p(4), p(5), p(7), p(8), p(9)];
  IMP = [E.gratis, E.costume, E.zero];
  $('#coriandoli').innerHTML = CORI.map(c => `<i>${c.em}</i>`).join('');
  stampi = criaCarimbi([
    ['DA OGGI È<br><span class="g">GRATIS 🎉</span>', 230, 150, 0.03, p(1), -3],
    ['❌ ACCOUNT<br>❌ CODICI', 250, 130, E.niente - 0.05, p(2), 3],
    ['🛵 + 🏠<br><span class="g">⭐ PASS</span>', 230, 140, E.vespa - 0.05, p(8), -3],
    ['🚶 = <span class="g">0 €</span>', 260, 170, E.zero - 0.05, p(9), 3],
    ['LA PIÙ SCRITTA<br><span class="g">DOMANI A PIEDI 🚶</span>', 1000, 84, E.scritta - 0.05, p(11), -2],
  ]);
  toques = [[E.tuo3 - 0.1, () => centro($('#editor .d'))], [E.seguici + 0.4, () => centro($('#segui em'))]];
  copertina(R, ['#stampi', '#fisso', '#tocco', '#cerca', '#trovata', '#editor', '#look', '#com', '#segui', '#coriandoli', '#buio', '#sott']);
  console.log(`dati ${D.snap.dati_fino} · ${L.nome} ${L.casas.length} case`);
  quadro(0);
  return { durata: R.durata, fps: 30 };
}

iniciar().catch(e => console.error('erro ao carregar', e));
