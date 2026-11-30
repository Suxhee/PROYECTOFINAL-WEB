
import { productos } from './productos.js';
import { insumos } from './insumos.js';

// Recetas de demostración compatibles con los ingredientes del POS.
const recetasBase = [
    {
        producto: 'Latte Grande',
        ingredientes: [[1, 18], [2, 250], [3, 1], [4, 1], [5, 1]],
    },
    {
        producto: 'Cappuccino',
        ingredientes: [[1, 18], [2, 150], [3, 1], [4, 1], [5, 1]],
    },
    {
        producto: 'Americano',
        ingredientes: [[1, 18], [6, 200], [3, 1], [4, 1], [5, 1]],
    },
    {
        producto: 'Espresso',
        ingredientes: [[1, 18], [6, 30], [3, 1], [4, 1], [5, 1]],
    },
];

// Relaciona las recetas con el catálogo disponible.
// Cada ingrediente contiene el identificador del insumo y su cantidad.
export const recetas = recetasBase.flatMap(({ producto, ingredientes }) => {
    const productoActual = productos.find(item => item.nombre === producto);
    if (!productoActual) return [];

    return ingredientes.flatMap(([insumoId, cantidad]) => {
        const insumo = insumos.find(item => item.id === insumoId);
        if (!insumo) return [];

        return [{
            productoId: productoActual.id,
            insumoId,
            cantidad,
            unidad: insumo.unit,
        }];
    });
}).map((receta, indice) => ({ id: indice + 1, ...receta }));
