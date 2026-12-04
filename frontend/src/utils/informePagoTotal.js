import { getSalarioEmpleado } from './salarioEmpleado.js';

const monthKey = (year, month) => `${year}-${String(month).padStart(2, '0')}`;

const getMonthFromDate = value => {
  const match = String(value || '').match(/^(\d{4})-(\d{2})/);
  if (!match) return null;
  const month = Number(match[2]);
  return month >= 1 && month <= 12 ? monthKey(Number(match[1]), month) : null;
};

const ordinal = value => {
  const [year, month] = value.split('-').map(Number);
  return year * 12 + month - 1;
};

const fromOrdinal = value => monthKey(Math.floor(value / 12), (value % 12) + 1);

export const getCurrentArgentinaMonth = (now = new Date()) => (
  new Date(now.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 7)
);

export const getPeriodStatus = (net, paid) => {
  if (!(net > 0)) return 'Sin base';
  if (paid >= net) return 'Pagado';
  return paid > 0 ? 'Parcial' : 'Pendiente';
};

export const getReportFilename = (mode, employeeName) => {
  if (mode !== 'individual') return 'Informe total';
  const safeName = String(employeeName || 'Empleado')
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '') || 'Empleado';
  return `Informe de pago y ${safeName}`;
};

export const buildPayrollPeriods = (employees, currentMonth = getCurrentArgentinaMonth()) => {
  const periods = [];

  for (const employee of employees || []) {
    const paymentsByMonth = new Map();
    for (const payment of employee.pagos || []) {
      const month = Number(payment.mes);
      const year = Number(payment.anio);
      if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) continue;
      const key = monthKey(year, month);
      const entries = paymentsByMonth.get(key) || [];
      entries.push(payment);
      paymentsByMonth.set(key, entries);
    }

    const paymentMonths = [...paymentsByMonth.keys()];
    const hireMonth = getMonthFromDate(employee.fechaContratacion);
    const knownMonths = [hireMonth, ...paymentMonths].filter(Boolean).sort();
    const startMonth = knownMonths[0] || (employee.activo ? currentMonth : null);
    if (!startMonth) continue;

    const keys = new Set(paymentMonths);
    const start = ordinal(startMonth);
    const sortedPaymentMonths = paymentMonths.sort();
    const lastPaymentMonth = sortedPaymentMonths[sortedPaymentMonths.length - 1];
    const endMonth = employee.activo ? currentMonth : lastPaymentMonth;
    const end = endMonth ? ordinal(endMonth) : start - 1;
    for (let value = start; value <= end; value += 1) keys.add(fromOrdinal(value));

    const salaryBase = getSalarioEmpleado(employee);
    for (const key of [...keys].sort().reverse()) {
      const [year, month] = key.split('-').map(Number);
      const movements = (paymentsByMonth.get(key) || []).slice().sort((a, b) => (
        String(a.fechaPago || '').localeCompare(String(b.fechaPago || ''))
      ));
      const paid = movements.reduce((total, payment) => total + (Number(payment.monto) || 0), 0);
      const netEstimate = salaryBase > 0 ? salaryBase : null;

      periods.push({
        key: `${employee._id}-${key}`,
        employeeId: employee._id,
        employeeName: [employee.usuario?.nombre, employee.usuario?.apellido].filter(Boolean).join(' ') || 'Empleado sin nombre',
        role: employee.cargo || 'Sin puesto',
        active: employee.activo,
        year,
        month,
        period: key,
        base: salaryBase,
        additions: null,
        discounts: null,
        advances: null,
        netEstimate,
        paid,
        balance: netEstimate === null ? null : Math.max(netEstimate - paid, 0),
        status: getPeriodStatus(netEstimate, paid),
        settlementDate: null,
        movements
      });
    }
  }

  return periods;
};
