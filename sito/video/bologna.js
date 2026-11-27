// Reel 75 "bologna" (B, sera 28/11 20:00): domani alle 21 Bologna può prendersi il Presidente (casa di @camillo_scardo_) → Camillo ha più
// di 5 volte i punti del Presidente (VS) → Bologna città più attiva della settimana (classifica) → neanche un negozio (0) → 12 posti liberi →
// il primo bar / pizzeria lo vede chiunque passi (lotto libero con "il tuo bar qui") → a Natale si può addobbare (albero) → hai un'attività?
// link in bio → mandalo a chi ha un negozio a Bologna → loop sulla casa di Camillo. Numeri dei cartelli = snapshot (la voce non dice numeri).
import * as THREE from 'three';
import { carregar } from '../js/dati.js';
import { Mappa } from '../js/mappa.js';
import { Citta, LOTE, posLote, liberiDi } from '../js/citta.js';
import { ALTURA_NIVEL } from '../js/modelli.js';
import { Decori } from '../js/decori.js';
import { $, $$, clamp, suave, ressalto, fase, batida, legenda, mostrar, pulo, carimbo, criaCarimbi, velo, toque, centro, copertina, esc, num } from './kit.js';

let D, mappa, citta, decori, R, E, BO, C1, P, LOT, ALB, POSTI = 12, chaves = [], stampi = [], etichette = [], TAGLI = [], IMP = [], toques = [];
const p = i => E[`p${i}`];
const v3 = new THREE.Vector3();
const projetar = (x, y, z) => { v3.set(x, y, z).project(mappa.camera); return { x: (v3.x + 1) / 2 * 1080, y: (1 - v3.y) / 2 * 1920, ok: v3.z < 1 && v3.z > -1 }; };
const conta = (t, ini, dur, v) => v * (1 - Math.pow(1 - fase(t, ini, dur), 3));

async function iniciar() {
  D = await carregar('video');
  mappa = new Mappa($('#mappa'), D.geo, D.rilievo, D.imagem, { gravacao: true });
  window.preparar = preparar; window.quadro = quadro; window.suoni = suoni;
}

// ---------- câmera ----------
function montarChaves() {
  const H = (o, f, az, giu = 0.08) => ({ x: o.pos.x, z: o.pos.z, dist: o.d * f, az, giu });
  const C = (L, dist, az, giu = 0) => ({ x: L.x, z: L.z, dist, az, giu });
  const azF = c => (posLote(c.lote).rot === 0 ? 0.5 : Math.PI + 0.5);
  const a1 = azF(C1.casa), aL = LOT.rot === 0 ? 0.45 : Math.PI + 0.45, fim = R.durata;
  const lista = [
    [0, H(C1, 1.0, a1 - 0.25)], [p(1) - 0.01, H(C1, 0.8, a1 + 0.4)],
    [p(1), H(C1, 1.6, a1 + 0.6, 0.02)], [p(2) - 0.01, H(C1, 1.9, a1 + 0.95, 0.02)],
    [p(2), C(BO, 2.6, 0.3)], [p(3) - 0.01, C(BO, 2.1, 0.6)],
    [p(3), C(BO, 0.75, 1.0, 0.04)], [p(4) - 0.01, C(BO, 0.6, 1.45, 0.04)],
    [p(4), C(BO, 1.4, 1.6)], [p(5) - 0.01, C(BO, 1.25, 1.9)],
    [p(5), { x: LOT.x, z: LOT.z, dist: 0.42, az: aL - 0.3, giu: 0.05 }], [p(6) - 0.01, { x: LOT.x, z: LOT.z, dist: 0.32, az: aL + 0.35, giu: 0.05 }],
    [p(6), { x: ALB.x, z: ALB.z, dist: 0.34, az: 0.2, giu: 0.04 }], [p(7) - 0.01, { x: ALB.x, z: ALB.z, dist: 0.26, az: 0.75, giu: 0.04 }],
    [p(7), C(BO, 1.5, 2.4)], [p(8) - 0.01, C(BO, 1.3, 2.75)],
    [p(8), C(BO, 1.1, 2.9)], [p(9) - 0.01, C(BO, 1.0, 3.2)],
    [p(9), H(C1, 1.25, a1 - 0.7)], [fim, H(C1, 1.0, a1 - 0.25)],   // fim = começo (loop)
  ];
  chaves = lista.sort((x, y) => x[0] - y[0]).map(([t, k]) => ({ t, k }));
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
  return dist;
}

// ---------- quadro ----------
function tabella(sel, t, ini, fim) {
  const el = $(sel);
  if (t < ini || t >= fim || R.copertina) { el.style.opacity = '0'; return; }
  mostrar(el, t, ini + 0.03, fim, 30);
  $$(`${sel} .rg`).forEach((r, i) => { const ti = ini + 0.15 + i * 0.18; if (t >= ti) pulo(r, t, ti); else r.style.opacity = '0'; });
}
function quadro(t) {
  camera(t);
  for (const a of decori.attive.values()) a.anima(t * 1000);
  velo(t, TAGLI, IMP, R.copertina);
  stampi.forEach(([el, ini, fim, rot]) => carimbo(el, t, ini, fim, rot));
  for (const e of etichette) {
    if (!e.vis(t) || R.copertina) { e.el.style.opacity = '0'; continue; }
    const pos = e.pos(), q = projetar(pos.x, pos.y, pos.z), s = ressalto(fase(t, e.ini(t), 0.32));
    e.el.style.opacity = q.ok ? '1' : '0';
    e.el.style.transform = `translate(${q.x - e.el.offsetWidth / 2}px, ${q.y - e.el.offsetHeight}px) scale(${s})`;
  }
  tabella('#vs', t, p(1), p(2));
  $('#vs .rg.oro .v').style.transform = `scale(${batida(t, E.cinque + 0.1)})`;
  tabella('#classifica', t, p(2), p(3));
  // 0 negozi
  const ct = $('#conta');
  if (t >= E.neanche - 0.3 && t < p(4) && !R.copertina) {
    mostrar(ct, t, E.neanche - 0.3, p(4), 30);
    ct.querySelector('.big').style.transform = `scale(${batida(t, E.negozio3)}) translateX(${t > E.negozio3 && t < E.negozio3 + 0.7 ? Math.sin(t * 50) * 10 : 0}px)`;
  } else ct.style.opacity = '0';
  // 12 posti liberi
  const sl = $('#slots');
  if (t >= p(4) && t < p(5) && !R.copertina) {
    mostrar(sl, t, p(4) + 0.03, p(5), 30);
    const dur = Math.max(0.6, E.liberi - E.n12 - 0.1);
    $$('#slots .gr div').forEach((d, i) => { const ti = E.n12 + (i / POSTI) * dur; if (t >= ti) pulo(d, t, ti); else d.style.opacity = '0'; });
    const ft = $('#slots .ft'); ft.style.opacity = t >= E.liberi ? '1' : '0'; ft.style.transform = `scale(${t >= E.liberi ? ressalto(fase(t, E.liberi, 0.3)) : 0.5})`;
  } else sl.style.opacity = '0';
  $('#buio').style.opacity = R.copertina ? '0' : String(t >= p(4) && t < p(5) ? 0.8 * Math.min(fase(t, p(4), 0.25), 1 - fase(t, p(5) - 0.2, 0.2)) : 0);
  // tags no mapa
  let tags = '';
  const tag = (x, y, z, txt, cor, ti, pulso) => {
    const q = projetar(x, y, z), s = ressalto(fase(t, ti, 0.3)) * (pulso ? batida(t, pulso) : 1);
    if (q.ok) tags += `<div class="tg" style="left:${q.x.toFixed(0)}px;top:${q.y.toFixed(0)}px;background:${cor};transform:translate(-50%,-100%) scale(${s.toFixed(3)})">${txt}</div>`;
  };
  if (!R.copertina) {
    if (t >= p(3) + 0.1 && t < E.neanche - 0.3) tag(BO.x, BO.hc + LOTE * 3, BO.z, '📍 BOLOGNA', '#FFC93C', p(3) + 0.1);
    if (t >= p(5) && t < p(6)) {
      const txt = t < E.pizzeria ? '☕ IL TUO BAR QUI?' : t < E.chiunque ? '🍕 LA TUA PIZZERIA QUI?' : '🏪 IL TUO NEGOZIO QUI';
      tag(LOT.x, LOT.y + LOTE * 1.1, LOT.z, txt, '#FFFFFF', p(5), t < E.pizzeria ? E.bar : t < E.chiunque ? E.pizzeria : E.chiunque);
      if (t >= E.chiunque) {
        [[-1.6, 0.4, '👀', '#FDE7B0'], [1.5, -0.3, '😍', '#DCE9FA'], [-0.6, -1.4, '👀', '#D8F3DC'], [0.9, 1.3, '🤩', '#FFD9DB'], [1.8, 0.9, '👀', '#EADCF8']].forEach(([dx, dz, em, bg], i) => {
          const ti = E.chiunque + i * 0.12; if (t < ti) return;
          const q = projetar(LOT.x + dx * LOTE, LOT.y + LOTE * 0.4, LOT.z + dz * LOTE), s = ressalto(fase(t, ti, 0.25));
          if (q.ok) tags += `<div class="av" style="left:${q.x.toFixed(0)}px;top:${q.y.toFixed(0)}px;background:${bg};transform:translate(-50%,-100%) scale(${s.toFixed(3)})">${em}</div>`;
        });
      }
    }
    if (t >= p(6) && t < p(7)) tag(ALB.x, ALB.y + LOTE * 2.2, ALB.z, '🎄 NATALE A BOLOGNA', '#D8F3DC', p(6) + 0.1, E.addobbare);
  }
  if ($('#tags').innerHTML !== tags) $('#tags').innerHTML = tags;
  // bio con link
  const bio = $('#bio');
  if (t >= p(8) && t < p(9) && !R.copertina) {
    mostrar(bio, t, p(8) + 0.03, p(9), 30);
    const lk = bio.querySelector('.lk'), on = t >= E.link + 0.1;
    lk.style.transform = `scale(${batida(t, E.link + 0.1)})`; lk.style.background = on ? '#FFC93C' : '#E3F1FF';
  } else bio.style.opacity = '0';
  const cn = $('#contatti');
  if (t >= p(9) && !R.copertina) {
    mostrar(cn, t, p(9) + 0.05, R.durata - 0.12, 30);
    $$('#contatti .r').forEach((r, i) => {
      const ti = p(9) + 0.2 + i * 0.2, evI = [E.negozio9 - 0.1, E.bologna9 + 0.15][i];
      if (t >= ti) pulo(r, t, ti); else r.style.opacity = '0';
      const em = r.querySelector('em'), ok = t >= evI + 0.1;
      em.textContent = ok ? 'INVIATO ✅' : 'INVIA'; em.style.background = ok ? '#2E9B55' : '#3FA9F5'; em.style.transform = `scale(${batida(t, evI + 0.1)})`;
    });
  } else cn.style.opacity = '0';
  const ae = $('#aereo'), ka = fase(t, E.bologna9 + 0.35, 0.5);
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
  for (let i = 0; i < 4; i++) add(0.25 + i * 0.4, 'tick', { vol: 0.24, tono: 1 + (i % 2) * 0.2 });   // relógio até domani
  add(E.pres0 - 0.04, 'stamp', { vol: 0.75 }); add(E.pres0, 'boom', { vol: 0.4 });
  TAGLI.forEach(tc => { add(tc - 0.12, 'whoosh', { vol: 0.4, dur: 0.3 }); add(tc, 'pop', { vol: 0.3, tono: 0.7 }); });
  [0, 1].forEach(i => add(p(1) + 0.15 + i * 0.18, 'pop', { vol: 0.45, tono: 1 + i * 0.1 }));
  add(E.cinque - 0.04, 'stamp', { vol: 0.85 }); add(E.cinque, 'boom', { vol: 0.45 }); add(E.cinque + 0.1, 'coin', { vol: 0.5 });
  [0, 1, 2].forEach(i => add(p(2) + 0.15 + i * 0.18, 'pop', { vol: 0.45, tono: 1 + i * 0.1 }));
  add(E.attiva, 'fuoco', { vol: 0.4 });
  add(E.neanche - 0.3, 'rullo', { dur: 0.6, vol: 0.28 }); add(E.negozio3, 'boom', { vol: 0.55 }); add(E.negozio3 + 0.02, 'stamp', { vol: 0.6 });
  const dur = Math.max(0.6, E.liberi - E.n12 - 0.1);
  for (let i = 0; i < POSTI; i++) add(E.n12 + (i / POSTI) * dur, 'pop', { vol: 0.28, tono: 0.9 + i * 0.05 });
  add(E.liberi, 'ding', { vol: 0.55, tono: 1.25 }); add(E.liberi + 0.02, 'scintilla', { vol: 0.45 });
  add(E.bar, 'pop', { vol: 0.55, tono: 1.1 }); add(E.pizzeria, 'pop', { vol: 0.55, tono: 1.25 });
  for (let i = 0; i < 5; i++) add(E.chiunque + i * 0.12, 'bolla', { vol: 0.35, tono: 1 + i * 0.1 });
  add(E.natale - 0.1, 'scintilla', { vol: 0.6 }); for (let k = 0; k < 4; k++) add(E.natale + k * 0.22, 'tick', { vol: 0.18, tono: 1.5 + (k % 2) * 0.2 });
  add(E.addobbare, 'ding', { vol: 0.5, tono: 1.4 });
  add(E.attivita - 0.04, 'stamp', { vol: 0.7 });
  add(E.link + 0.05, 'tap', { vol: 0.7 }); add(E.link + 0.12, 'notifica', { vol: 0.5 });
  [E.negozio9 - 0.1, E.bologna9 + 0.15].forEach((ti, i) => { add(ti, 'tap', { vol: 0.7 }); add(ti + 0.1, 'ding', { vol: 0.5, tono: 1.2 + i * 0.1 }); });
  add(E.bologna9 + 0.35, 'whoosh', { vol: 0.55, dur: 0.5 });
  return s.filter(x => x.t >= 0 && x.t < R.durata - 0.05).sort((a, b) => a.t - b.t);
}

async function preparar(roteiro) {
  R = roteiro; E = R.eventi;
  await Promise.all(['900 104px Nunito', '900 60px Nunito', '800 40px Nunito', '700 30px Nunito'].map(f => document.fonts.load(f)));
  await document.fonts.ready;
  citta = new Citta(mappa, D);
  decori = new Decori(D, mappa, citta, null);
  const casa = c0 => { const c = D.porConta.get(c0); if (!c) throw new Error(`@${c0} não está no mapa`); const pos = citta.posCasa(c); const h = ALTURA_NIVEL[c.livello] * LOTE; return { casa: c, pos, h, d: 0.3 + h * 3.4 }; };
  C1 = casa(R.primo); P = casa(D.snap.cariche.presidente.conta);
  decori.disegna(C1.casa, decori.unisci(C1.casa.conta, { squadra: null, extra: new Set() }));
  BO = D.luoghi[C1.casa.luogo];
  if (BO.nome !== R.citta) throw new Error(`Camillo não está em ${R.citta}`);
  const dc = citta.dadosCidade(BO); BO.hc = dc.hc;
  const n = BO.lotti, q = posLote(n);
  LOT = { x: BO.x + q.x, z: BO.z + q.z, y: BO.hc, rot: q.rot };
  ALB = { x: BO.x - LOTE, z: BO.z, y: BO.hc };
  // classifica città: somma dei punti della settimana
  const pc = new Map(); for (const c of D.casas) pc.set(c.luogo, (pc.get(c.luogo) ?? 0) + c.sett);
  const top = [...pc].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const nNeg = (BO.commerci ?? []).filter(c => c.prodotto !== 'cartellone').length;
  $('#conta .big').textContent = String(nNeg);
  $('#slots .gr').innerHTML = Array.from({ length: POSTI }, () => '<div>?</div>').join('');
  const cid = o => D.luoghi[o.casa.luogo].nome;
  $('#vs').insertAdjacentHTML('beforeend', [['🥇', 'Camillo', cid(C1), C1.casa.sett, 'oro'], ['👑', 'Il Presidente', cid(P), P.casa.sett, 'giu']]
    .map(([m, nm, sub, v, cls]) => `<div class="rg ${cls}"><b>${m}</b><div class="n">${esc(nm)}<small>📍 ${esc(sub)}</small></div><div class="v">${num(v)}</div></div>`).join(''));
  $('#classifica').insertAdjacentHTML('beforeend', top.map(([li, v], i) => `<div class="rg ${D.luoghi[li] === BO ? 'oro' : ''}"><b>${['🥇', '🥈', '🥉'][i]}</b><div class="n">${esc(D.luoghi[li].nome)}</div><div class="v">${num(v)}</div></div>`).join(''));
  TAGLI = [p(1), p(2), p(3), p(4), p(5), p(6), p(7), p(9)];
  IMP = [E.cinque, E.negozio3];
  stampi = criaCarimbi([
    ['⏰ DOMANI <span class="g">ORE 21</span>', 230, 120, 0, E.pres0 - 0.1, -3],
    ['👑 BOLOGNA<br><span class="g">PRESIDENTE?</span>', 230, 110, E.pres0 - 0.05, p(1), 3],
    ['😱 <span class="r">×5</span>', 1000, 170, E.cinque - 0.05, p(2), 3],
    ['👀 LO VEDONO<br><span class="g">TUTTI</span>', 230, 110, E.vede - 0.05, p(6), -3],
    ['🎄 A NATALE<br><span class="g">SI ADDOBBA</span>', 230, 110, E.natale - 0.1, p(7), 3],
    ['🏪 HAI UN\'ATTIVITÀ<br><span class="g">A BOLOGNA?</span>', 230, 100, E.attivita - 0.05, p(8), -3],
  ]);
  const novaEt = (html, cls) => { const el = document.createElement('div'); el.className = cls; el.innerHTML = html; $('#etichette').appendChild(el); return el; };
  const topo = (o, extra = 0.5) => () => ({ x: o.pos.x, y: o.pos.y + o.h + LOTE * extra, z: o.pos.z });
  const janelas = (...js) => ({ vis: t => js.some(([a, b]) => t >= a && t < b), ini: t => (js.find(([a, b]) => t >= a && t < b) ?? js[0])[0] });
  etichette.push({ el: novaEt(`<div class="box"><b>🥇 @${esc(R.primo)}</b><small>📍 BOLOGNA</small></div><div class="freccia"></div>`, 'cartello'), pos: () => ({ x: C1.pos.x, y: C1.pos.y + C1.h * 0.62, z: C1.pos.z }), ...janelas([E.bologna0, p(1)], [p(9) + 1.2, R.durata + 1]) });
  toques = [[E.link + 0.05, () => centro($('#bio .lk'))], [E.negozio9 - 0.1, () => centro($('#contatti .r em'))], [E.bologna9 + 0.15, () => centro($$('#contatti .r em')[1])]];
  montarChaves();
  copertina(R, ['#stampi', '#etichette', '#fisso', '#tocco', '#conta', '#vs', '#classifica', '#slots', '#bio', '#contatti', '#aereo', '#tags', '#buio']);
  console.log(`dati ${D.snap.dati_fino} · Bologna ${BO.casas.length} case, ${nNeg} negozi, lotti ${BO.lotti} (liberi ${liberiDi(BO)}) · Camillo ${C1.casa.sett} vs Pres ${P.casa.conta} ${P.casa.sett} (×${(C1.casa.sett / Math.max(1, P.casa.sett)).toFixed(2)}) · top ${top.map(([li, v]) => D.luoghi[li].nome + ' ' + v).join(', ')}`);
  quadro(0);
  return { durata: R.durata, fps: 30 };
}

iniciar().catch(e => console.error('erro ao carregar', e));
