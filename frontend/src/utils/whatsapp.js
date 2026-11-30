const normalizarNumeroNacional = (telefono) => {
  let numero = String(telefono ?? '').replace(/\D/g, '');

  if (!numero) {
    throw new Error('El teléfono de la reserva está vacío.');
  }

  if (numero.startsWith('549')) {
    numero = numero.slice(3);
  } else if (numero.startsWith('54')) {
    numero = numero.slice(2);
    if (numero.startsWith('9')) numero = numero.slice(1);
  }

  if (numero.startsWith('0')) numero = numero.slice(1);

  if (numero.length === 12) {
    const candidatos = [];
    for (let longitudCodigoArea = 2; longitudCodigoArea <= 4; longitudCodigoArea += 1) {
      if (numero.slice(longitudCodigoArea, longitudCodigoArea + 2) === '15') {
        candidatos.push(
          `${numero.slice(0, longitudCodigoArea)}${numero.slice(longitudCodigoArea + 2)}`
        );
      }
    }

    if (candidatos.length === 1) numero = candidatos[0];
  }

  if (numero.length !== 10 || numero.startsWith('0') || numero.startsWith('15')) {
    throw new Error(
      'El teléfono debe incluir código de área y celular argentino, sin 0 ni 15. Revisá el número antes de continuar.'
    );
  }

  return numero;
};

export const normalizarTelefonoWhatsApp = (telefono) => `549${normalizarNumeroNacional(telefono)}`;

export const crearEnlaceConfirmacionWhatsApp = (reserva, formatearFecha) => {
  const numero = normalizarTelefonoWhatsApp(reserva.telefono);
  const mesa = reserva.numeroMesa ?? reserva.mesa?.numero ?? 'Pendiente de asignación';
  const mensaje = [
    '🍽️ La Vieja Estación RestoBar',
    '',
    `Hola, ${reserva.cliente}.`,
    '',
    '✅ Tu reserva ha sido confirmada.',
    '',
    `📅 Fecha: ${formatearFecha(reserva.fecha)}`,
    `🕐 Hora: ${reserva.hora}`,
    `👥 Comensales: ${reserva.comensales} ${Number(reserva.comensales) === 1 ? 'persona' : 'personas'}`,
    `🪑 Mesa: ${mesa === 'Pendiente de asignación' ? mesa : `Mesa ${mesa}`}`,
    '',
    '¡Gracias por elegirnos! Te esperamos en la fecha y hora indicadas.'
  ].join('\n');

  // The wa.me redirect can corrupt 4-byte UTF-8 emoji sequences in the text.
  return `https://api.whatsapp.com/send?phone=${numero}&text=${encodeURIComponent(mensaje)}`;
};
