// Cidades 3D: quadras em espiral ao redor da piazza, casas por nível e prédios especiais.
// Só as cidades perto da câmera entram nos InstancedMesh (atualizado quando a câmera anda).
import * as THREE from 'three';
import { geometriaCasa, geometriaEspecial, ALTURA_NIVEL, Construtor, PLACCA, CARTELLONE, MAXI, geometriaFaccia, geometriaLuminaria, stileRegione, geometriaFinestre, geometriaLampione, geometriaLuceLampione, geometriaZucca, geometriaZuccaLuce } from './modelli.js';
import { REGOLE, nataleAttivo, halloweenAttivo } from './regole.js';
import { conNeve, Nevicata } from './neve.js';
import { texturaVendita, texturaLavori, texturaPubblicita, texturaCartellone, texturaSponsor, carregarImagem, fontePronta } from './insegne.js';
import { creaNegozio3D } from './negozio3d.js';
import { sogliaDi, slotDi } from './traguardi.js';

export const LOTE = 0.05, RUA = 0.035;                 // km
export const QW = 4 * LOTE + RUA, QH = 2 * LOTE + RUA; // quadra: 4 x 2 lotes + meia rua de cada lado
export const DIST_CIDADE = 32;                          // abaixo disso (km) a cidade aparece
const CALCADA = 0.006;                                  // largura da calçada (km)

// ordem das quadras: da piazza para fora
const ORDEM = (() => {
  const a = [];
  for (let j = -48; j <= 48; j++) for (let i = -30; i <= 30; i++) a.push([i, j, Math.hypot(i * QW, j * QH), Math.atan2(j, i)]);
  a.sort((p, q) => p[2] - q[2] || p[3] - q[3]);
  return a.map(p => [p[0], p[1]]);
})();
const RANK_OSPEDALE = 60, RANK_STADIO = 120;
const papel = r => {
  const [i, j] = ORDEM[r];
  if (r === 0) return 'piazza';
  if (i === 0 && j === -1) return 'chiesa';
  if (r === RANK_OSPEDALE) return 'ospedale';
  if (r === RANK_STADIO) return 'stadio';
  if (r >= 7 && (r - 7) % 9 === 0) return 'palazzina';
  return 'case';
};
const BLOCOS_CASAS = ORDEM.map((_, r) => r).filter(r => papel(r) === 'case');
const palazzinaN = r => (r - 7) / 9;

// centro da quadra de um prédio de traguardo numa cidade (câmera dos reels); 'fontana' fica na piazza
export function posEdificio(l, tipo) {
  for (let r = 0; r < 200; r++) {
    const p = papel(r), t = p === 'palazzina' ? slotDi(palazzinaN(r))[0] : p === 'piazza' ? 'fontana' : p;
    if (t === tipo) { const [i, j] = ORDEM[r]; return { x: l.x + i * QW, z: l.z + j * QH }; }
  }
  return null;
}

// posição local (em km, relativa à piazza) e rotação do lote n
export function posLote(n) {
  const [i, j] = ORDEM[BLOCOS_CASAS[Math.floor(n / 8)]], s = n % 8, linha = s < 4 ? 0 : 1, col = s % 4;
  return { x: i * QW + (col - 1.5) * LOTE, z: j * QH + (linha - 0.5) * LOTE, rot: linha === 0 ? Math.PI : 0 };
}

const hash = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); };
const variante = s => hash(s) % 3;

// vegetação em volta das cidades: mistura de espécies por região (códigos ISTAT das regiões)
const ALBERI = ['pino', 'cipresso', 'ulivo', 'abete', 'quercia', 'palma'];
const MIX = {
  alpi: { abete: 0.7, quercia: 0.3 },
  nord: { quercia: 0.6, abete: 0.15, cipresso: 0.15, pino: 0.1 },
  liguria: { ulivo: 0.4, pino: 0.3, quercia: 0.3 },
  centro: { cipresso: 0.3, ulivo: 0.35, pino: 0.2, quercia: 0.15 },
  sud: { ulivo: 0.5, pino: 0.25, quercia: 0.15, cipresso: 0.1 },
  isole: { ulivo: 0.4, pino: 0.25, palma: 0.2, quercia: 0.15 },
};
const zonaDi = cod => (['02', '04'].includes(cod) ? 'alpi' : ['01', '03', '05', '06', '08'].includes(cod) ? 'nord' : cod === '07' ? 'liguria'
  : ['09', '10', '11', '12'].includes(cod) ? 'centro' : ['19', '20'].includes(cod) ? 'isole' : 'sud');
const casuale = seme => () => { seme |= 0; seme = (seme + 0x6D2B79F5) | 0; let t = Math.imul(seme ^ (seme >>> 15), 1 | seme); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// lotes desenhados depois da última casa: livres (convite) e, nas cidades maiores, o outdoor
export const liberiDi = l => REGOLE.lotti_liberi;
export const temCartellone = l => l.case >= REGOLE.cartellone_da;
const extraLotti = l => liberiDi(l) + (temCartellone(l) ? 1 : 0);
// lote livre n: "lavori in corso" em 1 de cada 3, "in vendita" nos outros (fixo enquanto o lote estiver livre)
export const tipoLibero = (l, n) => (hash(`${l.comune.istat}:${n}`) % 3 === 0 ? 'lavori' : 'vendita');

// ---------- geometrias do chão ----------
function geometriaCela(piazza) {
  const b = new Construtor();
  b.quad(QW, QH, 0, 0, 0, '#8C95A1');
  b.quad(QW - RUA + 2 * CALCADA, QH - RUA + 2 * CALCADA, 0, 0.0004, 0, '#E4E1DA');
  b.quad(QW - RUA, QH - RUA, 0, 0.0007, 0, piazza ? '#E9DDC1' : '#B6DC8F');
  if (piazza) b.quad(QW - RUA - 0.03, QH - RUA - 0.03, 0, 0.0009, 0, '#F1E8D3');
  for (const x of [-QW / 4, QW / 4]) b.quad(0.032, 0.0035, x, 0.0003, -QH / 2, '#FFFFFF');
  b.quad(0.0035, 0.032, -QW / 2, 0.0003, 0, '#FFFFFF');
  return b.geometria();
}
function geometriaBorda() {
  // parede vertical de largura 1 e altura 1 (para baixo), virada para +z; grama no topo, terra embaixo
  const g = new THREE.BufferGeometry();
  const p = [-0.5, 0, 0, -0.5, -1, 0, 0.5, -1, 0, -0.5, 0, 0, 0.5, -1, 0, 0.5, 0, 0];
  const topo = new THREE.Color('#7FB55C'), base = new THREE.Color('#9A7650');
  const c = [];
  for (let i = 0; i < 6; i++) { const t = p[i * 3 + 1] === 0 ? topo : base; c.push(t.r, t.g, t.b); }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(c), 3));
  g.computeVertexNormals();
  return g;
}

// largura do barranco para uma queda d (km): rampa de ~25°, no máximo 900 m
export const larguraScarpata = d => Math.min(0.9, Math.max(0, d) * 2.2);
export const SCARPATA_MIN = 0.015;   // queda abaixo disso (≈5 m reais): sem barranco, a borda baixa basta

// InstancedMesh que cresce sob demanda
class Camada {
  constructor(grupo, geo, mat, nome) { this.grupo = grupo; this.geo = geo; this.mat = mat; this.nome = nome; this.cap = 0; this.mesh = null; this.n = 0; this.buf = null; }
  iniciar() { this.n = 0; }
  push(arr) {
    if (!this.buf || this.n + arr.length / 16 > this.buf.length / 16) {
      const novo = new Float32Array(Math.max(64, (this.n + arr.length / 16) * 2) * 16);
      if (this.buf) novo.set(this.buf.subarray(0, this.n * 16));
      this.buf = novo;
    }
    this.buf.set(arr, this.n * 16);
    this.n += arr.length / 16;
  }
  finalizar() {
    if (this.n > this.cap) {
      if (this.mesh) { this.grupo.remove(this.mesh); this.mesh.dispose(); }
      this.cap = Math.ceil(this.n * 1.5);
      this.mesh = new THREE.InstancedMesh(this.geo, this.mat, this.cap);
      this.mesh.frustumCulled = false;
      this.mesh.name = this.nome;
      this.grupo.add(this.mesh);
    }
    if (!this.mesh) return;
    this.mesh.instanceMatrix.array.set(this.buf ? this.buf.subarray(0, this.n * 16) : []);
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0);
function matriz(x, y, z, rot, sx, sy = sx, sz = sx) {
  _q.setFromAxisAngle(_y, rot); _p.set(x, y, z); _s.set(sx, sy, sz);
  return _m.compose(_p, _q, _s).elements;
}

export class Citta {
  constructor(mappa, D) {
    this.mappa = mappa;
    this.D = D;
    this.grupo = new THREE.Group();
    mappa.scene.add(this.grupo);
    this.cache = new Map();
    this.nascoste = new Set();   // contas cuja casa não entra no InstancedMesh (casas decoradas, ver decori.js)
    this.perto = [];
    this.ultimo = null;
    const matChao = new THREE.MeshLambertMaterial({ vertexColors: true });
    // Natal: casas, prédios e árvores com neve em cima (neve.js); o chão das quadras fica como está (ruas visíveis)
    this.natale = nataleAttivo();
    const mat = this.natale ? conNeve(matChao) : matChao;
    if (this.natale) this.nevicata = new Nevicata(mappa);
    const brilho = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.mat = mat;
    this.matScarpata = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const add = (nome, geo, m = mat) => new Camada(this.grupo, geo, m, nome);
    this.camadas = {
      cela: add('cela', geometriaCela(false), matChao),
      celaP: add('celaP', geometriaCela(true), matChao),
      borda: add('borda', geometriaBorda(), matChao),
      fiamma: add('fiamma', geometriaEspecial('fiamma'), brilho),
    };
    for (const t of ['piazza', 'bandiera', 'fontana', 'chiesa', 'palazzina', 'scuola', 'stazione', 'campo', 'ospedale', 'stadio', 'parco', 'liberoV', 'liberoL', 'cartellone']) this.camadas[t] = add(t, geometriaEspecial(t));
    // noite: janelas acesas, lâmpadas dos postes (grupo à parte, visível só à noite; luz "aditiva" que brilha)
    this.grupoNotte = new THREE.Group();
    this.grupoNotte.visible = false;
    this.grupo.add(this.grupoNotte);
    const matNotte = new THREE.MeshBasicMaterial({ vertexColors: true });
    const matAlone = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const addNotte = (nome, geo, m = matNotte) => new Camada(this.grupoNotte, geo, m, nome);
    this.halloween = halloweenAttivo();
    if (this.halloween) {
      this.camadas.zucca = add('zucca', geometriaZucca('casa'));
      this.camadas.zuccaP = add('zuccaP', geometriaZucca('piazza'));
      this.camadas.zuccaL = addNotte('zuccaL', geometriaZuccaLuce('casa'));
      this.camadas.zuccaPL = addNotte('zuccaPL', geometriaZuccaLuce('piazza'));
    }
    this.camadas.lampione = add('lampione', geometriaLampione());
    this.camadas.lampLuce = addNotte('lampLuce', geometriaLuceLampione(), matAlone);
    // casas: camada por nível, variante de cor e estilo regional, criada só quando aparece uma ("c<nível>_<var>_<estilo>");
    // janelas acesas: "f<nível>_<estilo>" (camada vazia quando a casa não tem janelas)
    const VAZIA = new THREE.BufferGeometry();
    this.novaCamada = k => {
      const f = k.match(/^f(\d+)_(\w+)$/);
      if (f) return (this.camadas[k] = addNotte(k, geometriaFinestre(+f[1], f[2]) ?? VAZIA));
      const [, n, v, s] = k.match(/^c(\d+)_(\d)_(\w+)$/);
      return (this.camadas[k] = add(k, geometriaCasa(+n, +v, s)));
    };
    // faces com texto (redesenhadas quando a fonte do site carrega)
    const faces = { facciaV: [PLACCA, texturaVendita, 0.011], facciaL: [PLACCA, texturaLavori, 0.011], facciaP: [CARTELLONE, texturaPubblicita, 0.02] };
    for (const [k, [p, tex, dz]] of Object.entries(faces)) this.camadas[k] = add(k, geometriaFaccia(p, dz), new THREE.MeshBasicMaterial({ map: tex() }));
    fontePronta.then(() => {
      for (const [k, [, tex]] of Object.entries(faces)) { const m = this.camadas[k].mat; m.map.dispose(); m.map = tex(); m.needsUpdate = true; }
      mappa.sujo = true;
    });
    // Natal: árvore na piazza e luminárias nas ruas do centro
    if (this.natale) {
      const lum = geometriaLuminaria(RUA / LOTE + 0.12);
      Object.assign(this.camadas, {
        albero: add('albero', geometriaEspecial('alberoNatale')),
        stella: add('stella', geometriaEspecial('stellaNatale'), brilho),
        lumPali: add('lumPali', lum.postes),
        lumLuci: add('lumLuci', lum.luci, brilho),
      });
      for (const n of [1, 2, 3]) this.camadas[`regali${n}`] = add(`regali${n}`, geometriaEspecial(`regali${n}`));
    }
    // "Piazza degli sponsor": telão em toda piazza com o Sponsor del mese (vários = rodízio de 8 s); sem sponsor = convite
    const matMaxi = new THREE.MeshBasicMaterial({ map: texturaSponsor(null, null) });
    this.camadas.maxi = add('maxi', geometriaEspecial('maxischermo'));
    this.camadas.maxiF = add('maxiF', geometriaFaccia(MAXI, 0.02), matMaxi);
    const sps = D.sponsor ?? [];
    this.sponsorAtual = sps[0] ?? null;
    const pintarMaxi = async k => {
      const sp = sps[k % sps.length] ?? null, logo = sp?.logo ? await carregarImagem(sp.logo) : null;
      await fontePronta;
      matMaxi.map.dispose(); matMaxi.map = texturaSponsor(sp, logo); matMaxi.needsUpdate = true;
      this.sponsorAtual = sp; mappa.sujo = true;
    };
    pintarMaxi(0);
    if (sps.length > 1) { let k = 0; setInterval(() => pintarMaxi(++k), 8000); }
    for (const t of ALBERI) this.camadas[`alb_${t}`] = add(`alb_${t}`, geometriaEspecial(t));
    // anel de destaque da casa selecionada
    this.anello = new THREE.Mesh(geometriaEspecial('anello'), brilho);
    this.anello.visible = false;
    this.grupo.add(this.anello);
    // lojas e outdoors comprados: malhas próprias (poucas), por cidade
    this.extras = new THREE.Group();
    this.grupo.add(this.extras);
    this.chamas = [];
    mappa.aoMover.push(() => this.atualizar());
    mappa.aoFrame.push(t => this.animar(t));
    // altura do alvo da câmera: chão da cidade quando perto
    mappa.alturaAlvo = (x, z, dist) => {
      const h = mappa.altura(x, z);
      if (dist > DIST_CIDADE) return h;
      const c = this.cidadeEm(x, z);
      return c ? Math.max(h, this.dadosCidade(c).hc) : h;
    };
  }

  cidadeEm(x, z) {
    let melhor = null, md = Infinity;
    for (const l of this.D.luoghi) {
      const d = Math.hypot(l.x - x, l.z - z);
      if (d < md && d < this.raioCidade(l) + 0.3) { md = d; melhor = l; }
    }
    return melhor;
  }
  // quadras desenhadas da cidade, como [i, j] (passeggio.js: onde dá para andar)
  quadreDi(l) { const u = this.ultimoBloco(l), out = []; for (let r = 0; r <= u; r++) out.push(ORDEM[r]); return out; }
  // última quadra desenhada: a das casas mais os lotes livres e o outdoor
  ultimoBloco(l) { return BLOCOS_CASAS[Math.floor(Math.max(0, l.lotti + extraLotti(l) - 1) / 8)]; }
  raioCidade(l) {
    if (l._raio) return l._raio;
    const [i, j] = ORDEM[this.ultimoBloco(l)];
    return (l._raio = Math.hypot(i * QW, j * QH) + QW);
  }

  // monta (uma vez) as matrizes de instância de uma cidade
  dadosCidade(l) {
    let c = this.cache.get(l.id);
    if (c) return c;
    const mp = this.mappa, ultimo = this.ultimoBloco(l);
    const raio = this.raioCidade(l);
    let hmax = -Infinity, hmin = Infinity;
    for (let a = -1; a <= 1; a += 0.5) for (let b = -1; b <= 1; b += 0.5) {
      const h = mp.altura(l.x + a * raio, l.z + b * raio);
      hmax = Math.max(hmax, h); hmin = Math.min(hmin, h);
    }
    const hc = hmax + 0.004;
    const bordi = [];
    c = { hc, raio, partes: {}, casas: [], alvos: [], extras: null, bordi };
    const push = (k, el) => { (c.partes[k] ??= []).push(...el); };
    const usados = new Set();
    for (let r = 0; r <= ultimo; r++) usados.add(ORDEM[r].join(','));
    const prof = hc - hmin + 0.03;
    for (let r = 0; r <= ultimo; r++) {
      const [i, j] = ORDEM[r], cx = l.x + i * QW, cz = l.z + j * QH, p = papel(r);
      push(p === 'piazza' ? 'celaP' : 'cela', matriz(cx, hc, cz, 0, 1));
      // poste de luz em dois cantos da quadra, na calçada, com o braço virado para o cruzamento
      for (const [sx, sz, a] of [[-1, -1, 3 * Math.PI / 4], [1, 1, -Math.PI / 4]]) {
        const lm = matriz(cx + sx * ((QW - RUA) / 2 + CALCADA / 2), hc + 0.0005, cz + sz * ((QH - RUA) / 2 + CALCADA / 2), a, LOTE);
        push('lampione', lm); push('lampLuce', lm);
      }
      // bordas do platô: parede vertical + a lista para o barranco (com as pontas que são canto para fora)
      const livre = (a, b) => !usados.has(`${a},${b}`);
      if (livre(i, j + 1)) { push('borda', matriz(cx, hc, cz + QH / 2, 0, QW, prof, 1)); bordi.push([cx - QW / 2, cz + QH / 2, cx + QW / 2, cz + QH / 2, 0, 1, livre(i - 1, j), livre(i + 1, j)]); }
      if (livre(i, j - 1)) { push('borda', matriz(cx, hc, cz - QH / 2, Math.PI, QW, prof, 1)); bordi.push([cx - QW / 2, cz - QH / 2, cx + QW / 2, cz - QH / 2, 0, -1, livre(i - 1, j), livre(i + 1, j)]); }
      if (livre(i + 1, j)) { push('borda', matriz(cx + QW / 2, hc, cz, Math.PI / 2, QH, prof, 1)); bordi.push([cx + QW / 2, cz - QH / 2, cx + QW / 2, cz + QH / 2, 1, 0, livre(i, j - 1), livre(i, j + 1)]); }
      if (livre(i - 1, j)) { push('borda', matriz(cx - QW / 2, hc, cz, -Math.PI / 2, QH, prof, 1)); bordi.push([cx - QW / 2, cz - QH / 2, cx - QW / 2, cz + QH / 2, -1, 0, livre(i, j - 1), livre(i, j + 1)]); }
      const esp = (t) => push(t, matriz(cx, hc + 0.001, cz, 0, LOTE));
      if (p === 'piazza') {
        esp(l.case >= sogliaDi('fontana') ? 'fontana' : 'piazza'); push('bandiera', matriz(cx + 1.45 * LOTE, hc + 0.001, cz + 0.55 * LOTE, 0, LOTE));
        const mx = matriz(cx, hc + 0.001, cz - 1.08 * LOTE, 0, LOTE); push('maxi', mx); push('maxiF', mx);
        c.alvos.push({ tipo: 'sponsor', x: cx, z: cz - 1.08 * LOTE, y: hc, h: 1.15, r: 0.7, luogo: l });
        if (this.halloween) { const mz = matriz(cx, hc + 0.001, cz, 0, LOTE); push('zuccaP', mz); push('zuccaPL', mz); }
      }
      else if (p === 'chiesa') esp(l.case >= sogliaDi('chiesa') ? 'chiesa' : 'parco');
      else if (p === 'palazzina') { const [t, s] = slotDi(palazzinaN(r)); esp(l.case >= s ? t : 'parco'); }
      else if (p === 'ospedale') esp(l.case >= sogliaDi('ospedale') ? 'ospedale' : 'parco');
      else if (p === 'stadio') esp(l.case >= sogliaDi('stadio') ? 'stadio' : 'parco');
      // Natal: árvore na piazza; luminárias nas ruas da piazza e das quadras em volta
      if (this.natale) {
        // "L'albero della tua città": cresce com os pontos da semana da cidade (l.albero 0..1, a 1ª d'Italia = 1)
        if (p === 'piazza') {
          // escala uniforme (esticar só a altura deixava a árvore toda branca de neve); maior = mais para o canto
          const k = l.albero ?? 0, s = LOTE * (1 + 1.4 * k), ax = cx - LOTE * (1 + 0.55 * k);
          push('albero', matriz(ax, hc + 0.001, cz, 0, s));
          push('stella', matriz(ax, hc + 0.001, cz, 0, s));
        }
        if (r <= 8) {
          for (const s of [-1, 1]) for (const k of ['lumPali', 'lumLuci']) push(k, matriz(cx + s * QW / 4, hc + 0.0009, cz - QH / 2, Math.PI / 2, LOTE));
          for (const k of ['lumPali', 'lumLuci']) push(k, matriz(cx - QW / 2, hc + 0.0009, cz, 0, LOTE));
        }
      }
    }
    const stile = stileRegione(l.regione.cod);
    for (const ci of l.casas) {
      const casa = this.D.casas[ci], q = posLote(casa.lote);
      const x = l.x + q.x, z = l.z + q.z;
      casa.x = x; casa.z = z; casa.y = hc;
      const m = matriz(x, hc + 0.0009, z, q.rot, LOTE);
      if (!this.nascoste.has(casa.conta)) push(`c${casa.livello}_${variante(casa.conta)}_${stile}`, m);   // decorada: desenhada por decori.js
      push(`f${casa.livello}_${stile}`, m);
      if (this.halloween) { push('zucca', m); push('zuccaL', m); }
      if (this.natale && casa.regali) push(`regali${Math.min(3, casa.regali.n)}`, m);   // "Regalo sotto l'albero"
      c.casas.push(ci);
    }
    // lotes livres depois da última casa (só desenho) e o outdoor à venda
    const nl = liberiDi(l);
    for (let k = 0; k < extraLotti(l); k++) {
      const n = l.lotti + k, q = posLote(n), x = l.x + q.x, z = l.z + q.z;
      if (k < nl) {
        const t = tipoLibero(l, n), m = matriz(x, hc + 0.0009, z, q.rot, LOTE);
        push(t === 'lavori' ? 'liberoL' : 'liberoV', m); push(t === 'lavori' ? 'facciaL' : 'facciaV', m);
        c.alvos.push({ tipo: 'lotto', x, z, y: hc, h: 0.55, r: 0.46, luogo: l, ordem: k, stato: t });
      } else {
        const m = matriz(x, hc + 0.0009, z, q.rot, LOTE);
        push('cartellone', m); push('facciaP', m);
        c.alvos.push({ tipo: 'pubblicita', x, z, y: hc, h: 0.95, r: 0.5, luogo: l, rot: q.rot });
      }
    }
    // comércios aprovados: cada um ocupa o lote que o motor reservou
    for (const cm of l.commerci ?? []) {
      const q = posLote(cm.lote), x = l.x + q.x, z = l.z + q.z;
      cm.x = x; cm.z = z; cm.y = hc; cm.rot = q.rot;   // rot: para a câmera olhar a fachada
      if (cm.prodotto === 'cartellone') push('cartellone', matriz(x, hc + 0.0009, z, q.rot, LOTE));
      c.alvos.push({ tipo: 'commercio', x, z, y: hc, h: cm.prodotto === 'cartellone' ? 0.95 : 0.66, r: 0.5, commercio: cm, rot: q.rot });
    }
    for (const k of Object.keys(c.partes)) c.partes[k] = new Float32Array(c.partes[k]);
    c.alberi = this.alberiCidade(l, usados, hc);
    this.cache.set(l.id, c);
    return c;
  }

  // barranco em volta do platô: em encosta o chão da cidade fica na altura do ponto mais alto e, do lado de baixo,
  // a parede vertical virava um paredão (litoral da Ligúria, Costiera, vales dos Alpes); a rampa desce até o terreno
  scarpataCidade(l) {
    const c = this.dadosCidade(l);
    if (c.scarpata !== undefined) return c.scarpata;
    const mp = this.mappa, hc = c.hc, N = 6, pos = [], cor = [];
    const topo = new THREE.Color('#7FB55C'), basso = new THREE.Color('#5F8F45');
    let fundo = 0;
    for (const [x0, z0, x1, z1, nx, nz, abreIni, abreFim] of c.bordi) {
      const tx = x1 - x0, tz = z1 - z0, L = Math.hypot(tx, tz), ux = tx / L, uz = tz / L, P = [];
      for (let k = 0; k <= N; k++) {
        const px = x0 + tx * k / N, pz = z0 + tz * k / N, d = Math.max(0, hc - mp.altura(px, pz)), w = larguraScarpata(d);
        // pontas em leque só nos cantos para fora: cobrem o vão entre as rampas de duas bordas
        const lado = k === 0 && abreIni ? -1 : k === N && abreFim ? 1 : 0;
        const ox = px + (nx + ux * lado) * w, oz = pz + (nz + uz * lado) * w;
        P.push([px, hc, pz, ox, mp.altura(ox, oz) - 0.002, oz]);
        fundo = Math.max(fundo, d);
      }
      for (let k = 0; k < N; k++) {
        const a = P[k], b = P[k + 1];
        for (const [v, cima] of [[a, 1], [a, 0], [b, 1], [b, 1], [a, 0], [b, 0]]) {
          pos.push(...(cima ? v.slice(0, 3) : v.slice(3)));
          const t = cima ? topo : basso; cor.push(t.r, t.g, t.b);
        }
      }
    }
    if (fundo < SCARPATA_MIN) return (c.scarpata = null);   // cidade plana: só a borda baixa de sempre
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cor), 3));
    g.computeVertexNormals();
    return (c.scarpata = new THREE.Mesh(g, this.matScarpata));
  }

  // bosque em volta da cidade: começa colado nas quadras (inclusive nos cantos entre elas) e rareia para fora;
  // fora do mar e sempre igual para a mesma cidade
  alberiCidade(l, usados, hc) {
    const mp = this.mappa, rnd = casuale(hash(l.comune.istat)), mix = MIX[zonaDi(l.regione.cod)];
    let rCity = 0;
    for (const k of usados) { const [i, j] = k.split(',').map(Number); rCity = Math.max(rCity, Math.hypot((Math.abs(i) + 0.5) * QW, (Math.abs(j) + 0.5) * QH)); }
    const tipos = Object.entries(mix), rOut = rCity + 0.3 + rCity * 0.25, out = {};
    const quadre = [...usados].map(k => k.split(',').map(Number));
    const N = Math.round(Math.min(3200, Math.PI * rOut * rOut * 650));   // tentativas (~650 por km², antes de rarear)
    for (let k = 0; k < N; k++) {
      const a = rnd() * Math.PI * 2, r = rOut * Math.sqrt(rnd());
      const x = l.x + Math.cos(a) * r, z = l.z + Math.sin(a) * r;
      if (usados.has(`${Math.round((x - l.x) / QW)},${Math.round((z - l.z) / QH)}`)) continue;   // dentro da cidade
      if (rnd() > Math.exp(-Math.max(0, r - rCity * 0.8) / 0.22)) continue;                       // rareia longe das casas
      let h = mp.altura(x, z);
      if (h < 0.002) continue;                       // mar
      // no barranco (cidade em encosta): a árvore fica em cima da rampa, não enterrada nela
      if (hc - h > SCARPATA_MIN) {
        const w = larguraScarpata(hc - h);
        let fora = Infinity;
        for (const [i, j] of quadre) fora = Math.min(fora, Math.hypot(Math.max(0, Math.abs(x - l.x - i * QW) - QW / 2), Math.max(0, Math.abs(z - l.z - j * QH) - QH / 2)));
        if (fora < w) h = Math.max(h, hc - (hc - h) * fora / w);
      }
      let u = rnd(), tipo = tipos[0][0];
      for (const [t, p] of tipos) { if (u < p) { tipo = t; break; } u -= p; }
      (out[tipo] ??= []).push(...matriz(x, h, z, rnd() * 6.28, LOTE * (0.85 + rnd() * 0.6)));
    }
    for (const t of Object.keys(out)) out[t] = new Float32Array(out[t]);
    return out;
  }

  // anel vermelho embaixo da casa selecionada (null apaga)
  evidenzia(casa) {
    this.casaEvid = casa ?? null;
    if (casa) { this.posCasa(casa); this.anello.position.set(casa.x, casa.y + 0.0012, casa.z); this.anello.scale.setScalar(LOTE * 1.15); }
    this.anello.visible = !!casa;
    this.mappa.sujo = true;
  }

  // malhas próprias dos comércios de uma cidade (letreiro com nome, cor e logo)
  extrasCidade(l) {
    const c = this.dadosCidade(l);
    if (c.extras || !l.commerci?.length) return c.extras;
    const g = c.extras = new THREE.Group(), y = c.hc + 0.0009;
    for (const a of c.alvos) {
      if (a.tipo !== 'commercio') continue;
      const cm = a.commercio, m = new THREE.Matrix4().fromArray(matriz(a.x, y, a.z, a.rot, LOTE));
      let peca;
      if (cm.prodotto === 'cartellone') {
        peca = new THREE.Mesh(geometriaFaccia(CARTELLONE, 0.02), new THREE.MeshBasicMaterial());
        const pintar = logo => { peca.material.map?.dispose(); peca.material.map = texturaCartellone(cm.nome, cm.testo, cm.colore, logo); peca.material.needsUpdate = true; this.mappa.sujo = true; };
        pintar(null);
        Promise.all([carregarImagem(cm.logo), fontePronta]).then(([logo]) => pintar(logo));
      } else peca = creaNegozio3D(cm, { aoMudar: () => { this.mappa.sujo = true; }, material: this.mat });
      peca.matrixAutoUpdate = false; peca.matrix.copy(m); g.add(peca);
    }
    return g;
  }

  atualizar(forcar = false) {
    const mp = this.mappa, vis = mp.dist < DIST_CIDADE;
    this.grupo.visible = vis;
    if (!vis) { this.perto = []; this.chamas = []; mp.animando = 0; return; }
    const R = Math.max(2.5, mp.dist * 2.4);
    const u = this.ultimo;
    if (!forcar && u && Math.hypot(u.x - mp.alvo.x, u.z - mp.alvo.z) < R * 0.25 && mp.dist / u.d < 1.3 && u.d / mp.dist < 1.3) return;
    this.ultimo = { x: mp.alvo.x, z: mp.alvo.z, d: mp.dist };
    this.preencher(mp.alvo.x, mp.alvo.z, R);
    mp.animando = this.chamas.length ? 1 : 0;
    mp.sujo = true;
  }

  // coloca nos InstancedMesh as cidades a até R km de (cx, cz)
  preencher(cx, cz, R) {
    for (const c of Object.values(this.camadas)) c.iniciar();
    this.perto = [];
    this.chamas = [];
    this.extras.clear();
    const agora = Date.now() / 1000;
    for (const l of this.D.luoghi) {
      if (Math.hypot(l.x - cx, l.z - cz) - this.raioCidade(l) > R) continue;
      const c = this.dadosCidade(l);
      this.perto.push(l);
      for (const [k, arr] of Object.entries(c.partes)) if (arr.length) (this.camadas[k] ?? this.novaCamada(k)).push(arr);
      // árvores só de perto (são muitas): cidades a poucos km do centro da tela
      if (this.mappa.dist < 9 && Math.hypot(l.x - cx, l.z - cz) - c.raio < Math.max(2.5, this.mappa.dist * 1.6))
        for (const [t, arr] of Object.entries(c.alberi)) this.camadas[`alb_${t}`].push(arr);
      for (const ci of c.casas) { const casa = this.D.casas[ci]; if (casa.fiamme > agora) this.chamas.push(casa); }
      const ex = this.extrasCidade(l);
      if (ex) this.extras.add(ex);
      const sc = this.scarpataCidade(l);
      if (sc) this.extras.add(sc);
    }
    for (const c of Object.values(this.camadas)) c.finalizar();
  }

  animar(t) {
    if (this.grupoNotte.visible !== !!this.mappa.notte) this.grupoNotte.visible = !!this.mappa.notte;
    if (!this.chamas.length) return;
    const cam = this.camadas.fiamma;
    cam.iniciar();
    for (const casa of this.chamas) {
      const s = 1 + Math.sin(t * 0.012 + casa.i) * 0.18;
      const topo = casa.y + ALTURA_NIVEL[casa.livello] * LOTE * 0.92;
      cam.push(matriz(casa.x, topo, casa.z, t * 0.002 + casa.i, LOTE * 0.9, LOTE * 0.9 * s, LOTE * 0.9));
    }
    cam.finalizar();
  }

  // clique: raio contra as caixas das casas próximas
  escolher(ray) {
    let melhor = null, md = Infinity;
    const caixa = new THREE.Box3(), ponto = new THREE.Vector3();
    for (const l of this.perto) {
      for (const ci of this.dadosCidade(l).casas) {
        const c = this.D.casas[ci], h = ALTURA_NIVEL[c.livello] * LOTE, m = LOTE * 0.46;
        caixa.min.set(c.x - m, c.y, c.z - m); caixa.max.set(c.x + m, c.y + h, c.z + m);
        if (ray.intersectBox(caixa, ponto)) { const d = ponto.distanceTo(ray.origin); if (d < md) { md = d; melhor = { tipo: 'casa', casa: c }; } }
      }
      // lotes livres, outdoor e comércios
      for (const a of this.dadosCidade(l).alvos) {
        const m = a.r * LOTE;
        caixa.min.set(a.x - m, a.y, a.z - m); caixa.max.set(a.x + m, a.y + a.h * LOTE, a.z + m);
        if (ray.intersectBox(caixa, ponto)) { const d = ponto.distanceTo(ray.origin); if (d < md) { md = d; melhor = a; } }
      }
      // piazza / bandeira abrem a cidade
      const hc = this.dadosCidade(l).hc;
      caixa.min.set(l.x - QW / 2, hc, l.z - QH / 2); caixa.max.set(l.x + QW / 2, hc + LOTE * 1.1, l.z + QH / 2);
      if (ray.intersectBox(caixa, ponto)) { const d = ponto.distanceTo(ray.origin) + 0.01; if (d < md) { md = d; melhor = { tipo: 'luogo', luogo: l }; } }
    }
    return melhor;
  }

  posCommercio(cm) {
    this.dadosCidade(cm.luogo);
    return { x: cm.x, y: cm.y, z: cm.z };
  }

  posCasa(casa) {
    const l = this.D.luoghi[casa.luogo];
    this.dadosCidade(l);
    return { x: casa.x, y: casa.y, z: casa.z };
  }
}
