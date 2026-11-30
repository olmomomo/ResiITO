
import dotenv from 'dotenv';

dotenv.config();

const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

export const urlFrontend = (ruta) =>
  `${(process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '')}${ruta}`;

const escapar = (texto) =>
  String(texto).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

const plantilla = ({ nombre, parrafo, enlace, boton, nota }) => `
<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#111">
  <div style="background:#111;color:#fff;padding:16px 24px;border-bottom:4px solid #f07d1a">
    <strong style="font-size:20px">ResiITO</strong>
  </div>
  <div style="padding:24px">
    <p>Hola, ${escapar(nombre)}:</p>
    <p>${parrafo}</p>
    <p style="margin:28px 0">
      <a href="${escapar(enlace)}" style="background:#f07d1a;color:#111;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:bold">${boton}</a>
    </p>
    <p style="font-size:13px;color:#555">${nota}</p>
    <p style="font-size:13px;color:#555">
      Si el botón no funciona, copia este enlace en tu navegador:<br>
      ${escapar(enlace)}
    </p>
  </div>
</div>`;

export async function enviarCorreo({ para, asunto, texto, html }) {
  const apiKey = process.env.BREVO_API_KEY;
  const remitente = process.env.BREVO_FROM_EMAIL;
  const nombreRemitente = process.env.BREVO_FROM_NAME || 'ResiITO';

  if (!apiKey) {
    throw new Error('BREVO_API_KEY no está configurada en el backend.');
  }

  if (!remitente) {
    throw new Error('BREVO_FROM_EMAIL no está configurada en el backend.');
  }

  if (!para || !asunto || (!texto && !html)) {
    throw new Error('Faltan datos obligatorios para enviar el correo.');
  }

  const respuesta = await fetch(BREVO_API_URL, {
    method: 'POST',
    headers: {
      'accept': 'application/json',
      'api-key': apiKey,
      'content-type': 'application/json'
    },
    body: JSON.stringify({
      sender: {
        name: nombreRemitente,
        email: remitente
      },
      to: [
        {
          email: para
        }
      ],
      subject: asunto,
      textContent: texto,
      htmlContent: html
    }),
    signal: AbortSignal.timeout(20000)
  });

  const resultado = await respuesta.json().catch(() => ({}));

  if (!respuesta.ok) {
    console.error('Error de Brevo:', {
      status: respuesta.status,
      message: resultado.message || 'No se pudo enviar el correo.',
      code: resultado.code
    });

    throw new Error(
      `Brevo rechazó el envío (${respuesta.status}): ${
        resultado.message || resultado.code || 'Error desconocido'
      }`
    );
  }

  console.log('Correo aceptado por Brevo:', {
    para,
    asunto,
    messageId: resultado.messageId
  });

  return resultado;
}

export const correoActivacion = ({ nombre, correo, enlace, horas }) =>
  enviarCorreo({
    para: correo,
    asunto: 'Activa tu cuenta de ResiITO',
    texto: `Hola, ${nombre}:

La coordinación de residencias del Tecnológico de Oaxaca creó tu cuenta en ResiITO. Crea tu contraseña para entrar:

${enlace}

El enlace vence en ${horas} horas.`,
    html: plantilla({
      nombre,
      parrafo: 'La coordinación de residencias del Tecnológico de Oaxaca creó tu cuenta en ResiITO. Crea tu contraseña para empezar a usarla.',
      enlace,
      boton: 'Crear mi contraseña',
      nota: `El enlace vence en ${horas} horas. Si no esperabas este correo, ignóralo.`
    })
  });

export const correoRestablecimiento = ({ nombre, correo, enlace, horas }) =>
  enviarCorreo({
    para: correo,
    asunto: 'Restablece tu contraseña de ResiITO',
    texto: `Hola, ${nombre}:

La coordinación solicitó restablecer tu contraseña de ResiITO. Para elegir una nueva, abre:

${enlace}

El enlace vence en ${horas} horas. Si no lo abres, tu contraseña actual sigue funcionando.`,
    html: plantilla({
      nombre,
      parrafo: 'La coordinación solicitó restablecer tu contraseña de ResiITO. Abre el enlace para elegir una nueva.',
      enlace,
      boton: 'Elegir nueva contraseña',
      nota: `El enlace vence en ${horas} horas. Si no lo abres, tu contraseña actual sigue funcionando.`
    })
  });
