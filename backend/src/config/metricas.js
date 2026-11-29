// Contadores en memoria del consumo del backend. Alimentan el panel "Consumo"
// de la web de coordinación. Se reinician al reiniciar el servidor.
const PASO_MS = 5_000;                 // resolución de la gráfica en vivo
const MAX_PASOS = 720;                 // 1 hora de historia
const CONECTADO_MS = 5 * 60_000;       // "conectado" = activo en los últimos 5 min
const MUESTRAS = 300;                  // tiempos de respuesta guardados por módulo
const RECIENTES = 25;                  // últimas peticiones que se muestran

export const MODULOS = ['auth', 'vacantes', 'postulaciones', 'residencias', 'reportes', 'evaluaciones', 'otros'];

const vacioModulo = () => ({ total: 0, e4: 0, e5: 0, ms: 0 });
const percentil = (valores, p) => {
  if (!valores.length) return 0;
  const orden = [...valores].sort((a, b) => a - b);
  return orden[Math.min(orden.length - 1, Math.ceil(p * orden.length) - 1)];
};

class Metricas {
  constructor() {
    this.inicio = Date.now();
    this.pasos = new Map();                                   // clave de 5 s -> { total, e4, e5, ms, mod }
    this.muestras = Object.fromEntries(MODULOS.map(m => [m, []]));
    this.usuarios = new Map();                                // id -> { rol, ts }
    this.visitantes = new Map();                              // ip -> ts
    this.recientes = [];
  }

  registrar({ modulo, metodo, ruta, status, ms, usuario, ip }) {
    const mod = MODULOS.includes(modulo) ? modulo : 'otros';
    const ahora = Date.now();
    const clave = Math.floor(ahora / PASO_MS);

    let paso = this.pasos.get(clave);
    if (!paso) {
      paso = { total: 0, e4: 0, e5: 0, ms: 0, mod: Object.fromEntries(MODULOS.map(m => [m, vacioModulo()])) };
      this.pasos.set(clave, paso);
      for (const k of this.pasos.keys()) if (k < clave - MAX_PASOS) this.pasos.delete(k);
    }
    for (const c of [paso, paso.mod[mod]]) {
      c.total++; c.ms += ms;
      if (status >= 500) c.e5++; else if (status >= 400) c.e4++;
    }

    const m = this.muestras[mod];
    m.push(ms);
    if (m.length > MUESTRAS) m.shift();

    if (usuario) this.usuarios.set(usuario.id, { rol: usuario.rol, ts: ahora });
    else if (ip) this.visitantes.set(ip, ahora);

    this.recientes.unshift({
      ts: new Date(ahora).toISOString(), metodo, ruta, modulo: mod, status,
      ms: Math.round(ms), usuario: usuario ? { id: usuario.id, rol: usuario.rol } : null
    });
    if (this.recientes.length > RECIENTES) this.recientes.pop();
  }

  // Presencia sin contar la petición (p. ej. el coordinador que mira el panel)
  marcarActivo(usuario) {
    if (usuario) this.usuarios.set(usuario.id, { rol: usuario.rol, ts: Date.now() });
  }

  conectados() {
    const limite = Date.now() - CONECTADO_MS;
    const r = { alumnos: 0, empresas: 0, coordinadores: 0 };
    for (const [id, u] of this.usuarios) {
      if (u.ts < limite) { this.usuarios.delete(id); continue; }
      if (u.rol === 'alumno') r.alumnos++;
      else if (u.rol === 'empresa') r.empresas++;
      else if (u.rol === 'coordinador') r.coordinadores++;
    }
    for (const [ip, ts] of this.visitantes) if (ts < limite) this.visitantes.delete(ip);
    return { ...r, usuarios: r.alumnos + r.empresas + r.coordinadores, visitantes: this.visitantes.size };
  }

  resumen(minutos = 15) {
    minutos = Math.min(Math.max(Math.trunc(minutos) || 15, 1), 60);
    const n = minutos * (60_000 / PASO_MS);
    const actual = Math.floor(Date.now() / PASO_MS);

    const serie = [];
    const porModulo = Object.fromEntries(MODULOS.map(m => [m, vacioModulo()]));
    let total = 0, e4 = 0, e5 = 0, ms = 0, ultimoMinuto = 0;

    for (let i = n - 1; i >= 0; i--) {
      const clave = actual - i;
      const p = this.pasos.get(clave);
      serie.push({ t: new Date(clave * PASO_MS).toISOString(), total: p?.total ?? 0, errores: p?.e5 ?? 0 });
      if (!p) continue;
      total += p.total; e4 += p.e4; e5 += p.e5; ms += p.ms;
      if (i < 60_000 / PASO_MS) ultimoMinuto += p.total;
      for (const m of MODULOS) {
        const c = p.mod[m], a = porModulo[m];
        a.total += c.total; a.e4 += c.e4; a.e5 += c.e5; a.ms += c.ms;
      }
    }

    const modulos = MODULOS.map(m => ({
      modulo: m,
      total: porModulo[m].total,
      porcentaje: total ? Math.round((porModulo[m].total / total) * 1000) / 10 : 0,
      errores_5xx: porModulo[m].e5,
      errores_4xx: porModulo[m].e4,
      ms_promedio: porModulo[m].total ? Math.round(porModulo[m].ms / porModulo[m].total) : 0,
      ms_p95: Math.round(percentil(this.muestras[m], 0.95))
    })).sort((a, b) => b.total - a.total);

    const todas = Object.values(this.muestras).flat();
    return {
      generado_en: new Date().toISOString(),
      iniciado_en: new Date(this.inicio).toISOString(),
      ventana_minutos: minutos,
      paso_segundos: PASO_MS / 1000,
      peticiones_por_minuto: ultimoMinuto,
      total_ventana: total,
      errores_5xx: e5,
      errores_4xx: e4,
      ms_promedio: total ? Math.round(ms / total) : 0,
      ms_p95: Math.round(percentil(todas, 0.95)),
      modulo_mas_usado: modulos[0]?.total ? modulos[0].modulo : null,
      por_modulo: modulos,
      conectados: this.conectados(),
      serie,
      recientes: this.recientes
    };
  }
}

export default new Metricas();
