"use strict";
// La sala vive en la página del tablero: manda en la partida, atiende a los celulares y mueve a los robots.
const ROBOTS = ["Robotina", "Tuerquitas", "Don Chip", "Latas"];

class Sala {
  constructor({ alVista, alRed, guardar }) {
    Object.assign(this, { alVista, guardar, jugadores: {}, num_fichas: 4, partida: 0, juego: null, n: 0, visto: {}, respuestas: new Map() });
    const datos = guardar && this.leer();
    if (datos) Object.assign(this, datos, { juego: datos.juego && Juego.cargar(datos.juego) });
    this.secreto ||= nuevoSecreto();
    this.red = new Red(this.secreto, "tablero", {
      alMensaje: m => this.recibir(m), alConectar: () => this.publicar(), alCambiar: () => alRed(this.red.conectada),
    });
    // Latido: dice "aquí sigo" y qué versión es la última, y nota quién se fue.
    setInterval(() => { if (this.presentes() !== this.antes) this.cambio(); else this.red.enviar({ t: "latido", n: this.n }); }, 4000);
    this.cambio();
  }
  leer() { try { return JSON.parse(localStorage.getItem("parchis-sala")); } catch { return null; } }
  salvar() {
    if (!this.guardar) return;
    const { secreto, jugadores, num_fichas, partida, juego } = this;
    try { localStorage.setItem("parchis-sala", JSON.stringify({ secreto, jugadores, num_fichas, partida, juego })); } catch { /* sin espacio: solo se pierde el respaldo */ }
  }

  // ---------- salida ----------
  conectado(j) { return !!j.tel && Date.now() - (this.visto[j.tel] || 0) < 11000; }
  presentes() { return Object.keys(this.jugadores).filter(c => this.conectado(this.jugadores[c])).join(); }
  vista() {
    return {
      n: this.n, partida: this.partida, num_fichas: this.num_fichas, juego: this.juego && this.juego.estado(),
      jugadores: Object.fromEntries(Object.entries(this.jugadores).map(([c, j]) => [c, { ...j, conectado: this.conectado(j) }])),
    };
  }
  publicar() { this.red.enviar({ t: "estado", v: this.vista() }); }
  // Avisa a todos y, si le toca a un robot, programa su jugada para cuando acabe la animación.
  cambio(desde = this.juego ? this.juego.num_evento : 0) {
    this.antes = this.presentes();
    this.n = Math.max(this.n + 1, Date.now()); // siempre crece, aunque se recargue la página
    this.salvar(); this.publicar(); this.alVista(JSON.parse(JSON.stringify(this.vista())));
    const j = this.juego;
    if (!j || j.ganador !== null || !this.jugadores[j.turno].robot) { clearTimeout(this.reloj); this.reloj = null; return; }
    const evento = j.num_evento;
    if (this.reloj && this.robotEn === evento && this.robotDe === j) return; // ya está programada
    clearTimeout(this.reloj);
    this.robotEn = evento; this.robotDe = j;
    const espera = j.eventos.reduce((s, e) => s + (e.id > desde ? e.ms : 0), 700);
    this.reloj = setTimeout(() => {
      this.reloj = null;
      if (j !== this.juego || j.num_evento !== evento || !this.jugadores[j.turno].robot) return;
      if (j.etapa === "tirar") j.tirar(); else { const m = elegirRobot(j); j.mover(m.ficha, m.dados); }
      this.cambio(evento);
    }, espera * (window.PARCHIS_RITMO || 1));
  }

  // ---------- entrada ----------
  recibir(m) {
    if (!m || typeof m.tel !== "string") return;
    const nuevo = !this.visto[m.tel] || Date.now() - this.visto[m.tel] > 11000;
    this.visto[m.tel] = Date.now();
    if (m.t === "vivo") { if (m.pide) this.publicar(); if (nuevo && this.presentes() !== this.antes) this.cambio(); return; }
    if (m.t !== "accion" || typeof m.id !== "string") return;
    // El mismo mensaje llega por varios servidores o se reintenta: solo cuenta una vez.
    if (!this.respuestas.has(m.id)) {
      if (this.respuestas.size > 200) this.respuestas.delete(this.respuestas.keys().next().value);
      this.respuestas.set(m.id, this.accionCelular(m.tel, m.d || {}));
    } else if (!m.otra) return;
    this.red.enviar({ t: "respuesta", id: m.id, error: this.respuestas.get(m.id) });
  }
  // Devuelve un texto si algo no se pudo, o null.
  accionCelular(tel, d) {
    const antes = this.juego ? this.juego.num_evento : 0, J = this.jugadores, j = this.juego;
    const yo = [0, 1, 2, 3].find(c => J[c]?.tel === tel);
    if (d.accion === "unirse") {
      const c = d.color, nombre = String(d.nombre || "").trim().replace(/\s+/g, " ").slice(0, 12);
      if (![0, 1, 2, 3].includes(c) || !nombre) return "Escribe tu nombre y elige un color.";
      if (j && !J[c]) return "La partida ya empezó. Toma el lugar de un robot o espera la siguiente.";
      if (J[c] && c !== yo && this.conectado(J[c])) return "Ese color ya está ocupado.";
      if (yo !== undefined && yo !== c) { if (j) return "No puedes cambiar de color a media partida."; delete J[yo]; }
      J[c] = { nombre, tel, robot: false };
    } else if (yo === undefined) return "No estás en la partida.";
    else if (d.accion === "salir") { if (j) Object.assign(J[yo], { robot: true, tel: null }); else delete J[yo]; }
    else if (d.accion === "volver") J[yo].robot = false;
    else if (!j || j.turno !== yo || J[yo].robot) return "Todavía no es tu turno.";
    else if (d.accion === "tirar") { if (!j.tirar()) return "Ahora no toca tirar."; }
    else if (d.accion !== "mover" || !j.mover(d.ficha, d.dados)) return "Esa jugada no se puede.";
    this.cambio(antes);
    return null;
  }
  ponerRobot(c) {
    if (this.jugadores[c]) this.jugadores[c].robot = true;
    else if (!this.juego) this.jugadores[c] = { nombre: ROBOTS[c], tel: null, robot: true };
    this.cambio();
  }
  quitar(c) { if (!this.juego) { delete this.jugadores[c]; this.cambio(); } }
  fichasPorJugador(n) { if (!this.juego) { this.num_fichas = n; this.cambio(); } }
  empezar() {
    if (Object.keys(this.jugadores).length < 2 || (this.juego && this.juego.ganador === null)) return;
    this.partida++;
    this.juego = new Juego(Object.keys(this.jugadores).map(Number), this.num_fichas);
    this.cambio(0);
  }
  aLaSala() {
    this.juego = null;
    for (const c in this.jugadores) if (this.jugadores[c].robot && this.jugadores[c].tel) delete this.jugadores[c];
    this.cambio();
  }
}
