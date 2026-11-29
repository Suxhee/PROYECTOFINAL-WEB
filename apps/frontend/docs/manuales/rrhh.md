# Recursos Humanos y Nómina

## Gestionar empleados

1. Abre **RRHH** y usa **Nuevo empleado** para registrar nombre, DUI, cargo, salario y fecha de ingreso.
2. Busca por nombre, filtra por cargo o estado y usa **Editar** para actualizar el registro.
3. Usa **Dar de baja** para desactivarlo. Para reactivarlo, filtra por **Inactivos** y selecciona **Reactivar**.

## Generar y consultar planillas

1. Abre **Planilla quincenal** y selecciona **Preparar planilla**. Elige un mes y una quincena. La vista de revisión muestra el intervalo calculado.
2. En demo, revisa la vista previa y sus deducciones antes de seleccionar **Guardar planilla simulada**. El cálculo es académico y los datos se reinician al recargar la aplicación.
3. Una vez guardado el período, comprueba su estado y abre **Ver detalle** y **Ver boleta**. La boleta conserva su acción **Imprimir**.

En modo real, la API existente recibe el año, mes y número de quincena. Los importes se consultan en el historial una vez generados. La vista previa real necesita que el backend pueda calcularla sin registrar el período.
