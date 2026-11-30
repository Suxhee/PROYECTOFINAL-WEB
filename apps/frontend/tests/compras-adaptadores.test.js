import test from 'node:test';
import assert from 'node:assert/strict';

import {
  extraerDatos,
  extraerLista,
  normalizarProveedor,
  prepararProveedor,
  calcularDiasCredito,
  prepararCompra,
  normalizarCompra,
} from '../src/api/comprasAdaptadores.js';

const compraBase = {
  proveedorId: 1,
  numeroFactura: 'FAC-001',
  fecha: '2026-11-28',
  condicionPago: 'CONTADO',
  metodoPago: 'efectivo',
  detalles: [
    {
      insumoId: 1,
      cantidadPaquete: 5,
      unidadesPaquete: 100,
      costoPaquete: 8,
    },
  ],
};

test('Extrae correctamente los datos del backend', () => {
  assert.deepEqual(
    extraerDatos({ success: true, data: { id: 1 } }),
    { id: 1 }
  );
});

test('Rechaza respuestas no exitosas', () => {
  assert.throws(() =>
    extraerDatos({ success: false })
  );
});

test('Rechaza respuestas sin una lista válida', () => {
  assert.throws(() =>
    extraerLista({ success: true, data: {} })
  );
});

test('Normaliza correctamente un proveedor', () => {
  const proveedor = normalizarProveedor({
    id: 1,
    name: 'Proveedor de café',
    email: 'cafe@example.com',
    active: true,
  });

  assert.equal(proveedor.id, 1);
  assert.equal(proveedor.compania, 'Proveedor de café');
  assert.equal(proveedor.correo, 'cafe@example.com');
  assert.equal(proveedor.activo, true);
});

test('Normaliza un proveedor inactivo', () => {
  const proveedor = normalizarProveedor({
    id: 2,
    name: 'Proveedor inactivo',
    active: false,
  });

  assert.equal(proveedor.activo, false);
});

test('Prepara correctamente los datos de un proveedor', () => {
  const proveedor = prepararProveedor({
    compania: ' Proveedor de café ',
    nombreContacto: ' Contacto principal ',
    correo: ' CAFE@example.com ',
    telefono: '77778888',
    direccion: 'San Salvador',
    activo: true,
  });

  assert.equal(proveedor.name, 'Proveedor de café');
  assert.equal(proveedor.contact, 'Contacto principal');
  assert.equal(proveedor.email, 'cafe@example.com');
  assert.equal(proveedor.phone, '77778888');
  assert.equal(proveedor.active, true);
});

test('Calcula correctamente los días de crédito', () => {
  assert.equal(
    calcularDiasCredito('2026-11-28', '2026-12-28'),
    30
  );
});

test('Rechaza una fecha límite anterior a la compra', () => {
  assert.throws(() =>
    calcularDiasCredito('2026-11-28', '2026-11-27')
  );
});

test('Conserva las cantidades y costos expresados por paquete', () => {
  const compra = prepararCompra(compraBase);

  assert.equal(compra.items[0].quantityPackages, 5);
  assert.equal(compra.items[0].unitsPerPackage, 100);
  assert.equal(compra.items[0].packageCost, 8);
});

test('Conserva el subtotal al convertir las cantidades', () => {
  const compra = prepararCompra(compraBase);
  const detalle = compra.items[0];

  assert.equal(
    detalle.quantityPackages * detalle.packageCost,
    40
  );
});

test('Prepara correctamente una compra al contado', () => {
  const compra = prepararCompra(compraBase);

  assert.equal(compra.paymentCondition, 'contado');
  assert.equal(compra.creditDays, 0);
  assert.equal(compra.paymentMethod, 'efectivo');
  assert.equal(compra.documentNumber, 'FAC-001');
});

test('Prepara correctamente una compra al crédito', () => {
  const compra = prepararCompra({
    ...compraBase,
    condicionPago: 'CREDITO',
    fechaLimite: '2026-12-28',
  });

  assert.equal(compra.paymentCondition, 'credito');
  assert.equal(compra.creditDays, 30);
});

test('Rechaza cantidades de paquetes negativas', () => {
  assert.throws(() =>
    prepararCompra({
      ...compraBase,
      detalles: [
        {
          ...compraBase.detalles[0],
          cantidadPaquete: -5,
        },
      ],
    })
  );
});

test('Rechaza cantidades por paquete iguales a cero', () => {
  assert.throws(() =>
    prepararCompra({
      ...compraBase,
      detalles: [
        {
          ...compraBase.detalles[0],
          unidadesPaquete: 0,
        },
      ],
    })
  );
});

test('Normaliza correctamente una compra del backend', () => {
  const compra = normalizarCompra({
    id: 1,
    supplierId: 2,
    supplier: { name: 'Proveedor de café' },
    documentNumber: 'FAC-001',
    date: '2026-11-28',
    documentType: 'ccf',
    category: 'costo',
    paymentCondition: 'credito',
    paymentStatus: 'pendiente',
    dueDate: '2026-12-28',
    subtotal: '40.00',
    iva: '5.20',
    total: '45.20',
    items: [
      {
        inventoryItemId: 1,
        quantityPackages: '5',
        unitsPerPackage: '100',
        packageCost: '8',
        quantity: '500',
        unitCost: '0.08',
        lineTotal: '40.00',
      },
    ],
  });

  assert.equal(compra.proveedorId, 2);
  assert.equal(compra.numeroFactura, 'FAC-001');
  assert.equal(compra.condicionPago, 'CREDITO');
  assert.equal(compra.pagada, false);
  assert.equal(compra.total, 45.20);
  assert.equal(compra.detalles[0].cantidadPaquete, 5);
  assert.equal(compra.detalles[0].unidadesPaquete, 100);
  assert.equal(compra.detalles[0].costoPaquete, 8);
});

test('Normaliza una compra pagada sin detalles', () => {
  const compra = normalizarCompra({
    id: 2,
    supplierId: 1,
    paymentCondition: 'contado',
    paymentStatus: 'pagada',
    subtotal: 100,
    iva: 13,
    total: 113,
  });

  assert.equal(compra.pagada, true);
  assert.equal(compra.condicionPago, 'CONTADO');
  assert.deepEqual(compra.detalles, []);
});