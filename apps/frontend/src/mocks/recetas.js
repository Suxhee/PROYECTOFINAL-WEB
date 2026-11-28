import { productos } from './productos.js';
import { insumos } from './insumos.js';

// Recetas de demostración. Las cantidades no representan
// las recetas oficiales del restaurante.
const recetasBase = [
    { producto: 'Latte Grande', insumo: 'Café en grano', cantidad: 0.018 },
    { producto: 'Latte Grande', insumo: 'Leche', cantidad: 0.250 },
    { producto: 'Cappuccino', insumo: 'Café en grano', cantidad: 0.018 },
    { producto: 'Cappuccino', insumo: 'Leche', cantidad: 0.150 },
    { producto: 'Americano', insumo: 'Café en grano', cantidad: 0.018 },
    { producto: 'Espresso', insumo: 'Café en grano', cantidad: 0.018 },
    { producto: 'Pupusas de maíz', insumo: 'Maíz', cantidad: 0.250 },
];

// Relaciona las recetas con el catálogo disponible,
// evitando asociaciones incorrectas por identificadores.
export const recetas = recetasBase.flatMap((receta, indice) => {
    const producto = productos.find(item => item.nombre === receta.producto);
    const insumo = insumos.find(item => item.name === receta.insumo);

    if (!producto || !insumo) return [];

    return [{
        id: indice + 1,
        productoId: producto.id,
        insumoId: insumo.id,
        cantidad: receta.cantidad,
        unidad: insumo.unit,
    }];
});
