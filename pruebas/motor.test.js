// Pruebas de las reglas. Uso: node --test pruebas/motor.test.js
const test = require("node:test"), assert = require("node:assert");
const { Juego, elegirRobot, casillaDe, SEGUROS, CASA, META } = require("../motor.js");
const eq = assert.deepStrictEqual;
const semilla = s => n => { s = (s * 69069 + 1) >>> 0; return Math.floor(s / 2 ** 32 * n); };
const en = (cas, c) => (cas - SALIDA[c] + 68) % 68, SALIDA = [5, 22, 39, 56];

// Amarillo contra azul, turno de amarillo; tirar(j, a, b) fija los dados.
function armar(am = [-1, -1, -1, -1], az = [-1, -1, -1, -1]) {
  const j = new Juego([0, 1], 4, semilla(1));
  j.turno = 0; j.nuevoTurno(); j.fichas = { 0: [...am], 1: [...az] };
  return j;
}
const tirar = (j, ...d) => { const v = d.map(x => x - 1); j.azar = () => v.shift(); return j.tirar(); };

test("casillas de salida y de entrada al pasillo", () => {
  eq([0, 1, 2, 3].map(c => casillaDe(c, 0)), [5, 22, 39, 56]);
  eq([0, 1, 2, 3].map(c => casillaDe(c, 63)), [68, 17, 34, 51]);
});
test("sin cinco no sale y pasa el turno", () => { const j = armar(); tirar(j, 1, 3); eq(j.turno, 1); });
test("sale con cinco, o sumando los dos dados", () => {
  let j = armar(); tirar(j, 5, 2); eq(j.movimientos().map(m => m.de), [CASA]);
  j.mover(0, [0]); eq(j.movimientos().map(m => m.a), [2]);
  j = armar(); tirar(j, 2, 3); eq(j.movimientos()[0].dados, [0, 1]);
  j.mover(0, [0, 1]); eq([j.fichas[0][0], j.turno], [0, 1]);
});
test("comer manda a casa y da 20", () => {
  const j = armar([1, -1, -1, -1], [en(9, 1), -1, -1, -1]); tirar(j, 3, 1);
  j.mover(0, [0]); eq(j.fichas[1][0], CASA); eq(j.movimientos().map(m => m.n), [20]);
  j.mover(0, []); eq(j.fichas[0][0], 24); eq(j.movimientos().map(m => m.n), [1]);
});
test("en casilla segura no se come", () => {
  const j = armar([4, -1, -1, -1], [en(12, 1), -1, -1, -1]); tirar(j, 3, 1);
  eq(j.movimientos().find(m => m.n === 3).come, null);
});
test("la barrera bloquea", () => { const j = armar([4, -1, -1, -1], [en(10, 1), en(10, 1), -1, -1]); tirar(j, 1, 6); eq(j.turno, 1); });
test("con dobles se abre la barrera y se repite", () => {
  const j = armar([10, 10, 30, -1]); tirar(j, 2, 2);
  eq([...new Set(j.movimientos().map(m => m.ficha))], [0, 1]);
  j.mover(0, [0]); j.mover(2, [1]); eq([j.turno, j.etapa], [0, "tirar"]);
});
test("tres dobles regresan la última ficha", () => {
  const j = armar([10, 30, -1, -1]);
  for (let k = 0; k < 2; k++) { tirar(j, 1, 1); j.mover(0, [0]); j.mover(0, [1]); }
  tirar(j, 4, 4); eq([j.fichas[0][0], j.turno], [CASA, 1]);
});
test("salida llena: se come al rival", () => {
  const j = armar([0, -1, -1, -1], [en(5, 1), -1, -1, -1]); tirar(j, 5, 1);
  eq(j.movimientos().find(m => m.de === CASA).come, [1, 0]);
});
test("meta con número exacto, y ganar", () => {
  let j = armar([META, META, META, 69]); tirar(j, 3, 4); eq(j.turno, 1);
  j = armar([META, META, META, 69]); tirar(j, 2, 4); j.mover(3, [0]); eq(j.ganador, 0);
});
test("llegar a la meta da 10", () => {
  const j = armar([69, 20, -1, -1]); tirar(j, 2, 4); j.mover(0, [0]); eq(j.movimientos().map(m => m.a), [30]);
});
test("400 partidas completas, guardando y recuperando a la mitad", () => {
  for (let s = 0; s < 400; s++) {
    const azar = semilla(s), donde = `partida ${s}`;
    let j = new Juego([[0, 2], [0, 1, 2], [0, 1, 2, 3]][s % 3], s % 2 ? 4 : 2, azar), t = 0;
    while (j.ganador === null) {
      assert(++t < 6000, donde);
      if (t === 60) { j = Juego.cargar(JSON.parse(JSON.stringify(j))); j.azar = azar; }
      if (j.etapa === "tirar") j.tirar();
      else {
        const movs = j.movimientos(); assert(movs.length, donde);
        const m = s % 5 ? elegirRobot(j) : movs[azar(movs.length)]; assert(j.mover(m.ficha, m.dados), donde);
      }
      for (let c = 1; c <= 68; c++) { const o = j.ocupantes(c); assert(o.length < 2 || (o.length === 2 && (o[0][0] === o[1][0] || SEGUROS.includes(c))), donde); }
    }
  }
});
