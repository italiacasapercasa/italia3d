// Reel 73 "trono" (B, sera 28/11): domenica alle 21 l'Italia può cambiare Presidente → casa del Presidente @leonardomattei1717 (Velletri),
// 277 punti questa settimana → Bologna: @camillo_scardo_ 1.365 (×5) → Lucca: @jordany.sputt 1.002 → chi si siede sotto la cupola d'oro?
// (classifica) → ogni commento con la tua città dà punti → mandalo a chi vuole diventare Presidente → torna sulla cupola (loop).
// Numeri FISSI del roteiro (R.pts_*), detti nell'audio; la mappa usa lo snapshot locale.
import * as THREE from 'three';
import { carregar } from '../js/dati.js';
import { Mappa } from '../js/mappa.js';
import { Citta, DIST_CIDADE, LOTE, posLote } from '../js/citta.js';
import { ALTURA_NIVEL } from '../js/modelli.js';
import { Decori } from '../js/decori.js';
import { $, $$, clamp, suave, ressalto, fase, batida, legenda, mostrar, pulo, carimbo, criaCarimbi, velo, toque, centro, copertina, esc, num } from './kit.js';

let D, mappa, citta, decori, R, E, chaves = [], punti, stampi = [], etichette = [], TAGLI = [], IMP = [], toques = [], P, C1, C2;
const p = i => E[`p${i}`];
const v3 = new THREE.Vector3();
const projetar = (x, y, z) => { v3.set(x, y, z).project(mappa.camera); return { x: (v3.x + 1) / 2 * 1080, y: (1 - v3.y) / 2 * 1920, ok: v3.z < 1 && v3.z > -1 }; };
const conta = (t, ini, dur, v) => v * (1 - Math.pow(1 - fase(t, ini, dur), 3));

async function iniciar() {
  D = await carregar('video');
  mappa = new Mappa($('#mappa'), D.geo, D.rilievo, D.imagem, { gravacao: true });
  window.preparar = preparar; window.quadro = quadro; window.suoni = suoni;
}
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
  const H = (o, f, az, giu = 0.08) => ({ x: o.pos.x, z: o.pos.z, dist: o.d * f, az, giu });
  const azF = c => (posLote(c.lote).rot === 0 ? 0.5 : Math.PI + 0.5);
  const a0 = azF(P.casa), a1 = azF(C1.casa), a2 = azF(C2.casa), fim = R.durata;
  const lista = [
    [0, H(P, 0.95, a0 - 0.25)], [p(3) - 0.01, H(P, 0.72, a0 + 0.55)],
    [p(3), H(C1, 1.4, a1 - 0.25)], [p(6) - 0.01, H(C1, 1.05, a1 + 0.6)],
    [p(6), H(C2, 1.5, a2 - 0.3)], [p(7) - 0.01, H(C2, 1.15, a2 + 0.5)],
    [p(7), H(P, 1.35, a0 + 0.9)], [p(8) - 0.01, H(P, 1.1, a0 + 1.35)],
    [p(8), paese(1.0, -0.06)], [p(9) - 0.01, paese(0.92, 0.06)],
    [p(9), H(P, 1.2, a0 - 0.6)], [fim, H(P, 0.95, a0 - 0.25)],   // fim = começo (loop)
  ];
  chaves = lista.sort((x, y) => x[0] - y[0]).map(([t, k]) => ({ t, k }));
}
function camera(t) {
  let i = 0;
  while (i < chaves.length - 2 && t >= chaves[i + 1].t) i++;
  const a = chaves[i], b = chaves[Math.min(i + 1, chaves.length - 1)];
  const s = b.t > a.t ? suave(clamp((t - a.t) / (b.t - a.t))) : 1, A = a.k, B = b.k, l = (x, y) => x + (y - x) * s;
  const dist = Math.exp(l(Math.log(A.dist), Math.log(B.dist)));
  const dxz = Math.hypot(B.x - A.x, B.z - A.z), fecha = B.dist < A.dist;
  const sxz = dxz > 20 ? (fecha ? suave(clamp((t - a.t) / ((b.t - a.t) * 0.55))) : suave(clamp((t - a.t - (b.t - a.t) * 0.45) / ((b.t - a.t) * 0.55)))) : s;
  const tremor = IMP.reduce((v, ti) => v + (t >= ti && t < ti + 0.35 ? 0.012 * (1 - (t - ti) / 0.35) * Math.sin((t - ti) * 70) : 0), 0);
  const az = l(A.az, B.az) + tremor, giu = l(A.giu, B.giu), x = A.x + (B.x - A.x) * sxz, z = A.z + (B.z - A.z) * sxz;
  mappa.az = az; mappa.dist = dist * (1 + tremor);
  mappa.alvo.x = x - Math.sin(az) * giu * dist; mappa.alvo.z = z - Math.cos(az) * giu * dist;
  mappa.atualizarCamera();
  return dist;
}

// ---------- quadro ----------
function contaCard(t) {
  const ct = $('#conta'), h = ct.querySelector('.h'), big = ct.querySelector('.big');
  let ini = null, fim, v, tit, rossa = false, tb;
  if (t >= E.n277 - 0.6 && t < p(3)) { ini = E.n277 - 0.6; fim = p(3); v = R.pts_pres; tit = '👑 IL PRESIDENTE'; rossa = true; tb = E.n277 + 0.35; }
  else if (t >= E.n1365 - 0.5 && t < p(6)) { ini = E.n1365 - 0.5; fim = p(6); v = R.pts_primo; tit = '🥇 CAMILLO · BOLOGNA'; tb = E.n1365 + 0.45; }
  else if (t >= E.n1002 - 0.5 && t < p(7)) { ini = E.n1002 - 0.5; fim = p(7); v = R.pts_secondo; tit = '🥈 JORDANY · LUCCA'; tb = E.n1002 + 0.45; }
  if (ini == null || R.copertina) { ct.style.opacity = '0'; return; }
  mostrar(ct, t, ini, fim, 30);
  ct.classList.toggle('rossa', rossa);
  h.textContent = tit;
  big.textContent = num(conta(t, ini, Math.min(1.1, tb - ini), v));
  big.style.transform = `scale(${batida(t, tb)}) translateX(${rossa && t > tb && t < tb + 0.7 ? Math.sin(t * 50) * 10 : 0}px)`;
}
function podio(t) {
  const pd = $('#podio');
  if (t < p(7) || t >= p(8) || R.copertina) { pd.style.opacity = '0'; return; }
  mostrar(pd, t, p(7) + 0.03, p(8), 30);
  $$('#podio .rg').forEach((r, i) => { const ti = p(7) + 0.15 + i * 0.18; if (t >= ti) pulo(r, t, ti); else r.style.opacity = '0'; });
}
function quadro(t) {
  const dist = camera(t);
  punti.visible = dist > DIST_CIDADE * 0.55;
  for (const a of decori.attive.values()) a.anima(t * 1000);
  velo(t, TAGLI, IMP, R.copertina);
  stampi.forEach(([el, ini, fim, rot]) => carimbo(el, t, ini, fim, rot));
  for (const e of etichette) {
    if (!e.vis(t) || R.copertina) { e.el.style.opacity = '0'; continue; }
    const pos = e.pos(), q = projetar(pos.x, pos.y, pos.z), s = ressalto(fase(t, e.ini(t), 0.32));
    e.el.style.opacity = q.ok ? '1' : '0';
    e.el.style.transform = `translate(${q.x - e.el.offsetWidth / 2}px, ${q.y - e.el.offsetHeight}px) scale(${s})`;
  }
  contaCard(t);
  podio(t);
  const cn = $('#contatti');
  if (t >= p(9) && !R.copertina) {
    mostrar(cn, t, p(9) + 0.05, R.durata - 0.12, 30);
    $$('#contatti .r').forEach((r, i) => {
      const ti = p(9) + 0.2 + i * 0.2, evI = [E.diventare - 0.2, E.pres9 + 0.15][i];
      if (t >= ti) pulo(r, t, ti); else r.style.opacity = '0';
      const em = r.querySelector('em'), ok = t >= evI + 0.1;
      em.textContent = ok ? 'INVIATO ✅' : 'INVIA'; em.style.background = ok ? '#2E9B55' : '#3FA9F5'; em.style.transform = `scale(${batida(t, evI + 0.1)})`;
    });
  } else cn.style.opacity = '0';
  const ae = $('#aereo'), ka = fase(t, E.pres9 + 0.35, 0.55);
  ae.style.opacity = ka > 0 && ka < 1 && !R.copertina ? '1' : '0';
  if (ka > 0) ae.style.transform = `translate(${300 + ka * 800}px, ${900 - ka * 900}px) rotate(-20deg)`;
  toque(t, toques);
  legenda(R, t);
  mappa.renderer.render(mappa.scene, mappa.camera);
  return true;
}

function suoni() {
  const s = [], add = (t, tipo, extra = {}) => s.push({ t, tipo, vol: 0.8, ...extra });
  add(0, 'whoosh', { vol: 0.45, dur: 0.6 }); add(0.05, 'stamp', { vol: 0.7 });
  for (let i = 0; i < 4; i++) add(0.25 + i * 0.4, 'tick', { vol: 0.26, tono: 1 + (i % 2) * 0.2 });   // relógio até domingo
  add(E.cambiare - 0.04, 'stamp', { vol: 0.75 }); add(E.pres0, 'boom', { vol: 0.4 });
  TAGLI.forEach(tc => { add(tc - 0.12, 'whoosh', { vol: 0.4, dur: 0.3 }); add(tc, 'pop', { vol: 0.3, tono: 0.7 }); });
  add(E.leonardo, 'select', { vol: 0.5 }); add(E.velletri, 'pop', { vol: 0.4, tono: 1.1 });
  add(E.n277 - 0.6, 'rullo', { dur: 0.9, vol: 0.3 });
  for (let x = E.n277 - 0.6, j = 0; x < E.n277 + 0.35; x += 0.08, j++) add(x, 'tick', { vol: 0.14, tono: 0.8 + (j % 10) * 0.04 });
  add(E.n277 + 0.35, 'boom', { vol: 0.5 });
  add(E.camillo, 'select', { vol: 0.55 }); add(E.n1365 - 0.5, 'riser', { dur: 0.95, vol: 0.35 });
  for (let x = E.n1365 - 0.5, j = 0; x < E.n1365 + 0.45; x += 0.06, j++) add(x, 'tick', { vol: 0.16, tono: 0.9 + (j % 16) * 0.05 });
  add(E.n1365 + 0.45, 'coin', { vol: 0.7 }); add(E.n1365 + 0.47, 'scintilla', { vol: 0.5 });
  add(E.cinque - 0.04, 'stamp', { vol: 0.85 }); add(E.cinque, 'boom', { vol: 0.45 });
  add(E.jordany, 'select', { vol: 0.55, tono: 1.1 });
  for (let x = E.n1002 - 0.5, j = 0; x < E.n1002 + 0.45; x += 0.06, j++) add(x, 'tick', { vol: 0.16, tono: 0.9 + (j % 16) * 0.05 });
  add(E.n1002 + 0.45, 'coin', { vol: 0.65 });
  add(E.cupola, 'scintilla', { vol: 0.55 }); add(E.cupola + 0.05, 'ding', { vol: 0.5, tono: 1.3 });
  [0, 1, 2].forEach(i => add(p(7) + 0.15 + i * 0.18, 'pop', { vol: 0.45, tono: 1 + i * 0.1 }));
  add(E.commento - 0.04, 'stamp', { vol: 0.7 }); add(E.punti8, 'coin', { vol: 0.5, tono: 1.15 });
  [E.diventare - 0.2, E.pres9 + 0.15].forEach((ti, i) => { add(ti, 'tap', { vol: 0.7 }); add(ti + 0.1, 'ding', { vol: 0.5, tono: 1.2 + i * 0.1 }); });
  add(E.pres9 + 0.35, 'whoosh', { vol: 0.55, dur: 0.5 });
  return s.filter(x => x.t >= 0 && x.t < R.durata - 0.05).sort((a, b) => a.t - b.t);
}

async function preparar(roteiro) {
  R = roteiro; E = R.eventi;
  await Promise.all(['900 104px Nunito', '900 60px Nunito', '800 40px Nunito', '700 30px Nunito'].map(f => document.fonts.load(f)));
  await document.fonts.ready;
  citta = new Citta(mappa, D);
  decori = new Decori(D, mappa, citta, null);
  punti = criarPontos();
  const casa = c0 => { const c = D.porConta.get(c0); if (!c) throw new Error(`@${c0} não está no mapa`); const pos = citta.posCasa(c); const h = ALTURA_NIVEL[c.livello] * LOTE; return { casa: c, pos, h, d: 0.3 + h * 3.4 }; };
  P = casa(R.pres); C1 = casa(R.primo); C2 = casa(R.secondo);
  for (const o of [P, C1, C2]) decori.disegna(o.casa, decori.unisci(o.casa.conta, { squadra: null, extra: new Set() }));
  const cid = o => D.luoghi[o.casa.luogo].nome;
  const righe = [['🥇', 'Camillo', cid(C1), R.pts_primo, 'oro'], ['🥈', 'Jordany', cid(C2), R.pts_secondo, ''], ['👑', 'Il Presidente', cid(P), R.pts_pres, 'giu']];
  $('#podio').insertAdjacentHTML('beforeend', righe.map(([m, n, sub, v, cls], i) => `<div class="rg ${cls}" style="top:${110 + i * 165}px"><b>${m}</b><div class="n">${esc(n)}<small>📍 ${esc(sub)}</small></div><div class="v">${num(v)}${cls === 'giu' ? ' ⚠️' : ''}</div></div>`).join(''));
  TAGLI = [p(3), p(6), p(7), p(8), p(9)];
  IMP = [E.n1365 + 0.45, E.cinque];
  stampi = criaCarimbi([
    ['⏰ DOMENICA <span class="g">ORE 21</span>', 230, 120, 0, E.cambiare - 0.1, -3],
    ['👑 NUOVO<br><span class="g">PRESIDENTE?</span>', 230, 110, E.cambiare - 0.05, p(1), 3],
    ['😱 <span class="r">×5</span> DI PIÙ', 230, 140, E.cinque - 0.05, p(6), 3],
    ['💬 COMMENTO<br>= <span class="g">PUNTI</span>', 230, 110, E.commento - 0.05, p(9), -3],
  ]);
  const novaEt = (html, cls) => { const el = document.createElement('div'); el.className = cls; el.innerHTML = html; $('#etichette').appendChild(el); return el; };
  const topo = (o, extra = 0.5) => () => ({ x: o.pos.x, y: o.pos.y + o.h + LOTE * extra, z: o.pos.z });
  const janelas = (...js) => ({ vis: t => js.some(([a, b]) => t >= a && t < b), ini: t => (js.find(([a, b]) => t >= a && t < b) ?? js[0])[0] });
  etichette.push({ el: novaEt(`<div class="box"><b>👑 @${esc(R.pres)}</b><small>📍 ${esc(cid(P).toUpperCase())}</small></div><div class="freccia"></div>`, 'cartello'), pos: topo(P, 0.9), ...janelas([E.pres1, E.n277 - 0.65], [p(9) + 1.4, R.durata + 1]) });
  etichette.push({ el: novaEt(`<div class="box"><b>🥇 @${esc(R.primo)}</b><small>📍 ${esc(cid(C1).toUpperCase())}</small></div><div class="freccia"></div>`, 'cartello bianco'), pos: topo(C1, 1.2), ...janelas([E.bologna + 0.1, E.n1365 - 0.55]) });
  etichette.push({ el: novaEt(`<div class="box"><b>🥈 @${esc(R.secondo)}</b><small>📍 ${esc(cid(C2).toUpperCase())}</small></div><div class="freccia"></div>`, 'cartello bianco'), pos: topo(C2, 1.2), ...janelas([p(6) + 0.3, E.n1002 - 0.55]) });
  toques = [[E.diventare - 0.2, () => centro($('#contatti .r em'))], [E.pres9 + 0.15, () => centro($$('#contatti .r em')[1])]];
  montarChaves();
  copertina(R, ['#stampi', '#etichette', '#fisso', '#tocco', '#conta', '#podio', '#contatti', '#aereo']);
  console.log(`dati ${D.snap.dati_fino} · pres ${P.casa.conta} (${cid(P)}) sett ${P.casa.sett} · ${C1.casa.conta} (${cid(C1)}) ${C1.casa.sett} · ${C2.casa.conta} (${cid(C2)}) ${C2.casa.sett}`);
  quadro(0);
  return { durata: R.durata, fps: 30 };
}

iniciar().catch(e => console.error('erro ao carregar', e));
