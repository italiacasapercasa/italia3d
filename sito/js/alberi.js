// "L'albero della tua città" visto de longe (07/12): no Natal, as cidades com pontos na semana ganham uma árvore
// desenhada (sprite, sempre de frente para a câmera) no mapa da Itália, maior quanto mais a cidade comentou
// (l.albero 0..1, ver dati.js). De perto quem aparece é a árvore 3D da piazza (citta.js), que cresce na mesma proporção.
import * as THREE from 'three';
import { DIST_CIDADE } from './citta.js';
import { nataleAttivo } from './regole.js';

const MAX = 40;   // árvores no mapa (as cidades mais fortes da semana)
const INK = '#152033';

// árvore no estilo do site: três andares verdes com contorno escuro, bolinhas e estrela dourada (a 1ª: coroa de luz)
function texturaAlbero(primo) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 320;
  const g = c.getContext('2d');
  g.lineJoin = 'round'; g.lineWidth = 12; g.strokeStyle = INK;
  if (primo) { const r = g.createRadialGradient(128, 50, 4, 128, 50, 70); r.addColorStop(0, 'rgba(255,214,107,.95)'); r.addColorStop(1, 'rgba(255,214,107,0)'); g.fillStyle = r; g.fillRect(40, 0, 176, 130); }
  g.fillStyle = '#8A5A35'; g.beginPath(); g.rect(110, 262, 36, 44); g.fill(); g.stroke();
  for (const [y0, y1, w] of [[176, 272, 112], [112, 210, 90], [52, 148, 66]]) {
    g.fillStyle = '#2E9B55'; g.beginPath(); g.moveTo(128, y0); g.lineTo(128 + w, y1); g.lineTo(128 - w, y1); g.closePath(); g.fill(); g.stroke();
  }
  const bolle = [[96, 250, '#E0473C'], [164, 244, '#FFC93C'], [128, 222, '#4FA3E8'], [104, 184, '#FFC93C'], [150, 176, '#E0473C'], [128, 130, '#F6F3EC']];
  for (const [x, y, cor] of bolle) { g.fillStyle = cor; g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill(); g.lineWidth = 5; g.stroke(); }
  // estrela
  g.fillStyle = '#FFD23F'; g.lineWidth = 8; g.beginPath();
  for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 14 : 32; g.lineTo(128 + Math.cos(a) * r, 46 + Math.sin(a) * r); }
  g.closePath(); g.fill(); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export class AlberiItalia {
  constructor(mappa, D) {
    this.mappa = mappa;
    this.lista = (D.alberi ?? []).slice(0, MAX);
    if (!nataleAttivo() || !this.lista.length) return;
    const matN = new THREE.SpriteMaterial({ map: texturaAlbero(false), depthWrite: false });
    const mat1 = new THREE.SpriteMaterial({ map: texturaAlbero(true), depthWrite: false });
    this.grupo = new THREE.Group(); this.grupo.renderOrder = 7;
    this.sprites = this.lista.map((l, i) => {
      const s = new THREE.Sprite(i === 0 ? mat1 : matN);
      s.center.set(0.5, 0.04);   // a base do tronco fica na cidade
      s.position.set(l.x, mappa.altura(l.x, l.z), l.z);
      s.renderOrder = 7;
      this.grupo.add(s);
      return s;
    });
    mappa.scene.add(this.grupo);
    mappa.aoMover.push(() => this.atualizar());
    this.atualizar();
  }

  atualizar() {
    const mp = this.mappa, vis = mp.dist > DIST_CIDADE;
    this.grupo.visible = vis;
    if (!vis) return;
    this.lista.forEach((l, i) => {
      const H = mp.dist * 0.05 * (0.35 + 0.65 * l.albero);
      this.sprites[i].scale.set(H * 0.8, H, 1);
    });
  }
}
