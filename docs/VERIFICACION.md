# Matriz de verificación

Usa USD y compara importes a centavos. Para los casos mensuales fija la fecha local en **20 de noviembre de 2026**. Crea usuarios y documentos sintéticos. Reinicia el estado entre casos. Los resultados siguientes son oráculos de aceptación para los tickets.

| ID | Preparación y acción | Resultado esperado |
|---|---|---|
| P01 | Salarios Q1/Q2 de 800/700 y límites ordinarios de 650/800. Habilitar un residual por quincena. | Reserva 100, tope Q1 700, déficit mensual 0, residual Q1 50 y Q2 0. |
| P02 | Salarios 100/100. En Q1 registrar gasto propio 90 y adelanto 30. En Q2 registrar devolución 10. | Q1 gastado 90 y disponible −20. Q2 disponible 90 tras arrastrar −20. |
| P03 | Salario mensual 200 y único límite ordinario 100. Añadir residual. En variantes independientes gastar 110 en la ordinaria y 40 o 70 en el residual. | Comprometido 150 o 180, margen planeado 100, proyección 50 (ámbar) o 20 (rojo). El límite dinámico del residual no se suma al comprometido. |
| C01 | Crédito predeterminado, sin abonos. Generar calendario. | Primera cuota 2026-11-03: interés 191.59, capital 73.34, seguro de deuda 16.30, desempleo 4.77, pago 286.00 y saldo 17,926.66. |
| C02 | Con el mismo crédito, registrar abono 50 el 2026-11-03. Proyectar desde 2026-11-01. | El abono precede a la primera cuota, deja saldo 17,950.00 antes de esta y se omite el planeado del 30 de noviembre. El interés del intervalo previo sigue siendo 191.59. Los calendarios base y real se pueden generar por separado. |
| C03 | Primer vencimiento 2027-01-31, apertura 2026-12-31 y cuota 286.01. Activar descuento quincenal. | Siguiente cuota 2027-02-28, luego 2027-03-31. Ambos importes presupuestados suman 286.01; el calendario sigue siendo mensual. |
| S01 | Total 10.00 entre el usuario y dos personas con reparto igual. | Cada tercero debe 3.33; mi parte es 3.34. |
| S02 | Registrar nombres «José Pérez» y « jose   perez ». | Misma clave de persona, primera grafía normalizada en la agenda y un grupo al consultar pendientes del mismo tipo. |
| S03 | Probar por separado cobros/pagos de 50/35, 35/50 y 35/35 por persona. | Netos +15, −15 y 0; al compensar corresponden a cuenta por cobrar, cuenta por pagar o ninguna cuenta residual. |
| I01 | Registrar abono 40 el 2026-11-18 desde Crédito. Borrarlo desde el gasto de Presupuesto. Repetir cambiando el punto de borrado. | Un abono y una transacción de noviembre comparten ID y `creditAbonoId`. Tras cada borrado desaparecen los dos. |
| I02 | Pagar 90 por tres personas a partes iguales con registro presupuestario. Cobrar 10 a un tercero con devolución registrada, luego borrar el ingreso. | Al inicio: gasto propio 30, adelanto 60 y dos pendientes de 30. Tras cobrar: ingreso 10, una pendiente de 20 y su porción saldada de 10. Tras borrar: pendiente reunificada de 30, sin ese ingreso. |
| I03 | Compensar 50 por cobrar con 35 por pagar; liquidar el neto de 15. Intentar revertir la compensación, después deshacer el cobro y reintentar. | La compensación no genera movimiento. La primera reversión queda bloqueada. La segunda restaura ambas cuentas originales y elimina el neto. |
| M01 | Crear categoría en septiembre de 2026 sin documento padre. En octubre precrear una categoría de la base y salario Q1 positivo. Iniciar sesión dos veces. | Septiembre aparece en el selector. Octubre conserva la categoría sin duplicados, conserva Q1 y queda marcado como sembrado. |
| M02 | Crear diciembre copiando noviembre con categorías, gastos e ingreso extra. Cambiar salario del perfil y comparar octubre, noviembre y diciembre. | Diciembre conserva categorías y orden, inicia sin movimientos copiados. Noviembre y diciembre reciben salario nuevo; octubre conserva el anterior. |
| M03 | Con noviembre de 2026 activo y sin otro mes futuro creado, probar febrero y marzo de 2027 en el formulario de nuevo mes. | Febrero está dentro del horizonte. Marzo queda fuera y no se puede confirmar. Realizar cada intento desde el mismo estado inicial. |

## Evidencia mínima

Anota ID de tarea y caso, comando o acción, entrada, resultado observado y estado. En UI o persistencia indica también qué documento o saldo se inspeccionó. Para un fallo incluye el valor esperado y el obtenido.
