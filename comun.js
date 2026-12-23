"use strict";
// Lo que comparten el tablero grande y los celulares: dibujo y animación. Usa motor.js.
const QUIETO = matchMedia("(prefers-reduced-motion:reduce)").matches;
const $ = s => document.querySelector(s);
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const RITMO = window.PARCHIS_RITMO || 1; // solo para acelerar las pruebas
const pausa = ms => new Promise(r => setTimeout(r, ms * RITMO));

// ---------- geometría: tablero de 22 × 22; el brazo 0 (abajo) se gira para los otros tres ----------
const girar = ([x, y], k) => { let a = x - 11, b = y - 11; while (k--) [a, b] = [b, -a]; return [a + 11, b + 11]; };
function puntoCasilla(n) {
  const k = Math.floor((n + 8) / 17), j = n - 17 * k;
  return { p: girar(j ? [j > 0 ? 13 : 9, 22.5 - Math.abs(j)] : [11, 21.5], k % 4), k: k % 4 };
}
function lugar(c, pos, i) {
  if (pos === CASA) return { p: girar([18 + (i % 2 ? 1.5 : -1.5), 18 + (i > 1 ? 1.5 : -1.5)], c), k: 0 };
  if (pos < PASILLO) return puntoCasilla(casillaDe(c, pos));
  if (pos < META) return { p: girar([11, 21.5 - (pos - PASILLO + 1)], c), k: c };
  return { p: girar([11 + [-1.5, -.5, .5, 1.5][i], 13.1], c), k: c, meta: true };
}

const PEON = (c, num) => `<ellipse cy=".34" rx=".5" ry=".2" fill="#0004"/>
<path d="M-.46.24Q-.44-.02-.2-.3L-.13-.6H.13L.2-.3Q.44-.02.46.24A.46.18 0 0 1-.46.24Z" fill="var(--c${c})" stroke="var(--o${c})" stroke-width=".07"/>
<path d="M.13-.5L.2-.3Q.44-.02.46.24A.46.18 0 0 1 .12.4Q.24 0 .1-.3Z" fill="var(--o${c})" opacity=".45"/>
<circle cy="-.72" r=".34" fill="var(--c${c})" stroke="var(--o${c})" stroke-width=".07"/>
<circle cx="-.12" cy="-.86" r=".08" fill="#fff" opacity=".75"/>
<g fill="#22140d"><circle cx="-.11" cy="-.68" r=".055"/><circle cx=".13" cy="-.68" r=".055"/></g>
<path d="M-.07-.56Q.01-.5.09-.56" fill="none" stroke="#22140d" stroke-width=".045" stroke-linecap="round"/>
<text y=".24" font-size=".5" fill="#fff" stroke="var(--o${c})" stroke-width=".1" paint-order="stroke">${num}</text>`;
const peonSolo = (c, num = "") => `<svg viewBox="-.62 -1.15 1.24 1.75" aria-hidden="true" class="tab"><g>${PEON(c, num)}</g></svg>`;

const PUNTOS = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const dado = n => `<svg class="dado" viewBox="0 0 10 10" role="img" aria-label="${n}">${(PUNTOS[n] || []).map(i =>
  `<circle cx="${2.5 + i % 3 * 2.5}" cy="${2.4 + Math.floor(i / 3) * 2.5}" r="1"/>`).join("")}</svg>`;

class Tablero {
  constructor(svg, numeros = true) {
    this.svg = svg; this.fichas = {}; this.pos = {};
    svg.setAttribute("viewBox", "-.6 -.6 23.2 23.2");
    svg.innerHTML = this.fondo(numeros) + '<g class="pistas"></g><g class="fichas"></g>';
    this.pistas = svg.querySelector(".pistas"); this.capa = svg.querySelector(".fichas");
  }
  fondo(numeros) {
    const caja = (x, y, w, h, extra) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${extra}/>`;
    let s = caja(-.6, -.6, 23.2, 23.2, 'rx="1.1" fill="#7a4420"') + caja(-.35, -.35, 22.7, 22.7, 'rx=".9" fill="#a8652f"') + caja(-.06, -.06, 22.12, 22.12, 'rx=".3" fill="#fff8e6"');
    for (let c = 0; c < 4; c++) {
      const [x, y] = girar([18, 18], c);
      s += caja(x - 4, y - 4, 8, 8, `fill="var(--c${c})"`) + `<path d="M${x + 4} ${y - 4}v8h-8z" fill="var(--o${c})" opacity=".22"/>
        <circle cx="${x}" cy="${y}" r="3.1" fill="#fff8e6" stroke="var(--o${c})" stroke-width=".14"/>`;
      for (let i = 0; i < 4; i++) { const [a, b] = lugar(c, CASA, i).p; s += `<circle cx="${a}" cy="${b}" r=".78" fill="var(--c${c})" opacity=".35"/>`; }
      s += `<text data-nombre="${c}" x="${x}" y="${y + 3.82}" font-size=".86" fill="${c ? "#fff" : "#2b1a12"}"></text>`;
    }
    const celda = (p, k, rell) => { const w = k % 2 ? 1 : 2, h = 3 - w; return caja(p[0] - w / 2, p[1] - h / 2, w, h, `fill="${rell}" stroke="#6b4a33" stroke-width=".05"`); };
    for (let n = 1; n <= 68; n++) {
      const { p, k } = puntoCasilla(n), c = SALIDAS.indexOf(n), seguro = SEGUROS.includes(n);
      s += celda(p, k, c >= 0 ? `var(--c${c})` : seguro ? "#e2d3b2" : "#fffdf6");
      if (seguro) s += `<circle cx="${p[0]}" cy="${p[1]}" r=".36" fill="none" stroke="${c >= 0 ? "#fff" : "#8a6a48"}" stroke-width=".09"/>`;
      else if (numeros) s += `<text x="${p[0]}" y="${p[1] + .17}" font-size=".5" fill="#a08a72">${n}</text>`;
    }
    for (let c = 0; c < 4; c++) {
      for (let q = PASILLO; q < META; q++) s += celda(lugar(c, q, 0).p, c, `var(--c${c})`);
      s += `<path d="M11 11L${girar([8, 14], c)}L${girar([14, 14], c)}Z" fill="var(--c${c})" stroke="#6b4a33" stroke-width=".05"/>`;
    }
    return s;
  }
  // Pone cada ficha en su sitio y reparte las que comparten casilla.
  fijar(fichas) {
    const forma = JSON.stringify(Object.entries(fichas).map(([c, f]) => [c, f.length]));
    if (forma !== this.forma) {
      this.forma = forma; this.capa.innerHTML = ""; this.fichas = {};
      for (const c in fichas) this.fichas[c] = fichas[c].map((_, i) => {
        const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
        g.setAttribute("class", "ficha"); g.innerHTML = PEON(c, i + 1); this.capa.append(g); return g;
      });
    }
    this.pos = JSON.parse(JSON.stringify(fichas));
    this.colocar();
  }
  colocar(menos) {
    const grupos = {}, todas = [];
    for (const c in this.pos) this.pos[c].forEach((q, i) => {
      if (menos && menos[0] == c && menos[1] === i) return;
      const l = lugar(+c, q, i), libre = q === CASA || l.meta, f = { c: +c, i, l, xy: [...l.p] };
      if (!libre) (grupos[l.p] ||= []).push(f);
      todas.push(f);
    });
    for (const g of Object.values(grupos)) g.forEach((f, n) => {
      const d = g.length > 1 ? (n / (g.length - 1) - .5) * (g.length > 2 ? 1.3 : 1) : 0;
      f.xy[f.l.k % 2 ? 1 : 0] += d * (f.l.k % 2 ? 1.1 : 1); if (g.length > 1) f.esc = f.l.k % 2 ? .72 : .88;
    });
    this.sitios = todas;
    todas.sort((a, b) => a.xy[1] - b.xy[1]).forEach(f => this.poner(f.c, f.i, ...f.xy, true, f.esc));
  }
  poner(c, i, x, y, encima, escala = 1) {
    const g = this.fichas[c][i];
    g.setAttribute("transform", `translate(${x.toFixed(3)} ${(y + .22).toFixed(3)}) scale(${escala})`);
    if (encima !== false) this.capa.append(g);
  }
  // Recorre una lista de puntos saltando de uno a otro.
  async recorrer(c, i, puntos, ms, alPisar) {
    this.capa.append(this.fichas[c][i]);
    const tramos = puntos.length - 1, t0 = performance.now(); let previo = 0;
    if (!QUIETO && tramos > 0) await new Promise(fin => {
      const paso = t => {
        const v = Math.min(Math.max(t - t0, 0) / (ms * RITMO), 1) * tramos, k = Math.min(Math.floor(v), tramos - 1), f = v - k;
        const a = puntos[k], b = puntos[k + 1], alto = Math.min(.9, .3 + Math.hypot(b[0] - a[0], b[1] - a[1]) * .12);
        this.poner(c, i, a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f - Math.sin(f * Math.PI) * alto, false);
        if (Math.floor(v) > previo) { previo = Math.floor(v); alPisar && alPisar(previo); }
        v < tramos ? requestAnimationFrame(paso) : fin();
      };
      requestAnimationFrame(paso);
    });
  }
  async mover(e, alPisar) {
    const { color: c, ficha: i, de, a } = e, pts = [];
    this.pos[c][i] = de; this.colocar();
    for (let q = de; q <= a; q++) pts.push(lugar(c, q, i).p);
    this.pos[c][i] = a; this.colocar([c, i]);
    await this.recorrer(c, i, pts, e.ms, alPisar); this.colocar();
  }
  async aCasa(c, i, de, ms) {
    const pts = [lugar(c, de, i).p, lugar(c, CASA, i).p];
    this.pos[c][i] = CASA; this.colocar([c, i]);
    await this.recorrer(c, i, pts, ms); this.colocar();
  }
  nombres(jug) { this.svg.querySelectorAll("[data-nombre]").forEach(t => { t.textContent = jug[t.dataset.nombre]?.nombre || ""; }); }
}

// ---------- reproduce en orden los estados que llegan ----------
class Reproductor {
  // alEvento(e, estado) anima un suceso; alEstado(estado) pinta el resultado final.
  constructor({ tablero, alEvento, alEstado }) {
    Object.assign(this, { tablero, alEvento, alEstado, cola: [], n: 0, visto: 0, partida: null });
  }
  recibir(est) {
    if (est.n <= this.n) return; // repetido o atrasado
    this.n = est.n; this.cola.push(est); this.correr();
  }
  async correr() {
    if (this.ocupada) return;
    this.ocupada = true;
    while (this.cola.length) {
      const est = this.cola.shift(), j = est.juego;
      if (j) {
        const nuevos = j.eventos.filter(e => e.id > this.visto);
        // Al entrar, al volver de otra app o si hay mucho atraso, se salta directo al estado actual.
        const saltar = est.partida !== this.partida || document.hidden || nuevos.length > 25;
        if (est.partida !== this.partida) { this.tablero.fijar(j.fichas); this.partida = est.partida; }
        for (const e of nuevos) { this.visto = e.id; if (!saltar) await this.alEvento(e, est); }
        this.visto = j.eventos.at(-1)?.id || 0;
        this.tablero.fijar(j.fichas);
      } else { this.partida = null; this.visto = 0; }
      if (!this.cola.length) this.alEstado(est);
    }
    this.ocupada = false;
  }
}

let relojAviso;
function avisar(t) {
  const a = $("#aviso"); a.textContent = t; a.hidden = false;
  clearTimeout(relojAviso); relojAviso = setTimeout(() => a.hidden = true, 3200);
}
async function rodar(caja, dados, ms) {
  const fin = Date.now() + ms * .6 * RITMO;
  while (!QUIETO && Date.now() < fin) {
    caja.innerHTML = [0, 1].map(() => `<div class="rueda">${dado(1 + Math.floor(Math.random() * 6))}</div>`).join(""); await pausa(90);
  }
  caja.innerHTML = dados.map(d => `<div>${dado(d)}</div>`).join("");
  await pausa(ms * .4);
}
// Texto corto de lo que pasó.
function relato(e, jug) {
  const n = c => jug[c]?.nombre || NOMBRES[c], yo = n(e.color);
  return {
    dados: () => `${yo} tiró ${e.dados?.[0]} y ${e.dados?.[1]}` + (e.dobles === 1 ? ": dobles" : e.dobles === 2 ? ": dobles otra vez" : ""),
    comer: () => `¡${yo} se comió a ${n(e.rival)}! Avanza 20`,
    meta: () => `¡Ficha en la meta! ${yo} avanza 10`,
    castigo: () => e.ficha === null ? `Tercer doble: ${yo} pierde el turno` : `Tercer doble: la ficha ${e.ficha + 1} de ${yo} vuelve a casa`,
    sin_jugada: () => `${yo} no puede mover ${e.dados?.join(" ni ")}`,
    premio_perdido: () => `${yo} no puede avanzar ${e.n}`,
    repite: () => `${yo} sacó dobles y tira otra vez`,
    ganar: () => `¡Ganó ${yo}!`,
  }[e.tipo]?.();
}
