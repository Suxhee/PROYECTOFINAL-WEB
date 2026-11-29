import { useRef, useState } from 'react';
import { Nav, NavItem, NavLink } from 'reactstrap';

import PageHeader from '../../components/ui/PageHeader.jsx';
import Proveedores from './Proveedores.jsx';
import FacturaCompra from './FacturaCompra.jsx';
import ListadoCompras from './ListadoCompras.jsx';
import CuentasPorPagar from './CuentasPorPagar.jsx';
import './compras.css';

const pestanas = [
  { id: 'proveedores', label: 'Proveedores', Vista: Proveedores },
  { id: 'nueva-compra', label: 'Nueva compra', Vista: FacturaCompra },
  { id: 'historial', label: 'Historial de compras', Vista: ListadoCompras },
  { id: 'cuentas', label: 'Cuentas por pagar', Vista: CuentasPorPagar },
];

export default function Compras() {
  const [pestanaActiva, setPestanaActiva] = useState('proveedores');
  const pestanaConFoco = useRef([]);

  function moverFoco(event, indice) {
    const ultima = pestanas.length - 1;
    const destinos = {
      ArrowLeft: indice === 0 ? ultima : indice - 1,
      ArrowRight: indice === ultima ? 0 : indice + 1,
      Home: 0,
      End: ultima,
    };
    const destino = destinos[event.key];
    if (typeof destino !== 'number') return;

    event.preventDefault();
    pestanaConFoco.current[destino]?.focus();
  }

  return (
    <div className="compras">
      <PageHeader
        title="Compras y proveedores"
        description="Gestión de proveedores, abastecimiento y cuentas por pagar."
      />

      <Nav tabs className="compras-pestanas" role="tablist" aria-label="Secciones de compras">
        {pestanas.map((pestana, indice) => (
          <NavItem key={pestana.id} role="presentation">
            <NavLink
              tag="button"
              type="button"
              role="tab"
              id={`compras-tab-${pestana.id}`}
              aria-controls={`compras-panel-${pestana.id}`}
              aria-selected={pestanaActiva === pestana.id}
              tabIndex={pestanaActiva === pestana.id ? 0 : -1}
              innerRef={(elemento) => { pestanaConFoco.current[indice] = elemento; }}
              active={pestanaActiva === pestana.id}
              onKeyDown={(event) => moverFoco(event, indice)}
              onClick={() => setPestanaActiva(pestana.id)}
            >
              {pestana.label}
            </NavLink>
          </NavItem>
        ))}
      </Nav>

      {pestanas.map(({ id, Vista }) => (
        <div
          key={id}
          className="compras-panel"
          id={`compras-panel-${id}`}
          role="tabpanel"
          aria-labelledby={`compras-tab-${id}`}
          hidden={pestanaActiva !== id}
          tabIndex={0}
        >
          {pestanaActiva === id && <Vista />}
        </div>
      ))}
    </div>
  );
}
