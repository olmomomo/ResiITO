import jwt from 'jsonwebtoken';
import metricas, { MODULOS } from '../config/metricas.js';

// Rutas que no se cuentan: el propio panel (si no, al mirarlo inflaría el consumo) y el health check.
const IGNORAR = (ruta) => ruta.startsWith('/api/consumo') || ruta === '/api/health';

// En rutas públicas (p. ej. GET /api/vacantes) no corre verificarToken,
// así que aquí se lee el token solo para saber quién hizo la petición.
const usuarioDe = (req) => {
  if (req.usuario?.id) return { id: req.usuario.id, rol: req.usuario.rol };
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) return null;
  try {
    const t = jwt.verify(auth.slice(7), process.env.JWT_SECRET, { algorithms: ['HS256'] });
    return t?.id ? { id: t.id, rol: t.rol } : null;
  } catch {
    return null;
  }
};

export const medirConsumo = (req, res, next) => {
  const inicio = process.hrtime.bigint();
  res.on('finish', () => {
    const ruta = req.originalUrl.split('?')[0];
    if (!ruta.startsWith('/api/')) return;

    const usuario = usuarioDe(req);
    if (IGNORAR(ruta)) {
      metricas.marcarActivo(usuario);   // cuenta como conectado, pero no como consumo
      return;
    }

    const ms = Number(process.hrtime.bigint() - inicio) / 1e6;
    const modulo = ruta.split('/')[2];

    metricas.registrar({
      modulo: MODULOS.includes(modulo) ? modulo : 'otros',
      metodo: req.method, ruta, status: res.statusCode, ms, usuario, ip: req.ip
    });

    if (process.env.LOG_PETICIONES !== 'false') {
      const quien = usuario ? `${usuario.rol}#${usuario.id}` : 'anónimo';
      console.log(`${new Date().toISOString()} ${req.method} ${ruta} ${res.statusCode} ${Math.round(ms)}ms ${quien}`);
    }
  });
  next();
};
