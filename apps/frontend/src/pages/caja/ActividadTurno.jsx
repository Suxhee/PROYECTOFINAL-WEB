import { useEffect, useState } from 'react';
import { Alert, Button, Input, Spinner, Table } from 'reactstrap';
import { listarActividadTurno } from '../../api/caja.js';
import { fechaHora, moneda } from './RegistroCaja.jsx';

const metodos = { EFECTIVO: 'Efectivo', TARJETA: 'Tarjeta', DIGITAL: 'Digital' };
const tipos = { cobro: 'Venta POS', ingreso: 'Ingreso manual', retiro: 'Retiro manual' };
const filasPorPagina = 25;

export default function ActividadTurno({ turnoId, fondoInicial, revision, enCurso = false }) {
  const [actividad, setActividad] = useState(null);
  const [error, setError] = useState('');
  const [intento, setIntento] = useState(0);
  const [pagina, setPagina] = useState(1);
  const [referencia, setReferencia] = useState('');
  const [tipo, setTipo] = useState('');
  const [metodo, setMetodo] = useState('');

  useEffect(() => {
    let vigente = true;
    let consultando = false;
    setError('');
    async function consultar() {
      if (consultando) return;
      consultando = true;
      try {
        const datos = await listarActividadTurno(turnoId);
        if (vigente) {
          setActividad(datos);
          setError('');
        }
      } catch (err) {
        if (vigente) setError(err.message || 'No se pudo cargar la actividad.');
      } finally {
        consultando = false;
      }
    }
    void consultar();
    const intervalo = enCurso && setInterval(consultar, 15000);
    return () => { vigente = false; if (intervalo) clearInterval(intervalo); };
  }, [turnoId, revision, intento, enCurso]);

  const busqueda = referencia.trim().toLowerCase();
  const resultados = (actividad ?? []).filter(item =>
    (!busqueda || String(item.referencia ?? '').toLowerCase().includes(busqueda)) &&
    (!tipo || item.tipo === tipo) &&
    (!metodo || item.metodo === metodo)
  );
  const paginas = Math.max(1, Math.ceil(resultados.length / filasPorPagina));
  const paginaActual = Math.min(pagina, paginas);
  const inicio = (paginaActual - 1) * filasPorPagina;
  const visibles = resultados.slice(inicio, inicio + filasPorPagina);

  function cambiarFiltro(setFiltro, valor) {
    setFiltro(valor);
    setPagina(1);
  }

  function limpiarFiltros() {
    setReferencia('');
    setTipo('');
    setMetodo('');
    setPagina(1);
  }

  const totales = { EFECTIVO: Math.round(Number(fondoInicial) * 100), TARJETA: 0, DIGITAL: 0 };
  for (const item of actividad ?? []) {
    if (Object.hasOwn(totales, item.metodo)) totales[item.metodo] += Math.round(Number(item.importe) * 100);
  }

  return <section className="caja-panel caja-registro">
    <div className="caja-panel-title"><div><h4>Actividad del turno</h4></div></div>
    {error && <Alert color="danger">
      {error} <Button size="sm" color="link" onClick={() => setIntento(n => n + 1)}>Reintentar</Button>
    </Alert>}
    {!error && actividad === null && <p role="status"><Spinner size="sm" /> Cargando actividad…</p>}
    {!error && actividad !== null && <dl className="caja-datos">
      <div><dt>Efectivo esperado</dt><dd>{moneda(totales.EFECTIVO / 100)}</dd></div>
      <div><dt>Tarjetas</dt><dd>{moneda(totales.TARJETA / 100)}</dd></div>
      <div><dt>Pagos digitales</dt><dd>{moneda(totales.DIGITAL / 100)}</dd></div>
    </dl>}
    {!error && actividad?.length === 0 && <p className="text-muted mb-0">Aún no hay cobros ni movimientos manuales en este turno.</p>}
    {!error && actividad?.length > 0 && <>
      <div className="caja-filtros caja-filtros--actividad">
        <div>
          <label htmlFor="actividadReferencia">Buscar por referencia</label>
          <Input id="actividadReferencia" type="search" placeholder="FCF-… o MOV-…" value={referencia}
            onChange={e => cambiarFiltro(setReferencia, e.target.value)} />
        </div>
        <div>
          <label htmlFor="actividadTipo">Tipo de operación</label>
          <Input id="actividadTipo" type="select" value={tipo} onChange={e => cambiarFiltro(setTipo, e.target.value)}>
            <option value="">Todos</option>
            {Object.entries(tipos).map(([valor, etiqueta]) => <option key={valor} value={valor}>{etiqueta}</option>)}
          </Input>
        </div>
        <div>
          <label htmlFor="actividadMetodo">Método de pago</label>
          <Input id="actividadMetodo" type="select" value={metodo} onChange={e => cambiarFiltro(setMetodo, e.target.value)}>
            <option value="">Todos</option>
            {Object.entries(metodos).map(([valor, etiqueta]) => <option key={valor} value={valor}>{etiqueta}</option>)}
          </Input>
        </div>
      </div>
      <div className="caja-listbar">
        <span role="status">{resultados.length} de {actividad.length} operaciones</span>
        {(referencia || tipo || metodo) && <Button color="link" size="sm" onClick={limpiarFiltros}>Limpiar filtros</Button>}
      </div>
      {resultados.length === 0 ? <p className="text-muted mb-0">No hay operaciones que coincidan con los filtros.</p> : <div className="caja-table-wrap">
      <Table hover responsive className="caja-table mb-0">
        <thead><tr>
          <th>Fecha y hora</th><th>Tipo</th><th>Referencia</th><th>Método</th>
          <th className="text-end">Importe</th><th className="text-end">Recibido</th><th className="text-end">Cambio</th>
        </tr></thead>
        <tbody>{visibles.map(item => (
          <tr key={`${item.tipo}-${item.id}`}>
            <td>{fechaHora(item.fecha)}</td>
            <td>{tipos[item.tipo]}</td>
            <td>{item.referencia}{item.concepto && <small className="d-block text-muted">{item.concepto}</small>}</td>
            <td>{metodos[item.metodo] ?? item.metodo}</td>
            <td className="text-end caja-money">{moneda(item.importe)}</td>
            <td className="text-end">{item.metodo === 'EFECTIVO' ? moneda(item.recibido) : '—'}</td>
            <td className="text-end">{item.metodo === 'EFECTIVO' ? moneda(item.cambio) : '—'}</td>
          </tr>
        ))}</tbody>
      </Table>
      </div>}
      {paginas > 1 && <footer className="caja-pagination">
        <span>{inicio + 1}–{inicio + visibles.length} de {resultados.length}</span>
        <div className="d-flex align-items-center gap-2">
          <Button size="sm" outline color="secondary" disabled={paginaActual === 1} onClick={() => setPagina(paginaActual - 1)}>Anterior</Button>
          <span>Página {paginaActual} de {paginas}</span>
          <Button size="sm" outline color="secondary" disabled={paginaActual === paginas} onClick={() => setPagina(paginaActual + 1)}>Siguiente</Button>
        </div>
      </footer>}
    </>}
  </section>;
}
