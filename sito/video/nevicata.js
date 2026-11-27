// Reel 72 "nevicata" (A, per chi non gioca, 28/11 12:30): ha nevicato su tutta l'Italia (Natale, neve sulle case) → ma Napoli e Roma non
// sentono il freddo (🔥 sulla mappa) → Napoli 835 case · Roma 738 → la prima a 1.000 costruisce il primo stadio d'Italia (gara) →
// a Napoli mancano 165, a Roma 262 → commenta la tua città: casa 3D sotto la neve → manda a un amico dell'altra città → loop.
// Gravar com ?natale=1. Numeri FISSI del roteiro (R.napoli/R.roma), detti nell'audio.
import * as THREE from 'three';
import { carregar } from '../js/dati.js';
import { Mappa } from '../js/mappa.js';
import { Citta, LOTE } from '../js/citta.js';
import { ALTURA_NIVEL } from '../js/modelli.js';
import { $, $$, clamp, suave, ressalto, fase, batida, legenda, mostrar, pulo, carimbo, criaCarimbi, velo, toque, centro, copertina, num } from './kit.js';

let D, mappa, citta, R, E, NA, RO, CASA, neve, chaves = [], stampi = [], TAGLI = [], IMP = [], toques = [];
const p = i => E[`p${i}`];
const v3 = new THREE.Vector3();
const projetar = (x, y, z) => { v3.set(x, y, z).project(mappa.camera); return { x: (v3.x + 1) / 2 * 1080, y: (1 - v3.y) / 2 * 1920, ok: v3.z < 1 && v3.z > -1 }; };
const conta = (t, ini, dur, v) => v * (1 - Math.pow(1 - fase(t, ini, dur), 3));

async function iniciar() {
  D = await carregar('video');
  mappa = new Mappa($('#mappa'), D.geo, D.rilievo, D.imagem, { gravacao: true });
  window.preparar = preparar; window.quadro = quadro; window.suoni = suoni;
}

// ---------- neve: pontos num cubo em volta do alvo, caindo (determinístico em t) ----------
function criaNeve() {
  const n = 6000, pos = new Float32Array(n * 3), base = new Float32Array(n * 3);
  let sd = 7; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n * 3; i++) base[i] = rnd() * 2 - 1;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ color: '#FFFFFF', size: 11, sizeAttenuation: false, transparent: true, opacity: 0.92, depthWrite: false });
  const pt = new THREE.Points(g, m); pt.frustumCulled = false; pt.renderOrder = 9; mappa.scene.add(pt);
  pt.userData = { base, n };
  return pt;
}
function aggiornaNeve(t, cx, cy, cz, s) {
  const { base, n } = neve.userData, a = neve.geometry.attributes.position.array;
  for (let i = 0; i < n; i++) {
    const bx = base[i * 3], by = base[i * 3 + 1], bz = base[i * 3 + 2];
    const y = ((by + 1 - t * (0.22 + (i % 7) * 0.02)) % 2 + 2) % 2 - 1;
    a[i * 3] = cx + (bx + Math.sin(t * 0.8 + i) * 0.03) * s; a[i * 3 + 1] = cy + y * s * 0.7; a[i * 3 + 2] = cz + bz * s;
  }
  neve.geometry.attributes.position.needsUpdate = true;
  neve.visible = true;
}

// ---------- câmera ----------
function montarChaves() {
  const C = (L, dist, az, giu = 0.05) => ({ x: L.x, z: L.z, dist, az, giu });
  const mezzo = (dist, az = 0) => ({ x: (NA.x + RO.x) / 2, z: (NA.z + RO.z) / 2, dist, az, giu: 0 });
  const k = CASA, fim = R.durata;
  const lista = [
    [0, C(RO, 0.38, 0.5)], [p(1) - 0.01, C(RO, 0.62, 0.75)],
    [p(1), mezzo(R.dMezzo * 1.05, 0)], [p(2) - 0.01, mezzo(R.dMezzo * 0.9, 0.05)],
    [p(2), C(NA, 0.95, -0.3)], [p(3) - 0.01, C(NA, 0.75, 0.15)],
    [p(3), C(RO, 0.95, 0.9)], [p(4) - 0.01, C(RO, 0.78, 1.25)],
    [p(4), mezzo(R.dMezzo * 0.95, -0.04)], [p(5) - 0.01, mezzo(R.dMezzo * 0.85, 0.04)],
    [p(5), C(NA, 0.8, 0.3)], [p(6) - 0.01, C(NA, 0.68, 0.6)],
    [p(6), C(RO, 0.8, 1.4)], [p(7) - 0.01, C(RO, 0.68, 1.7)],
    [p(7), { x: k.pos.x, z: k.pos.z, dist: k.d * 1.2, az: k.az - 0.3, giu: 0.06 }], [p(8) - 0.01, { x: k.pos.x, z: k.pos.z, dist: k.d * 0.95, az: k.az + 0.35, giu: 0.06 }],
    [p(8), C(RO, 0.5, 0.25)], [fim, C(RO, 0.38, 0.5)],   // fim = começo (loop)
  ];
  chaves = lista.sort((x, y) => x[0] - y[0]).map(([t, kk]) => ({ t, k: kk }));
}
function camera(t) {
  let i = 0;
  while (i < chaves.length - 2 && t >= chaves[i + 1].t) i++;
  const a = chaves[i], b = chaves[Math.min(i + 1, chaves.length - 1)];
  const s = b.t > a.t ? suave(clamp((t - a.t) / (b.t - a.t))) : 1, A = a.k, B = b.k, l = (x, y) => x + (y - x) * s;
  const dist = Math.exp(l(Math.log(A.dist), Math.log(B.dist)));
  const tremor = IMP.reduce((v, ti) => v + (t >= ti && t < ti + 0.35 ? 0.012 * (1 - (t - ti) / 0.35) * Math.sin((t - ti) * 70) : 0), 0);
  const az = l(A.az, B.az) + tremor, giu = l(A.giu, B.giu), x = l(A.x, B.x), z = l(A.z, B.z);
  mappa.az = az; mappa.dist = dist * (1 + tremor);
  mappa.alvo.x = x - Math.sin(az) * giu * dist; mappa.alvo.z = z - Math.cos(az) * giu * dist;
  mappa.atualizarCamera();
  if (dist < 3) aggiornaNeve(t, mappa.alvo.x, mappa.alvo.y + dist * 0.25, mappa.alvo.z, dist * 0.6); else neve.visible = false;
  return dist;
}

// ---------- quadro ----------
function contaCard(t) {
  const ct = $('#conta'), h = ct.querySelector('.h'), big = ct.querySelector('.big');
  let ini = null, fim, v, tit, tb, cor;
  if (t >= E.n835 - 0.55 && t < p(3)) { ini = E.n835 - 0.55; fim = p(3); v = R.napoli; tit = '🔵 NAPOLI'; tb = E.n835 + 0.5; cor = '#7CC8FF'; }
  else if (t >= E.n738 - 0.45 && t < p(4)) { ini = E.n738 - 0.45; fim = p(4); v = R.roma; tit = '🟡 ROMA'; tb = E.n738 + 0.5; cor = '#F7B733'; }
  if (ini == null || R.copertina) { ct.style.opacity = '0'; return; }
  mostrar(ct, t, ini, fim, 30);
  h.textContent = tit; h.style.background = cor;
  big.textContent = num(conta(t, ini, Math.min(1.0, tb - ini), v));
  big.style.transform = `scale(${batida(t, tb)})`;
}
function gara(t) {
  const g = $('#gara');
  if (t < p(4) || t >= p(7) || R.copertina) { g.style.opacity = '0'; return; }
  mostrar(g, t, p(4) + 0.03, p(7), 30);
  [['.na', R.napoli, E.mancano5, E.n165], ['.ro', R.roma, E.n262 - 0.3, E.n262]].forEach(([c, v, hi, mn], i) => {
    const rw = g.querySelector(`.rw${c}`), ti = p(4) + 0.15 + i * 0.2;
    if (t >= ti) pulo(rw, t, ti); else rw.style.opacity = '0';
    const val = conta(t, ti, 1.1, v);
    rw.querySelector('.fi').style.width = `${(val / R.meta) * 100}%`;
    rw.querySelector('.nm em').textContent = `${num(val)} / 1.000`;
    const m = rw.querySelector('.mn'), on = t >= mn;
    m.style.opacity = on ? '1' : '0'; m.style.transform = `scale(${on ? ressalto(fase(t, mn, 0.3)) * batida(t, mn + 0.3) : 0.5})`;
    rw.style.background = t >= hi && t < hi + 2.2 ? (i ? '#FFF3D6' : '#E3F1FF') : '';
  });
  g.querySelector('.fl b').style.transform = `scale(${batida(t, E.stadio)})`;
}
function quadro(t) {
  camera(t);
  velo(t, TAGLI, IMP, R.copertina);
  stampi.forEach(([el, ini, fim, rot]) => carimbo(el, t, ini, fim, rot));
  $('#buio').style.opacity = R.copertina ? '0' : String(t >= p(4) && t < p(7) ? 0.8 * Math.min(fase(t, p(4), 0.3), 1 - fase(t, p(7) - 0.2, 0.2)) : 0);
  contaCard(t);
  gara(t);
  // 🔥 Napoli / Roma no mapa
  let tags = '';
  if (!R.copertina && t >= E.napoli1 && t < p(2)) {
    for (const [L, nome, cor, ti] of [[NA, '🔥 NAPOLI', '#CFE8FF', E.napoli1], [RO, '🔥 ROMA', '#FFE7A8', E.roma1]]) {
      if (t < ti) continue;
      const q = projetar(L.x, L.hc, L.z), s = ressalto(fase(t, ti, 0.3)) * batida(t, E.freddo);
      if (q.ok) tags += `<div class="tg" style="left:${q.x.toFixed(0)}px;top:${q.y.toFixed(0)}px;background:${cor};transform:translate(-50%,-100%) scale(${s.toFixed(3)})">${nome}</div>`;
    }
  }
  if (!R.copertina && t >= E.ricevi && t < p(8)) {
    const q = projetar(CASA.pos.x, CASA.pos.y + CASA.h + LOTE * 0.15, CASA.pos.z), s = ressalto(fase(t, E.ricevi, 0.3));
    if (q.ok) tags += `<div class="tg" style="left:${q.x.toFixed(0)}px;top:${q.y.toFixed(0)}px;background:#FFC93C;transform:translate(-50%,-100%) scale(${s.toFixed(3)})">🏠 LA TUA CASA ❄️</div>`;
  }
  if ($('#tags').innerHTML !== tags) $('#tags').innerHTML = tags;
  // comentário: digita "Napoli"
  const cm = $('#com');
  if (t >= p(7) && t < p(8) && !R.copertina) {
    mostrar(cm, t, p(7) + 0.03, p(8), 30);
    const txt = 'Napoli', n = Math.floor(clamp((t - E.commenta - 0.1) / 0.7) * txt.length);
    cm.querySelector('span').firstChild.textContent = n ? txt.slice(0, n) : '…';
    cm.querySelector('em').style.transform = `scale(${batida(t, E.citta7 + 0.2)})`;
  } else cm.style.opacity = '0';
  const cn = $('#contatti');
  if (t >= p(8) && !R.copertina) {
    mostrar(cn, t, p(8) + 0.05, R.durata - 0.12, 30);
    $$('#contatti .r').forEach((r, i) => {
      const ti = p(8) + 0.2 + i * 0.2, evI = [E.amico, E.altra + 0.35][i];
      if (t >= ti) pulo(r, t, ti); else r.style.opacity = '0';
      const em = r.querySelector('em'), ok = t >= evI + 0.1;
      em.textContent = ok ? 'INVIATO ✅' : 'INVIA'; em.style.background = ok ? '#2E9B55' : '#3FA9F5'; em.style.transform = `scale(${batida(t, evI + 0.1)})`;
    });
  } else cn.style.opacity = '0';
  const ae = $('#aereo'), ka = fase(t, E.altra + 0.55, 0.55);
  ae.style.opacity = ka > 0 && ka < 1 && !R.copertina ? '1' : '0';
  if (ka > 0) ae.style.transform = `translate(${300 + ka * 800}px, ${900 - ka * 900}px) rotate(-20deg)`;
  toque(t, toques);
  legenda(R, t);
  mappa.renderer.render(mappa.scene, mappa.camera);
  return true;
}

function suoni() {
  const s = [], add = (t, tipo, extra = {}) => s.push({ t, tipo, vol: 0.8, ...extra });
  add(0, 'vento', { dur: 3.2, vol: 0.22 }); add(0.02, 'scintilla', { vol: 0.5 }); add(0.05, 'stamp', { vol: 0.7 });
  for (let k = 0; k < 5; k++) add(0.3 + k * 0.3, 'tick', { vol: 0.18, tono: 1.4 + (k % 3) * 0.15 });   // campanelli
  TAGLI.forEach(tc => { add(tc - 0.12, 'whoosh', { vol: 0.38, dur: 0.3 }); add(tc, 'pop', { vol: 0.28, tono: 0.75 }); });
  add(E.napoli1, 'pop', { vol: 0.55, tono: 1.0 }); add(E.roma1, 'pop', { vol: 0.55, tono: 1.15 }); add(E.freddo, 'fuoco', { vol: 0.45 });
  for (const [ini, tb] of [[E.n835 - 0.55, E.n835 + 0.5], [E.n738 - 0.45, E.n738 + 0.5]]) {
    for (let x = ini, j = 0; x < tb; x += 0.06, j++) add(x, 'tick', { vol: 0.15, tono: 0.9 + (j % 16) * 0.05 });
    add(tb, 'coin', { vol: 0.65 });
  }
  add(p(4) + 0.15, 'riser', { dur: 1.1, vol: 0.32 }); add(E.mille, 'ding', { vol: 0.5, tono: 1.2 });
  add(E.stadio, 'stamp', { vol: 0.8 }); add(E.stadio + 0.05, 'boom', { vol: 0.45 });
  add(E.n165, 'stamp', { vol: 0.6 }); add(E.n262, 'stamp', { vol: 0.6 });
  for (let k = 0; k < 6; k++) add(E.commenta + 0.1 + k * 0.12, 'tasto', { vol: 0.35 });
  add(E.citta7 + 0.2, 'pop', { vol: 0.6, tono: 1.25 }); add(E.ricevi, 'scintilla', { vol: 0.55 }); add(E.ricevi + 0.02, 'ding', { vol: 0.55, tono: 1.3 });
  add(E.neve7, 'vento', { dur: 1.2, vol: 0.18 });
  [E.amico, E.altra + 0.35].forEach((ti, i) => { add(ti, 'tap', { vol: 0.7 }); add(ti + 0.1, 'ding', { vol: 0.5, tono: 1.2 + i * 0.1 }); });
  add(E.altra + 0.55, 'whoosh', { vol: 0.55, dur: 0.5 });
  return s.filter(x => x.t >= 0 && x.t < R.durata - 0.05).sort((a, b) => a.t - b.t);
}

async function preparar(roteiro) {
  R = roteiro; E = R.eventi;
  await Promise.all(['900 104px Nunito', '900 60px Nunito', '800 40px Nunito', '700 30px Nunito'].map(f => document.fonts.load(f)));
  await document.fonts.ready;
  citta = new Citta(mappa, D);
  NA = D.luoghi.find(l => l.nome === 'Napoli'); RO = D.luoghi.find(l => l.nome === 'Roma');
  for (const L of [NA, RO]) L.hc = citta.dadosCidade(L).hc;
  R.dMezzo = Math.hypot(NA.x - RO.x, NA.z - RO.z) * 4.4;
  // casa de exemplo em Napoli (comum, sem cargo, sem @ na tela)
  const k = D.snap.cariche ?? {}, cargos = new Set([k.presidente?.conta, ...Object.values(k.sindaci ?? {}).map(s => s.conta)]);
  const c = NA.casas.map(i => D.casas[i]).filter(x => !cargos.has(x.conta) && x.livello <= 2).sort((a, b) => a.lote - b.lote)[6];
  const pos = citta.posCasa(c), h = ALTURA_NIVEL[c.livello] * LOTE;
  CASA = { casa: c, pos, h, d: 0.12 + h * 3.4, az: 0.5 };
  neve = criaNeve();
  TAGLI = [p(1), p(2), p(3), p(4), p(5), p(6), p(7), p(8)];
  IMP = [E.stadio];
  stampi = criaCarimbi([
    ['❄️ HA <span class="g">NEVICATO</span>', 230, 130, 0, p(1), -3],
    ['🏟️ PRIMO STADIO<br><span class="g">D\'ITALIA</span>', 940, 100, E.stadio - 0.05, p(5), 3],
    ['❄️ <span class="g">SOTTO LA NEVE</span>', 1080, 100, E.neve7 - 0.05, p(8), -3],
  ]);
  toques = [[E.amico, () => centro($('#contatti .r em'))], [E.altra + 0.35, () => centro($$('#contatti .r em')[1])]];
  montarChaves();
  copertina(R, ['#stampi', '#tags', '#fisso', '#tocco', '#conta', '#gara', '#com', '#contatti', '#aereo', '#buio']);
  console.log(`dati ${D.snap.dati_fino} · Napoli ${NA.casas.length} case · Roma ${RO.casas.length} · casa exemplo ${c.conta} liv ${c.livello} · dMezzo ${R.dMezzo.toFixed(1)}`);
  quadro(0);
  return { durata: R.durata, fps: 30 };
}

iniciar().catch(e => console.error('erro ao carregar', e));
