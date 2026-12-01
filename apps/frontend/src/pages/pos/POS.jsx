import { useState, useRef, useEffect } from 'react';
import { Alert } from 'reactstrap';

import useCajaEstado, {
  obtenerTurnosVenta
} from '../../hooks/useCajaEstado.js';

import {
  obtenerToken,
  obtenerSesion
} from '../../api/session.js';import useSucursal from '../../hooks/useSucursal.js';

import {
  registrarVentaCajaSimulada,
  obtenerEstadoCaja
} from '../../api/caja.js';
import { modoDemostracion } from '../../api/mode.js';
import { obtenerUsuarioActual } from '../../api/auth.js';

import ProductGrid from './components/ProductGrid.jsx';
import Cart from './components/Cart.jsx';
import PaymentModal from './components/PaymentModal.jsx';
import Receipt from './components/Receipt.jsx';

import {
    listarProductos,
    listarInsumos,
    listarRecetas,
    actualizarInventarioPorVenta,
    EVENTO_INVENTARIO
} from '../../api/inventario.js';
import { crearVenta } from '../../api/ventas.js';

import { calcularTotales } from '../../utils/impuestos.js';

import {
  calcularDisponibilidad,
  validarCarrito,
  obtenerAlternativas,
} from '../../utils/validaciones.js';

import './pos.css';

const imagenesMenu = import.meta.glob('./imagenes-menu/*.webp', {
  eager: true,
  import: 'default',
  query: '?url',
});

function imagenDelMenu(nombre) {
  const archivo = nombre.trim().toLowerCase().normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/\s+/g, '-');
  return imagenesMenu[`./imagenes-menu/${archivo}.webp`];
}

export default function POS() {

  // consultar el estado compartido de caja
  const {
  turnoVenta: caja,
  turnosVenta,
  cargando,
  error,
  refrescar
  } = useCajaEstado();

const abierta = Boolean(caja);
  // guardar el turno en el que se inicia el cobro
  const turnoCobro = useRef(null);
  const claveVenta = useRef(null);

  // evitar que una venta se registre dos veces
  const bloqueoVenta = useRef(false);

  // guardar los productos del pedido
  const [carrito, setCarrito] = useState([]);

  // identificar la sucursal de la venta
  // obtener la sucursal laboral y de consulta del usuario
  const {
  usuario,
  sucursalAsignadaId,
  sucursalId,
  consultandoOtraSucursal,
  cambiando
  } = useSucursal();

  // guardar el catalogo y las recetas compartidas
  const [productosInventario, setProductosInventario] = useState([]);
  const [recetasInventario, setRecetasInventario] = useState([]);

  // controlar la carga del inventario
  const [cargandoInventario, setCargandoInventario] = useState(true);
  const [errorInventario, setErrorInventario] = useState('');

  // guardar las existencias actuales del inventario compartido
  const [insumos, setInsumos] = useState([]);
  const [empacados, setEmpacados] = useState([]);

  // controlar el modal de pago y los mensajes
  const [modalPago, setModalPago] = useState(false);
  const [mensaje, setMensaje] = useState('');

  // controlar la alerta de existencias
  const [alertaStock, setAlertaStock] = useState(null);
  const [mostrarAlternativas, setMostrarAlternativas] = useState(false);

  // guardar la venta confirmada
  const [ventaConfirmada, setVentaConfirmada] = useState(null);

  // controlar el modal del recibo
  const [modalRecibo, setModalRecibo] = useState(false);

  // controlar el numero de venta de prueba
  const [correlativo, setCorrelativo] = useState(1);

  // Cancela el formulario si cambia el turno durante el cobro.
  useEffect(() => {
    if (!modalPago || bloqueoVenta.current) return;

    if (
      turnoCobro.current != null &&
      turnoCobro.current !== caja?.id
    ) {
      setModalPago(false);

      turnoCobro.current = null;
      claveVenta.current = null;

      setMensaje(
        'Cambiaste de caja. Vuelve a iniciar el cobro.'
      );
    }
  }, [caja?.id, modalPago]);

  // limpiar los datos del POS cuando cambia la sesion o sucursal

  useEffect(() => {

  setCarrito([]);
  setProductosInventario([]);
  setRecetasInventario([]);
  setInsumos([]);
  setEmpacados([]);

  setModalPago(false);
  setModalRecibo(false);
  setVentaConfirmada(null);

  setAlertaStock(null);
  setMostrarAlternativas(false);
  setMensaje('');
  setErrorInventario('');

  setCargandoInventario(true);

  turnoCobro.current = null;
  claveVenta.current = null;

  }, [
  usuario?.id ?? usuario?.id_usuario,
  sucursalId
  ]);

  // cargar los datos compartidos del inventario
  useEffect(() => {
  let activo = true;

  const cargarInventario = async () => {
        // evita cargar datos sin una sucursal identificada
      if (!usuario || !sucursalId || cambiando) {

      setProductosInventario([]);
      setRecetasInventario([]);
      setInsumos([]);
      setEmpacados([]);

      setCargandoInventario(false);

      setErrorInventario(
        cambiando
          ? 'Cambiando de sucursal.'
          : 'Debes iniciar sesión con una sucursal asignada.'
      );

      return;
      }
    setCargandoInventario(true);
    setErrorInventario('');

    try {
      const [productosActuales, insumosActuales, recetasActuales] =
        await Promise.all([
          listarProductos(),
          listarInsumos(),
          listarRecetas()
        ]);

      if (!activo) return;

      setProductosInventario(productosActuales);
      setRecetasInventario(recetasActuales);

      // adaptar los insumos al formato de las validaciones del POS
      setInsumos(
        insumosActuales
          .filter(item => Number(item.branchId) === sucursalId)
          .map(item => ({
            id: Number(item.id),
            nombre: item.name,
            stock: Number(item.quantity),
            unidad: item.unit
          }))
      );

      // obtener las existencias de los productos empacados
      setEmpacados(
        productosActuales
          .filter(item => item.tipo === 'empacado')
          .map(item => ({
            productoId: Number(item.id),
            stock: Number(item.stock ?? 0)
          }))
      );

    } catch (err) {
      if (activo) {
        setErrorInventario(
          err.message || 'No se pudo cargar el inventario.'
        );
      }
    } finally {
      if (activo) {
        setCargandoInventario(false);
      }
    }
  };

  cargarInventario();

  // volver a consultar cuando cambien las existencias
  window.addEventListener(
    EVENTO_INVENTARIO,
    cargarInventario
  );

  // limpiar el evento al salir del POS
  return () => {
    activo = false;

    window.removeEventListener(
      EVENTO_INVENTARIO,
      cargarInventario
    );
  };

  }, [sucursalId, usuario, cambiando]);

  // obtener los importes del pedido
  const { subtotal, iva, total } = calcularTotales(carrito);

  // calcular la disponibilidad con las existencias actuales
  const catalogo = productosInventario.map(producto => ({
  ...producto,
  imagen: producto.imagen || imagenDelMenu(producto.nombre),
  disponibilidad: calcularDisponibilidad(
    producto.id,  
    insumos,
    recetasInventario,
    empacados
  )
}));
  // obtener alternativas segun las existencias del pedido
  const alternativas = alertaStock

    ? obtenerAlternativas(
        alertaStock.producto,
        catalogo,
        carrito,
        insumos,
        recetasInventario,
        empacados
      )

    : [];

  // cerrar la alerta de existencias
  const cerrarAlertaStock = () => {
    setAlertaStock(null);
    setMostrarAlternativas(false);
  };

  // comprueba si el usuario puede realizar ventas en la sucursal
 // Comprueba los permisos para vender en la sucursal.
  const validarSucursalVenta = () => {
  if (!usuario) {
    return 'Debes iniciar sesión para realizar ventas.';
  }

  if (cambiando) {
    return 'Espera a que finalice el cambio de sucursal.';
  }

  if (!sucursalAsignadaId || !sucursalId) {
    return 'No tienes una sucursal asignada.';
  }

  const rol = String(usuario.role ?? '').toLowerCase();

  if (!['admin', 'gerente', 'cajero'].includes(rol)) {
    return 'No tienes permiso para realizar ventas.';
  }

  // Solo el administrador puede vender en otras sucursales.
  if (consultandoOtraSucursal && rol !== 'admin') {
    return 'Solo puedes realizar ventas en tu sucursal asignada.';
  }

  return '';
  };
  // comprobar que el inventario este disponible
  const validarInventario = () => {

  // validar la sucursal antes de modificar el pedido
  const mensajeSucursal = validarSucursalVenta();

  if (mensajeSucursal) {
    return mensajeSucursal;
  }

  if (cargandoInventario) {
    return 'Consultando las existencias del inventario.';
  }

  if (errorInventario) {
    return errorInventario;
  }

  return '';
};
  // agregar un producto validando las existencias
  const agregarProducto = (producto) => {
    if (bloqueoVenta.current) return;

    setMensaje('');
    // comprobar que el inventario este disponible
    const mensajeInventario = validarInventario();

    if (mensajeInventario) {
    setMensaje(mensajeInventario);
    return;
    } 

    // comprobar si el producto ya esta en el carrito
    const existe = carrito.find(
      item => item.productoId === producto.id
    );

    // preparar el nuevo pedido
    const nuevoCarrito = existe 

      ? carrito.map(item =>
          item.productoId === producto.id

            ? {
                ...item,
                cantidad: item.cantidad + 1
              }

            : item
        )

      : [
          ...carrito,
          {
            productoId: producto.id,
            nombre: producto.nombre,
            precio: producto.precio,
            imagen: producto.imagen,
            cantidad: 1
          }
        ];

    // validar las existencias actuales
    const resultado = validarCarrito(
      nuevoCarrito,
      insumos,
      recetasInventario,
      empacados
    );

    // mostrar la alerta si no hay suficientes existencias
    if (!resultado.valido) {

      setAlertaStock({
        producto,
        errores: resultado.errores,
        cantidad: existe ? existe.cantidad : 0
      });

      setMostrarAlternativas(false);

      return;

    }

    // actualizar el carrito
    setCarrito(nuevoCarrito);
    cerrarAlertaStock();

  };

  // aumentar la cantidad de un producto
  const aumentarCantidad = (productoId) => {

    const producto = catalogo.find(
      item => item.id === productoId
    );

    if (producto) {
      agregarProducto(producto);
    }

  };

  // disminuir la cantidad de un producto
  const disminuirCantidad = (productoId) => {
    if (bloqueoVenta.current) return;

    setCarrito(carritoActual =>
      carritoActual

        .map(item =>
          item.productoId === productoId

            ? {
                ...item,
                cantidad: item.cantidad - 1
              }

            : item
        )

        .filter(item => item.cantidad > 0)
    );

    cerrarAlertaStock();
    setMensaje('');
    

  };

  // eliminar un producto del pedido
  const eliminarProducto = (productoId) => {
    if (bloqueoVenta.current) return;

    setCarrito(carritoActual =>
      carritoActual.filter(
        item => item.productoId !== productoId
      )
    );

    cerrarAlertaStock();
    setMensaje('');

  };

  // eliminar todos los productos del pedido
  const vaciarCarrito = () => {
    if (bloqueoVenta.current) return;

    setCarrito([]);

    cerrarAlertaStock();
    setMensaje('');

  };

  // abrir o cerrar el modal de pago
  const toggleModalPago = () => {
    if (bloqueoVenta.current) return;
    setModalPago(estadoActual => !estadoActual);
  };

  // cerrar el recibo
  const cerrarRecibo = () => {
    setModalRecibo(false);
  };

  // comprobar el estado actual de caja
  // Comprueba que exista un turno disponible para vender.
  const validarTurno = () => {
  if (cargando) {
    return 'Consultando el estado de caja.';
  }

  if (error) {
    return error;
  }

  if (!turnosVenta?.length) {
    return 'No hay turnos abiertos disponibles en esta sucursal.';
  }

  if (!caja && turnosVenta.length > 1) {
    return 'Selecciona una caja desde la barra de navegación.';
  }

  if (!abierta || caja?.id == null) {
    return 'Debes seleccionar un turno abierto para realizar ventas.';
  }

  return '';
  };
  
  // validar el pedido antes de iniciar el cobro
  const iniciarCobro = () => {

    if (
    bloqueoVenta.current ||
    carrito.length === 0 ||
    total <= 0
    ) {
    return;
    }
    // comprobar que el inventario este disponible
  const mensajeInventario = validarInventario();

  if (mensajeInventario) {
  cerrarAlertaStock();
  setMensaje(mensajeInventario);
  return;
  }
    // comprobar que la caja este abierta
    const mensajeCaja = validarTurno();

    if (mensajeCaja) {

    cerrarAlertaStock();
    setMensaje(mensajeCaja);

    return;

    }

    // comprobar las existencias del pedido
    const resultado = validarCarrito(
    carrito,
    insumos,
    recetasInventario,
    empacados
    );

    if (!resultado.valido) {

    cerrarAlertaStock();
    setMensaje(resultado.errores.join(' '));

    return;

    }

  setMensaje('');
  setVentaConfirmada(null);
  cerrarAlertaStock();

  // guardar el turno actual
  turnoCobro.current = caja.id;
  claveVenta.current = crypto.randomUUID();

  setModalPago(true);

  };

  // recibir los datos del pago
  const confirmarVenta = async (datosPago) => {

    if (
      !modalPago ||
      bloqueoVenta.current ||
      carrito.length === 0 ||
      total <= 0
    ) {
      return;
    }

    // comprobar nuevamente el estado del inventario
   const mensajeInventario = validarInventario();

   if (mensajeInventario) {
   setModalPago(false);
   setMensaje(mensajeInventario);
   return;
   }

    // comprobar nuevamente que la caja este abierta
    const mensajeCaja = validarTurno();

    if (mensajeCaja) {
      setModalPago(false);
      setMensaje(mensajeCaja);
      return;
    }

    // comprobar que el turno no haya cambiado
    if (turnoCobro.current !== caja.id) {
      setModalPago(false);
      setMensaje('El turno cambió. Vuelve a iniciar el cobro.');
      return;
    }

    // validar y calcular el descuento de existencias
    const resultado = validarCarrito(
      carrito,
      insumos,
      recetasInventario,
      empacados
    );

    // detener la venta si no hay suficientes existencias
    if (!resultado.valido) {
      setModalPago(false);
      setMensaje(resultado.errores.join(' '));
      return;
    }

    // preparar la informacion de la venta
    const venta = {

      id: crypto.randomUUID(),

      correlativo: String(correlativo).padStart(6, '0'),

      cajaId: turnoCobro.current,

      fecha: new Date().toISOString(),

      productos: carrito.map(item => ({ ...item })),

      subtotal,

      iva,

      total,

      pago: datosPago

    };

    // evitar confirmaciones duplicadas
    bloqueoVenta.current = true;
    let inventarioDescontado = false;
    try {

      // Guardar la sesión con la que se inició la confirmación.
      const tokenVenta = obtenerToken();
      const sucursalVenta = Number(sucursalId);

      // Consultar los turnos directamente desde el servidor.
      const respuestaEstado = await obtenerEstadoCaja();
      const estadoActual = respuestaEstado?.data ?? respuestaEstado;
      const turnosActuales = obtenerTurnosVenta(estadoActual);

      // Comprobar que el turno seleccionado siga disponible.
      const turnoVigente = turnosActuales.find(
        turno => turno.id === Number(venta.cajaId)
      );

      if (!turnoVigente) {
        throw new Error(
          'El turno seleccionado ya no está disponible. Vuelve a iniciar el cobro.'
        );
      }

      // Evitar registrar el pedido si cambió la sesión o sucursal.
      const sesionActual = obtenerSesion()?.user;

      if (
        tokenVenta !== obtenerToken() ||
        sucursalVenta !== Number(
          sesionActual?.branchId ??
          sesionActual?.assignedBranchId ??
          sesionActual?.id_sucursal
        )
      ) {
        throw new Error(
          'La sesión o sucursal cambió durante el cobro.'
        );
      }

      if (!modoDemostracion) {
        const respuesta = await crearVenta({
          turnoId: venta.cajaId,
          idempotencyKey: claveVenta.current,
          tipoComprobante: datosPago.tipoComprobante,
          metodoPago: datosPago.metodoPago,
          cliente: datosPago.cliente,
          montoRecibido: datosPago.montoRecibido,
          referencia: datosPago.referencia,
          items: venta.productos.map(item => ({
            productId: item.productoId,
            quantity: item.cantidad,
          })),
        });
        const registrada = respuesta?.data ?? respuesta;
        if (!registrada?.correlativo || !Array.isArray(registrada.productos)) {
          throw new Error('La respuesta del servidor no contiene el comprobante de la venta.');
        }
        setVentaConfirmada(registrada);
        setModalPago(false);
        setModalRecibo(true);
        setCarrito([]);
        window.dispatchEvent(new Event(EVENTO_INVENTARIO));
        cerrarAlertaStock();
        setMensaje('');
        claveVenta.current = null;
        void refrescar();
        return;
      }

      // descontar las existencias del inventario compartido
      await actualizarInventarioPorVenta(
      venta.productos,
      sucursalId,
      venta.id
      );

      inventarioDescontado = true;

      await registrarVentaCajaSimulada({
        turnoId: venta.cajaId,
        total: venta.total,
        metodoPago: datosPago.metodoPago
      });

    } catch (err) {

      bloqueoVenta.current = false;
      if (!modoDemostracion) {
        setMensaje(err.message || 'No se pudo registrar la venta.');
        void refrescar();
        throw err;
      }
      if (inventarioDescontado) {
        setMensaje('Se descontó el inventario, pero no se registró el ingreso en caja. Revisa las existencias antes de continuar.');
        setCarrito([]);
        cerrarAlertaStock();
      } else {
        setMensaje(err.message || 'No se pudo registrar la venta.');
      }
      setModalPago(false);
      void refrescar();
      return;
    }

    // mostrar la informacion de la venta de prueba
    console.log('Venta simulada:', {

      correlativo: venta.correlativo,

      cajaId: venta.cajaId,

      subtotal: venta.subtotal,

      iva: venta.iva,

      total: venta.total,

      metodoPago: venta.pago.metodoPago

    });

    // guardar la venta confirmada
    setVentaConfirmada(venta);

    // aumentar el correlativo
    setCorrelativo(numeroActual => numeroActual + 1);

    // cerrar el formulario y limpiar el pedido
    setModalPago(false);
    setCarrito([]);

    cerrarAlertaStock();
    setMensaje('');

  };

  // abrir el recibo al cerrar el formulario de pago
  const mostrarRecibo = () => {

    bloqueoVenta.current = false;
    turnoCobro.current = null;

    if (ventaConfirmada) {
      setModalRecibo(true);
    }

  };

  return (

    <div className="pos-page">

      {/* encabezado del punto de venta */}
      <header className="pos-header">

        <div>

          <span className="pos-eyebrow">
            VENTAS Y FACTURACIÓN
          </span>

          <h1>Punto de venta</h1>

          <p>Registro de ventas por sucursal.</p>

        </div>

      </header>

      {/* mostrar los mensajes generales */}
      {mensaje && (

        <Alert
          color="warning"
          toggle={() => setMensaje('')}
        >

          {mensaje}

        </Alert>

      )}
      
      {/* mostrar el estado del inventario */}
        {cargandoInventario && (
      <Alert color="info">
      Consultando las existencias del inventario...
      </Alert>
      )}

        {errorInventario && (
      <Alert color="danger">
        {errorInventario}
      </Alert>
      )}

      <div className="pos-layout">

        {/* catalogo de productos */}
        <ProductGrid
        productos={
        cargandoInventario || errorInventario
        ? []
        : catalogo
        }
      onAgregar={agregarProducto}
      />

        {/* pedido actual */}
        <Cart
          carrito={carrito}
          subtotal={subtotal}
          iva={iva}
          total={total}
          onAumentar={aumentarCantidad}
          onDisminuir={disminuirCantidad}
          onEliminar={eliminarProducto}
          onVaciar={vaciarCarrito}
          onCobrar={iniciarCobro}
        />

      </div>

      {/* formulario de pago */}
      <PaymentModal
        efectivoEsperado={caja?.efectivoEsperado}
        isOpen={modalPago}
        toggle={toggleModalPago}
        carrito={carrito}
        subtotal={subtotal}
        iva={iva}
        total={total}
        onConfirmar={confirmarVenta}
        onAumentar={aumentarCantidad}
        onDisminuir={disminuirCantidad}
        onEliminar={eliminarProducto}
        mensajePedido={alertaStock ? alertaStock.errores.join(' ') : mensaje}
        onClosed={mostrarRecibo}
      />

      {/* comprobante de la venta */}
      <Receipt
        isOpen={modalRecibo}
        toggle={cerrarRecibo}
        venta={ventaConfirmada}
      />

      {/* alerta flotante de existencias */}
      {alertaStock && !modalPago && (

        <aside
          className="pos-stock-alert"
          aria-label="Advertencia de existencias"
        >

          <div className="pos-stock-alert-header">

            <div className="pos-stock-alert-icon">

              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <path d="M12 8v4M12 16h.01" />
              </svg>

            </div>

            <div className="pos-stock-alert-title">

              <h3>Existencias insuficientes</h3>

              <p>{alertaStock.producto.nombre}</p>

            </div>

            <button
              type="button"
              className="pos-stock-alert-close"
              onClick={cerrarAlertaStock}
              aria-label="Cerrar alerta"
            >
              ×
            </button>

          </div>

          {/* mostrar los motivos del rechazo */}
          <div
            className="pos-stock-alert-message"
            role="alert"
          >

            {alertaStock.errores.map((error, index) => (

              <p key={index}>
                {error}
              </p>

            ))}

          </div>

          <p className="pos-stock-alert-note">
            Tu pedido no se ha modificado.
          </p>

          {/* mostrar u ocultar las alternativas */}
          <button
            type="button"
            className="pos-stock-alert-expand"
            aria-expanded={mostrarAlternativas}
            aria-controls="pos-stock-alternatives"
            onClick={() =>
              setMostrarAlternativas(
                estadoActual => !estadoActual
              )
            }
          >

            <span>

              {mostrarAlternativas
                ? 'Ocultar alternativas'
                : 'Ver alternativas disponibles'}

            </span>

            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >

              {mostrarAlternativas

                ? <path d="m6 15 6-6 6 6" />

                : <path d="m6 9 6 6 6-6" />}

            </svg>

          </button>

          {/* lista de productos alternativos */}
          {mostrarAlternativas && (

            <div
              id="pos-stock-alternatives"
              className="pos-stock-alternatives"
            >

              {alternativas.length > 0 ? (

                <>

                  <p className="pos-stock-alternatives-note">
                    Productos que puedes ofrecer al cliente.
                  </p>

                  {alternativas.map(producto => (

                    <div
                      key={producto.id}
                      className="pos-stock-alternative"
                    >

                      <div className="pos-stock-alternative-image">

                        {producto.imagen ? (

                          <img
                            src={producto.imagen}
                            alt={producto.nombre}
                          />

                        ) : (

                          <svg
                            width="20"
                            height="20"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >

                            <path d="M3 8h14v5a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z" />

                            <path d="M17 9h2a2 2 0 0 1 0 4h-2M2 21h18M7 2v3M11 2v3" />

                          </svg>

                        )}

                      </div>

                      <div className="pos-stock-alternative-info">

                        <h4>{producto.nombre}</h4>

                        <span>
                          ${Number(producto.precio).toFixed(2)}
                        </span>

                      </div>

                      <button
                        type="button"
                        className="pos-stock-alternative-add"
                        onClick={() => agregarProducto(producto)}
                      >
                        + Agregar
                      </button>

                    </div>

                  ))}

                </>

              ) : (

                <p className="pos-stock-alternatives-empty">
                  No hay alternativas disponibles en esta categoría.
                </p>

              )}

              <button
                type="button"
                className="pos-stock-alert-continue"
                onClick={cerrarAlertaStock}
              >
                Continuar con el pedido
              </button>

            </div>

          )}

        </aside>

      )}

    </div>

  );

}
