# Instrucciones de desarrollo · Mi Presupuesto

Trabaja en español. Esta carpeta corresponde a la raíz que contiene `package.json`. Lee primero [el plan](PLAN.md), [el tablero](TASKS.md) y las secciones del [SPEC](SPEC.md) que cita la tarea. Consulta también `CLAUDE.md` del repositorio para las convenciones existentes de ramas, componentes, apariencia y Firebase.

## Cómo ejecutar una tarea

1. Si el usuario indicó un ID, toma ese ID. En otro caso empieza por la siguiente tarea pendiente cuyas dependencias estén cumplidas, dentro del alcance solicitado. Marca su fila como «En curso». Revisa los cambios locales para respetar el trabajo existente.
2. Localiza la función y su punto de entrada real. Reproduce el estado anterior con los datos sintéticos de [verificación](docs/VERIFICACION.md). Usa la implementación como evidencia del comportamiento vigente y registra cualquier diferencia relevante con el SPEC.
3. Haz el cambio mínimo que cumpla los criterios del ticket. Usa JavaScript/JSX, los helpers de rutas de Firestore, las convenciones de redondeo del módulo y las clases de tema existentes. En Git sigue el flujo actual de desarrollo en `dev` e integración en `main`.
4. Ejecuta las comprobaciones del ticket. Si cambia código de la aplicación, incluye lint, build y las pruebas afectadas. Distingue un fallo previo de uno introducido. Para pruebas de escritura usa datos sintéticos en un entorno local aislado; el cliente original apunta al proyecto Firebase configurado.
5. Actualiza estado, evidencia y siguiente paso en [el registro](docs/ESTADO.md). Marca «Hecha» cuando estén verificados todos sus criterios. Si falta una dependencia real, anota «Bloqueada», el motivo y la condición para reanudar.

## Criterios que atraviesan los módulos

- Presupuesto distingue límite, gasto propio y efectivo. Un límite residual se recalcula al mostrar. Un adelanto a terceros consume efectivo y la devolución lo recupera.
- Crédito opera con días reales sobre 365 y aplica el abono antes de la cuota del mismo día. El descuento por quincenas solo reparte el gasto presupuestado.
- La creación de una cuenta Split y su liquidación tienen efectos distintos. Conserva los IDs de enlace cuando correspondan y comprueba tanto la acción como su reversión.
- Revisa documentos antiguos con campos opcionales ausentes. Las operaciones mensuales que crean datos deben mantener visible el documento padre. Conserva las reglas de acceso por UID.
- El SPEC describe la versión entregada. Actualízalo cuando una tarea cambie intencionalmente el comportamiento. Una prueba de caracterización debe informar discrepancias antes de convertirlas en cambios de producto.
