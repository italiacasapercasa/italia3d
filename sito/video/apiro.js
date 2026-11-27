// Reel 74 "apiro" (A, per chi non gioca, 28/11 13:00): un paesino delle Marche di 2.400 abitanti ieri ha battuto Roma → Apiro: 17 case
// nuove in un giorno (+1 su ogni casa nuova) → Roma, quasi 3 milioni: solo 5 → ogni casa è una persona vera (avatar) → il tuo paese batte
// Apiro? (tutta l'Italia) → scrivi il tuo paese: la tua casa appare (Cingoli, sotto la neve) → mandalo a un amico del tuo paese → loop.
// Gravar com ?natale=1. Numeri FISSI del roteiro (R.abitanti/R.apiro_n/R.roma_n), detti nell'audio.
import * as THREE from 'three';
import { carregar } from '../js/dati.js';
import { Mappa } from '../js/mappa.js';
import { Citta, DIST_CIDADE, LOTE } from '../js/citta.js';
import { ALTURA_NIVEL } from '../js/modelli.js';
import { $, $$, clamp, suave, ressalto, fase, batida, legenda, mostrar, pulo, carimbo, criaCarimbi, velo, toque, centro, copertina, num } from './kit.js';

let D, mappa, citta, R, E, AP, RO, CI, CASA, neve, punti, dA, chaves = [], stampi = [], TAGLI = [], IMP = [], toques = [], NUOVE = [], TUTTE = [];
const p = i => E[`p${i}`];
const v3 = new THREE.Vector3();
const projetar = (x, y, z) => { v3.set(x, y, z).project(mappa.camera); return { x: (v3.x + 1) / 2 * 1080, y: (1 - v3.y) / 2 * 1920, ok: v3.z < 1 && v3.z > -1 }; };
const conta = (t, ini, dur, v) => v * (1 - Math.pow(1 - fase(t, ini, dur), 3));
const AVATAR = [['🧑', '#FDE7B0'], ['👩', '#DCE9FA'], ['👦', '#D8F3DC'], ['👵', '#FFD9DB'], ['🧔', '#EADCF8'], ['👧', '#FFF3D6'], ['👨', '#D6F0F5'], ['👩‍🦰', '#FBE3D0']];

async function iniciar() {
  D = await carregar('video');
  mappa = new Mappa($('#mappa'), D.geo, D.rilievo, D.imagem, { gravacao: true });
  window.preparar = preparar; window.quadro = quadro; window.suoni = suoni;
}

// ---------- neve (igual nevicata) ----------
function criaNeve() {
  const n = 6000, pos = new Float32Array(n * 3), base = new Float32Array(n * 3);
  let sd = 11; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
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
// pontos amarelos de todas as cidades (visão da Itália inteira)
function criarPontos() {
  const n = D.luoghi.length, pos = new Float32Array(n * 3);
  D.luoghi.forEach((l, i) => pos.set([l.x, mappa.altura(l.x, l.z) + 0.03, l.z], i * 3));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { escala: { value: 1920 / (2 * Math.tan(mappa.camera.fov * Math.PI / 360)) } },
    vertexShader: 'uniform float escala; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = clamp(0.04 * escala / -mv.z, 9.0, 13.0); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; gl_FragColor = vec4(d > 0.62 ? vec3(0.08, 0.13, 0.2) : vec3(1.0, 0.86, 0.35), 1.0);
      #include <colorspace_fragment>
    }`,
  });
  const pt = new THREE.Points(g, mat); pt.frustumCulled = false; pt.renderOrder = 5; mappa.scene.add(pt); return pt;
}

// ---------- câmera ----------
function montarChaves() {
  const b = D.geo.bbox, alt = b.z1 - b.z0, dP = mappa.distPais();
  const paese = (d, az = 0) => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 - alt * 0.07, dist: dP * d, az, giu: 0 });
  const C = (L, dist, az, giu = 0.05) => ({ x: L.x, z: L.z, dist, az, giu });
  const k = CASA, fim = R.durata;
  const lista = [
    [0, C(AP, dA * 1.05, 0.35)], [p(2) - 0.01, C(AP, dA * 3.3, 0.9, 0)],
    [p(2), C(AP, dA * 2.1, 1.1, 0)], [p(4) - 0.01, C(AP, dA * 1.7, 1.5, 0)],
    [p(4), C(RO, 2.6, 0.5, 0)], [p(6) - 0.01, C(RO, 1.8, 0.9, 0)],
    [p(6), C(AP, dA * 1.45, 2.2, 0)], [p(7) - 0.01, C(AP, dA * 1.75, 2.7, 0)],
    [p(7), paese(1.0, -0.06)], [p(8) - 0.01, paese(0.9, 0.06)],
    [p(8), { x: k.pos.x, z: k.pos.z, dist: k.d * 1.25, az: k.az - 0.3, giu: 0.06 }], [p(9) - 0.01, { x: k.pos.x, z: k.pos.z, dist: k.d * 0.95, az: k.az + 0.35, giu: 0.06 }],
    [p(9), C(AP, dA * 1.4, -0.25)], [fim, C(AP, dA * 1.05, 0.35)],   // fim = começo (loop)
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
  let ini = null, fim, v, tit, tb, rossa = false;
  if (t >= E.n17 - 0.45 && t < p(4)) { ini = E.n17 - 0.45; fim = p(4); v = R.apiro_n; tit = '🏡 APIRO'; tb = E.nuove + 0.2; }
  else if (t >= E.n5 - 0.35 && t < p(6)) { ini = E.n5 - 0.35; fim = p(6); v = R.roma_n; tit = '🏛️ ROMA'; tb = E.n5 + 0.15; rossa = true; }
  if (ini == null || R.copertina) { ct.style.opacity = '0'; return; }
  mostrar(ct, t, ini, fim, 30);
  ct.classList.toggle('rossa', rossa);
  h.textContent = tit;
  big.textContent = `+${num(Math.round(conta(t, ini, Math.min(1.1, tb - ini), v)))}`;
  big.style.transform = `scale(${batida(t, tb)}) translateX(${rossa && t > tb && t < tb + 0.7 ? Math.sin(t * 50) * 10 : 0}px)`;
}
function quadro(t) {
  const dist = camera(t);
  punti.visible = dist > DIST_CIDADE * 0.55;
  velo(t, TAGLI, IMP, R.copertina);
  stampi.forEach(([el, ini, fim, rot]) => carimbo(el, t, ini, fim, rot));
  contaCard(t);
  let tags = '';
  const tag = (x, y, z, txt, cor, ti, pulso) => {
    const q = projetar(x, y, z), s = ressalto(fase(t, ti, 0.3)) * (pulso ? batida(t, pulso) : 1);
    if (q.ok) tags += `<div class="tg" style="left:${q.x.toFixed(0)}px;top:${q.y.toFixed(0)}px;background:${cor};transform:translate(-50%,-100%) scale(${s.toFixed(3)})">${txt}</div>`;
  };
  if (!R.copertina) {
    if (t >= E.apiro2 && t < p(3)) tag(AP.x, AP.hc + LOTE * 3, AP.z, '📍 APIRO · MARCHE', '#FFC93C', E.apiro2);
    // +1 em cima de cada casa nova, no ritmo da contagem
    if (t >= E.n17 - 0.45 && t < p(4)) {
      const dur = Math.min(1.1, E.nuove + 0.2 - (E.n17 - 0.45));
      NUOVE.forEach((c, i) => {
        const ti = E.n17 - 0.45 + (i / NUOVE.length) * dur; if (t < ti) return;
        const q = projetar(c.pos.x, c.pos.y + c.h + LOTE * 0.25, c.pos.z), s = ressalto(fase(t, ti, 0.25));
        if (q.ok) tags += `<div class="pi" style="left:${q.x.toFixed(0)}px;top:${q.y.toFixed(0)}px;transform:translate(-50%,-100%) scale(${s.toFixed(3)})">+1</div>`;
      });
    }
    if (t >= E.roma4 + 0.1 && t < E.n5 - 0.35) tag(RO.x, RO.hc + LOTE * 4, RO.z, '🏛️ ROMA · 2,8 MILIONI', '#FFE7A8', E.roma4 + 0.1, E.milioni);
    // ogni casa = una persona vera: avatar su ogni casa di Apiro
    if (t >= p(6) && t < p(7)) {
      TUTTE.forEach((c, i) => {
        const ti = p(6) + 0.15 + i * 0.07; if (t < ti) return;
        const [em, bg] = AVATAR[i % AVATAR.length];
        const q = projetar(c.pos.x, c.pos.y + c.h + LOTE * 0.3, c.pos.z), s = ressalto(fase(t, ti, 0.25)) * batida(t, E.vera);
        if (q.ok) tags += `<div class="av" style="left:${q.x.toFixed(0)}px;top:${q.y.toFixed(0)}px;background:${bg};transform:translate(-50%,-100%) scale(${s.toFixed(3)})">${em}</div>`;
      });
    }
    if (t >= E.apiro7 - 0.2 && t < p(8)) tag(AP.x, AP.hc, AP.z, '👑 APIRO', '#FFC93C', E.apiro7 - 0.2, E.apiro7 + 0.2);
    if (t >= E.appare && t < p(9)) tag(CASA.pos.x, CASA.pos.y + CASA.h + LOTE * 0.15, CASA.pos.z, '🏠 LA TUA CASA ❄️', '#FFC93C', E.appare);
  }
  if ($('#tags').innerHTML !== tags) $('#tags').innerHTML = tags;
  // comentário: digita "Cingoli"
  const cm = $('#com');
  if (t >= p(8) && t < p(9) && !R.copertina) {
    mostrar(cm, t, p(8) + 0.03, p(9), 30);
    const txt = 'Cingoli', n = Math.floor(clamp((t - E.paese8 + 0.2) / 0.7) * txt.length);
    cm.querySelector('span').firstChild.textContent = n ? txt.slice(0, n) : '…';
    cm.querySelector('em').style.transform = `scale(${batida(t, E.commenti + 0.1)})`;
  } else cm.style.opacity = '0';
  const cn = $('#contatti');
  if (t >= p(9) && !R.copertina) {
    mostrar(cn, t, p(9) + 0.05, R.durata - 0.12, 30);
    $$('#contatti .r').forEach((r, i) => {
      const ti = p(9) + 0.2 + i * 0.2, evI = [E.amico, E.paese9 + 0.2][i];
      if (t >= ti) pulo(r, t, ti); else r.style.opacity = '0';
      const em = r.querySelector('em'), ok = t >= evI + 0.1;
      em.textContent = ok ? 'INVIATO ✅' : 'INVIA'; em.style.background = ok ? '#2E9B55' : '#3FA9F5'; em.style.transform = `scale(${batida(t, evI + 0.1)})`;
    });
  } else cn.style.opacity = '0';
  const ae = $('#aereo'), ka = fase(t, E.paese9 + 0.4, 0.5);
  ae.style.opacity = ka > 0 && ka < 1 && !R.copertina ? '1' : '0';
  if (ka > 0) ae.style.transform = `translate(${300 + ka * 800}px, ${900 - ka * 900}px) rotate(-20deg)`;
  toque(t, toques);
  legenda(R, t);
  mappa.renderer.render(mappa.scene, mappa.camera);
  return true;
}

function suoni() {
  const s = [], add = (t, tipo, extra = {}) => s.push({ t, tipo, vol: 0.8, ...extra });
  add(0, 'vento', { dur: 3, vol: 0.2 }); add(0.02, 'scintilla', { vol: 0.5 }); add(0.05, 'stamp', { vol: 0.7 });
  for (let k = 0; k < 4; k++) add(0.4 + k * 0.35, 'tick', { vol: 0.16, tono: 1.4 + (k % 3) * 0.15 });   // campanelli
  add(E.abitanti0, 'pop', { vol: 0.45, tono: 1.1 });
  add(E.battuto - 0.04, 'stamp', { vol: 0.85 }); add(E.battuto, 'boom', { vol: 0.5 });
  TAGLI.forEach(tc => { add(tc - 0.12, 'whoosh', { vol: 0.38, dur: 0.3 }); add(tc, 'pop', { vol: 0.28, tono: 0.75 }); });
  add(E.apiro2, 'select', { vol: 0.5 });
  const dur = Math.min(1.1, E.nuove + 0.2 - (E.n17 - 0.45));
  for (let i = 0; i < R.apiro_n; i++) add(E.n17 - 0.45 + (i / R.apiro_n) * dur, 'pop', { vol: 0.3, tono: 0.9 + i * 0.04 });
  add(E.nuove + 0.2, 'coin', { vol: 0.7 }); add(E.nuove + 0.22, 'scintilla', { vol: 0.5 });
  add(E.roma4 + 0.1, 'pop', { vol: 0.5, tono: 0.9 });
  for (let x = E.n5 - 0.35, j = 0; x < E.n5 + 0.15; x += 0.1, j++) add(x, 'tick', { vol: 0.14, tono: 0.8 + j * 0.05 });
  add(E.n5 + 0.15, 'boom', { vol: 0.45 });
  for (let i = 0; i < Math.min(TUTTE.length, 14); i++) add(p(6) + 0.15 + i * 0.07, 'pop', { vol: 0.22, tono: 1.0 + (i % 5) * 0.08 });
  add(E.persona - 0.04, 'stamp', { vol: 0.65 });
  add(p(7) + 0.05, 'riser', { dur: 0.9, vol: 0.3 }); add(E.apiro7, 'ding', { vol: 0.5, tono: 1.2 });
  for (let k = 0; k < 7; k++) add(E.paese8 - 0.2 + k * 0.1, 'tasto', { vol: 0.35 });
  add(E.commenti + 0.1, 'pop', { vol: 0.6, tono: 1.25 }); add(E.appare, 'scintilla', { vol: 0.55 }); add(E.appare + 0.02, 'ding', { vol: 0.55, tono: 1.3 });
  [E.amico, E.paese9 + 0.2].forEach((ti, i) => { add(ti, 'tap', { vol: 0.7 }); add(ti + 0.1, 'ding', { vol: 0.5, tono: 1.2 + i * 0.1 }); });
  add(E.paese9 + 0.4, 'whoosh', { vol: 0.55, dur: 0.5 });
  return s.filter(x => x.t >= 0 && x.t < R.durata - 0.05).sort((a, b) => a.t - b.t);
}

async function preparar(roteiro) {
  R = roteiro; E = R.eventi;
  await Promise.all(['900 104px Nunito', '900 60px Nunito', '800 40px Nunito', '700 30px Nunito'].map(f => document.fonts.load(f)));
  await document.fonts.ready;
  citta = new Citta(mappa, D);
  punti = criarPontos();
  AP = D.luoghi.find(l => l.nome === 'Apiro'); RO = D.luoghi.find(l => l.nome === 'Roma'); CI = D.luoghi.find(l => l.nome === 'Cingoli');
  for (const L of [AP, RO, CI]) L.hc = citta.dadosCidade(L).hc;
  dA = Math.max(0.22, citta.raioCidade(AP) * 1.5);
  const info = c => { const pos = citta.posCasa(c), h = ALTURA_NIVEL[c.livello] * LOTE; return { casa: c, pos, h }; };
  TUTTE = AP.casas.map(i => info(D.casas[i])).sort((a, b) => a.casa.lote - b.casa.lote);
  const corte = Date.parse(D.snap.dati_fino) - 86400e3;
  NUOVE = TUTTE.filter(o => o.casa.ts >= corte);
  // casa de exemplo em Cingoli (comum, sem @ na tela)
  const c = CI.casas.map(i => D.casas[i]).filter(x => x.livello <= 3).sort((a, b) => a.lote - b.lote)[0];
  const o = info(c);
  CASA = { ...o, d: 0.12 + o.h * 3.4, az: 0.5 };
  neve = criaNeve();
  TAGLI = [p(4), p(6), p(7), p(8), p(9)];
  IMP = [E.battuto, E.n5 + 0.15];
  $('#conta').style.top = '230px';
  stampi = criaCarimbi([
    ['🏡 <span class="g">2.400</span><br>ABITANTI', 250, 120, 0, E.battuto - 0.1, -3],
    ['😱 HA BATTUTO<br><span class="r">ROMA</span>', 250, 130, E.battuto - 0.05, p(2), 3],
    ['👤 PERSONE <span class="g">VERE</span>', 250, 120, E.persona - 0.05, p(7), -3],
    ['🏆 IL TUO PAESE<br><span class="g">BATTE APIRO?</span>', 250, 100, p(7), p(8), 3],
  ]);
  toques = [[E.amico, () => centro($('#contatti .r em'))], [E.paese9 + 0.2, () => centro($$('#contatti .r em')[1])]];
  montarChaves();
  copertina(R, ['#stampi', '#tags', '#fisso', '#tocco', '#conta', '#com', '#contatti', '#aereo', '#buio']);
  console.log(`dati ${D.snap.dati_fino} · Apiro ${AP.casas.length} case (${NUOVE.length} nuove 24h) raio ${citta.raioCidade(AP).toFixed(3)} dA ${dA.toFixed(3)} · Roma ${RO.casas.length} · Cingoli casa ${c.conta} liv ${c.livello}`);
  quadro(0);
  return { durata: R.durata, fps: 30 };
}

iniciar().catch(e => console.error('erro ao carregar', e));
