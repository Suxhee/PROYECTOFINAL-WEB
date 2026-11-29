import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  crearDetalleVacio,
  crearEncabezadoVacio,
  hayCambiosCompra,
} from '../src/pages/compras/borradorCompra.js';

test('Reconoce una factura intacta y una edición revertida', () => {
  const inicial = crearEncabezadoVacio();
  const detalle = crearDetalleVacio(1);
  assert.equal(hayCambiosCompra(inicial, [detalle], inicial), false);
  assert.equal(hayCambiosCompra({ ...inicial, numeroFactura: 'FAC-1' }, [detalle], inicial), true);
  assert.equal(hayCambiosCompra({ ...inicial, numeroFactura: '' }, [detalle], inicial), false);
});

test('Detecta cambios de fecha, condición y partidas aunque la factura siga incompleta', () => {
  const inicial = crearEncabezadoVacio();
  const detalle = crearDetalleVacio(1);
  assert.equal(hayCambiosCompra({ ...inicial, fecha: '2020-01-01' }, [detalle], inicial), true);
  assert.equal(hayCambiosCompra({ ...inicial, condicionPago: 'CREDITO' }, [detalle], inicial), true);
  assert.equal(hayCambiosCompra(inicial, [{ ...detalle, cantidadPaquete: '2' }], inicial), true);
  assert.equal(hayCambiosCompra(inicial, [detalle, crearDetalleVacio(2)], inicial), true);
  assert.equal(hayCambiosCompra(inicial, [crearDetalleVacio(2)], inicial), false);
});
