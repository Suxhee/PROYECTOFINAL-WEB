
import { useRef, useState } from 'react';
import {
  Button,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  Nav,
  NavItem,
  NavLink,
} from 'reactstrap';

import Proveedores from './Proveedores.jsx';
import FacturaCompra from './FacturaCompra.jsx';
import ListadoCompras from './ListadoCompras.jsx';
import CuentasPorPagar from './CuentasPorPagar.jsx';

import './compras.css';

const pestanas = [
  {
    id: 'proveedores',
    label: 'Proveedores',
    Vista: Proveedores
  },
  {
    id: 'nueva-compra',
    label: 'Nueva compra',
    Vista: FacturaCompra
  },
  {
    id: 'historial',
    label: 'Historial de compras',
    Vista: ListadoCompras
  },
  {
    id: 'cuentas',
    label: 'Cuentas por pagar',
    Vista: CuentasPorPagar
  },
];

export default function Compras() {
  const [pestanaActiva, setPestanaActiva] = useState('proveedores');
  const [pestanaPendiente, setPestanaPendiente] = useState(null);
  const [facturaModificada, setFacturaModificada] = useState(false);
  const [guardandoCompra, setGuardandoCompra] = useState(false);

  const pestanaConFoco = useRef([]);

  function cambiarPestana(id) {
    if (id === pestanaActiva || guardandoCompra) return;

    if (pestanaActiva === 'nueva-compra' && facturaModificada) {
      setPestanaPendiente(id);
      return;
    }

    setPestanaActiva(id);
  }

  function cancelarCambio() {
    setPestanaPendiente(null);
  }

  function descartarFactura() {
    setFacturaModificada(false);
    setPestanaActiva(pestanaPendiente);
    cancelarCambio();
  }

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

      {/* encabezado general del modulo */}
      <header>
        <div className="compras-eyebrow">
          Abastecimiento
        </div>

        <h1>Compras y proveedores</h1>

        <p>
          Gestión de proveedores, abastecimiento y cuentas por pagar.
        </p>
      </header>

      <Nav
        tabs
        className="compras-pestanas"
        role="tablist"
        aria-label="Secciones de compras"
      >
        {pestanas.map((pestana, indice) => (
          <NavItem key={pestana.id} role="presentation">

            <NavLink
              tag="button"
              type="button"
              role="tab"
              id={`compras-tab-${pestana.id}`}
              aria-controls={`compras-panel-${pestana.id}`}
              aria-selected={pestanaActiva === pestana.id}
              aria-disabled={
                guardandoCompra && pestanaActiva !== pestana.id
              }
              tabIndex={pestanaActiva === pestana.id ? 0 : -1}
              innerRef={(elemento) => {
                pestanaConFoco.current[indice] = elemento;
              }}
              active={pestanaActiva === pestana.id}
              onKeyDown={(event) => moverFoco(event, indice)}
              onClick={() => cambiarPestana(pestana.id)}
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
          {pestanaActiva === id && (
            id === 'nueva-compra' ? (
              <Vista
                informarCambios={setFacturaModificada}
                informarGuardado={setGuardandoCompra}
              />
            ) : <Vista />
          )}
        </div>
      ))}

      <Modal
        isOpen={pestanaPendiente !== null}
        toggle={cancelarCambio}
        wrapClassName="compras-dialogo"
        labelledBy="compras-descartar-titulo"
        centered
        trapFocus
      >

        <ModalHeader
          id="compras-descartar-titulo"
          toggle={cancelarCambio}
        >
          ¿Descartar cambios de la compra?
        </ModalHeader>

        <ModalBody>
          Si cambias de pestaña, perderás los datos que todavía no has guardado.
        </ModalBody>

        <ModalFooter>
          <Button
            color="secondary"
            onClick={cancelarCambio}
          >
            Seguir editando
          </Button>

          <Button
            color="primary"
            onClick={descartarFactura}
          >
            Descartar cambios
          </Button>
        </ModalFooter>

      </Modal>

    </div>
  );
}
