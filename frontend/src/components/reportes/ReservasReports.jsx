import { useState, useEffect } from 'react';
import apiClient from '../../api/apiClient';
import ReportePDF from './ReportePDF';
import { reportRows } from './reportData';
import FechaManual from '../FechaManual';
import { fechaISO, fechaTexto } from '../../utils/fechaManual';
import './ReservasReports.css';

const API_URL = import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

function ReservasReports({ selectedSubType }) {
  const [reportType, setReportType] = useState(selectedSubType || 'ocupacion');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [dateRange, setDateRange] = useState({
    startDate: fechaTexto(new Date(new Date().setDate(new Date().getDate() - 30)).toISOString().split('T')[0]),
    endDate: fechaTexto(new Date().toISOString().split('T')[0])
  });

  useEffect(() => {
    if (selectedSubType) {
      setReportType(selectedSubType);
    }
  }, [selectedSubType]);

  useEffect(() => {
    setData(null);
    setError(null);
  }, [reportType]);

  const handleGenerateReport = async () => {
    const inicio = fechaISO(dateRange.startDate);
    const fin = fechaISO(dateRange.endDate);
    if (!inicio || !fin || inicio > fin) {
      setData(null);
      setError('Ingresá un rango de fechas válido en formato DD/MM/AAAA.');
      return;
    }
    try {
      setLoading(true);
      setError(null);
      if (reportType === 'ingresos') {
        setData(null);
        setError('El sistema no registra pagos vinculados a reservas; no es posible calcular sus ingresos.');
        return;
      }

      const params = new URLSearchParams();
      params.append('fechaInicio', inicio);
      params.append('fechaFin', fin);

      const response = await apiClient.get(`${API_URL}/reportes/reservas?${params}`, {
        withCredentials: true
      });

      setData(reportRows(response.data));
    } catch (err) {
      console.error('Error:', err);
      setData(null);
      setError(err.response?.data?.mensaje || 'No se pudo generar el reporte de reservas');
    } finally {
      setLoading(false);
    }
  };

  const getReportTitle = () => {
    const titles = {
      'ocupacion': 'Reporte de Ocupación',
      'ingresos': 'Ingresos por Reservas'
    };
    return titles[reportType] || 'Reporte de Reservas';
  };

  return (
    <div className="report-container">
      <div className="report-header">
        <h2>Reportes de Reservas</h2>
        <p>{getReportTitle()}</p>
        {reportType === 'ocupacion' && <p>Reservas registradas por fecha, horario y mesa; no representa la ocupación total del local.</p>}
      </div>

      <div className="report-filters">
        <div className="filter-group">
          <label>Tipo de Reporte</label>
          <select 
            value={reportType} 
            onChange={(e) => setReportType(e.target.value)}
          >
            <option value="ocupacion">De Ocupación</option>
            <option value="ingresos">Ingresos por Reservas</option>
          </select>
        </div>

        <div className="filter-group">
          <label htmlFor="reporte-reservas-desde">Desde</label>
          <FechaManual
            id="reporte-reservas-desde"
            label="fecha inicial"
            value={dateRange.startDate}
            onChange={(valor) => setDateRange(prev => ({...prev, startDate: valor}))}
          />
        </div>

        <div className="filter-group">
          <label htmlFor="reporte-reservas-hasta">Hasta</label>
          <FechaManual
            id="reporte-reservas-hasta"
            label="fecha final"
            value={dateRange.endDate}
            onChange={(valor) => setDateRange(prev => ({...prev, endDate: valor}))}
          />
        </div>

        <button 
          className="btn-generate-report"
          onClick={handleGenerateReport}
          disabled={loading}
        >
          {loading ? 'Generando...' : 'Generar Reporte'}
        </button>
      </div>

      {error && <div className="report-error">{error}</div>}

      {data && (
        <div className="report-content">
          <div className="report-actions">
            <ReportePDF 
              data={data} 
              title={`Reporte de ${getReportTitle()}`}
              reportType={getReportTitle()}
              description="Reservas registradas por fecha, horario y mesa; no representa la ocupación total del local."
            />
          </div>

          <div className="report-data">
            <div className="report-table">
              <h3>{getReportTitle()}</h3>
              {data && data.length > 0 ? (
                <table>
                  <thead>
                    <tr>
                      {Object.keys(data[0] || {}).map(key => (
                        <th key={key}>{key}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.map((row, idx) => (
                      <tr key={idx}>
                        {Object.entries(row).map(([key, value]) => (
                          <td key={key}>
                            {key.toLowerCase().includes('estado') ? (
                              <span className={`badge badge-${String(value).toLowerCase().replace(/\s+/g, '-')}`}>
                                {value}
                              </span>
                            ) : (
                              String(value) || 'N/A'
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="report-loading">No hay datos disponibles para mostrar</p>
              )}
            </div>
          </div>
        </div>
      )}

      {!data && !loading && !error && (
        <div className="report-loading">
          <p>Selecciona los filtros y haz clic en "Generar Reporte" para ver los datos</p>
        </div>
      )}
    </div>
  );
}

export default ReservasReports;
