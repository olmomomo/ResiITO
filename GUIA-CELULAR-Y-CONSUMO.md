# ResiITO desde el celular + panel de consumo del backend

Qué se agregó a tu proyecto:

1. **Panel "Consumo"** (`/coordinacion/consumo`, solo coordinación): peticiones por minuto en vivo, qué parte del backend se usa más, usuarios conectados, errores del servidor, tiempos de respuesta y las últimas peticiones (quién pidió qué).
2. **El backend ahora también sirve la web.** Con una sola dirección (`http://IP-DE-TU-PC:3000`) el celular abre ResiITO completo.
3. **ResiITO se puede instalar como app** en el celular (ícono en la pantalla de inicio, sin barra del navegador).
4. **Código QR** en el panel para abrir la web desde el celular sin escribir la dirección.

La app del celular **no se programa aparte**: es la misma web de React, adaptada a pantalla chica. Todo lo que haga desde el celular pasa por tu backend y aparece en el panel.

---

## 1. Preparar (una sola vez)

```bash
npm run instalar            # instala backend y frontend
```

Base de datos: o restauras tu `resiito.backup` como siempre, o usas el esquema en texto plano:

```bash
createdb -U postgres resiito
psql -U postgres -d resiito -f backend/database/schema.sql
```

Copia `backend/.env.example` a `backend/.env` y llénalo (contraseña de Postgres y `JWT_SECRET`).
Crea tu coordinador (el panel solo lo ve esa cuenta):

```bash
cd backend && npm run crear-coordinador
```

## 2. Compilar y arrancar

```bash
npm run build               # compila la web (carpeta frontend/dist)
npm start                   # arranca el backend en el puerto 3000
```

Cada vez que cambies algo del **frontend**, vuelve a correr `npm run build` y reinicia no hace falta: basta con recargar el navegador.
Cambios del **backend**: reinicia `npm start`.

Abre `http://localhost:3000` en la PC, entra como coordinador y ve a **Consumo**.

## 3. Abrir ResiITO en el celular

**a) Misma red Wi‑Fi** (lo más simple)

1. Conecta el celular al mismo Wi‑Fi que la PC.
2. En la pantalla **Consumo** abre "Abrir ResiITO en tu celular" y escanea el QR. (O en la PC: `ipconfig` → "Dirección IPv4", y escribe `http://ESA-IP:3000` en el celular.)
3. Si no abre, es el firewall de Windows. En PowerShell **como administrador**:

```powershell
netsh advfirewall firewall add rule name="ResiITO 3000" dir=in action=allow protocol=TCP localport=3000
```

> Muchas redes de escuelas y algunos módems **aíslan los dispositivos** (el celular no puede ver a la PC aunque estén en el mismo Wi‑Fi). Si pasa, usa la opción b) o c).

**b) Hotspot del celular:** activa "Compartir internet" en el celular, conecta la PC a ese Wi‑Fi y repite el paso a). Funciona casi siempre y es lo más seguro para una exposición.

**c) Túnel HTTPS** (funciona incluso con datos móviles y es lo que permite instalar la app de verdad):

```powershell
winget install Cloudflare.cloudflared
cloudflared tunnel --url http://localhost:3000
```

Te da una dirección tipo `https://algo-aleatorio.trycloudflare.com`. Ábrela en el celular. Para que salga en el QR del panel, ponla en `backend/.env` como `URL_PUBLICA=...` y reinicia. Cambia cada vez que lo ejecutas.
⚠ Mientras el túnel esté abierto, tu backend es accesible desde internet: usa contraseñas fuertes y ciérralo al terminar.

## 4. Instalarla como app

* **Android (Chrome):** menú ⋮ → **Instalar app** (con túnel HTTPS) o **Añadir a pantalla de inicio** (con la IP local; en ese caso es un acceso directo que abre el navegador).
* **iPhone (Safari):** botón Compartir → **Añadir a pantalla de inicio**.

## 5. La demostración del consumo

1. En la **PC (proyector)**: inicia sesión como coordinador → **Consumo**.
2. En el **celular**: inicia sesión como alumno, abre Vacantes, postula, sube un reporte.
3. En la pantalla se ve subir la gráfica, crecer la barra de **Vacantes**, el contador de **Conectados** y cada petición con su rol (`Alumno #3`).

Para llenar la gráfica sin hacer clics a mano:
```bash
COORD_CORREO=... COORD_PASSWORD=... node backend/scripts/probar-consumo.mjs
```
(también verifica que el panel cuente bien; crea un alumno y una empresa de prueba cada vez).

## 6. Desarrollo con recarga automática

```bash
npm run dev:backend      # terminal 1  (puerto 3000)
npm run dev:frontend     # terminal 2  (puerto 5173, también abrible desde el celular)
```
En desarrollo el celular usa `http://IP-DE-TU-PC:5173` (y abre el puerto 5173 en el firewall igual que el 3000).

---

## Qué cambió en el código

| Archivo | Qué hace |
|---|---|
| `backend/src/config/metricas.js` | Guarda los contadores en memoria (por módulo, cada 5 s, errores, tiempos, conectados) |
| `backend/src/middleware/metricasMiddleware.js` | Mide cada petición a `/api/*` (no cuenta el panel ni `/api/health`) |
| `backend/src/routes/consumoRoutes.js` | `GET /api/consumo` y `GET /api/consumo/acceso` (solo coordinador) |
| `backend/src/config/frontend.js` + `app.js` | Sirve `frontend/dist` y deja que react-router resuelva las rutas |
| `backend/database/schema.sql` | Esquema en texto plano |
| `frontend/src/pages/coordinacion/Consumo.jsx` | La pantalla del panel (consulta cada 3 s; se detiene si la pestaña no se ve) |
| `frontend/public/manifest.webmanifest` + iconos | Instalación como app |

Límites actuales: las métricas viven en memoria (se reinician al reiniciar el backend, guardan 1 hora) y no hay modo sin conexión. Si más adelante quieres histórico y gráficas externas, el mismo middleware puede exponer `/metrics` para Prometheus + Grafana.
