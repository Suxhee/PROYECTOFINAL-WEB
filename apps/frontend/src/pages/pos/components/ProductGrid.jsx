import { useState } from 'react';
import { Input, Button } from 'reactstrap';
import ProductCard from './ProductCard.jsx';

function normalizarTexto(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function normalizarCategoria(valor) {
  const categoriaOriginal = String(valor ?? '').trim();
  const categoriaNormalizada = normalizarTexto(categoriaOriginal);
  const nombres = {
    cafe: 'Bebidas calientes',
    cafes: 'Bebidas calientes',
    'bebida caliente': 'Bebidas calientes',
    'bebidas calientes': 'Bebidas calientes',
    'bebidas frias': 'Bebidas frías',
    'platos tipicos': 'Platos típicos',
    pupusas: 'Pupusas',
    postres: 'Postres',
    empacados: 'Empacados',
    alimentos: 'Alimentos',
  };

  return nombres[categoriaNormalizada] || categoriaOriginal || 'Sin categoría';
}

export default function ProductGrid({ productos = [], onAgregar }) {

  // estados del buscador y las categorias
  const [busqueda, setBusqueda] = useState('');
  const [categoria, setCategoria] = useState('Todos');

  // Las categorías disponibles dependen del menú que realmente devolvió la API.
  const categorias = [
    'Todos',
    ...Array.from(new Set(
      productos
        .filter((producto) => producto.activo !== false)
        .map((producto) => normalizarCategoria(producto.categoria ?? producto.category))
    )).sort((a, b) => a.localeCompare(b, 'es')),
  ];

  // Si cambia la sucursal y ya no existe la categoría seleccionada, vuelve a Todos.
  const categoriaActiva = categorias.includes(categoria) ? categoria : 'Todos';

  // filtrar productos por nombre y categoria
  const productosFiltrados = productos.filter((producto) => {

    const categoriaProducto = normalizarCategoria(producto.categoria ?? producto.category);
    const coincideCategoria =
      categoriaActiva === 'Todos' ||
      normalizarTexto(categoriaProducto) === normalizarTexto(categoriaActiva);

    const coincideBusqueda = normalizarTexto(producto.nombre)
      .includes(normalizarTexto(busqueda));

    return producto.activo &&
      coincideCategoria &&
      coincideBusqueda;
  });

  // limpiar los filtros
  const limpiarFiltros = () => {
    setBusqueda('');
    setCategoria('Todos');
  };

  return (
    <section className="pos-catalog">

      {/* buscador de productos */}
      <div className="pos-catalog-header">

        <div className="pos-search-container">

          <svg
            className="pos-search-icon"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M16 16L21 21" />
          </svg>

          <Input
            type="text"
            className="pos-search"
            placeholder="Buscar producto..."
            aria-label="Buscar productos"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />

          {/* limpiar el texto del buscador */}
          {busqueda && (
            <button
              type="button"
              className="pos-search-clear"
              aria-label="Limpiar busqueda"
              onClick={() => setBusqueda('')}
            >
              ×
            </button>
          )}

        </div>

      </div>

      {/* filtros por categoria */}
      <div className="pos-categories">

        {categorias.map((item) => (
          <Button
            key={item}
            type="button"
            className={`pos-category ${categoriaActiva === item ? 'active' : ''}`}
            aria-pressed={categoriaActiva === item}
            onClick={() => setCategoria(item)}
          >
            {item}
          </Button>
        ))}

      </div>

      {/* mostrar las tarjetas de los productos filtrados */}
      {productosFiltrados.length > 0 ? (

        <div className="pos-product-grid">

          {productosFiltrados.map((producto) => (
            <ProductCard
              key={producto.id}
              producto={{
                ...producto,
                categoria: normalizarCategoria(producto.categoria ?? producto.category),
              }}
              onAgregar={onAgregar}
            />
          ))}

        </div>

      ) : (

        /* mensaje cuando no hay coincidencias */
        <div className="pos-empty">

          <h3>No encontramos productos</h3>

          <p>Prueba otra búsqueda o categoría.</p>

          <Button
            type="button"
            className="pos-reset-button"
            onClick={limpiarFiltros}
          >
            Ver todos los productos
          </Button>

        </div>

      )}

    </section>
  );
}
