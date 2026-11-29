import os from 'node:os';
import { Router } from 'express';
import QRCode from 'qrcode';
import metricas from '../config/metricas.js';
import { hayFrontend } from '../config/frontend.js';
import { verificarToken, permitirRoles } from '../middleware/authMiddleware.js';

const router = Router();
router.use(verificarToken, permitirRoles('coordinador'));

/**
 * @openapi
 * /api/consumo:
 *   get:
 *     tags: [Consumo]
 *     summary: Consumo del backend en vivo (solo coordinación)
 *     parameters:
 *       - in: query
 *         name: minutos
 *         schema: { type: integer, minimum: 1, maximum: 60, default: 15 }
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Peticiones por módulo, usuarios conectados, errores, latencia y últimas peticiones }
 */
router.get('/', (req, res) => {
  res.json(metricas.resumen(Number(req.query.minutos)));
});

// Interfaces virtuales (VirtualBox, WSL, Docker...) que no sirven para entrar desde el celular
const VIRTUAL = /vethernet|virtualbox|vmware|vmnet|wsl|docker|hyper-v|loopback|tailscale|zerotier|bluetooth/i;

/**
 * Direcciones para abrir ResiITO desde otro dispositivo, con su código QR.
 * Si defines URL_PUBLICA en .env (por ejemplo la de un túnel HTTPS) va primero.
 */
router.get('/acceso', async (req, res) => {
  const puerto = Number(process.env.PORT || 3000);
  const direcciones = [];

  if (process.env.URL_PUBLICA) {
    direcciones.push({ tipo: 'publica', interfaz: 'URL_PUBLICA', url: process.env.URL_PUBLICA.replace(/\/+$/, '') });
  }
  const locales = [];
  for (const [interfaz, lista] of Object.entries(os.networkInterfaces())) {
    for (const n of lista ?? []) {
      if (n.family === 'IPv4' && !n.internal) {
        locales.push({ tipo: 'red-local', interfaz, url: `http://${n.address}:${puerto}`, virtual: VIRTUAL.test(interfaz) });
      }
    }
  }
  locales.sort((a, b) => Number(a.virtual) - Number(b.virtual));
  direcciones.push(...locales);

  const conQr = await Promise.all(direcciones.map(async (d) => ({
    ...d, qr: await QRCode.toDataURL(d.url, { margin: 1, width: 220, color: { dark: '#111111', light: '#ffffff' } })
  })));

  res.json({ frontend_servido: hayFrontend(), puerto, direcciones: conQr });
});

export default router;
