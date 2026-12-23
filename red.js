"use strict";
// Mensajes entre el tablero y los celulares por servidores MQTT públicos y gratuitos.
// Se usan varios a la vez: si uno falla, el otro entrega. Todo va cifrado (AES-GCM) con la llave
// que viaja en el código QR, después del #, que el navegador nunca envía a ningún servidor.
const SERVIDORES = window.PARCHIS_SERVIDORES || ["wss://broker.emqx.io:8084/mqtt", "wss://broker.hivemq.com:8884/mqtt"];

const aTexto = b => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
const deTexto = t => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const nuevoSecreto = () => aTexto(crypto.getRandomValues(new Uint8Array(16)));

// Cliente MQTT 3.1.1 mínimo sobre WebSocket: un canal para escuchar, otro para publicar, y se reconecta solo.
class Mqtt {
  constructor(url, canal, { alAbrir, alCerrar, alMensaje }) {
    Object.assign(this, { url, canal, alAbrir, alCerrar, alMensaje, connected: false });
    this.abrir();
  }
  static texto(t) { const b = new TextEncoder().encode(t); return [b.length >> 8, b.length & 255, ...b]; }
  static paquete(tipo, cuerpo) {
    const largo = []; let n = cuerpo.length;
    do { largo.push(n % 128 + (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n);
    const p = new Uint8Array(1 + largo.length + cuerpo.length);
    p[0] = tipo; p.set(largo, 1); p.set(cuerpo, 1 + largo.length);
    return p;
  }
  abrir() {
    const ws = this.ws = new WebSocket(this.url, "mqtt"); let resto = new Uint8Array(0), pulso;
    ws.binaryType = "arraybuffer"; this.oido = Date.now();
    ws.onopen = () => {
      ws.send(Mqtt.paquete(0x10, [...Mqtt.texto("MQTT"), 4, 2, 0, 30, ...Mqtt.texto("p" + nuevoSecreto())])); // sesión limpia, 30 s
    };
    // Vigila la conexión: pregunta cada 10 s y, si en 25 s no llega nada, la da por muerta.
    pulso = setInterval(() => { if (Date.now() - this.oido > 25000) cerrar(); else if (this.connected) ws.send(new Uint8Array([0xC0, 0])); }, 10000);
    ws.onmessage = e => {
      this.oido = Date.now();
      const b = new Uint8Array(resto.length + e.data.byteLength); b.set(resto); b.set(new Uint8Array(e.data), resto.length);
      let i = 0;
      while (true) { // un mensaje de red puede traer varios paquetes, o solo un pedazo
        let largo = 0, peso = 1, k = i + 1;
        while (k < b.length && b[k] > 127) { largo += (b[k++] & 127) * peso; peso *= 128; }
        if (k >= b.length || b.length < k + 1 + (largo + b[k] * peso)) break;
        largo += b[k++] * peso;
        this.paqueteRecibido(b[i] >> 4, b.subarray(k, k + largo)); i = k + largo;
      }
      resto = b.slice(i);
    };
    const cerrar = ws.onclose = () => {
      clearInterval(pulso); ws.onclose = ws.onmessage = null; ws.close();
      this.connected = false; this.alCerrar(); setTimeout(() => this.abrir(), 2000);
    };
  }
  paqueteRecibido(tipo, c) {
    if (tipo === 2 && c[1] === 0) this.ws.send(Mqtt.paquete(0x82, [0, 1, ...Mqtt.texto(this.canal), 0])); // aceptado: escuchar
    else if (tipo === 9 && c[2] < 3) { this.connected = true; this.alAbrir(); }
    else if (tipo === 3) this.alMensaje(c.slice(2 + c[0] * 256 + c[1]));
  }
  publicar(canal, bytes) { if (this.connected) this.ws.send(Mqtt.paquete(0x30, [...Mqtt.texto(canal), ...bytes])); }
}

class Red {
  // rol: "tablero" o "celular". Cada uno publica en su canal y escucha el del otro.
  constructor(secreto, rol, { alMensaje, alConectar, alCambiar }) {
    Object.assign(this, { alMensaje, alConectar, alCambiar, clientes: [] });
    this.lista = this.iniciar(secreto, rol);
  }
  async iniciar(secreto, rol) {
    const h = new Uint8Array(await crypto.subtle.digest("SHA-256", deTexto(secreto)));
    this.llave = await crypto.subtle.importKey("raw", h.slice(0, 16), "AES-GCM", false, ["encrypt", "decrypt"]);
    const sala = "parchis-sala/" + aTexto(h.slice(16, 28)), otro = rol === "tablero" ? "celular" : "tablero";
    this.mio = `${sala}/${rol}`;
    this.clientes = SERVIDORES.map(url => new Mqtt(url, `${sala}/${otro}`, {
      alAbrir: () => { this.alCambiar?.(); this.alConectar?.(); },
      alCerrar: () => this.alCambiar?.(),
      alMensaje: async bytes => {
        let m;
        try {
          const claro = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, this.llave, bytes.slice(12));
          m = JSON.parse(new TextDecoder().decode(claro));
        } catch { return; } // no lleva nuestra llave: no es de esta sala
        this.alMensaje(m);
      },
    }));
  }
  get conectada() { return this.clientes.some(c => c.connected); }
  async enviar(obj) {
    await this.lista;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cifrado = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, this.llave, new TextEncoder().encode(JSON.stringify(obj)));
    const bytes = new Uint8Array(12 + cifrado.byteLength); bytes.set(iv); bytes.set(new Uint8Array(cifrado), 12);
    for (const c of this.clientes) c.publicar(this.mio, bytes);
  }
}
