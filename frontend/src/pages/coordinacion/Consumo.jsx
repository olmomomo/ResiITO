import { useCallback, useEffect, useState } from 'react'
import { api } from '../../api.js'
import Encabezado from '../../components/Encabezado.jsx'
import { Cargando, ErrorCarga } from '../../components/Estados.jsx'

const INTERVALO_MS = 3000
const VENTANAS = [
  [5, '5 min'],
  [15, '15 min'],
  [60, '1 hora'],
]

const NOMBRE_MODULO = {
  auth: 'Acceso y registro',
  vacantes: 'Vacantes',
  postulaciones: 'Postulaciones',
  residencias: 'Residencias',
  reportes: 'Reportes',
  evaluaciones: 'Evaluaciones',
  otros: 'Otros',
}
const NOMBRE_ROL = { alumno: 'Alumno', empresa: 'Empresa', coordinador: 'Coordinación' }

const entero = new Intl.NumberFormat('es-MX')
const hora = new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

// Consulta /api/consumo cada 3 s. Se detiene si la pestaña no se ve o si el usuario pausa.
function useConsumo(minutos, enVivo) {
  const [estado, setEstado] = useState({ datos: null, error: null, actualizado: null })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    if (!enVivo) return undefined
    let vigente = true
    let temporizador = null
    let enCurso = false

    const cargar = async () => {
      if (enCurso) return
      enCurso = true
      clearTimeout(temporizador)
      temporizador = null
      try {
        const datos = await api(`/api/consumo?minutos=${minutos}`)
        if (vigente) setEstado({ datos, error: null, actualizado: new Date() })
      } catch (error) {
        if (vigente) setEstado((e) => ({ ...e, error }))
      }
      enCurso = false
      if (vigente && !document.hidden) temporizador = setTimeout(cargar, INTERVALO_MS)
    }
    const alVolver = () => {
      if (!document.hidden && temporizador === null) cargar()
    }

    cargar()
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      vigente = false
      clearTimeout(temporizador)
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [minutos, enVivo, version])

  const actualizarAhora = useCallback(() => setVersion((v) => v + 1), [])
  return { ...estado, actualizarAhora }
}

// Junta barras para que nunca haya más de ~120 columnas (ventana de 1 hora = 720 pasos de 5 s)
function agrupar(serie, paso) {
  const k = Math.max(1, Math.ceil(serie.length / 120))
  const grupos = []
  for (let i = 0; i < serie.length; i += k) {
    const parte = serie.slice(i, i + k)
    grupos.push({
      t: parte[0].t,
      total: parte.reduce((a, p) => a + p.total, 0),
      errores: parte.reduce((a, p) => a + p.errores, 0),
    })
  }
  return { grupos, segundos: paso * k }
}

export function Grafica({ serie, paso, minutos }) {
  const { grupos, segundos } = agrupar(serie, paso)
  const ancho = 600
  const alto = 150
  const max = Math.max(1, ...grupos.map((g) => g.total))
  const col = ancho / grupos.length
  const total = grupos.reduce((a, g) => a + g.total, 0)

  return (
    <figure className="grafica">
      <svg
        viewBox={`0 0 ${ancho} ${alto + 22}`}
        role="img"
        aria-label={`Peticiones al backend en los últimos ${minutos} minutos: ${total} en total`}
        preserveAspectRatio="none"
      >
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <line key={f} x1="0" x2={ancho} y1={alto - alto * f} y2={alto - alto * f} className="grafica-guia" />
        ))}
        {grupos.map((g, i) => {
          const h = (g.total / max) * alto
          const hErr = g.total ? (g.errores / g.total) * h : 0
          return (
            <g key={g.t}>
              <rect x={i * col + 0.5} y={alto - h} width={Math.max(col - 1, 0.8)} height={h} className="grafica-barra" />
              {hErr > 0 && (
                <rect x={i * col + 0.5} y={alto - hErr} width={Math.max(col - 1, 0.8)} height={hErr} className="grafica-error" />
              )}
            </g>
          )
        })}
        <line x1="0" x2={ancho} y1={alto} y2={alto} className="grafica-eje" />
        <text x="0" y={alto + 16} className="grafica-texto">hace {minutos} min</text>
        <text x={ancho} y={alto + 16} textAnchor="end" className="grafica-texto">ahora</text>
      </svg>
      <figcaption>
        Peticiones cada {segundos} s · máximo {max} <span className="leyenda-error">rojo: errores del servidor</span>
      </figcaption>
    </figure>
  )
}

function Indicador({ etiqueta, valor, detalle, alerta }) {
  return (
    <div className={`indicador${alerta ? ' indicador--alerta' : ''}`}>
      <span className="indicador-etiqueta">{etiqueta}</span>
      <strong className="indicador-valor">{valor}</strong>
      {detalle && <small>{detalle}</small>}
    </div>
  )
}

export function Modulos({ modulos }) {
  const max = Math.max(1, ...modulos.map((m) => m.total))
  return (
    <ol className="modulos">
      {modulos.map((m, i) => (
        <li key={m.modulo} className={i === 0 && m.total > 0 ? 'modulo modulo--lider' : 'modulo'}>
          <div className="modulo-cabeza">
            <strong>{NOMBRE_MODULO[m.modulo] ?? m.modulo}</strong>
            <span>
              {entero.format(m.total)} <small>({m.porcentaje}%)</small>
            </span>
          </div>
          <div className="modulo-pista" aria-hidden="true">
            <div className="modulo-barra" style={{ width: `${(m.total / max) * 100}%` }} />
          </div>
          <small className="modulo-pie">
            {m.ms_promedio} ms promedio · p95 {m.ms_p95} ms
            {m.errores_5xx > 0 && <span className="texto-error"> · {m.errores_5xx} errores del servidor</span>}
            {m.errores_4xx > 0 && <span> · {m.errores_4xx} rechazadas (4xx)</span>}
          </small>
        </li>
      ))}
    </ol>
  )
}

function Recientes({ lista }) {
  if (lista.length === 0) return <p className="nota">Todavía no hay peticiones. Abre ResiITO desde tu celular y navega.</p>
  return (
    <div className="tabla-envoltura">
      <table className="tabla">
        <thead>
          <tr>
            <th>Hora</th>
            <th>Petición</th>
            <th>Estado</th>
            <th className="numero">Tiempo</th>
            <th>Quién</th>
          </tr>
        </thead>
        <tbody>
          {lista.map((p, i) => (
            <tr key={`${p.ts}-${i}`}>
              <td className="nowrap">{hora.format(new Date(p.ts))}</td>
              <td>
                <span className="metodo">{p.metodo}</span> <code>{p.ruta}</code>
              </td>
              <td className={p.status >= 500 ? 'texto-error' : p.status >= 400 ? 'texto-aviso' : ''}>{p.status}</td>
              <td className="numero">{p.ms} ms</td>
              <td className="nowrap">{p.usuario ? `${NOMBRE_ROL[p.usuario.rol] ?? p.usuario.rol} #${p.usuario.id}` : 'Visitante'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function PanelConsumo({ d }) {
  const c = d.conectados
  const lider = d.por_modulo[0]
  return (
    <>
      <div className="indicadores">
        <Indicador etiqueta="Peticiones por minuto" valor={entero.format(d.peticiones_por_minuto)} detalle={`${entero.format(d.total_ventana)} en ${d.ventana_minutos} min`} />
        <Indicador
          etiqueta="Conectados ahora"
          valor={c.usuarios}
          detalle={`${c.alumnos} alumnos · ${c.empresas} empresas · ${c.coordinadores} coord.${c.visitantes ? ` · ${c.visitantes} visitantes` : ''}`}
        />
        <Indicador etiqueta="Errores del servidor" valor={d.errores_5xx} detalle={d.errores_5xx ? 'Revisa la consola del backend' : 'Sin errores 5xx'} alerta={d.errores_5xx > 0} />
        <Indicador etiqueta="Tiempo de respuesta" valor={`${d.ms_p95} ms`} detalle={`p95 · promedio ${d.ms_promedio} ms`} />
      </div>

      <section className="hoja panel" aria-labelledby="t-grafica">
        <h2 id="t-grafica">Peticiones en vivo</h2>
        <Grafica serie={d.serie} paso={d.paso_segundos} minutos={d.ventana_minutos} />
      </section>

      <section className="hoja panel" aria-labelledby="t-modulos">
        <h2 id="t-modulos">Qué parte del backend se usa más</h2>
        {lider?.total > 0 && (
          <p className="nota">
            Más usado: <strong>{NOMBRE_MODULO[lider.modulo]}</strong> con {lider.porcentaje}% de las peticiones.
          </p>
        )}
        <Modulos modulos={d.por_modulo} />
      </section>

      <section className="hoja panel" aria-labelledby="t-recientes">
        <h2 id="t-recientes">Últimas peticiones</h2>
        <Recientes lista={d.recientes} />
      </section>
    </>
  )
}

// Direcciones y código QR para abrir ResiITO desde el celular
function AccesoCelular() {
  const [acceso, setAcceso] = useState(null)
  const [error, setError] = useState(null)
  useEffect(() => {
    api('/api/consumo/acceso').then(setAcceso).catch(setError)
  }, [])

  return (
    <details className="hoja panel acceso-celular">
      <summary>Abrir ResiITO en tu celular</summary>
      {error && <p className="nota">{error.message}</p>}
      {!acceso && !error && <Cargando />}
      {acceso && (
        <>
          <p className="nota">
            Conecta el celular a la <strong>misma red Wi‑Fi</strong> que esta computadora y escanea el código (o escribe la dirección).
          </p>
          {!acceso.frontend_servido && (
            <p className="franja-aviso" role="note">
              La web aún no está compilada: ejecuta <code>npm run build</code> en la raíz del proyecto y reinicia el backend. Si no, el celular solo vería la API.
            </p>
          )}
          {acceso.direcciones.length === 0 && <p className="nota">No se detectó ninguna red. Conéctate a Wi‑Fi o usa un túnel (ver README).</p>}
          <ul className="direcciones">
            {acceso.direcciones.map((d) => (
              <li key={d.url}>
                <img src={d.qr} width="132" height="132" alt={`Código QR para abrir ${d.url}`} />
                <div>
                  <strong className="direccion">{d.url}</strong>
                  <small>{d.tipo === 'publica' ? 'Dirección pública (funciona fuera de tu red)' : `Red local · ${d.interfaz}${d.virtual ? ' (probablemente virtual)' : ''}`}</small>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </details>
  )
}

export default function Consumo() {
  const [minutos, setMinutos] = useState(15)
  const [enVivo, setEnVivo] = useState(true)
  const { datos, error, actualizado, actualizarAhora } = useConsumo(minutos, enVivo)

  return (
    <>
      <Encabezado
        titulo="Consumo del servicio"
        accion={
          <button type="button" className="boton boton--secundario" onClick={() => setEnVivo((v) => !v)}>
            {enVivo ? 'Pausar' : 'Reanudar'}
          </button>
        }
      >
        Lo que está pidiendo tu app móvil y tu web al backend, en tiempo real.
      </Encabezado>

      <div className="consumo-barra">
        <div className="pestanas" role="group" aria-label="Periodo">
          {VENTANAS.map(([m, texto]) => (
            <button key={m} type="button" aria-pressed={minutos === m} onClick={() => setMinutos(m)}>
              {texto}
            </button>
          ))}
        </div>
        <p className="en-vivo" role="status">
          <span className={`punto${enVivo && !error ? ' punto--vivo' : ''}`} aria-hidden="true" />
          {error ? 'Sin conexión con el backend' : enVivo ? 'En vivo' : 'En pausa'}
          {actualizado && <small> · {hora.format(actualizado)}</small>}
        </p>
        {!enVivo && (
          <button type="button" className="boton boton--tenue" onClick={actualizarAhora}>Actualizar</button>
        )}
      </div>

      {error && !datos && <ErrorCarga error={error} onReintentar={actualizarAhora} />}
      {!datos && !error && <Cargando texto="Leyendo el consumo del backend…" />}
      {error && datos && <p className="franja-aviso" role="alert">{error.message} Mostrando el último dato recibido.</p>}
      {datos && <PanelConsumo d={datos} />}

      <AccesoCelular />
    </>
  )
}
