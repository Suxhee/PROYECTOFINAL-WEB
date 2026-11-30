import { Alert, Badge, Button, Card, CardBody, Spinner, Table } from 'reactstrap';
import useAlertasStock from '../../hooks/useAlertasStock.js';
import AlertMessage from '../../components/ui/AlertMessage.jsx';

export default function AlertasStock() {
    const { alertas, totalInsumos, loading, error, recargar } = useAlertasStock();

    // Resume los estados de reposición a partir de los datos del hook.
    const indicadores = [
        { titulo: 'Insumos registrados', valor: totalInsumos, color: 'var(--color-text)' },
        { titulo: 'Stock bajo', valor: alertas.filter(item => item.estado === 'bajo').length, color: 'var(--color-warning)' },
        { titulo: 'Insumos agotados', valor: alertas.filter(item => item.estado === 'agotado').length, color: 'var(--color-danger)' },
    ];

    return (
        <Card>
            <CardBody>
                <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-3">
                    <div>
                        <h2 className="mb-1">Alertas de stock</h2>
                        <p className="text-muted mb-0">Insumos que necesitan reposición.</p>
                    </div>
                    <Button color="primary" onClick={recargar} disabled={loading}>
                        Actualizar
                    </Button>
                </div>

                {error && <AlertMessage color="danger">{error}</AlertMessage>}

                {/* Indicadores de existencias y estados de consulta. */}
                {!error && (
                    <div className="inventario-stats">
                        {indicadores.map(({ titulo, valor, color }) => (
                            <div className="inventario-stat" key={titulo}>
                                <div className="inventario-stat-label">{titulo}</div>
                                <div className="inventario-stat-value" style={{ color }}>
                                    {loading ? '—' : valor}
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {loading && (
                    <div className="text-center py-4">
                        <Spinner color="primary" />
                        <p className="text-muted mt-2 mb-0">Consultando existencias...</p>
                    </div>
                )}

                {/* Listado de insumos que requieren atención. */}
                {!loading && !error && (
                    alertas.length === 0 ? (
                        <div className="inventario-empty">
                            <Alert color="success" className="mb-0">
                                No hay alertas. Todos los insumos tienen existencias superiores a su cantidad mínima.
                            </Alert>
                        </div>
                    ) : (
                        <>
                            <h3 className="mb-3">Insumos que necesitan atención</h3>
                            <Table responsive hover className="mb-0">
                                <thead>
                                    <tr>
                                        <th>Insumo</th><th>Existencia</th>
                                        <th>Stock mínimo</th><th>Estado</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {alertas.map(item => (
                                        <tr key={item.id}>
                                            <td className="fw-medium">{item.name}</td>
                                            <td>{item.quantity} {item.unit}</td>
                                            <td>{item.minimumQuantity} {item.unit}</td>
                                            <td>
                                                <Badge color={item.estado === 'agotado' ? 'danger' : 'warning'}>
                                                    {item.estado === 'agotado' ? 'Agotado' : 'Stock bajo'}
                                                </Badge>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </Table>
                        </>
                    )
                )}
            </CardBody>
        </Card>
    );
}