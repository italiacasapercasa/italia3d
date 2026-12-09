// Passanti: bonequinhos com roupas variadas andando nas calçadas da cidade vista de perto, de preferência na frente
// das lojas, dos outdoors e dos lotes à venda (a cidade parece viva e a vitrine ganha "público"). Usam as roupas e
// acessórios da loja do Pass (personaggio.js): também servem de vitrine do Pass.
// Só visual (não conta visita, não clica), só de perto (dist ≤ DIST_MAX ou na passeggiata), um pool fixo de bonecos.
import * as THREE from 'three';
import { LOTE, RUA, posLote, liberiDi, temCartellone } from './citta.js';
import { costruisci, animaAcc, OPZ } from './personaggio.js';
import { nataleAttivo } from './regole.js';

const H = LOTE * 0.3;                // mesma altura do bonequinho da passeggiata
const N = 12;                        // bonecos na cena (no máximo)
const DIST_MAX = 1.6;                // km de câmera: mais longe eles nem aparecem
const VEL = LOTE * 0.55;             // km/s (a passeggiata anda a LOTE * 1.7)
const MARGEM = LOTE * 1.03;          // calçada: logo na frente do lote

const casuale = seme => () => { seme |= 0; seme = (seme + 0x6D2B79F5) | 0; let t = Math.imul(seme ^ (seme >>> 15), 1 | seme); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// looks de rua (inverno) + alguns divertidos raros; cada boneco do pool pega um
const LOOK = [
  ['piumino', 'sciarpa', 'berretto'], ['felpa', 'cuffie', 'sneakers'], ['giacca_college', 'cargo', 'zaino'], ['elegante', 'borsalino'],
  ['occhiali', 'cane', 'sciarpa'], ['tuta', 'tuta_pant', 'sneakers', 'visiera'], ['piumino', 'stivali_pelosi', 'cerchietto'], ['jeans_strappati', 'catena', 'cappello_rovescio'],
  ['tifoso', 'sciarpa'], ['felpa', 'cappello', 'gatto'], ['piumino', 'zaino', 'occhiali'], [],
  ['sciarpa', 'anfibi', 'borsalino'], ['giacca_college', 'sneakers', 'cuffie'], ['ali_angelo', 'aureola'], ['corona', 'mantello'],
];
const LOOK_NATALE = [['natale'], ['piumino', 'sciarpa', 'berretto', 'cane']];

function pgDi(i) {
  const r = casuale(7919 * (i + 1)), sorteia = a => a[Math.floor(r() * a.length)];
  const c = i % 2 ? 'donna' : 'uomo';
  const looks = nataleAttivo() ? [...LOOK, ...LOOK_NATALE] : LOOK;
  return {
    c, pelle: Math.floor(r() * OPZ.pelle.length),
    capelli: sorteia(c === 'uomo' ? ['corti', 'ciuffo', 'spettinati', 'ricci', 'afro', 'rasati', 'calvo'] : ['lunghi', 'coda', 'codini', 'trecce', 'caschetto', 'chignon', 'ricci']),
    colCap: Math.floor(r() * 6), maglia: Math.floor(r() * OPZ.maglia.length), pant: Math.floor(r() * OPZ.pant.length), gonna: c === 'donna' && r() < 0.35,
    acc: [...looks[i % looks.length]], squadra: Math.floor(r() * 9), faccia: Math.floor(r() * OPZ.facce.length), scarpe: Math.floor(r() * OPZ.scarpe.length),
  };
}

export class Passanti {
  constructor(D, mappa, citta) {
    this.D = D; this.mappa = mappa; this.citta = citta;
    this.grupo = new THREE.Group(); this.grupo.visible = false;
    mappa.scene.add(this.grupo);
    this.pool = null; this.chave = null; this.lista = [];
    this._t = null; this._q = 0;
    mappa.aoFrame.push(t => this.passo(t));
    mappa.aoMover.push(() => this.checa());
    setInterval(() => this.checa(), 1500);   // cidade redesenhada (prévia «Prova»), passeggiata
  }

  // cria os bonecos só na 1ª vez que alguém chega perto de uma cidade
  criaPool() {
    this.pool = Array.from({ length: N + 4 }, (_, i) => { const o = costruisci(pgDi(i), H); o.visible = false; this.grupo.add(o); return o; });
  }

  // cidade mais perto do centro da tela (ou do bonequinho da passeggiata)
  cidade() {
    const mp = this.mappa, ps = mp.passeggio, p = ps?.pos ?? mp.alvo;
    if (!ps && mp.dist > DIST_MAX) return null;
    let best = null, bd = Infinity;
    for (const l of (this.citta.perto?.length ? this.citta.perto : this.D.luoghi)) {
      const d = Math.hypot(l.x - p.x, l.z - p.z) - (l._raio ?? 0.3);
      if (d < bd) { bd = d; best = l; }
    }
    return bd < 0.6 ? best : null;
  }

  checa() {
    const l = this.cidade();
    const chave = l ? `${l.id}:${l.lotti}:${(l.commerci ?? []).length}` : null;
    if (chave === this.chave) return;
    this.chave = chave;
    if (!l) { this.grupo.visible = false; this.mappa.animatori.delete(this); this.mappa.sujo = true; return; }
    if (!this.pool) this.criaPool();
    this.monta(l);
    this.grupo.visible = true;
    this.mappa.animatori.add(this);
  }

  // fileiras de calçada: a das lojas/outdoor/lotes à venda primeiro, depois as das casas
  monta(l) {
    const hc = this.citta.dadosCidade(l).hc, r = casuale(Number(l.comune.istat) || l.id);
    const fileira = n => {
      const q = posLote(n), s = n % 8, linha = s < 4 ? 0 : 1, col = s % 4;
      const bx = l.x + q.x - (col - 1.5) * LOTE, bz = l.z + q.z - (linha - 0.5) * LOTE;
      return { k: `${Math.round(bx * 1e4)}:${Math.round(bz * 1e4)}:${linha}`, x0: bx - 2 * LOTE - RUA * 0.3, x1: bx + 2 * LOTE + RUA * 0.3, z: bz + (linha ? MARGEM : -MARGEM), y: hc + 0.0009, olha: linha ? Math.PI : 0, soste: [] };
    };
    const filas = new Map(), add = (n, vetrina, peso) => {
      const f = fileira(n), x = l.x + posLote(n).x;
      const e = filas.get(f.k) ?? (filas.set(f.k, { ...f, peso: 0 }), filas.get(f.k));
      e.peso = Math.max(e.peso, peso);
      if (vetrina) e.soste.push(x);
    };
    for (const cm of l.commerci ?? []) add(cm.lote, true, cm.prova ? 4 : 3);
    for (let k = 0; k < liberiDi(l); k++) add(l.lotti + k, k === 0, 2);
    if (temCartellone(l)) add(l.lotti + liberiDi(l), true, 2);
    for (const ci of l.casas) if (r() < 0.5) add(this.D.casas[ci].lote, false, r());
    const ord = [...filas.values()].sort((a, b) => b.peso - a.peso);
    // até 3 por fileira com vitrine, 1 nas outras; bonecos sorteados do pool
    const fila = [];
    for (const f of ord) for (let k = 0; k < (f.soste.length ? 3 : 1) && fila.length < N; k++) fila.push(f);
    const idx = this.pool.map((_, i) => i).sort(() => r() - 0.5);
    this.pool.forEach(o => { o.visible = false; });
    this.lista = fila.map((f, i) => {
      const o = this.pool[idx[i]];
      o.visible = true;
      return { o, f, x: f.x0 + r() * (f.x1 - f.x0), dir: r() < 0.5 ? 1 : -1, vel: VEL * (0.75 + r() * 0.5), fase: r() * 2, pausa: 0, ultima: null };
    });
    this.mappa.sujo = true;
  }

  passo(agora) {
    if (!this.grupo.visible) return;
    const dt = Math.min(0.05, (agora - (this._t ?? agora)) / 1000); this._t = agora;
    // longe demais (zoom out sem mover o centro): some e para de pedir render
    if (!this.mappa.passeggio && this.mappa.dist > DIST_MAX && (this._q++ % 20 === 0)) return this.checa();
    for (const w of this.lista) {
      const { o, f } = w, a = o.userData;
      animaAcc(o, agora);
      if (w.pausa > 0) {
        // parado olhando a vitrine
        w.pausa -= dt;
        o.rotation.y = f.olha;
        a.pe.rotation.x = a.pd.rotation.x = a.be.rotation.x = a.bd.rotation.x = 0;
        o.position.set(w.x, f.y, f.z);
        continue;
      }
      w.x += w.dir * w.vel * dt;
      if (w.x > f.x1) { w.x = f.x1; w.dir = -1; }
      if (w.x < f.x0) { w.x = f.x0; w.dir = 1; }
      // passa na frente de uma loja/outdoor: às vezes para 2–4 s
      for (const s of f.soste) {
        if (Math.abs(w.x - s) < LOTE * 0.04 && w.ultima !== s) { w.ultima = s; if (Math.random() < 0.55) w.pausa = 2 + Math.random() * 2; break; }
      }
      if (w.ultima != null && Math.abs(w.x - w.ultima) > LOTE * 0.5) w.ultima = null;
      w.fase += w.vel * dt / (H * 0.55);
      const sw = Math.sin(w.fase * Math.PI) * 0.7;
      o.rotation.y = w.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      o.position.set(w.x, f.y + Math.abs(Math.sin(w.fase * Math.PI)) * H * 0.04, f.z);
      a.pe.rotation.x = sw; a.pd.rotation.x = -sw; a.be.rotation.x = -sw * 0.8; a.bd.rotation.x = sw * 0.8;
    }
  }
}
