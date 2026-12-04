export function formatearEntradaFecha(valor) {
  const digitos = valor.replace(/\D/g, '').slice(0, 8);
  if (digitos.length <= 2) return digitos;
  if (digitos.length <= 4) return `${digitos.slice(0, 2)}/${digitos.slice(2)}`;
  return `${digitos.slice(0, 2)}/${digitos.slice(2, 4)}/${digitos.slice(4)}`;
}

export function mesPermitido(valor) {
  if (valor === '') return true;
  if (!/^\d{1,2}$/.test(valor)) return false;
  return valor.length === 1 || (Number(valor) >= 1 && Number(valor) <= 12);
}

export function fechaISO(texto) {
  const valor = texto.trim();
  const partes = /^\d{8}$/.test(valor)
    ? [valor.slice(0, 2), valor.slice(2, 4), valor.slice(4)]
    : valor.split('/');
  if (partes.length !== 3 || !/^\d{2}$/.test(partes[0]) ||
      !/^\d{2}$/.test(partes[1]) || !/^\d{4}$/.test(partes[2])) return null;

  const [dia, mes, anio] = partes.map(Number);
  if (anio < 1 || mes < 1 || mes > 12 || dia < 1) return null;
  const diasMes = [31, (anio % 4 === 0 && (anio % 100 !== 0 || anio % 400 === 0)) ? 29 : 28,
    31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (dia > diasMes[mes - 1]) return null;
  return `${partes[2]}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

export function fechaTexto(iso) {
  if (!iso) return '';
  const [anio, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${anio}`;
}

