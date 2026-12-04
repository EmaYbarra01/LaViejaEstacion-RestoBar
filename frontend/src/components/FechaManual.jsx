import { useRef, useState } from 'react';
import { formatearEntradaFecha, mesPermitido } from '../utils/fechaManual';
import './FechaManual.css';

const segmentos = [
  { nombre: 'Día', placeholder: 'DD', longitud: 2 },
  { nombre: 'Mes', placeholder: 'MM', longitud: 2 },
  { nombre: 'Año', placeholder: 'AAAA', longitud: 4 }
];

export default function FechaManual({ id, value, onChange, label }) {
  const inputs = useRef([]);
  const seleccionPendiente = useRef(0);
  const [errorMes, setErrorMes] = useState('');
  const partes = value ? value.split('/') : ['', '', ''];

  const actualizarParte = (indice, valor) => {
    const nuevasPartes = segmentos.map((_, i) => i === indice ? valor : partes[i] || '');
    onChange(nuevasPartes.some(Boolean) ? nuevasPartes.join('/') : '');
  };

  const enfocar = (indice) => {
    const siguiente = inputs.current[indice];
    if (siguiente) {
      siguiente.focus();
      siguiente.select();
    }
  };

  const pegarFecha = (event) => {
    const texto = event.clipboardData.getData('text').trim();
    if (/^\d{8}$/.test(texto) || /^\d{2}\/\d{2}\/\d{4}$/.test(texto)) {
      event.preventDefault();
      const fecha = formatearEntradaFecha(texto);
      if (!mesPermitido(fecha.slice(3, 5))) {
        setErrorMes('El mes debe estar entre 01 y 12.');
        return;
      }
      setErrorMes('');
      onChange(fecha);
    }
  };

  return (
    <div className="fecha-manual">
      <div className="fecha-manual-campos">
        {segmentos.map((segmento, indice) => (
          <span className="fecha-manual-parte" key={segmento.nombre}>
            {indice > 0 && <span aria-hidden="true">/</span>}
            <input
              id={indice === 0 ? id : undefined}
              ref={(input) => { inputs.current[indice] = input; }}
              className="fecha-manual-segmento"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              aria-label={`${segmento.nombre}, ${label}`}
              placeholder={segmento.placeholder}
              maxLength={segmento.longitud}
              value={partes[indice] || ''}
              onFocus={(event) => event.target.select()}
              onMouseDown={(event) => {
                event.preventDefault();
                event.currentTarget.focus();
                event.currentTarget.select();
              }}
              onClick={(event) => {
                const input = event.currentTarget;
                const seleccion = ++seleccionPendiente.current;
                setTimeout(() => {
                  if (document.activeElement === input && seleccionPendiente.current === seleccion) input.select();
                }, 0);
              }}
              onPaste={pegarFecha}
              onChange={(event) => {
                const valor = event.target.value.replace(/\D/g, '').slice(0, segmento.longitud);
                if (indice === 1 && !mesPermitido(valor)) {
                  setErrorMes('El mes debe estar entre 01 y 12.');
                  return;
                }
                if (indice === 1) setErrorMes('');
                actualizarParte(indice, valor);
                if (valor.length === segmento.longitud && indice < segmentos.length - 1) {
                  setTimeout(() => {
                    if (document.activeElement === inputs.current[indice]) enfocar(indice + 1);
                  }, 0);
                }
              }}
              onBlur={() => {
                const valor = partes[indice] || '';
                if (indice === 1 && valor === '0') {
                  setErrorMes('El mes debe estar entre 01 y 12.');
                  return;
                }
                if (indice < 2 && valor.length === 1) actualizarParte(indice, valor.padStart(2, '0'));
              }}
              onKeyDown={(event) => {
                seleccionPendiente.current += 1;
                if (event.key === '/' && indice < segmentos.length - 1) {
                  event.preventDefault();
                  enfocar(indice + 1);
                } else if (event.key === 'Backspace' && !partes[indice] && indice > 0) {
                  event.preventDefault();
                  enfocar(indice - 1);
                }
              }}
            />
          </span>
        ))}
      </div>
      {errorMes && <span role="alert" className="fecha-manual-error">{errorMes}</span>}
    </div>
  );
}
