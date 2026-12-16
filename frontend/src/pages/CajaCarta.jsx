import { useEffect, useState } from 'react';
import axios from 'axios';
import { formatCurrency } from '../utils/currencyFormatter';
import './CajaCarta.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

const normalizarBusqueda = (valor) => String(valor ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase();

const CajaCarta = () => {
  const [productos, setProductos] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let mounted = true;

    const cargarProductos = async () => {
      setLoading(true);
      setError(null);
      try {
        const token = localStorage.getItem('token');
        const response = await axios.get(`${API_URL}/productos`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!Array.isArray(response.data)) {
          throw new Error('La respuesta del catálogo no tiene el formato esperado');
        }
        if (mounted) setProductos(response.data);
      } catch (requestError) {
        console.error('Error al cargar la carta para Caja:', requestError);
        if (mounted) {
          setError(requestError.response?.data?.mensaje || 'No se pudo cargar la carta');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    cargarProductos();
    return () => {
      mounted = false;
    };
  }, [intento]);

  const termino = normalizarBusqueda(busqueda.trim());
  const productosFiltrados = productos.filter((producto) => (
    [producto.nombre, producto.categoria]
      .some((valor) => normalizarBusqueda(valor).includes(termino))
  ));
  const disponibles = productos.filter((producto) => (
    producto.disponible === true && Number(producto.stock) > 0
  )).length;

  return (
    <section className="caja-carta-container">
      <header className="caja-carta-header">
        <div>
          <h1>Menú / Carta</h1>
          <p>Consulta los precios y la disponibilidad actual de los productos.</p>
        </div>
        <span className="caja-carta-count">
          {disponibles} de {productos.length} disponibles
        </span>
      </header>

      <div className="caja-carta-toolbar">
        <label className="caja-carta-search">
          <span>Buscar producto</span>
          <input
            type="search"
            value={busqueda}
            onChange={(event) => setBusqueda(event.target.value)}
            placeholder="Nombre o categoría"
          />
        </label>
      </div>

      {error && (
        <div className="caja-carta-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setIntento((actual) => actual + 1)}>
            Reintentar
          </button>
        </div>
      )}

      <div className="caja-carta-table-wrapper">
        <table className="caja-carta-table">
          <thead>
            <tr>
              <th scope="col">Producto</th>
              <th scope="col">Categoría</th>
              <th scope="col">Precio</th>
              <th scope="col">Disponibilidad</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={4}>Cargando carta...</td></tr>
            ) : error ? null : productosFiltrados.length === 0 ? (
              <tr>
                <td colSpan={4}>
                  {productos.length === 0 ? 'No hay productos en la carta.' : 'No se encontraron productos.'}
                </td>
              </tr>
            ) : productosFiltrados.map((producto) => {
              const disponible = producto.disponible === true && Number(producto.stock) > 0;
              return (
                <tr key={producto._id || producto.id}>
                  <td>{producto.nombre}</td>
                  <td>{producto.categoria || 'Otros'}</td>
                  <td>${formatCurrency(producto.precio)}</td>
                  <td>
                    <span className={`caja-carta-status ${disponible ? 'disponible' : 'no-disponible'}`}>
                      {disponible ? 'Disponible' : 'No disponible'}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export default CajaCarta;
