import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import html2pdf from 'html2pdf.js';
import { getInformePagoTotal } from '../helpers/queriesEmpleados';
import { buildPayrollPeriods, getPeriodStatus, getReportFilename } from '../utils/informePagoTotal';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import DownloadIcon from '@mui/icons-material/Download';
import PrintIcon from '@mui/icons-material/Print';
import './InformePagoTotal.css';

const months = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];
const formatPeriod = value => {
  const [year, month] = value.split('-').map(Number);
  return `${months[month - 1]} ${year}`;
};

const money = value => `$${new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
}).format(Number(value) || 0)}`;

const formatDate = value => {
  const dateOnly = String(value || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOnly)) return 'No disponible';
  const [year, month, day] = dateOnly.split('-');
  return `${day}/${month}/${year}`;
};

const formatDateTime = value => {
  if (!value) return 'No disponible';
  const datePart = formatDate(value);
  const time = String(value).slice(11, 16);
  return time ? `${datePart} ${time}` : datePart;
};

const InformePagoTotal = () => {
  const navigate = useNavigate();
  const pdfRef = useRef(null);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pdfError, setPdfError] = useState('');
  const [pdfLoading, setPdfLoading] = useState(false);
  const [mode, setMode] = useState('individual');
  const [employeeId, setEmployeeId] = useState('');
  const [year, setYear] = useState('Todos');
  const [month, setMonth] = useState('Todos');
  const [period, setPeriod] = useState('Todos');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [status, setStatus] = useState('Todos');
  const [expanded, setExpanded] = useState({});

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    getInformePagoTotal(controller.signal)
      .then(data => {
        setEmployees(data.empleados);
        setEmployeeId(current => current || data.empleados[0]?._id || '');
      })
      .catch(requestError => {
        if (requestError.name !== 'CanceledError' && requestError.name !== 'AbortError') {
          setError(requestError.response?.data?.message || 'No se pudo cargar el Informe de Pago Total.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, []);

  const payrollPeriods = useMemo(() => buildPayrollPeriods(employees), [employees]);
  const selectedEmployee = employees.find(employee => employee._id === employeeId) || employees[0];
  const employeeName = [selectedEmployee?.usuario?.nombre, selectedEmployee?.usuario?.apellido].filter(Boolean).join(' ') || 'Empleado';
  const filenameBase = getReportFilename(mode, employeeName);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = filenameBase;
    return () => {
      document.title = previousTitle;
    };
  }, [filenameBase]);

  const years = useMemo(() => [...new Set(payrollPeriods.map(item => item.year))]
    .sort((a, b) => b - a), [payrollPeriods]);
  const periodOptions = useMemo(() => [...new Set(payrollPeriods.map(item => item.period))]
    .sort().reverse(), [payrollPeriods]);

  const filteredPeriods = useMemo(() => payrollPeriods.flatMap(item => {
    if (mode === 'individual' && item.employeeId !== (selectedEmployee?._id || employeeId)) return [];
    if (mode === 'general' && employeeId && item.employeeId !== employeeId) return [];
    if (year !== 'Todos' && item.year !== Number(year)) return [];
    if (month !== 'Todos' && item.month !== Number(month)) return [];
    if (period !== 'Todos' && item.period !== period) return [];

    let movements = item.movements;
    if (dateFrom || dateTo) {
      movements = movements.filter(movement => {
        const paymentDate = String(movement.fechaPago || '').slice(0, 10);
        return paymentDate
          && (!dateFrom || paymentDate >= dateFrom)
          && (!dateTo || paymentDate <= dateTo);
      });
      if (!movements.length) return [];
    }

    const paid = movements.reduce((total, movement) => total + (Number(movement.monto) || 0), 0);
    const balance = item.netEstimate === null ? null : Math.max(item.netEstimate - paid, 0);
    const currentStatus = getPeriodStatus(item.netEstimate, paid);
    if (status !== 'Todos' && currentStatus !== status) return [];

    return [{ ...item, movements, paid, balance, status: currentStatus }];
  }), [payrollPeriods, mode, selectedEmployee, employeeId, year, month, period, dateFrom, dateTo, status]);

  const totals = useMemo(() => filteredPeriods.reduce((result, item) => {
    result.base += item.base;
    result.paid += item.paid;
    result.balance += item.balance || 0;
    result.periods += 1;
    result.employees.add(item.employeeId);
    if (item.status === 'Pagado') result.paidPeriods += 1;
    if (item.status === 'Parcial') result.partialPeriods += 1;
    if (item.status === 'Pendiente') result.pendingPeriods += 1;
    return result;
  }, {
    base: 0,
    paid: 0,
    balance: 0,
    periods: 0,
    employees: new Set(),
    paidPeriods: 0,
    partialPeriods: 0,
    pendingPeriods: 0
  }), [filteredPeriods]);

  const clearFilters = () => {
    setEmployeeId(mode === 'individual' ? selectedEmployee?._id || '' : '');
    setYear('Todos');
    setMonth('Todos');
    setPeriod('Todos');
    setDateFrom('');
    setDateTo('');
    setStatus('Todos');
    setExpanded({});
  };

  const handleModeChange = nextMode => {
    setMode(nextMode);
    if (nextMode === 'individual' && !employeeId) setEmployeeId(employees[0]?._id || '');
    if (nextMode === 'general') setEmployeeId('');
  };

  const handleDownloadPdf = async () => {
    if (!pdfRef.current || !filteredPeriods.length) return;
    setPdfLoading(true);
    setPdfError('');
    try {
      await html2pdf().set({
        margin: [10, 9, 12, 9],
        filename: `${filenameBase}.pdf`,
        image: { type: 'jpeg', quality: 0.96 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' },
        pagebreak: { mode: ['css', 'legacy'], avoid: ['.pay-report-pdf-period'] }
      }).from(pdfRef.current).save();
    } catch (pdfGenerationError) {
      console.error('Error al generar el PDF del Informe de Pago Total:', pdfGenerationError);
      setPdfError('No se pudo generar el PDF. Probá nuevamente o usá Imprimir.');
    } finally {
      setPdfLoading(false);
    }
  };

  const handlePrint = () => {
    if (!filteredPeriods.length) return;
    document.title = filenameBase;
    window.print();
  };

  return (
    <main className="pay-report-page">
      <div className="pay-report-toolbar no-print">
        <button type="button" className="pay-report-back" onClick={() => navigate('/admin/empleados')}>
          <ArrowBackIcon fontSize="small" /> Volver a Empleados
        </button>
        <div className="pay-report-actions">
          <button type="button" onClick={handlePrint} disabled={loading || !filteredPeriods.length}>
            <PrintIcon fontSize="small" /> Imprimir
          </button>
          <button type="button" className="primary" onClick={handleDownloadPdf} disabled={loading || pdfLoading || !filteredPeriods.length}>
            <DownloadIcon fontSize="small" /> {pdfLoading ? 'Generando PDF…' : 'Descargar PDF'}
          </button>
        </div>
      </div>

      <section className="pay-report-card">
        <header className="pay-report-header">
          <div>
            <span className="pay-report-brand">LA VIEJA ESTACIÓN RESTO-BAR</span>
            <h1>Informe de Pago Total</h1>
            <p>Historial salarial y detalle de movimientos de pago</p>
          </div>
          <span className="pay-report-scope">
            {mode === 'individual' ? 'INFORME INDIVIDUAL' : 'INFORME GENERAL'}
          </span>
        </header>

        <div className="pay-report-tabs no-print" role="tablist" aria-label="Modalidad del informe">
          <button type="button" role="tab" aria-selected={mode === 'individual'} className={mode === 'individual' ? 'active' : ''} onClick={() => handleModeChange('individual')}>
            Informe individual
          </button>
          <button type="button" role="tab" aria-selected={mode === 'general'} className={mode === 'general' ? 'active' : ''} onClick={() => handleModeChange('general')}>
            Informe general
          </button>
        </div>

        <section className="pay-report-filters no-print" aria-label="Filtros del informe">
          <label>
            Empleado
            <select
              value={mode === 'general' && !employeeId ? 'Todos' : employeeId}
              onChange={event => setEmployeeId(event.target.value === 'Todos' ? '' : event.target.value)}
            >
              {mode === 'general' && <option value="Todos">Todos los empleados</option>}
              {employees.map(item => (
                <option key={item._id} value={item._id}>
                  {[item.usuario?.nombre, item.usuario?.apellido].filter(Boolean).join(' ')}
                </option>
              ))}
            </select>
          </label>
          <label>
            Año
            <select value={year} onChange={event => setYear(event.target.value)}>
              <option>Todos</option>
              {years.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label>
            Mes
            <select value={month} onChange={event => setMonth(event.target.value)}>
              <option>Todos</option>
              {months.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
            </select>
          </label>
          <label>
            Período salarial
            <select value={period} onChange={event => setPeriod(event.target.value)}>
              <option>Todos</option>
              {periodOptions.map(value => {
                const [periodYear, periodMonth] = value.split('-').map(Number);
                return <option key={value} value={value}>{months[periodMonth - 1]} {periodYear}</option>;
              })}
            </select>
          </label>
          <label>
            Fecha desde (pago)
            <input type="date" value={dateFrom} max={dateTo || undefined} onChange={event => setDateFrom(event.target.value)} />
          </label>
          <label>
            Fecha hasta (pago)
            <input type="date" value={dateTo} min={dateFrom || undefined} onChange={event => setDateTo(event.target.value)} />
          </label>
          <label>
            Estado del pago
            <select value={status} onChange={event => setStatus(event.target.value)}>
              <option>Todos</option>
              <option>Pagado</option>
              <option>Parcial</option>
              <option>Pendiente</option>
              <option>Sin base</option>
            </select>
          </label>
          <button type="button" className="pay-report-clear" onClick={clearFilters}>Limpiar filtros</button>
        </section>

        {error && <div className="pay-report-alert error" role="alert">{error}</div>}
        {pdfError && <div className="pay-report-alert error no-print" role="alert">{pdfError}</div>}
        <div className="pay-report-alert info">
          <strong>Importes estimados:</strong> el sistema conserva el sueldo mensual vigente y los pagos, pero no registra liquidaciones históricas, adicionales, descuentos ni adelantos. El neto y el saldo se estiman con el sueldo base vigente; los conceptos no almacenados se identifican como “No disponible”. Para empleados activos se estiman períodos desde la contratación hasta el mes actual; para inactivos solo hasta el último pago registrado, porque no se conserva la fecha de baja.
        </div>
        <div className="pay-report-alert info secondary">
          <strong>Fecha de registro:</strong> se muestra para movimientos nuevos. Los pagos anteriores a esta mejora no guardaban esa fecha y figuran como “No disponible”.
        </div>

        {mode === 'individual' && selectedEmployee && (
          <section className="pay-report-employee">
            <div>
              <span>Empleado</span>
              <strong>{[selectedEmployee.usuario?.nombre, selectedEmployee.usuario?.apellido].filter(Boolean).join(' ')}</strong>
            </div>
            <div>
              <span>Puesto</span>
              <strong>{selectedEmployee.cargo || 'No especificado'}</strong>
            </div>
            <div>
              <span>Fecha de contratación</span>
              <strong>{formatDate(selectedEmployee.fechaContratacion)}</strong>
            </div>
            <div>
              <span>Estado</span>
              <strong>{selectedEmployee.activo ? 'Activo' : 'Inactivo'}</strong>
            </div>
          </section>
        )}

        <section className="pay-report-summary">
          <div className="pay-report-section-title">
            <div>
              <h2>{mode === 'individual' ? 'Resumen financiero individual' : 'Resumen financiero general'}</h2>
              <p>{totals.periods} períodos · {totals.employees.size} empleados en los resultados</p>
            </div>
          </div>
          <div className="pay-report-metrics">
            <Metric label="Salario base estimado" value={money(totals.base)} />
            <Metric label="Adicionales registrados" value="No disponible" unavailable />
            <Metric label="Descuentos registrados" value="No disponible" unavailable />
            <Metric label="Adelantos registrados" value="No disponible" unavailable />
            <Metric label="Total abonado" value={money(totals.paid)} variant="paid" />
            <Metric label="Saldo pendiente estimado" value={money(totals.balance)} variant="pending" />
          </div>
          {mode === 'general' && (
            <div className="pay-report-counts">
              <span><strong>Empleados:</strong> {totals.employees.size}</span>
              <span><strong>Pagadas:</strong> {totals.paidPeriods}</span>
              <span><strong>Parciales:</strong> {totals.partialPeriods}</span>
              <span><strong>Pendientes:</strong> {totals.pendingPeriods}</span>
            </div>
          )}
        </section>

        <section className="pay-report-table-section">
          <div className="pay-report-section-title">
            <div>
              <h2>{mode === 'individual' ? 'Historial salarial' : 'Liquidaciones por empleado y período'}</h2>
              {(dateFrom || dateTo) && <p>El rango de fechas filtra los movimientos por su fecha de pago; se ocultan períodos sin movimientos en el rango.</p>}
            </div>
          </div>
          {loading ? (
            <div className="pay-report-state">Cargando datos del informe…</div>
          ) : !error && filteredPeriods.length ? (
            <div className="pay-report-table-wrap">
              <table className="pay-report-table">
                <thead>
                  <tr>
                    <th>Período salarial</th>
                    {mode === 'general' && <th>Empleado / puesto</th>}
                    <th>Fecha liquidación</th>
                    <th>Salario base</th>
                    <th>Adicionales</th>
                    <th>Descuentos</th>
                    <th>Adelantos</th>
                    <th>Neto estimado</th>
                    <th>Total abonado</th>
                    <th>Saldo estimado</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPeriods.map(item => (
                    <ReportPeriodRow
                      key={item.key}
                      item={item}
                      general={mode === 'general'}
                      expanded={Boolean(expanded[item.key])}
                      onToggle={() => setExpanded(current => ({ ...current, [item.key]: !current[item.key] }))}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          ) : !error && (
            <div className="pay-report-state">No hay períodos que coincidan con los filtros seleccionados.</div>
          )}
        </section>

        <footer className="pay-report-footer">
          Los movimientos de pago provienen de los registros del sistema. Los campos estimados no reemplazan una liquidación salarial formal.
        </footer>
      </section>

      {!loading && !error && (
        <div className="pay-report-pdf-host" aria-hidden="true">
          <PdfDocument
            refElement={pdfRef}
            mode={mode}
            filenameBase={filenameBase}
            employee={selectedEmployee}
            periods={filteredPeriods}
            totals={totals}
          />
        </div>
      )}
    </main>
  );
};

const Metric = ({ label, value, variant = '', unavailable = false }) => (
  <article className={`pay-report-metric ${variant} ${unavailable ? 'unavailable' : ''}`}>
    <span>{label}</span>
    <strong>{value}</strong>
  </article>
);

const ReportPeriodRow = ({ item, general, expanded, onToggle }) => (
  <>
    <tr className="pay-report-period-row">
      <td>
        <button type="button" className="pay-report-expand" aria-expanded={expanded} onClick={onToggle}>
          {expanded ? '▼' : '▶'} {months[item.month - 1]} {item.year}
        </button>
      </td>
      {general && (
        <td>
          {item.employeeName}
          <small>{item.role}{item.active ? '' : ' · Inactivo'}</small>
        </td>
      )}
      <td>No registrada</td>
      <td>{money(item.base)}</td>
      <td>No disponible</td>
      <td>No disponible</td>
      <td>No disponible</td>
      <td>{item.netEstimate === null ? 'No disponible' : money(item.netEstimate)}</td>
      <td>{money(item.paid)}</td>
      <td>{item.balance === null ? 'No disponible' : money(item.balance)}</td>
      <td><span className={`pay-report-status ${item.status.toLowerCase().replace(/\s+/g, '-')}`}>{item.status}</span></td>
    </tr>
    {expanded && (
      <tr className="pay-report-movement-row">
        <td colSpan={general ? 11 : 10}>
          <div className="pay-report-movement-heading">
            <strong>Movimientos · {item.employeeName} · {months[item.month - 1]} {item.year}</strong>
            <span>Fecha de pago y fecha de registro se muestran por separado.</span>
          </div>
          {item.movements.length ? (
            <div className="pay-report-movements">
              {item.movements.map((movement, index) => (
                <div className="pay-report-movement" key={movement._id || `${item.key}-${index}`}>
                  <span><b>Fecha de pago:</b> {formatDate(movement.fechaPago)}</span>
                  <span><b>Registrado:</b> {formatDateTime(movement.fechaRegistro)}</span>
                  <span><b>Método:</b> {movement.metodoPago || 'No disponible'}</span>
                  <strong>{money(movement.monto)}</strong>
                  {movement.observaciones && <small>{movement.observaciones}</small>}
                </div>
              ))}
            </div>
          ) : <p className="pay-report-no-movements">No hay pagos registrados para este período.</p>}
        </td>
      </tr>
    )}
  </>
);

const PdfDocument = ({ refElement, mode, filenameBase, employee, periods, totals }) => (
  <article className="pay-report-pdf-document" ref={refElement}>
    <header className="pay-report-pdf-header">
      <span>LA VIEJA ESTACIÓN RESTO-BAR</span>
      <h1>Informe de Pago Total</h1>
      <p>{mode === 'individual'
        ? [employee?.usuario?.nombre, employee?.usuario?.apellido].filter(Boolean).join(' ')
        : 'Todos los empleados'}
      </p>
      {mode === 'individual' && <p>Puesto: {employee?.cargo || 'No especificado'}</p>}
      <p>Nombre del archivo: {filenameBase}.pdf</p>
      <p>Período consultado: {periods.length
        ? `${formatPeriod([...periods.map(item => item.period)].sort()[0])} a ${formatPeriod([...periods.map(item => item.period)].sort().slice(-1)[0])}`
        : 'Sin períodos'}
      </p>
      <p>Generado: {formatDate(new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10))}</p>
    </header>

    <div className="pay-report-pdf-summary">
      <PdfMetric label="Salario base estimado" value={money(totals.base)} />
      <PdfMetric label="Adicionales / descuentos / adelantos" value="No disponibles en el sistema" />
      <PdfMetric label="Total abonado" value={money(totals.paid)} />
      <PdfMetric label="Saldo pendiente estimado" value={money(totals.balance)} />
    </div>
    <p className="pay-report-pdf-disclaimer">
      El neto y el saldo se estiman con el sueldo mensual vigente. El sistema no conserva liquidaciones históricas ni ajustes de adicionales, descuentos o adelantos.
    </p>

    {periods.map(item => (
      <section className="pay-report-pdf-period" key={item.key}>
        <h2>{months[item.month - 1]} {item.year}{mode === 'general' ? ` · ${item.employeeName} (${item.role})` : ''}</h2>
        <table>
          <tbody>
            <tr><th>Salario base</th><td>{money(item.base)}</td><th>Neto estimado</th><td>{item.netEstimate === null ? 'No disponible' : money(item.netEstimate)}</td></tr>
            <tr><th>Adicionales</th><td>No disponible</td><th>Descuentos</th><td>No disponible</td></tr>
            <tr><th>Adelantos</th><td>No disponible</td><th>Total abonado</th><td>{money(item.paid)}</td></tr>
            <tr><th>Fecha de liquidación</th><td>No registrada</td><th>Saldo estimado</th><td>{item.balance === null ? 'No disponible' : money(item.balance)}</td></tr>
            <tr><th>Estado</th><td colSpan="3">{item.status}</td></tr>
          </tbody>
        </table>
        <h3>Movimientos de pago</h3>
        {item.movements.length ? (
          <table>
            <thead>
              <tr><th>Fecha de pago</th><th>Fecha de registro</th><th>Método</th><th>Importe</th><th>Observaciones</th></tr>
            </thead>
            <tbody>
              {item.movements.map((movement, index) => (
                <tr key={movement._id || `${item.key}-${index}`}>
                  <td>{formatDate(movement.fechaPago)}</td>
                  <td>{formatDateTime(movement.fechaRegistro)}</td>
                  <td>{movement.metodoPago || 'No disponible'}</td>
                  <td>{money(movement.monto)}</td>
                  <td>{movement.observaciones || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p>No hay pagos registrados para este período.</p>}
      </section>
    ))}
    <footer>Informe generado desde La Vieja Estación Resto-Bar · {filenameBase}.pdf</footer>
  </article>
);

const PdfMetric = ({ label, value }) => (
  <div><span>{label}</span><strong>{value}</strong></div>
);

export default InformePagoTotal;
