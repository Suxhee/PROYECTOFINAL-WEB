import { useEffect, useState } from 'react';
import { Alert, Badge, Button, Input, Modal, ModalHeader, ModalBody, ModalFooter, Spinner } from 'reactstrap';
import { modoDemostracion } from '../../api/mode';
import { abrirCaja, cerrarCaja, listarCierresCaja, listarCajasActivas, listarMovimientosCaja, registrarMovimientoCaja } from '../../api/caja';
import useCajaEstado from '../../hooks/useCajaEstado';
import useSucursal from '../../hooks/useSucursal';
import AperturaCaja from './AperturaCaja';
import CierreCaja from './CierreCaja';
import ActividadTurno from './ActividadTurno';
import { RegistroCaja, DetalleCaja, moneda, fechaHora, referencia } from './RegistroCaja';
import './caja.css';

export default function Caja() {
  const { usuario, sucursalId } = useSucursal();
  return <CajaSucursal key={`${usuario?.id ?? ''}:${sucursalId ?? ''}`} />;
}

function CajaSucursal() {
  const { caja, abierta, ultimoCierre, cargando, error, refrescar } = useCajaEstado();
  const [vista, setVista] = useState('turno');
  const [modal, setModal] = useState('');
  const [detalle, setDetalle] = useState(null);
  const [turnoSeleccionado, setTurnoSeleccionado] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [errorAccion, setErrorAccion] = useState('');
  const [errorRegistro, setErrorRegistro] = useState('');
  const [movimientos, setMovimientos] = useState([]);
  const [cierres, setCierres] = useState([]);
  const [activas, setActivas] = useState([]);
  const [monto, setMonto] = useState('');
  const [concepto, setConcepto] = useState('');
  // Vista administrativa provisional. La identidad y los permisos se integrarán con el backend.
  const movimientosTurno = movimientos.filter(m => String(m.turnoId) === String(caja?.id));

  async function cargarRegistros() {
    try {
      const [c, m, a] = await Promise.all([listarCierresCaja(), listarMovimientosCaja(), listarCajasActivas()]);
      setCierres(c); setMovimientos(m); setActivas(a); setErrorRegistro('');
    } catch (e) { setErrorRegistro(e.message || 'No se pudieron cargar los registros.'); }
  }
  useEffect(() => { cargarRegistros(); }, [caja?.id, ultimoCierre?.id]);

  function abrirModal(tipo) { setErrorAccion(''); setMensaje(''); setMonto(''); setConcepto(''); setModal(tipo); }
  function cambiarVista(v) { setVista(v); setTurnoSeleccionado(null); setDetalle(null); setErrorAccion(''); }
  async function ejecutar(tipo, datos) {
    if (guardando) return;
    setGuardando(true); setErrorAccion(''); setMensaje('');
    try {
      let respuesta;
      if (tipo === 'apertura') respuesta = await abrirCaja(datos);
      else if (tipo === 'cierre') respuesta = await cerrarCaja(datos);
      else respuesta = await registrarMovimientoCaja(datos);
      setModal('');
      const actualizado = await refrescar();
      await cargarRegistros();
      const confirmaciones = { apertura: 'Caja abierta correctamente.', ingreso: 'Ingreso de efectivo registrado.', retiro: 'Retiro de efectivo registrado.', cierre: 'Turno cerrado correctamente.' };
      setMensaje(actualizado ? confirmaciones[tipo] : 'Operación registrada; vuelve a consultar el estado.');
      const r = respuesta?.data ?? respuesta;
      const registro = tipo === 'apertura' ? r?.caja ?? r?.turno : r?.ultimoCierre ?? r;
      // Aperturas y movimientos quedan registrados sin interrumpir la operación.
      // El comprobante de cierre se ofrece al finalizar el turno.
      if (tipo === 'cierre' && registro?.id != null) setDetalle({ tipo, registro });
    } catch (e) { setErrorAccion(e.message || 'No se pudo completar la operación.'); }
    finally { setGuardando(false); }
  }
  const mostrarDetalle = (tipo, registro) => setDetalle({ tipo, registro });
  const tabs = [['turno','Turno actual'],['activas','Cajas activas'],['historial','Historial de turnos'],['movimientos','Movimientos']];
  if (cargando && abierta === null) return <div className="caja-page"><Spinner /> Cargando caja…</div>;
  if (error || abierta === null) return <div className="caja-page"><Alert color="danger">{error || 'Estado de caja desconocido.'} <Button size="sm" onClick={refrescar}>Reintentar</Button></Alert></div>;

  return <main className="caja-page">
    <header className="caja-header">
      <div><div className="caja-eyebrow">ADMINISTRACIÓN FINANCIERA</div><h2>Caja y Flujos</h2><p>Control de efectivo y conciliación por turno.</p></div>

    </header>
    {modoDemostracion && <div className="caja-demo">Demostración · Datos ficticios en memoria. Vista administrativa provisional; permisos pendientes de integración.</div>}
    <nav className="caja-nav" aria-label="Secciones de caja">{tabs.map(([v,t]) => <button key={v} type="button" className={vista === v ? 'active' : ''} aria-current={vista === v ? 'page' : undefined} onClick={() => cambiarVista(v)}>{t}</button>)}</nav>
    {mensaje && <Alert color="success" toggle={() => setMensaje('')}>{mensaje}</Alert>}
    {errorAccion && !modal && <Alert color="danger">{errorAccion}</Alert>}
    {errorRegistro && <Alert color="danger">{errorRegistro}</Alert>}
    {vista === 'turno' && <>
      <section className="caja-panel">
        <div className="caja-panel-title"><div><h4>{abierta ? `Turno ${referencia(caja.id)}` : 'Turno de caja'}</h4><p>{abierta ? 'Sesión de trabajo en curso' : 'Apertura y control del turno'}</p></div><Badge color={abierta ? 'success' : 'secondary'}>{abierta ? 'Abierto' : 'Cerrado'}</Badge></div>
        {abierta ? <>
          <dl className="caja-datos"><div><dt>Responsable</dt><dd>{caja.cajeroNombre ?? '—'}</dd></div><div><dt>Apertura</dt><dd>{fechaHora(caja.fechaApertura)}</dd></div><div><dt>Fondo inicial (USD)</dt><dd className="caja-money">{moneda(caja.montoInicial)}</dd></div></dl>
          <div className="caja-toolbar"><Button outline color="secondary" onClick={() => abrirModal('ingreso')} disabled={guardando}>+ Ingreso de efectivo</Button><Button outline color="secondary" onClick={() => abrirModal('retiro')} disabled={guardando}>− Retiro de efectivo</Button><Button outline color="secondary" onClick={() => mostrarDetalle('apertura', caja)}>Ver apertura</Button><Button color="primary" className="ms-sm-auto" disabled={guardando} onClick={() => abrirModal('cierre')}>Cerrar turno</Button></div>
        </> : <div className="caja-empty"><h5>No hay un turno abierto</h5><p>Registra el responsable y el fondo de apertura para iniciar operaciones.</p><Button color="primary" disabled={guardando} onClick={() => abrirModal('apertura')}>Abrir caja</Button></div>}
      </section>
      {abierta && (modoDemostracion
        ? <RegistroCaja tipo="movimientos" registros={movimientosTurno} titulo="Ingresos y retiros manuales" onDetalle={r => mostrarDetalle(r.tipo,r)} />
        : <ActividadTurno key={caja.id} turnoId={caja.id} fondoInicial={caja.montoInicial} revision={caja} enCurso />)}
    </>}
    {turnoSeleccionado && <>
      <section className="caja-panel">
        <div className="caja-panel-title">
          <div><h4>Turno {referencia(turnoSeleccionado.id)}</h4><p>{turnoSeleccionado.cajeroNombre} · {fechaHora(turnoSeleccionado.fechaApertura)}</p></div>
          <Button outline color="secondary" onClick={() => setTurnoSeleccionado(null)}>{vista === 'activas' ? 'Volver a cajas activas' : 'Volver al historial'}</Button>
        </div>
        <dl className="caja-datos">
          <div><dt>Fondo inicial</dt><dd>{moneda(turnoSeleccionado.montoInicial)}</dd></div>
          {vista === 'historial' && <div><dt>Cierre</dt><dd>{fechaHora(turnoSeleccionado.fechaCierre)}</dd></div>}
        </dl>
        {vista === 'historial' && <Button outline color="secondary" onClick={() => mostrarDetalle('cierre', turnoSeleccionado)}>Ver comprobante de cierre</Button>}
      </section>
      <ActividadTurno key={turnoSeleccionado.id} turnoId={turnoSeleccionado.id} fondoInicial={turnoSeleccionado.montoInicial} enCurso={vista === 'activas'} />
    </>}
    {vista === 'activas' && !turnoSeleccionado && <RegistroCaja tipo="activas" registros={activas} titulo="Cajas activas"
      onDetalle={r => modoDemostracion ? mostrarDetalle('apertura', r) : setTurnoSeleccionado(r)} />}
    {vista === 'historial' && !turnoSeleccionado && <RegistroCaja tipo="cierres" registros={cierres} titulo="Historial de turnos"
      onDetalle={r => modoDemostracion ? mostrarDetalle('cierre', r) : setTurnoSeleccionado(r)} />}
    {vista === 'movimientos' && <RegistroCaja tipo="movimientos" registros={movimientos} titulo="Movimientos de efectivo" onDetalle={r => mostrarDetalle(r.tipo,r)}/>}
    <Modal isOpen={Boolean(modal)} toggle={() => !guardando && setModal('')} centered size={modal === 'cierre' ? 'lg' : 'md'} className="caja-modal" backdrop={guardando ? 'static' : true} keyboard={!guardando}>
      <ModalHeader toggle={guardando ? undefined : () => setModal('')}>{({apertura:'Apertura de caja', cierre:'Cierre y conciliación', ingreso:'Ingreso de efectivo', retiro:'Retiro de efectivo'})[modal]}</ModalHeader>
      <ModalBody>{errorAccion && <Alert color="danger">{errorAccion}</Alert>}
        {modal === 'apertura' && <AperturaCaja guardando={guardando} onAbrir={d => ejecutar('apertura',d)}/>}
        {modal === 'cierre' && <CierreCaja caja={caja} guardando={guardando} onCerrar={d => ejecutar('cierre',d)}/>}
        {['ingreso','retiro'].includes(modal) && <form onSubmit={e => {e.preventDefault(); ejecutar(modal,{turnoId:caja.id,tipo:modal,monto:Number(monto),concepto});}}><label htmlFor="movMonto">Importe (USD)</label><Input id="movMonto" type="number" min="0.01" step="0.01" required value={monto} onChange={e => setMonto(e.target.value)}/><label htmlFor="movConcepto" className="mt-3">Concepto</label><Input id="movConcepto" type="textarea" required rows="3" value={concepto} onChange={e => setConcepto(e.target.value)}/><div className="d-flex justify-content-end gap-2 mt-4"><Button type="button" outline color="secondary" disabled={guardando} onClick={() => setModal('')}>Cancelar</Button><Button color="primary" disabled={guardando || !concepto.trim() || !(Number(monto)>0)}>Registrar {modal}</Button></div></form>}
      </ModalBody>
    </Modal>
    <Modal isOpen={Boolean(detalle)} toggle={() => setDetalle(null)} centered className="caja-modal caja-print-modal"><ModalHeader toggle={() => setDetalle(null)}>{detalle?.tipo === 'cierre' ? 'Comprobante de cierre' : 'Detalle del registro'}</ModalHeader><ModalBody>{detalle && <DetalleCaja {...detalle}/>}</ModalBody><ModalFooter>
      <Button outline color="secondary" onClick={() => setDetalle(null)}>Cerrar</Button><Button color="primary" onClick={() => window.print()}>Imprimir ticket / PDF</Button></ModalFooter></Modal>
  </main>;
}
