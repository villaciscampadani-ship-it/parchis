# Parchís de sala

El tablero se ve en la computadora y cada jugador tira sus dados y elige qué ficha mover desde su celular, con un mini tablero. De 2 a 4 jugadores; los lugares vacíos los puede tomar un robot. No se instala nada.

**Jugar: https://villaciscampadani-ship-it.github.io/parchis/**

## Cómo jugar

| Paso | Dónde | Qué hacer |
|---|---|---|
| 1 | Computadora | Abre la dirección de la página. |
| 2 | Celulares | Escaneen el código QR, pongan nombre y elijan color. Sirve WiFi o datos. |
| 3 | Computadora | Agrega robots si quieres, elige 2 o 4 fichas y presiona Empezar. |

## Reglas

| Situación | Qué pasa |
|---|---|
| Sacar ficha | Con un 5, en un dado o sumando los dos. Es obligatorio si se puede. |
| Mover | Cada dado se usa por separado, en la misma ficha o en dos distintas. |
| Comer | Caes en casilla normal con una ficha rival: vuelve a casa y avanzas 20 con cualquiera. |
| Casillas con círculo | Son seguras: ahí nadie come. Excepción: si tu salida está llena y sacas ficha, comes al rival que llegó al último. |
| Barrera | Dos fichas del mismo color en una casilla. Nadie pasa. Con dobles, tienes que abrir la tuya si puedes. |
| Dobles | Tiras otra vez. Al tercer doble seguido, tu última ficha movida vuelve a casa, salvo que ya esté en el pasillo o la meta. |
| Meta | Se entra con número exacto y avanzas 10 con otra ficha. Gana quien mete todas primero. |

## Si algo falla

| Problema | Solución |
|---|---|
| El celular se queda en «Buscando el tablero» | La página del tablero tiene que seguir abierta y con internet. |
| Dice «Sin conexión a internet» en el tablero | La red puede bloquear los servidores de mensajes (oficinas, escuelas). Prueba con el punto de acceso de un celular. |
| Alguien se desconectó | Al volver a abrir la página recupera su lugar. Mientras, un robot puede jugar por esa persona desde el tablero. |
| Se cerró o recargó el tablero | La partida se guarda en ese navegador: ábrelo otra vez y sigue donde iba. |

## Cómo funciona

| Archivo | Qué hace |
|---|---|
| `index.html`, `j.html` | Pantallas del tablero y del celular |
| `motor.js` | Reglas y robots |
| `sala.js` | Dirige la partida desde la página del tablero |
| `red.js` | Mensajes entre pantallas por dos servidores MQTT públicos y gratuitos, sin garantía de servicio. Van cifrados; la llave solo viaja en el QR. |
| `comun.js`, `comun.css` | Dibujo, animación y estilo |
| `qrcode.js`, `baloo2.woff2` | Biblioteca del QR y tipografía, de terceros (licencias MIT y OFL) |

`node --test pruebas/motor.test.js` prueba las reglas.
