import apiClient from '../api/apiClient';

/**
 * Adaptador: convierte datos del backend (español) al formato frontend (inglés)
 */
const adaptProductFromBackend = (product) => {
  if (!product) return null;
  const stock = Number(product?.stock ?? 0);
  return {
    id: product?._id || product?.id,
    name: product?.nombre,
    description: product?.descripcion,
    category: product?.categoria,
    price: product?.precio,
    cost: product?.costo,
    stock,
    minimumStock: product?.stockMinimo,
    unit: product?.unidadMedida,
    available: Boolean(product?.habilitado ?? product?.disponible),
    imgUrl: product?.imagenUrl,
    code: product?.codigo,
    createdAt: product?.createdAt,
    updatedAt: product?.updatedAt,
  };
};

/**
 * Adaptador: convierte datos del frontend (inglés) al formato backend (español)
 */
const adaptProductToBackend = (product) => {
  const stock = Number(product?.stock ?? 0);
  const backendProduct = {
    nombre: product?.name,
    descripcion: product?.description || '',
    categoria: product?.category,
    precio: parseFloat(product?.price),
    costo: parseFloat(product?.cost) || 0,
    stock,
    stockMinimo: parseInt(product?.minimumStock) || 0,
    unidadMedida: product?.unit || 'Unidad',
    disponible: product?.available !== false,
    imagenUrl: product?.imgUrl || '/images/productos/default.jpg',
    codigo: product?.code || '',
  };
  
  // Remover campos undefined o vacíos
  Object.keys(backendProduct).forEach(key => {
    if (backendProduct[key] === '' || backendProduct[key] === undefined) {
      delete backendProduct[key];
    }
  });
  
  return backendProduct;
};

// Obtener todos los productos
export const getAllProducts = async () => {
  try {
    const response = await apiClient.get('/productos',{
      withCredentials: true
    });
    // Adaptar cada producto del backend al formato frontend
    // El backend puede devolver un array directamente o un objeto con propiedad 'productos'
    const data = Array.isArray(response.data)
      ? response.data
      : (response.data.productos || response.data.data || response.data.menu || []);
    return data.map(adaptProductFromBackend);
  } catch (error) {
    console.error('Error al obtener productos:', error);
    throw error;
  }
};

// Obtener producto por ID
export const getProductById = async (id) => {
  try {
    const response = await apiClient.get(`/productos/${id}`, {
      withCredentials: true
    });
    return adaptProductFromBackend(response.data);
  } catch (error) {
    console.error('Error al obtener producto:', error);
    throw error;
  }
};

// Crear nuevo producto
export const createProduct = async (productData) => {
  try {
    // Convertir del formato frontend al backend
    const backendData = adaptProductToBackend(productData);
    const response = await apiClient.post('/productos', backendData, {
      withCredentials: true
    });
    // El backend devuelve { mensaje, producto }, extraemos solo producto
    const producto = response.data.producto || response.data;
    return adaptProductFromBackend(producto);
  } catch (error) {
    console.error('Error al crear producto:', error);
    throw error;
  }
};

// Actualizar producto
export const updateProduct = async (id, productData) => {
  try {
    // Convertir del formato frontend al backend
    const backendData = adaptProductToBackend(productData);
    const response = await apiClient.put(`/productos/${id}`, backendData, {
      withCredentials: true
    });
    // El backend devuelve { mensaje, producto }, extraemos solo producto
    const producto = response.data.producto || response.data;
    return adaptProductFromBackend(producto);
  } catch (error) {
    console.error('Error al actualizar producto:', error);
    throw error;
  }
};

export const updateProductAvailability = async (id, disponible) => {
  try {
    const response = await apiClient.patch(
      `/productos/${id}/disponibilidad`,
      { disponible },
      { withCredentials: true }
    );
    return adaptProductFromBackend(response.data.producto || response.data);
  } catch (error) {
    console.error('Error al cambiar disponibilidad del producto:', error);
    throw error;
  }
};

// Verificar si un código de producto ya existe
export const checkProductCodeExists = async (code, excludeId = null) => {
  try {
    const products = await getAllProducts();
    return products.some(product => 
      product.code === code && product.id !== excludeId
    );
  } catch (error) {
    console.error('Error al verificar código:', error);
    return false;
  }
};

// Verificar si un nombre de producto ya existe
export const checkProductNameExists = async (name, excludeId = null) => {
  try {
    const products = await getAllProducts();
    return products.some(product => 
      product.name.toLowerCase() === name.toLowerCase() && product.id !== excludeId
    );
  } catch (error) {
    console.error('Error al verificar nombre:', error);
    return false;
  }
};
