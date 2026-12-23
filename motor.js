"use strict";
// Reglas del parchís con dos dados. No sabe nada de red ni de pantallas.
// Posición de una ficha, contada desde la salida de su color:
//   -1 en casa · 0 a 63 circuito · 64 a 70 pasillo de color · 71 meta
const NOMBRES = ["amarillo", "azul", "rojo", "verde"]; // orden de turnos
const SALIDAS = [5, 22, 39, 56], SEGUROS = [5, 12, 17, 22, 29, 34, 39, 46, 51, 56, 63, 68];
const CASA = -1, PASILLO = 64, META = 71;
const casillaDe = (c, pos) => (SALIDAS[c] - 1 + pos) % 68 + 1;

// Entero al azar de 0 a n-1, sin sesgo.
function azarSeguro(n) {
  const b = new Uint8Array(1), tope = 256 - 256 % n;
  do crypto.getRandomValues(b); while (b[0] >= tope);
  return b[0] % n;
}

class Juego {
  constructor(colores, fichas = 4, azar = azarSeguro) {
    this.azar = azar;
    this.colores = [...colores].sort();
    const porColor = f => Object.fromEntries(this.colores.map(c => [c, f()]));
    this.fichas = porColor(() => Array(fichas).fill(CASA));
    this.llegada = porColor(() => Array(fichas).fill(0)); // quién llegó último a una casilla
    this.comidas = porColor(() => 0);
    this.reloj = 0; this.eventos = []; this.num_evento = 0; this.ganador = null;
    this.turno = this.colores[azar(this.colores.length)];
    this.nuevoTurno();
  }
  // Recupera una partida guardada con JSON.
  static cargar(datos) { return Object.assign(Object.create(Juego.prototype), { azar: azarSeguro }, datos); }

  // ---------- consultas ----------
  ocupantes(cas) {
    return this.colores.flatMap(c => this.fichas[c].flatMap((p, i) => p >= 0 && p < PASILLO && casillaDe(c, p) === cas ? [[c, i]] : []));
  }
  esBarrera(cas) { const o = this.ocupantes(cas); return o.length === 2 && o[0][0] === o[1][0]; }

  // Movimiento de n casillas con la ficha i, o null si no se puede.
  destino(c, i, n) {
    const p = this.fichas[c][i], a = p + n;
    if (p === CASA || a > META) return null;
    for (let q = p + 1; q <= Math.min(a, PASILLO - 1); q++) if (this.esBarrera(casillaDe(c, q))) return null;
    const mov = { ficha: i, de: p, a, n, come: null };
    if (a < PASILLO) {
      const cas = casillaDe(c, a), otros = this.ocupantes(cas);
      if (otros.length >= 2) return null;
      if (otros.length && otros[0][0] !== c && !SEGUROS.includes(cas)) mov.come = otros[0];
    }
    return mov;
  }
  // Sacar ficha de casa. En una salida llena se come al rival que llegó al final.
  salida(c, dados) {
    if (!this.fichas[c].includes(CASA)) return null;
    const otros = this.ocupantes(SALIDAS[c]); let come = null;
    if (otros.length >= 2) {
      const rivales = otros.filter(o => o[0] !== c);
      if (!rivales.length) return null;
      come = rivales.reduce((x, y) => this.llegada[y[0]][y[1]] > this.llegada[x[0]][x[1]] ? y : x);
    }
    return { ficha: this.fichas[c].indexOf(CASA), de: CASA, a: 0, n: 0, come, dados };
  }
  // Jugadas válidas ahora mismo. Cada una dice qué dados gasta ("dados": posiciones).
  movimientos() {
    if (this.etapa !== "mover") return [];
    const c = this.turno, todas = (n, dados) => this.fichas[c].map((_, i) => this.destino(c, i, n)).filter(Boolean).map(m => ({ ...m, dados }));
    if (this.premios.length) return todas(this.premios[0], []);
    const libres = [0, 1].filter(k => !this.usados[k]);
    // Con un 5, en un dado o sumando los dos, es obligatorio sacar ficha.
    if (libres.length === 2 && this.dados[0] + this.dados[1] === 5) {
      const s = this.salida(c, [0, 1]);
      if (s) return [s];
    }
    const movs = [];
    for (const k of libres) {
      if (libres.length === 2 && k === 1 && this.dados[0] === this.dados[1]) break; // dados iguales: es la misma jugada
      const s = this.dados[k] === 5 ? this.salida(c, [k]) : null;
      if (s) movs.push(s); else movs.push(...todas(this.dados[k], [k]));
    }
    // Con dobles hay que abrir la barrera propia, si se puede.
    if (this.abrir && !movs.some(m => m.de === CASA)) {
      const abren = movs.filter(m => m.de < PASILLO && this.esBarrera(casillaDe(c, m.de)));
      if (abren.length) return abren;
    }
    return movs;
  }

  // ---------- acciones ----------
  tirar() {
    if (this.etapa !== "tirar" || this.ganador !== null) return false;
    this.dados = [1 + this.azar(6), 1 + this.azar(6)];
    this.usados = [false, false];
    const doble = this.dados[0] === this.dados[1];
    this.dobles = doble ? this.dobles + 1 : 0;
    this.evento("dados", { dados: [...this.dados], dobles: this.dobles });
    if (this.dobles === 3) {
      const i = this.ultima, mias = this.fichas[this.turno];
      if (i !== null && mias[i] >= 0 && mias[i] < PASILLO) {
        const de = mias[i]; mias[i] = CASA;
        this.evento("castigo", { ficha: i, de });
      } else this.evento("castigo", { ficha: null });
      this.pasar();
      return true;
    }
    this.abrir = doble; this.etapa = "mover";
    this.seguir();
    return true;
  }
  mover(ficha, dados) {
    const m = this.movimientos().find(m => m.ficha === ficha && String(m.dados) === String(dados));
    if (!m) return false;
    const c = this.turno, i = m.ficha;
    if (this.premios.length) this.premios.shift();
    for (const k of m.dados) this.usados[k] = true;
    this.abrir = false;
    this.fichas[c][i] = m.a;
    this.llegada[c][i] = ++this.reloj;
    this.ultima = i;
    this.evento("mover", { ficha: i, de: m.de, a: m.a });
    if (m.come) {
      const [rc, ri] = m.come, de = this.fichas[rc][ri];
      this.fichas[rc][ri] = CASA; this.comidas[c]++; this.premios.push(20);
      this.evento("comer", { ficha: i, rival: rc, ficha_rival: ri, de });
    }
    if (m.a === META) {
      if (this.fichas[c].every(p => p === META)) {
        this.ganador = c; this.etapa = "fin"; this.evento("ganar");
        return true;
      }
      this.premios.push(10); this.evento("meta", { ficha: i });
    }
    this.seguir();
    return true;
  }

  // ---------- interno ----------
  // Descarta lo que no se puede usar y, si ya no queda nada, cierra la tirada.
  seguir() {
    while (this.premios.length && !this.movimientos().length) this.evento("premio_perdido", { n: this.premios.shift() });
    if (this.premios.length || this.movimientos().length) return;
    if (this.usados.includes(false)) this.evento("sin_jugada", { dados: this.dados.filter((_, k) => !this.usados[k]) });
    if (this.dobles) { this.etapa = "tirar"; this.evento("repite"); } else this.pasar();
  }
  pasar() {
    this.turno = this.colores[(this.colores.indexOf(this.turno) + 1) % this.colores.length];
    this.nuevoTurno();
  }
  nuevoTurno() {
    Object.assign(this, { etapa: "tirar", dados: [], usados: [true, true], premios: [], dobles: 0, ultima: null, abrir: false });
    this.evento("turno");
  }
  evento(tipo, datos) {
    const e = { id: ++this.num_evento, tipo, color: this.turno, ...datos };
    e.ms = duracion(e);
    this.eventos.push(e);
    this.eventos.splice(0, this.eventos.length - 30);
  }
  estado() {
    const { turno, etapa, dados, usados, premios, fichas, comidas, ganador, eventos } = this;
    return { turno, etapa, dados, usados, premios, fichas, comidas, ganador, eventos, movs: this.movimientos() };
  }
}

// Lo que dura cada animación. Las pantallas y los robots usan el mismo dato.
function duracion(e) {
  if (e.tipo === "mover") return e.de < 0 ? 450 : Math.min(170 * (e.a - e.de), 2200);
  return { dados: 1100, comer: 800, castigo: 1500, sin_jugada: 1300, premio_perdido: 1100, meta: 700, repite: 500, turno: 250 }[e.tipo] || 0;
}

// Jugada razonable para un robot: gana, come, saca, se pone a salvo y evita quedar expuesto.
function elegirRobot(j) {
  const c = j.turno;
  const riesgo = pos => {
    if (pos < 0 || pos >= PASILLO || SEGUROS.includes(casillaDe(c, pos))) return 0;
    let r = 0;
    for (const rc of j.colores) for (const p of j.fichas[rc]) {
      if (rc === c || p < 0 || p >= PASILLO) continue;
      const d = (casillaDe(c, pos) - casillaDe(rc, p) + 68) % 68;
      if (d > 0 && d <= 12 && p + d < PASILLO) r += 14 - d;
    }
    return r * (1 + pos / 40);
  };
  const valor = m => m.n * .3 + riesgo(m.de) - riesgo(m.a)
    + (m.come ? 60 + j.fichas[m.come[0]][m.come[1]] : 0) + (m.a === META ? 80 : 0) + (m.de === CASA ? 50 : 0)
    + (m.de < PASILLO && m.a >= PASILLO ? 15 : 0) - (m.de >= PASILLO && m.a !== META ? 8 : 0);
  return j.movimientos().reduce((x, y) => valor(y) > valor(x) ? y : x);
}

if (typeof module !== "undefined") module.exports = { Juego, elegirRobot, casillaDe, SEGUROS, CASA, META };
