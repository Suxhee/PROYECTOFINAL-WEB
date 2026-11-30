import { useState } from 'react';
import { Button, Input, Table } from 'reactstrap';
export const moneda = v => v == null || !Number.isFinite(Number(v)) ? '—' : Number(v).toLocaleString('en-US',{style:'currency',currency:'USD'});
export const fechaHora = v => v && Number.isFinite(Date.parse(v)) ? new Date(v).toLocaleString('es-SV',{dateStyle:'short',timeStyle:'short'}) : '—';
export const referencia = id => `CJ-${String(id ?? '').padStart(5,'0')}`;
const movRef = id => `MOV-${String(id).padStart(5,'0')}`;
const dia = v => { const d = new Date(v); return Number.isFinite(d.getTime()) ? `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` : ''; };
const fechaRegistro = (r,tipo) => tipo === 'movimientos' ? r.fecha : tipo === 'activas' ? r.fechaApertura : r.fechaCierre;
const metodos = [['Efectivo','efectivoEsperado','efectivoContado','diferenciaEfectivo'],['Tarjetas','tarjetaEsperada','tarjetaContada','diferenciaTarjeta'],['Pagos digitales (Bitcoin / Chivo Wallet)','digitalEsperado','digitalContado','diferenciaDigital']];
const diferencia = r => metodos.some(([, , , d]) => Number(r[d]) !== 0);
export function RegistroCaja({ tipo, registros, titulo, onDetalle, limitado = false, nota }) {
  const [busqueda,setBusqueda] = useState('');
  const [desde,setDesde] = useState('');
  const [hasta,setHasta] = useState('');
  const [responsable,setResponsable] = useState('');
  const [estado,setEstado] = useState('');
  const [pagina,setPagina] = useState(1);
  const [limite,setLimite] = useState(25);
  const [asc,setAsc] = useState(false);
  const movimiento = tipo === 'movimientos';
  const activa = tipo === 'activas';
  const ref = r => movimiento ? movRef(r.id) : referencia(r.id);
  const nombres = [...new Set(registros.map(r=>r.cajeroNombre).filter(Boolean))].sort();
  const resultados = registros.filter(r => {
    const f = dia(fechaRegistro(r,tipo));
    return `${ref(r)} ${r.cajeroNombre ?? ''} ${r.concepto ?? ''} ${movimiento ? referencia(r.turnoId) : ''}`.toLowerCase().includes(busqueda.trim().toLowerCase()) && (!desde || f >= desde) && (!hasta || f <= hasta) && (!responsable || r.cajeroNombre === responsable) && (!estado || (movimiento ? r.tipo === estado : estado === 'diferencia' ? diferencia(r) : !diferencia(r)));
  }).sort((a,b)=>(asc ? 1 : -1)*(new Date(fechaRegistro(a,tipo))-new Date(fechaRegistro(b,tipo))));
  const paginas = Math.max(1,Math.ceil(resultados.length/limite));
  const actual = Math.min(pagina,paginas);
  const visibles = resultados.slice((actual-1)*limite,actual*limite);
  const cols = movimiento ? ['Referencia','Turno','Responsable','Fecha y hora','Tipo','Concepto','Importe'] : activa ? ['Turno','Responsable','Apertura','Fondo inicial','Estado'] : ['Turno','Responsable','Apertura','Cierre','Fondo inicial',...(!limitado ? ['Efectivo esperado'] : []),'Efectivo contado','Tarjetas verificadas','Digital verificado',...(!limitado ? ['Diferencia neta','Resultado'] : [])];
  const valores = r => movimiento ? [ref(r),referencia(r.turnoId),r.cajeroNombre,fechaHora(r.fecha),r.tipo==='ingreso'?'Ingreso':'Retiro',r.concepto,moneda(r.monto*(r.tipo==='retiro'?-1:1))] : activa ? [ref(r),r.cajeroNombre,fechaHora(r.fechaApertura),moneda(r.montoInicial),'Abierto'] : [ref(r),r.cajeroNombre,fechaHora(r.fechaApertura),fechaHora(r.fechaCierre),moneda(r.montoInicial),...(!limitado?[moneda(r.efectivoEsperado)]:[]),moneda(r.efectivoContado),moneda(r.tarjetaContada),moneda(r.digitalContado),...(!limitado?[moneda(r.diferenciaTotal),diferencia(r)?'Con diferencias':'Cuadrado']:[])];
  function exportar() {
    const celda = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'"+s; return '"'+s.replaceAll('"','""')+'"'; };
    const blob = new Blob(['\ufeff'+[cols,...resultados.map(valores)].map(r=>r.map(celda).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href=url; a.download=`caja-${tipo}.csv`; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  const cambio = fn => e => {fn(e.target.value);setPagina(1);};
  return <section className="caja-panel caja-registro"><div className="caja-panel-title"><div><h4>{titulo}</h4><p>{nota ?? 'Consulta y selecciona un correlativo para abrir el registro.'}</p></div>{!limitado && <Button outline color="secondary" disabled={!resultados.length} onClick={exportar}>Exportar CSV</Button>}</div>
    <div className="caja-filtros"><div><label htmlFor="cajaBuscar">Buscar</label><Input id="cajaBuscar" placeholder="Correlativo o responsable" value={busqueda} onChange={cambio(setBusqueda)}/></div><div><label htmlFor="cajaDesde">Desde</label><Input id="cajaDesde" type="date" value={desde} onChange={cambio(setDesde)}/></div><div><label htmlFor="cajaHasta">Hasta</label><Input id="cajaHasta" type="date" value={hasta} onChange={cambio(setHasta)}/></div><div><label htmlFor="cajaResponsable">Responsable</label><Input id="cajaResponsable" type="select" value={responsable} onChange={cambio(setResponsable)}><option value="">Todos</option>{nombres.map(n=><option key={n}>{n}</option>)}</Input></div>{!activa && (movimiento || !limitado) && <div><label htmlFor="cajaEstado">{movimiento?'Tipo':'Resultado'}</label><Input id="cajaEstado" type="select" value={estado} onChange={cambio(setEstado)}><option value="">Todos</option>{(movimiento?[['ingreso','Ingreso'],['retiro','Retiro']]:[['cuadrado','Cuadrado'],['diferencia','Con diferencias']]).map(([v,t])=><option value={v} key={v}>{t}</option>)}</Input></div>}</div>
    <div className="caja-listbar"><span>{resultados.length.toLocaleString('es-SV')} registros encontrados</span><Button color="link" size="sm" onClick={()=>{setBusqueda('');setDesde('');setHasta('');setResponsable('');setEstado('');setPagina(1);}}>Limpiar filtros</Button></div>
    <div className="caja-table-wrap"><Table hover responsive className="caja-table"><thead><tr>{cols.map((c,i)=><th key={c} className={/Fondo|Importe|esperado|contado|verificad|Diferencia/.test(c)?'text-end':''}>{i===(movimiento?3:activa?2:3)?<button className="caja-sort" onClick={()=>{setAsc(!asc);setPagina(1);}}>{c} {asc?'↑':'↓'}</button>:c}</th>)}</tr></thead><tbody>{visibles.map(r=><tr key={r.id}>{valores(r).map((v,i)=><td key={i} className={typeof v==='string'&&v.includes('$')?'text-end caja-money':''}>{i===0?<button className="caja-link" onClick={()=>onDetalle(r)}>{v}</button>:v??'—'}</td>)}</tr>)}{!visibles.length&&<tr><td colSpan={cols.length} className="text-center py-5 text-muted">No hay registros para los filtros seleccionados.</td></tr>}</tbody></Table></div>
    <footer className="caja-pagination"><span>{resultados.length?(actual-1)*limite+1:0}–{Math.min(actual*limite,resultados.length)} de {resultados.length}</span><div className="d-flex align-items-center gap-2 flex-wrap"><label htmlFor="cajaFilas" className="mb-0">Filas</label><Input id="cajaFilas" type="select" bsSize="sm" value={limite} onChange={e=>{setLimite(Number(e.target.value));setPagina(1);}}>{[10,25,50,100].map(n=><option key={n}>{n}</option>)}</Input><Button size="sm" outline color="secondary" disabled={actual===1} onClick={()=>setPagina(1)} aria-label="Primera página">«</Button><Button size="sm" outline color="secondary" disabled={actual===1} onClick={()=>setPagina(actual-1)} aria-label="Página anterior">‹</Button><span>{actual} / {paginas}</span><Button size="sm" outline color="secondary" disabled={actual===paginas} onClick={()=>setPagina(actual+1)} aria-label="Página siguiente">›</Button><Button size="sm" outline color="secondary" disabled={actual===paginas} onClick={()=>setPagina(paginas)} aria-label="Última página">»</Button></div></footer>
  </section>;
}
export function DetalleCaja({ tipo, registro:r, limitado }) {
  const cierre = tipo === 'cierre';
  const apertura = tipo === 'apertura';
  const titulo = cierre ? 'Cierre de caja' : apertura ? 'Apertura de caja' : tipo === 'ingreso' ? 'Ingreso de efectivo' : 'Retiro de efectivo';
  const fila = (etiqueta, valor) => <div className="caja-ticket-fila"><dt>{etiqueta}</dt><dd>{valor}</dd></div>;
  return <article className="caja-documento caja-ticket">
    <header><h4>ORÍGENES SV</h4><h5>{titulo}</h5><p>{cierre || apertura ? referencia(r.id) : movRef(r.id)}</p></header>
    <dl className="caja-ticket-bloque">
      {fila('Responsable', r.cajeroNombre ?? '—')}
      {fila('Turno', referencia(cierre || apertura ? r.id : r.turnoId))}
      {(apertura || cierre) && fila('Apertura', fechaHora(r.fechaApertura))}
      {cierre && fila('Cierre', fechaHora(r.fechaCierre))}
      {!apertura && !cierre && fila('Fecha y hora', fechaHora(r.fecha))}
    </dl>
    {(cierre || apertura) && <dl className="caja-ticket-bloque">{fila('Fondo inicial', moneda(r.montoInicial))}</dl>}
    {cierre && <>
      {metodos.map(([n,e,c,d]) => <section key={n} className="caja-ticket-bloque"><h6>{n}</h6><dl>
        {!limitado && fila('Esperado', moneda(r[e]))}
        {fila(n === 'Efectivo' ? 'Contado' : 'Verificado', moneda(r[c]))}
        {!limitado && fila('Diferencia', moneda(r[d]))}
      </dl></section>)}
      {!limitado && <dl className="caja-ticket-bloque caja-ticket-total">{fila('Diferencia neta', moneda(r.diferenciaTotal))}{fila('Resultado', diferencia(r) ? 'Con diferencias' : 'Cuadrado')}</dl>}
      {r.observacion && <section className="caja-ticket-bloque"><h6>Observaciones</h6><p>{r.observacion}</p></section>}
    </>}
    {!cierre && !apertura && <section className="caja-ticket-bloque"><h6>Concepto</h6><p>{r.concepto}</p><dl>{fila('Importe', moneda(r.monto))}</dl></section>}
    <footer>DOCUMENTO DE CONTROL INTERNO</footer>
  </article>;
}
