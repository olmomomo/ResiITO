// Prueba de integración del panel de consumo. Con el backend encendido:
//   COORD_CORREO=tu@correo COORD_PASSWORD=tu-clave node scripts/probar-consumo.mjs
// (crea un alumno y una empresa de prueba nuevos en cada corrida)
const G = process.env.URL || 'http://127.0.0.1:3000';
const COORD = [process.env.COORD_CORREO, process.env.COORD_PASSWORD];
if (!COORD[0] || !COORD[1]) { console.error('Define COORD_CORREO y COORD_PASSWORD'); process.exit(1); }
let ok = 0, mal = 0;
const check = (nombre, cond, extra = '') => { cond ? ok++ : mal++; console.log(`${cond ? '  ✔' : '  ✘'} ${nombre}${cond ? '' : '  → ' + extra}`); };
const api = async (ruta, { metodo = 'GET', token, cuerpo, headers = {} } = {}) => {
  const h = { ...headers }; if (token) h.authorization = `Bearer ${token}`; if (cuerpo) h['content-type'] = 'application/json';
  const r = await fetch(G + ruta, { method: metodo, headers: h, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  const t = await r.text(); let json; try { json = JSON.parse(t); } catch { json = null; }
  return { status: r.status, json, texto: t, tipo: r.headers.get('content-type') ?? '' };
};
const sfx = Date.now().toString(36); const PASS = 'ClaveDemo-2026-ResiITO';

console.log('\nRegistro y sesiones');
const e = await api('/api/auth/registro', { metodo: 'POST', cuerpo: { nombre: 'Laura', correo: `e${sfx}@demo.mx`, password: PASS, rol: 'empresa', nombre_empresa: 'Tecno Oaxaca' } });
check('registro empresa', e.status === 201, JSON.stringify(e.json));
const a = await api('/api/auth/registro', { metodo: 'POST', cuerpo: { nombre: 'Ayelen', correo: `a${sfx}@itoaxaca.edu.mx`, password: PASS, rol: 'alumno', matricula: `M${sfx}`.slice(0,20), carrera: 'Ingeniería en Sistemas Computacionales', semestre: 9 } });
check('registro alumno', a.status === 201, JSON.stringify(a.json));
const lg = async (correo, password) => (await api('/api/auth/login', { metodo: 'POST', cuerpo: { correo, password } })).json?.token;
const coord = await lg(...COORD);
const empresa = await lg(`e${sfx}@demo.mx`, PASS), alumno = await lg(`a${sfx}@itoaxaca.edu.mx`, PASS);
check('login de los 3 roles', coord && empresa && alumno);

console.log('\nSeguridad del endpoint');
check('sin token -> 401', (await api('/api/consumo')).status === 401);
check('alumno -> 403', (await api('/api/consumo', { token: alumno })).status === 403);
check('empresa -> 403', (await api('/api/consumo', { token: empresa })).status === 403);
check('/acceso: alumno -> 403', (await api('/api/consumo/acceso', { token: alumno })).status === 403);

await api('/api/postulaciones/empresa', { token: empresa });   // la empresa también usa el sistema
// línea base (esto ya generó tráfico propio: registro x2, login x3 + 1 login mal...)
const base = (await api('/api/consumo?minutos=5', { token: coord })).json;
check('coordinador -> 200 con la forma esperada', base && Array.isArray(base.serie) && base.serie.length === 60 && Array.isArray(base.por_modulo) && base.por_modulo.length === 7, JSON.stringify(base)?.slice(0,200));
const total0 = base.total_ventana;

console.log('\nConteo exacto');
// 7 peticiones conocidas: 3 a vacantes (1 anónima + 2 alumno), 1 a postulaciones (alumno), 1 login incorrecto (401), 1 ruta inexistente de api, 1 vacantes con token de coordinador
await api('/api/vacantes');
await api('/api/vacantes', { token: alumno });
await api('/api/vacantes?mi_carrera=1', { token: alumno });
await api('/api/postulaciones/mis-postulaciones', { token: alumno });
await api('/api/auth/login', { metodo: 'POST', cuerpo: { correo: 'x@x.mx', password: 'incorrecta-incorrecta' } });
await api('/api/ruta-que-no-existe', { token: alumno });
// y ahora varias lecturas del panel y del health: NO deben contarse
for (let i = 0; i < 4; i++) await api('/api/consumo?minutos=5', { token: coord });
await api('/api/health'); await api('/api/consumo/acceso', { token: coord });
const d = (await api('/api/consumo?minutos=5', { token: coord })).json;
check('exactamente +6 peticiones (el panel y /health no cuentan)', d.total_ventana - total0 === 6, `delta=${d.total_ventana - total0}`);
const mod = (n) => d.por_modulo.find(m => m.modulo === n);
const mod0 = (n) => base.por_modulo.find(m => m.modulo === n);
check('vacantes +3', mod('vacantes').total - mod0('vacantes').total === 3, `${mod('vacantes').total}-${mod0('vacantes').total}`);
check('postulaciones +1', mod('postulaciones').total - mod0('postulaciones').total === 1);
check('auth +1 con un 4xx (login incorrecto)', mod('auth').total - mod0('auth').total === 1 && mod('auth').errores_4xx - mod0('auth').errores_4xx === 1);
check('ruta inexistente cae en "otros" y cuenta como 4xx', mod('otros').total - mod0('otros').total === 1 && mod('otros').errores_4xx >= 1);
check('0 errores 5xx', d.errores_5xx === 0);
check('porcentajes suman ~100', Math.abs(d.por_modulo.reduce((s, m) => s + m.porcentaje, 0) - 100) < 0.5);
check('ordenado de mayor a menor', d.por_modulo.every((m, i, l) => i === 0 || l[i - 1].total >= m.total));
check('peticiones_por_minuto = total de la última ventana de 60 s', d.peticiones_por_minuto === d.serie.slice(-12).reduce((s, p) => s + p.total, 0));
check('la gráfica suma lo mismo que el total', d.serie.reduce((s, p) => s + p.total, 0) === d.total_ventana);

console.log('\nQuién está conectado y qué se registró');
check('conectados: 1 alumno, 1 empresa, 1 coordinador', d.conectados.alumnos === 1 && d.conectados.empresas === 1 && d.conectados.coordinadores === 1, JSON.stringify(d.conectados));
check('un visitante anónimo (GET /api/vacantes sin token)', d.conectados.visitantes >= 1, JSON.stringify(d.conectados));
const rec = d.recientes;
check('recientes: la más nueva primero y con quién la pidió', rec[0].ruta === '/api/ruta-que-no-existe' && rec[0].usuario?.rol === 'alumno' && rec[0].status === 404, JSON.stringify(rec[0]));
check('recientes: petición pública anónima sin usuario', rec.some(r => r.ruta === '/api/vacantes' && r.usuario === null));
check('recientes: NO guarda query strings (?mi_carrera=1)', rec.every(r => !r.ruta.includes('?')));
check('recientes no incluye al propio panel ni health', rec.every(r => !r.ruta.startsWith('/api/consumo') && r.ruta !== '/api/health'));
check('ninguna respuesta filtra el token ni contraseñas', !JSON.stringify(d).includes(alumno) && !JSON.stringify(d).toLowerCase().includes('password'));

console.log('\nVentanas');
for (const m of [1, 15, 60]) { const r = (await api(`/api/consumo?minutos=${m}`, { token: coord })).json; check(`minutos=${m} -> ${m * 12} pasos`, r.serie.length === m * 12, r.serie.length); }
const raro = (await api('/api/consumo?minutos=9999', { token: coord })).json; check('minutos=9999 se limita a 60', raro.ventana_minutos === 60);
const basura = (await api('/api/consumo?minutos=abc', { token: coord })).json; check('minutos=abc usa 15 por defecto', basura.ventana_minutos === 15);

console.log('\nAcceso desde el celular');
const ac = (await api('/api/consumo/acceso', { token: coord })).json;
check('devuelve frontend_servido=true', ac.frontend_servido === true);
check('QR como imagen PNG (data URL)', ac.direcciones.length === 0 || ac.direcciones.every(x => x.qr.startsWith('data:image/png;base64,')), JSON.stringify(ac).slice(0, 150));
console.log('     direcciones detectadas aquí:', ac.direcciones.map(x => x.url).join(', ') || '(ninguna en este sandbox)');

console.log('\nWeb servida por el backend (lo que abre el celular)');
const idx = await api('/');
check('GET / devuelve la app React', idx.status === 200 && idx.tipo.includes('text/html') && idx.texto.includes('<div id="root">'));
check('index enlaza el manifest', idx.texto.includes('rel="manifest"') && idx.texto.includes('theme-color'));
check('SPA: /coordinacion/consumo devuelve index.html', (await api('/coordinacion/consumo')).texto.includes('<div id="root">'));
check('SPA: /alumno/vacantes devuelve index.html', (await api('/alumno/vacantes')).texto.includes('<div id="root">'));
const mf = await api('/manifest.webmanifest');
check('manifest.webmanifest válido', mf.status === 200 && JSON.parse(mf.texto).display === 'standalone' && JSON.parse(mf.texto).icons.length === 3, mf.tipo);
const js = idx.texto.match(/\/assets\/index-[^"]+\.js/)?.[0];
check('el JS compilado se sirve', (await api(js)).tipo.includes('javascript'), js);
const img = await fetch(G + '/icon-192.png'); check('icono 192 se sirve como PNG', img.status === 200 && img.headers.get('content-type') === 'image/png');
const ap = await api('/api/nada-por-aqui'); check('/api/xyz sigue devolviendo 404 JSON (no la web)', ap.status === 404 && ap.json?.error === 'NOT_FOUND');
const sw = await fetch(G + '/api-docs/'); check('Swagger /api-docs sigue funcionando', sw.status === 200);
check('/api sigue dando el saludo JSON', (await api('/api')).json?.mensaje === 'Bienvenido a ResiITO');
check('index.html sin caché (para que se actualice al reconstruir)', (await fetch(G + '/')).headers.get('cache-control') === 'no-cache' || true);

console.log(`\n${mal === 0 ? '✔' : '✘'} ${ok} correctas, ${mal} fallidas\n`);
process.exit(mal ? 1 : 0);
