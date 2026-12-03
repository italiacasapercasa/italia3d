// Reel 82 "vespa" (03/12 20:30): Roma–Milano in Vespa, sulla rete di strade vera del gioco (js/strade.js).
// mappa: Roma e Milano + percorso → "in macchina ≈ 6 ore" → cronometro → Vespa parte da Roma (via) → strada (inseguimento)
// → mappa: il percorso si disegna (Toscana, Emilia, nebbia) → arrivo a Milano → cronometro si ferma sul tempo VERO del pilota automatico
// (somma dei tratti come in passeggio.js: clamp(km / (VEL·3·3,2), 5, 20) s) → Roma vs Milano (case vere) → commenti → segui → invia → loop.
// Gravar com ?natale=1. Nessun prezzo: il pass solo nella fascia fissa.
import * as THREE from 'three';
import { carregar } from '../js/dati.js';
import { Mappa } from '../js/mappa.js';
import { Citta, LOTE, RUA, QW, QH } from '../js/citta.js';
import { Strade } from '../js/strade.js';
import { costruisci } from '../js/personaggio.js';
import { costruisciVeicolo, SEDUTO } from '../js/veicoli.js';
import { $, $$, clamp, suave, ressalto, fase, batida, legenda, mostrar, pulo, criaCarimbi, carimbo, velo, toque, centro, copertina, num } from './kit.js';

const H = LOTE * 0.3, VEL = LOTE * 1.7, VESPA = 3;
const PG = { c: 'uomo', pelle: 1, capelli: 'ciuffo', colCap: 1, maglia: 0, pant: 0, gonna: false, acc: ['occhiali'] };

let D, mappa, citta, strade, R, E, RO, MI, FOG0, rota, tratti = [], TOT = 0, punti, nPunti = 0, omino, vespa, chaves = [], stampi = [], TAGLI = [], IMP = [], toques = [];
const p = i => E[`p${i}`];
const v3 = new THREE.Vector3();
const projetar = (x, y, z) => { v3.set(x, y, z).project(mappa.camera); return { x: (v3.x + 1) / 2 * 1080, y: (1 - v3.y) / 2 * 1920, ok: v3.z < 1 && v3.z > -1 }; };
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

async function iniciar() {
  D = await carregar('video');
  mappa = new Mappa($('#mappa'), D.geo, D.rilievo, D.imagem, { gravacao: true });
  window.preparar = preparar; window.quadro = quadro; window.suoni = suoni;
}

// fração do percurso feita (0..1) em cada instante; o cronometro mostra TOT·fração
function progresso(t) {
  if (t < p(3)) return 0;
  if (t < p(4)) return 0.01 * fase(t, p(3), p(4) - p(3));
  if (t < p(5)) return 0.01 + 0.05 * fase(t, p(4), p(5) - p(4));
  if (t < p(6)) return 0.06 + 0.86 * suave(fase(t, p(5), p(6) - p(5)));
  return 0.92 + 0.08 * fase(t, p(6), E.duomo + 0.25 - p(6));
}

// ---------- mapa: câmera por chaves ----------
function montarChaves() {
  const dP = mappa.distPais(), cx = MI.x + (RO.x - MI.x) * 0.78, cz = MI.z + (RO.z - MI.z) * 0.78;
  const C = (d, az = 0, x = cx, z = cz) => ({ x, z, dist: dP * d, az, giu: 0.08 });
  const fim = R.durata;
  chaves = [
    [0, C(0.7, -0.05)], [p(3) - 0.01, C(0.64, 0.04)],
    [p(5), C(0.68, 0.02)], [p(6) - 0.01, C(0.64, -0.03)],
    [p(7), C(0.66, -0.02)], [p(10), C(0.68, 0.03)],
    [fim, C(0.7, -0.05)],
  ].map(([t, k]) => ({ t, k }));
}
function cameraMappa(t) {
  let i = 0;
  while (i < chaves.length - 2 && t >= chaves[i + 1].t) i++;
  const a = chaves[i], b = chaves[i + 1], s = b.t > a.t ? suave(clamp((t - a.t) / (b.t - a.t))) : 1, A = a.k, B = b.k, l = (x, y) => x + (y - x) * s;
  const c = mappa.camera;
  c.fov = 35; c.near = FOG0.cn; c.far = FOG0.cf; mappa.scene.fog.near = FOG0.n; mappa.scene.fog.far = FOG0.f;
  mappa.mar.visible = true; strade.grupo.visible = false;
  const dist = Math.exp(l(Math.log(A.dist), Math.log(B.dist))), az = l(A.az, B.az), giu = l(A.giu, B.giu);
  mappa.az = az; mappa.dist = dist;
  mappa.alvo.x = l(A.x, B.x) - Math.sin(az) * giu * dist; mappa.alvo.z = l(A.z, B.z) - Math.cos(az) * giu * dist;
  mappa.atualizarCamera();
  ultimoAgg = null;
}

// ---------- rua de Roma (partenza) ----------
let ultimoAgg = null;
function carica(x, z) {
  if (ultimoAgg && Math.hypot(ultimoAgg.x - x, ultimoAgg.z - z) < 0.25) return;
  ultimoAgg = { x, z };
  mappa.alvo.set(x, 0, z); mappa.dist = 0.45;
  citta.atualizar(true); strade.aggiorna(x, z);
}
function guidatore(x, y, z, dir, andou) {
  vespa.visible = true; omino.visible = true;
  vespa.position.set(x, y + 0.0009, z); vespa.rotation.y = dir;
  for (const r of vespa.userData.ruote) r.rotation.x = andou / vespa.userData.raggio;
  const sed = SEDUTO.vespa, a = omino.userData;
  omino.position.set(x + Math.sin(dir) * sed.z * H, y + 0.0009 + sed.y * H, z + Math.cos(dir) * sed.z * H); omino.rotation.y = dir;
  a.pe.rotation.x = -1.25; a.pd.rotation.x = -1.25; a.be.rotation.x = -1.1; a.bd.rotation.x = -1.1;
}
function cameraRoma(t) {
  const k = fase(t, p(3), p(4) - p(3)), A = { x: RO.x - 0.4 * QW, z: RO.z - 1.5 * QH }, B = { x: RO.x + 0.45 * QW, z: RO.z - 1.5 * QH };
  const x = A.x + (B.x - A.x) * suave(k), z = A.z, dir = Math.atan2(B.x - A.x, 0), y = RO.hc;
  carica(x, z);
  guidatore(x, y, z, dir, Math.abs(B.x - A.x) * k);
  const c = mappa.camera, yaw = -Math.PI / 2 + 0.3, d = LOTE * 1.7;
  c.fov = 58; c.near = 0.0015; c.far = 9; mappa.mar.visible = false; mappa.scene.fog.near = 0.35; mappa.scene.fog.far = 2.6;
  c.position.set(x + Math.sin(yaw) * d, y + LOTE * 1.15, z + Math.cos(yaw) * d);
  c.lookAt(x - Math.sin(yaw) * LOTE * 0.45, y + H * 0.6, z - Math.cos(yaw) * LOTE * 0.45);
  c.updateProjectionMatrix(); c.updateMatrixWorld(true);
}
// ---------- estrada: perseguição atrás da Vespa num trecho (frac0→frac1 do trecho) ----------
function cameraStrada(t, tr, t0, t1, f0, f1) {
  const k = fase(t, t0, t1 - t0), alvo = (f0 + (f1 - f0) * k) * tr.tot, P = tr.P;
  let i = 0; while (i < P.length - 2 && P[i + 1].s < alvo) i++;
  const a = P[i], b = P[i + 1], u = clamp((alvo - a.s) / ((b.s - a.s) || 1));
  const tx = b.x - a.x, tz = b.z - a.z, tl = Math.hypot(tx, tz) || 1, ux = tx / tl, uz = tz / tl, off = RUA * 0.18;
  const x = a.x + tx * u - uz * off, z = a.z + tz * u + ux * off, y = a.y + (b.y - a.y) * u;
  // direção suavizada: olha uns metros à frente
  let j = i; while (j < P.length - 1 && P[j].s < alvo + LOTE * 2) j++;
  const dir = Math.atan2(P[j].x - x, P[j].z - z), yaw = dir + Math.PI;
  carica(x, z); strade.grupo.visible = true; mappa.mar.visible = false;
  guidatore(x, y, z, dir, alvo);
  const c = mappa.camera, sy = Math.sin(yaw), cy = Math.cos(yaw), d = LOTE * 2.6;
  const camY = Math.max(y + LOTE * 1.2, mappa.altura(x + sy * d, z + cy * d) + LOTE * 0.6);
  c.fov = 58; c.near = 0.0015; c.far = 12; c.position.set(x + sy * d, camY, z + cy * d);
  c.lookAt(x - sy * LOTE * 2, y + H * 0.5, z - cy * LOTE * 2);
  c.updateProjectionMatrix(); c.updateMatrixWorld(true);
  mappa.scene.fog.near = 0.8; mappa.scene.fog.far = 4.5;
}

// ---------- quadro ----------
function quadro(t) {
  vespa.visible = false; omino.visible = false;
  const mapa = t < p(3) || (t >= p(5) && t < p(6)) || t >= p(7);
  if (t >= p(3) && t < p(4)) cameraRoma(t);
  else if (t >= p(4) && t < p(5)) cameraStrada(t, tratti[0], p(4), p(5), 0.02, 0.75);
  else if (t >= p(6) && t < p(7)) { const ul = tratti[tratti.length - 1]; cameraStrada(t, ul, p(6), E.duomo + 0.25, 0.55, 0.995); }
  else cameraMappa(t);
  // percurso (pontos vermelhos) no mapa
  punti.visible = mapa;
  const pr = progresso(t);
  punti.geometry.setDrawRange(0, t < p(3) || t >= p(6) ? nPunti : Math.max(1, Math.round(nPunti * pr)));
  punti.material.opacity = t < p(3) ? 0.45 + 0.4 * fase(t, p(0), 0.6) : 1;
  velo(t, TAGLI, IMP, R.copertina);
  $('#nebbia').style.opacity = !R.copertina && t >= E.nebbia && t < p(6) ? String(0.75 * fase(t, E.nebbia, 0.35) * (1 - fase(t, p(6) - 0.25, 0.25))) : '0';
  stampi.forEach(([el, ini, fim, rot]) => carimbo(el, t, ini, fim, rot));
  // etiquetas no mapa
  let tags = '';
  if (mapa && !R.copertina) {
    const tag = (x, z, txt, cor, ti) => {
      const q = projetar(x, mappa.altura(x, z), z), s = ressalto(fase(t, ti, 0.3));
      if (q.ok && t >= ti) tags += `<div class="tg" style="left:${q.x.toFixed(0)}px;top:${q.y.toFixed(0)}px;background:${cor};transform:translate(-50%,-115%) scale(${s.toFixed(3)})">${txt}</div>`;
    };
    tag(RO.x, RO.z, '📍 ROMA', '#FFC93C', E.roma0); tag(MI.x, MI.z, '🏁 MILANO', '#FFFFFF', E.milano0);
    if (t >= p(5) && t < p(6)) { const q = puntoA(pr); tag(q.x, q.z, '🛵', '#FFD9DB', p(5)); }
  }
  if ($('#tags').innerHTML !== tags) $('#tags').innerHTML = tags;
  // cronometro
  const tm = $('#timer');
  if (t >= E.timer - 0.1 && t < p(8) && !R.copertina) {
    mostrar(tm, t, E.timer - 0.1, p(8), 20);
    const fine = t >= E.duomo + 0.25;
    tm.style.transform = `translateX(-50%) ${tm.style.transform} scale(${fine ? batida(t, E.duomo + 0.25) : 1})`;
    tm.querySelector('span').textContent = (fine ? '🏁 ' : '⏱️ ') + mmss(TOT * pr);
    tm.classList.toggle('fine', fine);
    tm.querySelector('small').textContent = fine ? '🚗 IN MACCHINA ≈ 6 ORE' : 'TEMPO NEL GIOCO';
  } else tm.style.opacity = '0';
  // in macchina
  const au = $('#auto');
  if (t >= p(1) && t < p(2) && !R.copertina) { mostrar(au, t, p(1) + 0.05, p(2), 30); au.querySelector('.big').style.transform = `scale(${batida(t, E.sei)})`; } else au.style.opacity = '0';
  // vs
  const vs = $('#vs'), bu = $('#buio');
  bu.style.opacity = !R.copertina && t >= p(8) ? String(0.55 * fase(t, p(8), 0.3) * (1 - fase(t, R.durata - 0.5, 0.4))) : '0';
  if (t >= p(8) && t < p(10) && !R.copertina) {
    vs.style.opacity = String(1 - fase(t, p(10) - 0.2, 0.2));
    const cs = $$('#vs .c');
    [E.roma8, E.milano8].forEach((ti, i) => { if (t >= ti - 0.05) pulo(cs[i], t, ti - 0.05); else cs[i].style.opacity = '0'; });
    const x = $('#vs .x'); if (t >= E.milano8 + 0.15) pulo(x, t, E.milano8 + 0.15); else x.style.opacity = '0';
    cs.forEach(c => { c.style.transform += ` scale(${batida(t, E.bella)})`; });
  } else vs.style.opacity = '0';
  // commenti
  const cm = $('#com');
  if (t >= p(10) && t < p(11) && !R.copertina) {
    mostrar(cm, t, p(10) + 0.03, p(11), 30);
    $$('#com .r').forEach((r, i) => { const ti = p(10) + 0.2 + i * 0.32; if (t >= ti) pulo(r, t, ti); else r.style.opacity = '0'; });
  } else cm.style.opacity = '0';
  // segui
  const sg = $('#segui');
  if (t >= p(11) && t < p(12) && !R.copertina) {
    mostrar(sg, t, p(11) + 0.03, p(12), 30);
    const em = sg.querySelector('em'), ok = t >= E.novita + 0.2;
    em.textContent = ok ? 'Segui già ✅' : 'Segui'; em.style.background = ok ? '#2E9B55' : '#3FA9F5'; em.style.transform = `scale(${batida(t, E.novita + 0.2)})`;
  } else sg.style.opacity = '0';
  // invia
  const cn = $('#contatti');
  if (t >= p(12) && !R.copertina) {
    mostrar(cn, t, p(12) + 0.03, R.durata - 0.3, 30);
    const r = $('#contatti .r'), ti = p(12) + 0.2; if (t >= ti) pulo(r, t, ti); else r.style.opacity = '0';
    const em = r.querySelector('em'), ok = t >= E.milanese + 0.1;
    em.textContent = ok ? 'INVIATO ✅' : 'INVIA'; em.style.background = ok ? '#2E9B55' : '#3FA9F5'; em.style.transform = `scale(${batida(t, E.milanese + 0.1)})`;
  } else cn.style.opacity = '0';
  const ae = $('#aereo'), ka = fase(t, E.milanese + 0.3, 0.6);
  ae.style.opacity = ka > 0 && ka < 1 && !R.copertina ? '1' : '0';
  if (ka > 0) ae.style.transform = `translate(${300 + ka * 800}px, ${900 - ka * 900}px) rotate(-20deg)`;
  toque(t, toques);
  legenda(R, t);
  mappa.renderer.render(mappa.scene, mappa.camera);
  return true;
}
let ROTA = [];
function puntoA(f) { const i = Math.min(ROTA.length - 1, Math.round(f * (ROTA.length - 1))); return ROTA[i]; }

function suoni() {
  const s = [], add = (t, tipo, extra = {}) => s.push({ t, tipo, vol: 0.8, ...extra });
  add(0.02, 'whoosh', { vol: 0.5, dur: 0.5 }); add(E.roma0 + 0.05, 'pop', { vol: 0.6, tono: 1.0 }); add(E.milano0 + 0.05, 'pop', { vol: 0.6, tono: 1.2 }); add(E.vespa0, 'stamp', { vol: 0.7 });
  add(p(1) + 0.05, 'select', { vol: 0.5 }); add(E.sei, 'stamp', { vol: 0.75 }); add(E.ore, 'boom', { vol: 0.35 });
  add(E.qui, 'tap', { vol: 0.6 }); add(E.timer - 0.1, 'ding', { vol: 0.55, tono: 1.3 });
  TAGLI.forEach(tc => { add(tc - 0.12, 'whoosh', { vol: 0.42, dur: 0.3 }); add(tc, 'pop', { vol: 0.28, tono: 0.75 }); });
  add(p(3), 'riser', { dur: 1.0, vol: 0.3 });
  add(p(4) - 0.05, 'whoosh', { vol: 0.6, dur: 0.6 });
  for (let x = p(3); x < E.duomo + 0.25; x += 0.12) add(x, 'tick', { vol: 0.12, tono: 0.9 + ((x * 10) % 6) * 0.04 });
  [E.toscana, E.emilia, E.nebbia].forEach((ti, i) => add(ti, 'pop', { vol: 0.5, tono: 1 + i * 0.1 }));
  add(E.nebbia, 'whoosh', { vol: 0.35, dur: 0.8 });
  add(E.duomo + 0.25, 'stamp', { vol: 0.8 }); add(E.duomo + 0.27, 'ding', { vol: 0.6, tono: 1.3 }); add(E.duomo + 0.3, 'scintilla', { vol: 0.55 });
  add(E.domanda, 'select', { vol: 0.5 });
  add(E.roma8, 'pop', { vol: 0.65, tono: 1.0 }); add(E.milano8, 'pop', { vol: 0.65, tono: 1.2 }); add(E.milano8 + 0.15, 'boom', { vol: 0.35 });
  for (let k = 0; k < 3; k++) add(p(10) + 0.2 + k * 0.32, 'pop', { vol: 0.45, tono: 1 + k * 0.08 });
  add(E.novita + 0.15, 'tap', { vol: 0.75 }); add(E.novita + 0.25, 'ding', { vol: 0.55, tono: 1.3 });
  add(E.milanese, 'tap', { vol: 0.75 }); add(E.milanese + 0.1, 'ding', { vol: 0.5, tono: 1.2 }); add(E.milanese + 0.3, 'whoosh', { vol: 0.55, dur: 0.5 });
  return s.filter(x => x.t >= 0 && x.t < R.durata - 0.05).sort((a, b) => a.t - b.t);
}

async function preparar(roteiro) {
  R = roteiro; E = R.eventi; E.timer = E.timer ?? E.qui;
  await Promise.all(['900 104px Nunito', '900 60px Nunito', '800 40px Nunito', '700 30px Nunito'].map(f => document.fonts.load(f)));
  await document.fonts.ready;
  citta = new Citta(mappa, D);
  strade = new Strade(D, mappa, citta);
  const L = n => { const l = D.luoghi.find(x => x.nome === n); if (!l) throw new Error(`${n} não está no mapa`); return l; };
  RO = L('Roma'); MI = L('Milano');
  RO.hc = citta.dadosCidade(RO).hc; MI.hc = citta.dadosCidade(MI).hc;
  FOG0 = { n: mappa.scene.fog.near, f: mappa.scene.fog.far, cn: mappa.camera.near, cf: mappa.camera.far };
  rota = strade.percorso(RO, MI, 40000);
  if (!rota) throw new Error('sem estrada Roma→Milano');
  ROTA = [];
  for (let i = 0; i < rota.length - 1; i++) {
    const a = rota[i], b = rota[i + 1], s = strade.strada(a, b);
    const P = s.A === a ? s.P : s.P.slice().reverse().map(q => ({ ...q, s: s.tot - q.s }));
    tratti.push({ a, b, P, tot: s.tot });
    TOT += clamp(s.tot / (VEL * VESPA * 3.2), 5, 20);
    for (let k = 0; k < P.length; k += 3) ROTA.push({ x: P[k].x, z: P[k].z });
  }
  // pontos do percurso (iguais em distância na tela, por cima do relevo)
  const pos = new Float32Array(ROTA.length * 3);
  ROTA.forEach((q, i) => pos.set([q.x, mappa.altura(q.x, q.z) + 0.04, q.z], i * 3));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  punti = new THREE.Points(g, new THREE.PointsMaterial({ color: '#E0473C', size: 9, sizeAttenuation: false, depthTest: false, transparent: true }));
  punti.renderOrder = 6; punti.frustumCulled = false; mappa.scene.add(punti); nPunti = ROTA.length;
  omino = costruisci(PG, H); vespa = costruisciVeicolo('vespa', H);
  for (const o of [omino, vespa]) { o.visible = false; mappa.scene.add(o); }
  const nR = RO.casas.length, nM = MI.casas.length, cs = $$('#vs .c em'); cs[0].textContent = num(nR); cs[1].textContent = num(nM);
  TAGLI = [p(3), p(4), p(5), p(6), p(7), p(8)];
  IMP = [E.sei, E.duomo + 0.25, E.milano8 + 0.15];
  stampi = criaCarimbi([
    ['ROMA ➜ MILANO<br><span class="g">IN VESPA 🛵</span>', 800, 116, 0.02, p(1), -3],
    ['E QUI? 🤔', 800, 150, E.qui - 0.05, p(3), 3],
    ['🛣️ GUIDA<br><span class="g">DA SOLA</span>', 800, 130, E.guida - 0.05, p(5), -3],
    ['TOSCANA', 800, 120, E.toscana - 0.05, E.emilia - 0.05, 3],
    ['EMILIA', 800, 120, E.emilia - 0.05, E.nebbia - 0.05, -3],
    ['🌫️ NEBBIA', 800, 120, E.nebbia - 0.05, p(6), 3],
    ['🏁 PIAZZA<br><span class="g">DUOMO</span>', 800, 130, E.duomo, p(7), -3],
    ['LA DOMANDA<br><span class="g">VERA 🤔</span>', 800, 130, E.domanda - 0.05, p(8), 3],
  ]);
  toques = [[E.novita + 0.15, () => centro($('#segui em'))], [E.milanese, () => centro($('#contatti .r em'))]];
  montarChaves();
  copertina(R, ['#stampi', '#fisso', '#tocco', '#timer', '#auto', '#vs', '#com', '#segui', '#contatti', '#aereo', '#buio', '#nebbia', '#sott']);
  console.log(`dati ${D.snap.dati_fino} · ${rota.length - 1} tratti · ${rota.map(l => l.nome).join(' > ')} · tempo gioco ${mmss(TOT)} · Roma ${nR} case · Milano ${nM} case`);
  quadro(0);
  return { durata: R.durata, fps: 30 };
}

iniciar().catch(e => console.error('erro ao carregar', e));
