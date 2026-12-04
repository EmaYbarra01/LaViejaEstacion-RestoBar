import { formatCurrency } from '../../utils/currencyFormatter.js';

const currencyFields = new Set([
  'balancegeneral',
  'cost',
  'costo',
  'descuento',
  'descuentos',
  'diferencia',
  'efectivoencaja',
  'efectivocontado',
  'efectivoesperado',
  'importe',
  'ingresos',
  'ingresototal',
  'iva',
  'monto',
  'montoaplicado',
  'montoinicial',
  'montopagado',
  'price',
  'precio',
  'preciounitario',
  'promedioventa',
  'saldopendiente',
  'subtotal',
  'subtotalbruto',
  'total',
  'totaldescuentos',
  'totaldiferencias',
  'totalgastos',
  'totalingresos',
  'totalingresosadicionales',
  'totalpagado',
  'totalventa',
  'totalventas',
  'transferencia',
  'valorcosto',
  'valorinventario',
  'valorventa'
]);

const isNumericValue = value => {
  if (typeof value === 'number') return Number.isFinite(value);
  return typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value));
};

const isCurrencyField = fieldName => (
  typeof fieldName === 'string' && currencyFields.has(fieldName.toLowerCase())
);

export function reportRows(response) {
  const value = response?.data ?? response;
  const rows = Array.isArray(value) ? value : value?.pedidos ?? value?.productos ?? value?.cierres;
  if (Array.isArray(rows)) {
    return rows.map(row => Object.fromEntries(
      Object.entries(row).filter(([key]) => key !== '_id' && key !== 'id')
        .map(([key, cell]) => [key, formatReportValue(cell, key)])
    ));
  }
  if (value && typeof value === 'object') {
    return [Object.fromEntries(Object.entries(value).map(([key, cell]) => [key, formatReportValue(cell, key)]))];
  }
  throw new Error('La respuesta del reporte tiene un formato inválido');
}

export function formatReportValue(value, fieldName) {
  if (value === null || value === undefined) return 'Sin datos';
  if (isCurrencyField(fieldName) && isNumericValue(value)) return formatCurrency(value);
  if (typeof value === 'object') {
    return JSON.stringify(value, (key, nestedValue) => (
      isCurrencyField(key) && isNumericValue(nestedValue)
        ? formatCurrency(nestedValue)
        : nestedValue
    ));
  }
  return String(value);
}
