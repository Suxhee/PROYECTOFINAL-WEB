import { useEffect, useRef, useState } from "react";
import { Row, Col, Button, Input, Label } from "reactstrap";
import { modoDemostracion } from "../../api/mode.js";

import FormField from "../../components/ui/FormField.jsx";
import AlertMessage from "../../components/ui/AlertMessage.jsx";
import LoadingSpinner from "../../components/ui/LoadingSpinner.jsx";

import {
  calcularSubtotalCentavos,
  calcularTotalesCompra,
  esCantidadCompraValida,
  esCostoCompraValido,
  esFechaCompraValida,
} from "../../utils/validacionesCompras.js";
import { esCampoRequerido } from "../../utils/validaciones.js";
import {
  listarProveedores,
  crearCompra,
  listarCompras,
} from "../../api/compras.js";
import useInsumos from "../../hooks/useInsumos.js";
import { formatearMoneda } from "../../utils/format.js";
import {
  generarAlertasStock,
  generarSugerenciasCompra,
  generarAlertasPrecio,
} from "../../utils/alertasCompras.js";
import { crearDetalleVacio, crearEncabezadoVacio, hayCambiosCompra } from "./borradorCompra.js";

export default function FacturaCompra({ informarCambios, informarGuardado }) {
  const inventario = useInsumos();

  const insumos = inventario.data
    .filter((item) => !modoDemostracion || Number(item.branchId) === 1)
    .map((item) => ({
      ...item,
      nombre: item.name,
      unidad: item.unit,
      stock: Number(item.quantity),
      stockMinimo: Number(item.minimumQuantity),
    }));
  const [proveedores, setProveedores] = useState([]);
  const [comprasHistoricas, setComprasHistoricas] = useState([]);
  const [errorHistorial, setErrorHistorial] = useState("");
  const historialBloqueado = modoDemostracion && Boolean(errorHistorial);
  const [cargandoHistorial, setCargandoHistorial] = useState(true);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [errores, setErrores] = useState([]);
  const [guardando, setGuardando] = useState(false);
  const envioEnCurso = useRef(false);
  const [mensajeExito, setMensajeExito] = useState("");
  const [errorRegistro, setErrorRegistro] = useState("");

  const [encabezado, setEncabezado] = useState(crearEncabezadoVacio);
  const encabezadoInicial = useRef(encabezado);
  const [detalles, setDetalles] = useState([crearDetalleVacio(1)]);
  const modificado = hayCambiosCompra(encabezado, detalles, encabezadoInicial.current);

  useEffect(() => {
    informarCambios(modificado);
  }, [informarCambios, modificado]);

  useEffect(() => {
    let activo = true;

    const cargarProveedores = async () => {
      try {
        const datos = await listarProveedores();

        if (activo) {
          setProveedores(datos.filter((proveedor) => proveedor.activo));
        }
      } catch (error) {
        if (activo) {
          setError(error.message);
        }
      } finally {
        if (activo) {
          setCargando(false);
        }
      }
    };

    cargarProveedores();

    return () => {
      activo = false;
    };
  }, []);
  useEffect(() => {
    let activo = true;

    const cargarHistorial = async () => {
      try {
        const datos = await listarCompras({ incluirDetalles: true });

        if (activo) {
          setComprasHistoricas(datos);
          setErrorHistorial("");
        }
      } catch (error) {
        if (activo) {
          setErrorHistorial(error.message);
        }
      } finally {
        if (activo) {
          setCargandoHistorial(false);
        }
      }
    };

    cargarHistorial();

    return () => {
      activo = false;
    };
  }, []);

  const manejarCambio = (event) => {
    const { name, value } = event.target;

    setEncabezado((anterior) => ({
      ...anterior,
      [name]: value,
      ...(name === "condicionPago" && value === "CONTADO"
        ? { fechaLimite: "" }
        : {}),
    }));
  };
  const agregarDetalle = () => {
    setDetalles((anteriores) => [
      ...anteriores,
      crearDetalleVacio(
        Math.max(0, ...anteriores.map((detalle) => detalle.id)) + 1,
      ),
    ]);
  };

  const eliminarDetalle = (id) => {
    setDetalles((anteriores) =>
      anteriores.filter((detalle) => detalle.id !== id),
    );
  };

  const actualizarDetalle = (id, campo, valor) => {
    setDetalles((anteriores) =>
      anteriores.map((detalle) =>
        detalle.id === id ? { ...detalle, [campo]: valor } : detalle,
      ),
    );
  };

  const calcularSubtotalDetalle = (detalle) => calcularSubtotalCentavos(detalle) / 100;
  const totales = calcularTotalesCompra(detalles);
  const subtotal = totales.subtotal / 100;
  const iva = totales.iva / 100;
  const total = totales.total / 100;
  const esCredito = encabezado.condicionPago === "CREDITO";

  const pagada = !esCredito;

  const saldoPendiente = esCredito ? total : 0;
  const alertasStock = [
    ...generarAlertasStock(insumos, detalles),
    ...generarSugerenciasCompra(insumos, detalles),
    ...generarAlertasPrecio(
      comprasHistoricas,
      insumos,
      detalles,
      encabezado.proveedorId,
      modoDemostracion ? 1 : null,
      encabezado.fecha,
    ),
  ];
  const validarCompra = () => {
    const nuevosErrores = [];

    const proveedorValido = proveedores.some(
      (proveedor) =>
        String(proveedor.id) === encabezado.proveedorId && proveedor.activo,
    );

    if (!proveedorValido) {
      nuevosErrores.push("Selecciona un proveedor activo.");
    }

    if (!esCampoRequerido(encabezado.numeroFactura)) {
      nuevosErrores.push("El número de factura es obligatorio.");
    }

    if (!esFechaCompraValida(encabezado.fecha)) {
      nuevosErrores.push("Ingresa una fecha de compra válida.");
    }

    if (!["CONTADO", "CREDITO"].includes(encabezado.condicionPago)) {
      nuevosErrores.push("La condición de pago no es válida.");
    }
    if (encabezado.condicionPago === "CONTADO" &&
      !["efectivo", "transferencia", "tarjeta", "cheque"].includes(encabezado.metodoPago ?? "efectivo")) {
      nuevosErrores.push("Selecciona un medio de pago válido para la compra de contado.");
    }
    if (!["factura", "ccf"].includes(encabezado.tipoDocumento)) {
      nuevosErrores.push("El tipo de documento no es válido.");
    }

    if (!["costo", "gasto"].includes(encabezado.categoria)) {
      nuevosErrores.push("La categoría de compra no es válida.");
    }

    if (esCredito) {
      if (!esFechaCompraValida(encabezado.fechaLimite)) {
        nuevosErrores.push("Ingresa una fecha límite de pago válida.");
      } else if (encabezado.fechaLimite < encabezado.fecha) {
        nuevosErrores.push(
          "La fecha límite no puede ser anterior a la fecha de compra.",
        );
      }
    }

    if (detalles.length === 0) {
      nuevosErrores.push("Agrega al menos un insumo.");
    }

    detalles.forEach((detalle, indice) => {
      const fila = indice + 1;

      const insumoValido = insumos.some(
        (insumo) => String(insumo.id) === detalle.insumoId,
      );

      if (!insumoValido) {
        nuevosErrores.push(`Fila ${fila}: selecciona un insumo válido.`);
      }

      if (!esCantidadCompraValida(detalle.cantidadPaquete, detalle.unidadesPaquete)) {
        nuevosErrores.push(
          `Fila ${fila}: ingresa cantidades enteras positivas dentro del rango permitido.`,
        );
      }

      if (!esCostoCompraValido(detalle.costoPaquete)) {
        nuevosErrores.push(
          `Fila ${fila}: ingresa un costo positivo con máximo dos decimales.`,
        );
      }
    });

    const idsInsumos = detalles
      .map((detalle) => detalle.insumoId)
      .filter(Boolean);

    if (new Set(idsInsumos).size !== idsInsumos.length) {
      nuevosErrores.push("No se permiten insumos duplicados.");
    }

    if (!Number.isSafeInteger(totales.total) || total <= 0) {
      nuevosErrores.push("El total de la compra debe ser positivo y estar dentro del rango permitido.");
    }

    setErrores(nuevosErrores);

    return nuevosErrores.length === 0;
  };
  const manejarEnvio = async (event) => {
    event.preventDefault();

    if (envioEnCurso.current || inventario.loading || inventario.error || historialBloqueado) return;

    setMensajeExito("");
    setErrorRegistro("");

    if (!validarCompra()) {
      return;
    }

    envioEnCurso.current = true;
    setGuardando(true);
    informarGuardado(true);

    try {
      const datosCompra = {
        proveedorId: Number(encabezado.proveedorId),
        sucursalId: 1,
        numeroFactura: encabezado.numeroFactura.trim(),
        fecha: encabezado.fecha,
        tipoDocumento: encabezado.tipoDocumento,
        categoria: encabezado.categoria,
        condicionPago: encabezado.condicionPago,
        ...(encabezado.condicionPago === "CONTADO" && {
          metodoPago: encabezado.metodoPago ?? "efectivo",
        }),
        fechaLimite: esCredito ? encabezado.fechaLimite : null,
        detalles: detalles.map((detalle) => ({
          insumoId: Number(detalle.insumoId),
          cantidadPaquete: Number(detalle.cantidadPaquete),
          unidadesPaquete: Number(detalle.unidadesPaquete),
          costoPaquete: Number(detalle.costoPaquete),
        })),
      };

      const compraRegistrada = await crearCompra(datosCompra);
      setComprasHistoricas((anteriores) => [
        ...anteriores.filter((compra) => compra.id !== compraRegistrada.id),
        compraRegistrada,
      ]);

      setMensajeExito(
        `Compra ${compraRegistrada.numeroFactura} registrada correctamente. Total: ${formatearMoneda(compraRegistrada.total)}.`,
      );

      encabezadoInicial.current = crearEncabezadoVacio();
      setEncabezado(encabezadoInicial.current);
      setDetalles([crearDetalleVacio(1)]);
      setErrores([]);
      informarCambios(false);
    } catch (error) {
      setErrorRegistro(error.message);
    } finally {
      envioEnCurso.current = false;
      setGuardando(false);
      informarGuardado(false);
    }
  };

  if (cargando || (inventario.loading && inventario.data.length === 0)) {
    return <LoadingSpinner label="Cargando datos de compra..." />;
  }

  if (error) {
    return <AlertMessage color="danger">{error}</AlertMessage>;
  }

  return (
    <section>
      <h2 className="h4 mb-3">Registro de compra</h2>

      <form onSubmit={manejarEnvio} noValidate aria-busy={guardando}>
        {inventario.error && (
          <AlertMessage color="danger">
            No se pudo consultar el inventario: {inventario.error}
            <div className="mt-2">
              <Button
                type="button"
                color="danger"
                outline
                size="sm"
                onClick={inventario.recargar}
                disabled={inventario.loading}
              >
                Reintentar
              </Button>
            </div>
          </AlertMessage>
        )}

        {inventario.loading && (
          <LoadingSpinner label="Actualizando existencias..." />
        )}
        {mensajeExito && (
          <AlertMessage color="success">{mensajeExito}</AlertMessage>
        )}

        {errorRegistro && (
          <AlertMessage color="danger">{errorRegistro}</AlertMessage>
        )}
        {errores.length > 0 && (
          <AlertMessage color="danger">
            <strong>Corrige los siguientes errores:</strong>

            <ul className="mb-0 mt-2">
              {errores.map((mensaje, indice) => (
                <li key={indice}>{mensaje}</li>
              ))}
            </ul>
          </AlertMessage>
        )}
        <h3 className="h5 mb-3">Datos de la factura</h3>

        <Row>
          <Col md={6}>
            <FormField
              id="compra-tipo-documento"
              name="tipoDocumento"
              label="Tipo de documento"
              type="select"
              value={encabezado.tipoDocumento}
              onChange={manejarCambio}
              required
            >
              <option value="factura">Factura</option>
              <option value="ccf">Crédito Fiscal (CCF)</option>
            </FormField>
          </Col>

          <Col md={6}>
            <FormField
              id="compra-categoria"
              name="categoria"
              label="Categoría de compra"
              type="select"
              value={encabezado.categoria}
              onChange={manejarCambio}
              required
            >
              <option value="costo">Costo</option>
              <option value="gasto">Gasto</option>
            </FormField>
          </Col>
          <Col md={6}>
            <FormField
              id="compra-proveedor"
              name="proveedorId"
              label="Proveedor"
              type="select"
              value={encabezado.proveedorId}
              onChange={manejarCambio}
              required
            >
              <option value="">Seleccionar proveedor</option>

              {proveedores.map((proveedor) => (
                <option key={proveedor.id} value={proveedor.id}>
                  {proveedor.compania}
                </option>
              ))}
            </FormField>
          </Col>

          <Col md={6}>
            <FormField
              id="compra-factura"
              name="numeroFactura"
              label="Número de factura"
              value={encabezado.numeroFactura}
              onChange={manejarCambio}
              required
            />
          </Col>

          <Col md={6}>
            <FormField
              id="compra-fecha"
              name="fecha"
              label="Fecha de compra"
              type="date"
              value={encabezado.fecha}
              onChange={manejarCambio}
              required
            />
          </Col>

          <Col md={6}>
            <FormField
              id="compra-condicion"
              name="condicionPago"
              label="Condición de pago"
              type="select"
              value={encabezado.condicionPago}
              onChange={manejarCambio}
              required
            >
              <option value="CONTADO">Contado</option>
              <option value="CREDITO">Crédito</option>
            </FormField>
          </Col>

          {encabezado.condicionPago === "CREDITO" && (
            <Col md={6}>
              <FormField
                id="compra-fecha-limite"
                name="fechaLimite"
                label="Fecha límite de pago"
                type="date"
                min={encabezado.fecha}
                value={encabezado.fechaLimite}
                onChange={manejarCambio}
                required
              />
            </Col>
          )}
          {encabezado.condicionPago === "CONTADO" && (
            <Col md={6}>
              <FormField
                id="compra-metodo-pago"
                name="metodoPago"
                label="Medio de pago"
                type="select"
                value={encabezado.metodoPago ?? "efectivo"}
                onChange={manejarCambio}
                required
              >
                <option value="efectivo">Efectivo</option>
                <option value="transferencia">Transferencia</option>
                <option value="tarjeta">Tarjeta</option>
                <option value="cheque">Cheque</option>
              </FormField>
            </Col>
          )}
        </Row>
        <div className="compras-barra mt-4 mb-3">
          <h3 className="h5 mb-0">Detalle de compra</h3>

          <Button
            type="button"
            color="primary"
            outline
            onClick={agregarDetalle}
            disabled={detalles.length >= insumos.length}
          >
            + Agregar insumo
          </Button>
        </div>

        <div className="compras-partidas">
          {detalles.map((detalle, indice) => (
            <fieldset key={detalle.id} className="compras-partida">
              <legend>Insumo {indice + 1}</legend>
              <div className="compras-partida-campos">
                <div>
                  <Label for={`compra-insumo-${detalle.id}`}>Insumo</Label>
                  <Input
                    type="select"
                    id={`compra-insumo-${detalle.id}`}
                    value={detalle.insumoId}
                    onChange={(event) =>
                      actualizarDetalle(
                        detalle.id,
                        "insumoId",
                        event.target.value,
                      )
                    }
                  >
                    <option value="">Seleccionar insumo</option>

                    {insumos.map((insumo) => (
                      <option
                        key={insumo.id}
                        value={insumo.id}
                        disabled={detalles.some(
                          (item) =>
                            item.id !== detalle.id &&
                            item.insumoId === String(insumo.id),
                        )}
                      >
                        {insumo.nombre} ({insumo.unidad})
                      </option>
                    ))}
                  </Input>
                </div>

                <div>
                  <Label for={`compra-paquetes-${detalle.id}`}>Paquetes</Label>
                  <Input
                    type="number"
                    id={`compra-paquetes-${detalle.id}`}
                    min="1"
                    step="1"
                    value={detalle.cantidadPaquete}
                    onChange={(event) =>
                      actualizarDetalle(
                        detalle.id,
                        "cantidadPaquete",
                        event.target.value,
                      )
                    }
                  />
                </div>

                <div>
                  <Label for={`compra-unidades-${detalle.id}`}>Unidades por paquete</Label>
                  <Input
                    type="number"
                    id={`compra-unidades-${detalle.id}`}
                    min="1"
                    step="1"
                    value={detalle.unidadesPaquete}
                    onChange={(event) =>
                      actualizarDetalle(
                        detalle.id,
                        "unidadesPaquete",
                        event.target.value,
                      )
                    }
                  />
                </div>

                <div>
                  <Label for={`compra-costo-${detalle.id}`}>Costo por paquete</Label>
                  <Input
                    type="number"
                    id={`compra-costo-${detalle.id}`}
                    min="0.01"
                    step="0.01"
                    value={detalle.costoPaquete}
                    onChange={(event) =>
                      actualizarDetalle(
                        detalle.id,
                        "costoPaquete",
                        event.target.value,
                      )
                    }
                  />
                </div>

                <div className="compras-partida-subtotal">
                  <span>Subtotal</span>
                  <strong>
                    {formatearMoneda(calcularSubtotalDetalle(detalle))}
                  </strong>
                </div>

                <div className="compras-partida-accion">
                  <Button
                    type="button"
                    color="danger"
                    outline
                    size="sm"
                    disabled={detalles.length === 1}
                    aria-label={`Eliminar insumo ${indice + 1}`}
                    onClick={() => eliminarDetalle(detalle.id)}
                  >
                    Eliminar
                  </Button>
                </div>
              </div>
            </fieldset>
          ))}
        </div>
        {cargandoHistorial && (
          <p className="text-muted small mt-3">
            Consultando historial de precios...
          </p>
        )}

        {historialBloqueado ? (
          <AlertMessage color="danger">
            {errorHistorial} El registro de compras está bloqueado hasta recuperar el historial.
          </AlertMessage>
        ) : errorHistorial && (
          <AlertMessage color="warning">
            No se pudo consultar el historial de precios. Las alertas de
            incrementos no están disponibles. Puedes continuar registrando la
            compra.
          </AlertMessage>
        )}
        {alertasStock.length > 0 && (
          <section className="mt-4" aria-label="Alertas preventivas">
            <h3 className="h5 mb-2">Alertas preventivas de compra</h3>

            <p className="text-muted small">
              Recomendaciones para apoyar la toma de decisiones. Estas
              advertencias no impiden registrar la compra.
            </p>

            {alertasStock.map((alerta) => (
              <AlertMessage key={alerta.id} color={alerta.color}>
                <strong>{alerta.titulo}</strong>

                <p className="mb-0 mt-1">{alerta.mensaje}</p>
              </AlertMessage>
            ))}
          </section>
        )}
        <Row className="justify-content-end mt-4">
          <Col md={7} lg={5}>
            <div className="compras-resumen">
              <h3 className="h5 mb-3">Resumen de compra</h3>

              <div className="d-flex justify-content-between mb-2">
                <span>Subtotal:</span>
                <span>{formatearMoneda(subtotal)}</span>
              </div>

              <div className="d-flex justify-content-between mb-2">
                <span>IVA (13 %):</span>
                <span>{formatearMoneda(iva)}</span>
              </div>

              <hr />

              <div className="compras-total">
                <span>Total:</span>
                <span>{formatearMoneda(total)}</span>
              </div>

              <hr />

              <div className="d-flex justify-content-between mb-2">
                <span>Condición de pago:</span>
                <strong>{esCredito ? "Crédito" : "Contado"}</strong>
              </div>

              <div className="d-flex justify-content-between mb-2">
                <span>Estado de pago:</span>

                <span className={pagada ? "text-success" : "text-warning"}>
                  {pagada ? "Pagada" : "Pendiente de pago"}
                </span>
              </div>

              <div className="d-flex justify-content-between">
                <span>Saldo pendiente:</span>
                <strong>{formatearMoneda(saldoPendiente)}</strong>
              </div>
            </div>
          </Col>
        </Row>
        <div className="compras-registrar mt-4">
          <Button
            type="submit"
            color="primary"
            disabled={
              guardando ||
              inventario.loading ||
              Boolean(inventario.error) ||
              historialBloqueado ||
              insumos.length === 0
            }
          >
            {guardando ? "Registrando..." : "Registrar compra"}
          </Button>
        </div>
      </form>
    </section>
  );
}
