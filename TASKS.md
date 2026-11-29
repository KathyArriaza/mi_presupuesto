# Tablero de desarrollo

Primera iteración propuesta. La columna «Requiere» indica los IDs que deben estar hechos antes de empezar. Usa los estados Pendiente, En curso, Bloqueada y Hecha. Registra resultados en [ESTADO.md](docs/ESTADO.md).

| ID | Prioridad | Tarea | Requiere | Estado |
|---|---|---|---|---|
| T01 | Alta | Medir la línea base del proyecto | — | Hecha |
| T02 | Alta | Habilitar pruebas unitarias repetibles | T01 | Hecha |
| T03 | Alta | Cubrir presupuesto y arrastre de saldo entre quincenas | T02 | En curso |
| T04 | Alta | Cubrir amortización y proyección del crédito | T02 | Hecha |
| T05 | Alta | Cubrir reparto y compensación de Split | T02 | En curso |
| T06 | Alta | Preparar un entorno de integración aislado | T02 | Pendiente |
| T07 | Alta | Verificar registros vinculados y reversión | T04, T05, T06 | Pendiente |
| T08 | Media | Verificar meses, migración y salario histórico | T03, T06 | Pendiente |
| T09 | Media | Cerrar la iteración y preparar el relevo | T03–T08 | Pendiente |

## T01 · Línea base

**Entrada:** SPEC §1–2, `package.json`, archivo de bloqueo, `vite.config.js`, `eslint.config.js`. Desde la raíz registra versiones de Node y npm, ejecuta `npm ci`, `npm run lint` y `npm run build`. Comprueba que el servidor local presenta el acceso con Google sin iniciar sesión real.

**Aceptación:** comandos, códigos de salida y resultado de la pantalla inicial registrados. Para cada fallo identifica si es del entorno o del repositorio y qué tarea queda afectada. No conviertas el diagnóstico en una refactorización general.

## T02 · Pruebas unitarias

**Entrada:** SPEC §1 y §9, `src/lib`. Añade un script `npm test` de ejecución única y una primera prueba de dominio con una salida numérica conocida. Elige un ejecutor compatible con ESM y los imports existentes. Si agregas una dependencia, actualiza también el bloqueo.

**Aceptación:** tras `npm ci`, `npm test` descubre el caso y pasa sin cuenta de Google ni red de Firebase. Comprueba temporalmente que una expectativa incorrecta devuelve error y restáurala. Documenta el comando.

## T03 · Presupuesto y quincenas

**Entrada:** SPEC §3–5, `src/lib/plantillas.js`, cálculos de `src/App.jsx`, `QuincenaView.jsx` y `Resumen.jsx`. Usa P01–P03 de la matriz. Si una fórmula solo existe dentro de la vista, ejercítala desde la vista o extrae su cálculo conservando el mismo consumidor.

**Aceptación:** pruebas reproducibles para reserva, tope, «Otros», remanente negativo y umbrales exactos de 50 % y 80 %. Un adelanto reduce disponible sin inflar el gasto propio. La proyección considera el exceso de categoría y solo el gasto real del residual.

## T04 · Crédito

**Entrada:** SPEC §6, `src/lib/credit.js`, `src/lib/plantillas.js`. Ejecuta C01–C03 con fechas explícitas. Cubre los tres escenarios y el vínculo de cuota cuando cambia la frecuencia.

**Aceptación:** primera cuota al centavo; fila de abono antes de la cuota del mismo día; salto de enero al último día de febrero; un abono real suprime el planeado del mes; la suma de las dos mitades de nómina conserva la cuota. Verifica que el calendario mensual mantiene el mismo vencimiento en ambas frecuencias.

## T05 · Split

**Entrada:** SPEC §7, `src/lib/split.js` y formulario de `Split.jsx`. Usa S01–S03. Usa helpers ya presentes y valida el cálculo de mi parte en su punto de consumo.

**Aceptación:** hay pruebas de reparto con centavos, nombres equivalentes con acentos y espacios, agrupación y compensación en los tres sentidos (a favor, en contra y cero). Los resultados son deterministas y usan datos ficticios.

## T06 · Entorno de integración

**Entrada:** SPEC §2, `src/firebase.js`, `firebase.json`, `firestore.rules`. Prepara un modo de prueba explícito para las operaciones integradas. Una implementación posible usa emuladores Auth y Firestore con un proyecto de demostración y usuarios sintéticos. Documenta arranque, dependencias y limpieza.

**Aceptación:** una ejecución desde cero crea una sesión sintética y un documento de mes, permite leerlo al mismo UID y rechaza al segundo UID con las reglas incluidas. La configuración de prueba falla si falta el destino local y no recurre a Firebase real. Puede repetirse sin datos residuales; el arranque habitual conserva su comportamiento.

## T07 · Vínculos y reversión

**Entrada:** SPEC §4, §6 y §7, manejadores de `App.jsx`. Desde los puntos de entrada de la aplicación, ejecuta I01–I03. Comprueba tanto el saldo mostrado como los documentos del entorno aislado.

**Aceptación:** alta y borrado de abono comparten ID en ambos lados. El cobro parcial conserva el pendiente correcto y deshacerlo elimina el ingreso vinculado. Compensar no mueve efectivo. Un saldo neto ya liquidado impide deshacer la compensación hasta revertir la liquidación.

## T08 · Historia y compatibilidad

**Entrada:** SPEC §3, `sembrarPlantillaInicial`, `copiarPlantilla`, `asegurarPerfil` y `handleGuardarSalario` en `App.jsx`. Fija el reloj de prueba y prepara un mes anterior sin padre pero con categoría. Ejecuta M01–M03.

**Aceptación:** el mes anterior se descubre, repetir el inicio no duplica la plantilla y un nuevo mes copia categorías sin copiar movimientos. Cambiar salario actualiza los meses abiertos ya disponibles y conserva el valor histórico. El selector permite el mes actual +3 y rechaza +4.

## T09 · Cierre

**Entrada:** tablero, registro, SPEC y matriz. En instalación limpia ejecuta lint, build, pruebas unitarias y el comando de integración incorporado en T06.

**Aceptación:** cada escenario tiene evidencia o una incidencia identificada. La salida indica entorno y comando. Actualiza los comandos de desarrollo, el estado real de los tickets y el siguiente paso. Una prueba pendiente queda visible en el relevo.
