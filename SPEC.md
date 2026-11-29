# Mi Presupuesto · Especificación funcional y técnica

Aplicación web personal para distribuir el salario entre dos quincenas, registrar movimientos, proyectar un crédito y llevar cuentas por cobrar o pagar a otras personas. Un usuario autenticado administra su propio presupuesto en dólares. Las personas de Split son nombres en su agenda, sin acceso compartido ni invitaciones.

Esta especificación describe la implementación incluida en `mi-presupuesto.zip`. Los nombres entre comillas de código corresponden a campos, funciones o rutas reales. Las fórmulas describen el comportamiento del software.

## 1. Tecnologías y ejecución

| Tecnología | Versión resuelta en el archivo de bloqueo | Uso en el proyecto |
|---|---|---|
| JavaScript ES Modules, JSX, React y React DOM | React y React DOM 19.2.4 | SPA con componentes funcionales, estado y efectos mediante hooks. `createRoot` monta `App` en `StrictMode`. Las pestañas se controlan con estado local. |
| Firebase SDK web | 12.19.0 | Google mediante Firebase Authentication y acceso directo a Cloud Firestore mediante documentos, consultas, suscripciones y lotes. |
| Vite, plugin React | 8.0.3 y 6.0.1 | Desarrollo y compilación. Rolldown separa React, Firestore y el resto de Firebase para su caché independiente. |
| Tailwind CSS, PostCSS, Autoprefixer | 3.4.19, 8.5.8 y 10.4.27 | Interfaz adaptable, utilidades CSS, paletas y modo oscuro. |
| Lucide React | 1.7.0 | Iconos de navegación, estados y acciones. |
| ESLint | 9.39.4 | Análisis estático con reglas de JavaScript, hooks y React Refresh. Los paquetes de tipos de React son dependencias de desarrollo. |

El proyecto usa npm y `package-lock.json`. Vite declara Node.js `^20.19.0 || >=22.12.0`. Desde la raíz, `npm ci` instala las versiones bloqueadas. `npm run dev` inicia desarrollo, `npm run build` compila, `npm run preview` sirve el resultado y `npm run lint` revisa el código. El paquete no declara un comando de pruebas.

`src/firebase.js` configura el cliente y el proyecto Firebase. `firebase.json` referencia reglas e índices, y configura el emulador Firestore en el puerto 8080 con su interfaz desactivada. El cliente inicializa `getFirestore(app)` sin conectar automáticamente al emulador. El archivo de índices no declara índices compuestos ni excepciones de campos. Esta entrega no incluye un servidor de aplicación propio.

## 2. Sesión, sincronización y persistencia

Al abrir, la aplicación verifica la sesión. Sin usuario muestra «Continuar con Google». El inicio usa una ventana emergente. Cancelarla cierra el intento en silencio. Un dominio sin autorizar o un bloqueo de ventanas tiene mensaje específico. Cerrar sesión limpia los datos financieros cargados y restablece el mes actual.

El cliente escucha con `onSnapshot` la lista de meses, el perfil, la configuración del crédito, sus abonos, las cuentas Split y cuatro fuentes del mes activo: salario, categorías, transacciones e ingresos. Al cambiar de mes limpia los datos de la vista anterior y sustituye las suscripciones mensuales. La lectura del salario libera el estado inicial de carga. En las escrituras aparecen estados de sincronización, éxito y error. El éxito vuelve a reposo después de tres segundos. Los errores de permisos se distinguen de los de conexión y el aviso general se retira tras ocho segundos.

La raíz de datos es `artifacts/mi-presupuesto-personal/users/{uid}/`. Las siguientes rutas son relativas a esa raíz. Los registros nuevos usan normalmente `crypto.randomUUID()`; las categorías de plantilla conservan identificadores estables.

| Documento o colección | Campos y significado |
|---|---|
| `perfil/principal` | `ingresos` con claves 1 y 2, y `personas` opcional con nombres sugeridos para Split. |
| `meses/{YYYY-MM}` | `id`, `plantillaDe` opcional (mes origen o `base`) y marca de inicialización `plantillaBase` cuando corresponde. El documento padre hace visible el mes en el selector. |
| `meses/{mes}/settings/incomes` | Claves `1` y `2` con el salario del mes por quincena. |
| `meses/{mes}/categories/{id}` | `id, quincena, name, budget, type, orden`. Opcionales `resto` y `creditKind` (`cuota` o `abono`, también puede quedar nulo al desvincular). |
| `meses/{mes}/transactions/{id}` | `id, categoryId, categoryName, quincena, amount, description, date`. Puede llevar `creditAbonoId` o `splitId`. El ID de categoría especial `split-prestado` identifica dinero adelantado a terceros. |
| `meses/{mes}/ingresos/{id}` | `id, tipo, quincena, amount, description, date`. Tipos `extra` y `devolucion`; la devolución vinculada guarda `splitId`. |
| `credito/principal` | Configuración del único crédito del usuario. Los campos y valores iniciales están en la sección 6. |
| `credito/principal/abonos/{id}` | `id, amount, date`. El gasto asociado tiene el mismo ID en el mes de la fecha. |
| `split/{id}` | `id, tipo, persona, amount, description, date, saldado`. Según el estado añade `fechaSaldado, movMes, movId, compensacionId, netoDe`. |

**Permisos efectivos.** La regla recursiva de Firestore permite leer y escribir bajo `artifacts/{appId}/users/{uid}` cuando la sesión existe y su UID coincide. La regla incluida comprueba la propiedad por usuario. La forma de los documentos, los montos, las relaciones y el cierre de meses se controlan en el cliente. El patrón de la regla admite distintos valores de `appId`.

**Unidad de escritura.** Las operaciones que afectan varios documentos suelen usar `writeBatch`, incluido el alta del documento padre en `commitMes`. La preparación de categorías antes de registrar un abono y algunas etapas de creación de mes se confirman por separado. Las lecturas previas y los cálculos sobre la instantánea local quedan fuera del lote. No hay conciliación transaccional entre dos clientes que editan simultáneamente.

## 3. Calendario, inicialización y plantillas

1. El mes activo inicial y «hoy» se obtienen del reloj local. Se guardan meses como `YYYY-MM` y fechas como `YYYY-MM-DD`. Los días 1–15 corresponden a Q1 y desde el 16 a Q2. La presentación usa `es-SV` y USD.
2. El selector siempre incorpora el mes actual, aunque aún carezca de documento padre. Ordena meses de mayor a menor y sus flechas recorren los meses disponibles. La vista de Presupuesto abre los pasados en lectura, permite editar el actual y planificar hasta tres meses calendario hacia adelante.
3. Al iniciar sesión se revisan los 24 meses anteriores, el actual y tres siguientes. Si falta el padre y existe el documento de ingresos o al menos una categoría, se crea el padre. Los meses antiguos que solo tengan transacciones quedan fuera de ese criterio.
4. Octubre de 2026 recibe una siembra única con lectura del servidor. Si ya tiene `plantillaBase: true`, se omite. En otro caso se añaden categorías faltantes por ID o por pareja de quincena y nombre normalizado (sin acentos, en minúsculas y sin espacios exteriores). Si corresponde, vincula un nombre existente al crédito mediante comparación de nombre recortado en minúsculas y quincena. Conserva el salario positivo de cada quincena y completa el resto con la base.
5. Si falta `perfil.ingresos`, se forma con el salario del mes actual y el valor base por cada quincena cuyo valor numérico resulte cero o ausente. En pantalla se prefiere el documento de salario del mes. Si falta y el mes es editable, se usa el perfil. Si es pasado y falta, se usa cero.
6. «Nuevo mes» sugiere el siguiente al último disponible y el mes anterior disponible más cercano como origen, o la base si no existe. Se puede elegir cualquier otro mes listado, la base o empezar en blanco. El botón se desactiva cuando el último mes alcanza el horizonte. Si el destino ya tiene categorías, se conserva su contenido. Si está vacío y hay origen, se copian las categorías con sus IDs, tipos, orden y vínculos ajustados al crédito. Los movimientos, extras y saldos ejecutados quedan en su mes original. El salario procede del perfil; si al terminar falta el documento, se crea con el perfil o ceros.
7. Un mes editable vacío ofrece copiar el anterior disponible o cargar la base. El aviso se puede ocultar. En esta carga manual se aplica el salario del perfil si los dos ingresos del mes suman cero o faltan. En Ajustes, guardar dos salarios numéricos no negativos y modificados actualiza en un lote el perfil y los meses disponibles desde el actual en adelante.

### Plantilla incorporada

Salarios iniciales: **Q1 USD 801.52 y Q2 USD 777.52**. En la tabla, F indica gasto fijo y V variable. El orden se conserva del 1 al 16.

| Orden | Q1 | USD | Orden | Q2 | USD |
|---:|---|---:|---:|---|---:|
| 1 | Alquiler · F | 250.00 | 9 | Desc. Nómina · F, cuota | 286.00 |
| 2 | Sostengo · F | 32.60 | 10 | Abono Extra · F, abono | 114.00 |
| 3 | Gasolina · V | 70.00 | 11 | Claro Hogar · F | 42.00 |
| 4 | Almuerzos Mes · V | 115.00 | 12 | Claro Pospago · F | 19.00 |
| 5 | Youtube · F | 15.99 | 13 | Gasolina · V | 70.00 |
| 6 | Netflix · F | 9.99 | 14 | Alimentación · V | 60.00 |
| 7 | Hormiga · V | 60.00 | 15 | Hormiga · V | 52.44 |
| 8 | Clases · F | 30.00 | 16 | Plus · F | 3.59 |

## 4. Presupuesto y movimientos

**Categorías.** Cada gasto pertenece a una quincena. El alta exige nombre y límite mayor o igual a cero, propone tipo variable y asigna el siguiente orden global del mes. La edición conserva el ID y el vínculo al crédito, permite modificar nombre, tipo y límite. Renombrar actualiza `categoryName` en sus movimientos mensuales. Eliminar, previa confirmación, borra sus movimientos, los abonos vinculados y reabre las cuentas Split identificables de liquidaciones eliminadas, todo en un lote.

**Orden de presentación.** Cada quincena muestra fijos y luego variables. Dentro de cada grupo ordena por `orden` y después por nombre en español. El arrastre con ratón o dedo funciona dentro del mismo grupo y quincena. La posición se calcula al cruzar el centro de otras filas. Al soltar o cancelar el puntero se aplica el destino alcanzado, se renumera la quincena desde 1 y se escriben únicamente los órdenes modificados.

**Registro ordinario.** El formulario sugiere el límite pendiente positivo. Acepta un importe positivo en centavos y permite superar el límite. La fecha inicial es hoy en el mes actual o el primer día del mes en planificación. Para gastos ordinarios se restringe al mes seleccionado. La quincena proviene de la categoría, incluso si el día registrado cae en la otra mitad del mes. La descripción vacía se guarda como «Gasto registrado». El detalle lista los movimientos de la categoría por fecha descendente.

**Gastos fijos.** «Pagar» registra solo `max(0, límite − gastado)` con la descripción «Pago completado». El pago parcial sigue acumulándose. Se considera pagado cuando el acumulado alcanza el límite con tolerancia de USD 0.005 o, para límite cero, cuando hay un gasto positivo. Una categoría vinculada como abono dirige tanto el pago del restante como el registro manual al flujo de Crédito.

**Variables.** Se muestra el disponible de categoría `límite − gastado`, que puede ser negativo. La barra se limita al 100 %. Es roja desde el 100 %, ámbar por encima del 80 % y azul en el resto. Con límite cero, un gasto positivo llena la barra.

**Ingresos extra.** Requieren fecha del mes y monto positivo. Se sugiere hoy si corresponde a la quincena escogida, de lo contrario el día 1 o 16. Cambiar la fecha propone su quincena y el usuario puede ajustarla. La descripción predeterminada es «Ingreso extra». Extras y devoluciones se agregan al efectivo de la quincena. El salario y los topes planificados se calculan por separado.

**Historial.** Combina gastos, adelantos, ingresos extra y devoluciones del mes por fecha descendente. La lista inicia plegada. La eliminación requiere confirmación y solo se ofrece en meses editables desde Presupuesto. Eliminar un gasto ligado a abono elimina también el abono. Eliminar un gasto o ingreso de liquidación con un Split existente vuelve a dejar pendiente esa cuenta.

## 5. Cálculos del presupuesto

Para cada quincena `q`, sea `S[q]` el salario y `P[q]` la suma de los límites ordinarios, excluidas las categorías con `resto`. Sea `G[q]` el gasto registrado excluido `split-prestado`, `A[q]` el adelanto registrado con ese ID y `E[q]` el total de ingresos extra y devoluciones. Los agregados monetarios se redondean a dos decimales.

| Magnitud | Cálculo | Interpretación |
|---|---|---|
| Reserva para Q2 | `max(0, P[2] − S[2])` | Importe que Q1 debe reservar para cubrir el plan de Q2. |
| Tope ordinario de Q1 | `S[1] − reserva` | Puede quedar negativo si ni el salario íntegro de Q1 cubre la reserva. |
| Déficit mensual | `max(0, P[1] + P[2] − S[1] − S[2])` | Faltante según los límites ordinarios y los salarios. |
| Límite dinámico de «Otros» | Q1: `max(0, topeQ1 − P[1])`. Q2: `max(0, S[2] − P[2])`. | Se recalcula al mostrar. La interfaz permite una categoría variable residual por quincena y ofrece crear «Otros» cuando hay margen positivo. |
| Disponible de Q1 | `S[1] + E[1] − G[1] − A[1]` | Efectivo tras movimientos. La reserva de Q2 aparece como aviso, sin deducción del efectivo. |
| Disponible real de Q2 | `disponibleQ1 + S[2] + E[2] − G[2] − A[2]` | Arrastra el saldo real de Q1, incluso si es negativo. |

Al editar un límite se simula el nuevo plan. El aviso da prioridad al exceso de Q1 sobre su tope, después al déficit mensual y por último a la necesidad de reservar para Q2. La advertencia informa el importe y permite guardar.

**Proyección de fin de mes.** En meses editables, por cada categoría ordinaria se compromete el mayor entre límite y gasto acumulado. En las categorías residuales cuenta únicamente lo ya gastado. Se suman además los gastos ordinarios que hayan quedado sin categoría existente. El saldo proyectado es **salarios + extras y devoluciones − adelantos − comprometido**. Para meses cerrados, el comprometido se sustituye por los gastos reales de ambas quincenas.

El margen planeado es el salario mensual menos los límites ordinarios. Con margen positivo, la fracción consumida es `(margen − saldo proyectado) / margen`. Con margen cero o negativo vale 0 si el saldo proyectado es positivo y 1 en otro caso. El semáforo aplica las condiciones en este orden:

| Condición | Lectura |
|---|---|
| Saldo proyectado ≤ 0 o fracción consumida ≥ 0.80 | Rojo · Sin margen |
| Fracción consumida ≥ 0.50 | Ámbar · Con cuidado |
| Resto | Verde · Vas bien |

El mes cerrado muestra «Te sobró» y omite la etiqueta del semáforo. Las barras de resumen por quincena y mes comparan gasto propio con presupuesto **incluido** el límite de «Otros». Usan ingreso total cuando el presupuesto es cero. Con referencia positiva son rojas al excederla y ámbar al superar el 80 % sin excederla. Así, exactamente el 100 % tiene distinto color en la barra de resumen y en una categoría variable.

## 6. Crédito y amortización

| Campo | Valor inicial | Interpretación |
|---|---:|---|
| `nombre` | Crédito | Nombre editable |
| `montoOriginal` | 18000 | Principal en USD |
| `fechaApertura` / `primeraCuota` | 2026-09-22 / 2026-11-03 | Inicio del devengo y primer vencimiento |
| `tasaNominal` / `plazo` | 9.25 / 96 | Porcentaje anual y número entero de meses |
| `cuotaTotal` | 286 | Pago mensual con capital, interés y seguros |
| `seguroDeudaTasa` | 0.0009057 | Factor mensual sobre saldo. El formulario muestra 0.09057 % redondeado a cuatro decimales y divide el valor ingresado por 100 al guardar. |
| `seguroDesempleo` | 4.77 | Importe fijo por cuota |
| `abonoPlan` | 114 | Abono extraordinario mensual proyectado |
| `cuotaQuincenal` | Ausente, equivalente a desactivado | Reparto de nómina en el presupuesto. La amortización continúa siendo mensual. |

Sin configuración, la pantalla ofrece crear el crédito con estos datos. Al leer una configuración existente combina sus campos con los predeterminados. La edición exige campos del formulario, cantidades no negativas, monto original, plazo y cuota estrictamente positivos y primera cuota posterior a la apertura. No se exige que la cuota cubra interés y seguros.

### Algoritmo de calendario

1. Partir del principal original y de la fecha de apertura. Ordenar los abonos con fecha e importe positivo por fecha ascendente. Generar como máximo una cuota por mes hasta el plazo o hasta liquidar. Se conserva el día original de la primera cuota, limitado al último día de cada mes.
2. Antes de cada cuota, procesar todos los abonos de fecha anterior **o igual** al vencimiento. Para cada tramo acumular `saldo × (tasaNominal / 100) × días / 365`. Los días son la diferencia entre fechas UTC, con mínimo cero. Descontar del capital el menor entre el abono y el saldo. Redondear el saldo a centavos y emitir una fila de abono. El saldo reducido devenga interés desde ese día.
3. En una cuota, acumular el tramo restante. Redondear una sola vez los intereses acumulados para ese vencimiento. Calcular `seguroDeuda = redondear(saldo × seguroDeudaTasa)` y sumar el seguro de desempleo fijo. El capital ordinario es `redondear(cuotaTotal − interés − ambos seguros)`. Si la cuota es insuficiente puede resultar negativo y aumentar el saldo.
4. En el último mes del plazo, o cuando el capital calculado cubre el saldo, aplicar todo el saldo como capital y recalcular el pago sumando interés y seguros. Si un abono extingue antes el principal, se abandona el calendario sin generar otra fila de cuota ni un cobro separado del interés acumulado.

### Escenarios e indicadores

El cálculo genera tres calendarios: **base**, sin abonos; **real**, con todos los registrados; y **proyectado**, con los registrados más un abono planeado al cierre de cada mes elegible. La proyección evalúa 120 meses desde el mes de hoy, incluye el fin de mes si aún no ha pasado y omite **todo el abono planeado** en cualquier mes que ya tenga un abono real, cualquiera que sea su monto. Los planeados se generan en memoria y no crean movimientos.

«Cuotas pagadas» cuenta filas de cuota del calendario proyectado con fecha hasta hoy. El saldo actual corresponde a la última fila no planeada hasta hoy, o al principal inicial si no hay ninguna. El capital pagado es la diferencia respecto al principal original. La próxima cuota es la primera posterior a hoy. El pago de nómina marcado en Presupuesto no confirma ni modifica esa amortización.

Las fechas de fin se toman de la **última cuota** de cada escenario, incluso si después hay un abono de liquidación. Los meses ahorrados son la diferencia de cantidades de cuotas entre base y proyección. El interés ahorrado es la diferencia de la suma de intereses de todas sus cuotas. El indicador rotulado «Intereses restantes» muestra esa suma del calendario proyectado completo, incluidas cuotas pasadas. El total abonado suma los importes registrados, aunque el calendario limite el capital aplicado al saldo. La tabla compacta muestra hasta 14 filas alrededor de la primera futura, con hasta dos anteriores, o las últimas 14 si todas han vencido. Puede ampliarse. Los abonos registrados se listan del más reciente al más antiguo.

### Vínculo con el presupuesto

- La cuota mensual usa `credito-cuota` en Q2. Con descuento quincenal, Q1 usa `credito-cuota-q1` con la mitad redondeada a centavos y Q2 recibe el total menos esa primera mitad. Un plan extraordinario positivo propone `credito-abono` en Q2. El vínculo efectivo es la pareja `creditKind + quincena`, por lo que una categoría con otro ID también puede representar la cuota.
- Guardar la configuración alinea los meses disponibles actuales y futuros que ya tengan alguna categoría vinculada. Actualiza los importes de los vínculos objetivo. Una cuota sobrante se elimina si está sin movimientos, o se desvincula si fue utilizada. Para una cuota faltante se intenta reutilizar en la quincena una categoría sin vínculo cuyo nombre normalizado contenga «nomina», «credito» o «prestamo». En su defecto se crea la categoría estándar si el ID está libre.
- La alineación por cambio de configuración crea cuotas faltantes. Por sí sola no añade un abono faltante ni elimina un abono anterior al cambiar el plan a cero. La copia de plantilla sí completa los vínculos objetivo ausentes. Al registrar un abono se aseguran las categorías en el mes de su fecha y se usa el monto registrado como referencia si el plan está a cero.
- Registrar un abono real, desde Crédito o desde la categoría vinculada, crea el abono y el gasto «Abono a capital» con el mismo UUID en un lote posterior a la preparación de categorías. Si falta el crédito se crea con los valores iniciales. La quincena del gasto es la de la categoría de abono. Se puede usar el botón rápido del monto planeado. Borrar el abono desde Crédito quita ambos registros tras confirmar.
- La fecha de un abono no tiene el límite mensual de los gastos ordinarios. Por ello Crédito permite afectar un mes pasado o crear el padre de otro mes fuera del horizonte del selector. El cierre mensual de Presupuesto se aplica a sus controles de edición.

## 7. Split · Cuentas personales

### Alta y distribución

Cada participante genera una cuenta independiente de tipo `cobrar` (me debe) o `pagar` (le debo). El alta exige fecha hasta hoy y al menos una fila con nombre e importe positivo. Descarta filas vacías y guarda importes en centavos. La descripción vacía se sustituye por «Cuenta compartida» o «Préstamo» según el tipo. Se actualiza la agenda en el mismo lote.

Al cobrar, se puede indicar cuánto pagó el usuario por todos y dividir en partes iguales. Para `n` personas adicionales, el importe sugerido a cada una es `redondear(total / (n + 1))`. Mi parte es el total menos la suma asignada a los demás, por lo que absorbe la diferencia de redondeo. También se pueden asignar importes individuales.

Registrar el desembolso en Presupuesto es opcional y se ofrece al crear cuentas por cobrar si el mes es editable. Como el formulario limita la fecha a hoy, en el alta ordinaria esto equivale al mes actual. Con registro activo, el total debe ser positivo y cubrir la suma de terceros. Si mi parte es positiva, necesito seleccionar una categoría del mes ajena al crédito. Si es cero, se admite continuar sin categoría.

| Resultado de la misma alta | Efecto |
|---|---|
| Cuenta por persona | Cada saldo pendiente queda en Split. |
| Mi parte positiva | Un gasto en la categoría y quincena seleccionadas, con descripción terminada en «(mi parte)». |
| Parte de terceros | Una sola transacción `split-prestado` por la suma adelantada. Usa la quincena de la categoría seleccionada o, si falta, la de la fecha. Reduce el efectivo y queda fuera del consumo de categorías. |

Los movimientos del desembolso inicial carecen de `splitId`. Editar o eliminar posteriormente una deuda pendiente conserva esos movimientos. La referencia bidireccional se establece en la **liquidación** cuando se elige registrar el cobro o pago.

### Personas, consulta y edición

Se comparan nombres sin mayúsculas, acentos ni espacios repetidos o exteriores. La agenda conserva la primera grafía conocida y ordena en español. Si el perfil aún carece de agenda, se deriva de las cuentas existentes. El usuario puede agregar o quitar sugerencias; quitar un nombre conserva sus cuentas. Durante la captura, la interfaz ofrece hasta seis coincidencias, con prioridad para prefijos y luego subcadenas. A partir de tres caracteres admite similitud por distancia de edición de hasta dos sobre el nombre o su prefijo. Omite la coincidencia exacta de la lista de sugerencias y recupera su grafía canónica al guardar.

La vista muestra totales por cobrar y pagar, cuenta pendientes en la pestaña, separa por tipo y agrupa por persona. Ordena grupos por total descendente y nombre, y cuentas por fecha descendente. El historial de saldadas se ordena por fecha de liquidación. Editar una pendiente permite cambiar persona, monto positivo, fecha y descripción, conservando su procedencia si es saldo neto. El formulario de edición exige fecha y no impone el máximo de hoy del alta.

### Liquidación, compensación y reversión

| Acción | Condiciones y escrituras |
|---|---|
| Cobrar o pagar | Fecha desde el primero del mes actual hasta hoy. Importe entre USD 0.01 y el pendiente. Un grupo de la misma persona y tipo se liquida por su totalidad, generando un registro por cuenta. |
| Cobro con registro | Activado inicialmente. Crea un ingreso `devolucion` en la quincena de la fecha con `splitId`. La cuenta saldada guarda `fechaSaldado, movMes, movId`. Desactivarlo cierra la deuda sin ingreso. |
| Pago | Elegir categoría ajena al crédito crea un gasto en la quincena de esa categoría. Si se omite, la cuenta queda saldada sin gasto. |
| Parcial | Disponible al liquidar una sola cuenta. La original conserva el importe restante. Se crea una segunda cuenta saldada por la parte recibida o pagada; el movimiento opcional referencia esa segunda cuenta. |
| Deshacer liquidación | Vuelve a pendiente y borra el movimiento generado, si existe. La acción se muestra si no hay mes de movimiento o si ese mes aún está abierto. Si encuentra otra pendiente de igual tipo, persona exacta, descripción y fecha, suma ambos importes y elimina el registro reabierto. La reunificación usa coincidencia de campos, sin un identificador exclusivo del pago parcial. |
| Eliminar | Elimina la cuenta elegida tras confirmación. Quitar una saldada del historial conserva el movimiento existente. Si luego se elimina ese movimiento, la reapertura requiere que todavía exista la cuenta referenciada. |
| Compensar | Para una misma persona normalizada con pendientes en ambas direcciones, calcula `neto = cobrar − pagar`. Tras confirmar, salda todas las originales con fecha de hoy y un mismo `compensacionId`. No mueve efectivo. Un neto positivo crea una pendiente por cobrar, uno negativo por pagar y cero no crea pendiente. La nueva lleva `netoDe` y descripción de hasta 200 caracteres. |
| Deshacer compensación | Reabre las originales con el mismo `compensacionId` y elimina los netos asociados. Si algún registro derivado del neto ya está saldado, exige deshacer ese cobro o pago primero. |

## 8. Interfaz y preferencias locales

Las pestañas son Presupuesto, Crédito y Split. En el mes actual se enfoca la quincena de hoy; al planificar se enfoca Q1 y en meses cerrados Q2. En Q1 del mes actual, Q2 se puede abrir desde el resumen. Seleccionar una fila de quincena expande el detalle correspondiente y desplaza la página hacia él. Ajustes reúne identidad de Google, salario, apariencia y cierre de sesión. Los diálogos comunes se cierran con Escape, el botón de cierre o un clic sobre el fondo.

El modo puede ser sistema, claro u oscuro y el acento azul, violeta, verde, rosa o naranja. La clave local `mi-presupuesto-tema` guarda ambos en el dispositivo. Con datos ausentes o ilegibles se usan sistema y azul. El documento aplica el tema antes del montaje de React para evitar un cambio visible al cargar. En modo sistema escucha cambios del navegador y actualiza la clase `dark`, el atributo `data-accent` y el color de la barra del navegador.

## 9. Ejemplos de verificación

| Caso | Resultado esperado |
|---|---|
| Q1 percibe 800 y presupuesta 650. Q2 percibe 700 y presupuesta 800. | Reserva 100 para Q2, tope ordinario de Q1 de 700, límite de «Otros» en Q1 de 50, en Q2 de 0 y déficit mensual de 0. |
| Pago 90 por tres personas incluyéndome, asigno 30 a cada tercero y registro el gasto. | El efectivo baja 90, mi categoría consume 30 y quedan dos cuentas por cobrar de 30. Cobrar 10 con registro sube el efectivo en 10, deja 20 pendientes en esa cuenta y conserva el gasto propio de 30. |
| Una persona me debe 50 y le debo 35. | Compensar cierra las dos originales y crea una por cobrar de 15. El efectivo del presupuesto queda igual. |
| Primera cuota del crédito inicial, sin abonos. | El 03/11/2026 paga 286.00, distribuidos en interés 191.59, seguro de deuda 16.30, desempleo 4.77 y capital 73.34. Saldo 17,926.66. |
| Gasto fijo de 100 con 40 registrados. | «Pagar» registra 60 y el gasto pasa a pagado. Si se borra ese último movimiento, vuelve a parcial. |
| Margen planeado de 100 y saldo proyectado de 50, 20 o 0. | Con 50 queda ámbar; con 20 o 0 queda rojo. |

## 10. Trazabilidad y alcance de verificación

| Fuente en el proyecto | Responsabilidad |
|---|---|
| `src/App.jsx` | Inicio de sesión, listeners, migración y siembra, formularios, escrituras en lote, vínculos entre módulos y agregados mensuales. |
| `src/firebase.js`, `firestore.rules`, `firestore.indexes.json`, `firebase.json`, `.firebaserc` | Inicialización, estructura física, control de acceso y configuración de Firebase. |
| `src/lib/plantillas.js`, `utils.js`, `arrastre.js` (en la misma carpeta) | Plantilla, alineación de cuotas, reserva, residual, orden de categorías, fechas, redondeo y gestos. |
| `src/components/QuincenaView.jsx`, `AvisoPlan.jsx`, `Resumen.jsx`, `Movimientos.jsx` | Presentación de saldos, umbrales, alertas, categorías e historial mensual. |
| `src/lib/credit.js`, `src/components/Credito.jsx` | Motor de amortización, parámetros, escenarios y presentación del calendario. |
| `src/lib/split.js`, `src/components/Split.jsx` | Nombres, agrupación, reparto, compensaciones y validaciones de formularios Split. |
| `src/components/Ajustes.jsx`, `Modal.jsx`, `src/lib/tema.js`, `index.html`, `src/index.css`, `tailwind.config.js` | Preferencias, controles compartidos y aplicación del tema. |
| `src/main.jsx`, `package.json`, `package-lock.json`, `vite.config.js`, `postcss.config.js`, `eslint.config.js` | Punto de entrada, versiones y cadena de herramientas. |

La extracción se basa en el código y la configuración del ZIP. Se comprobó la primera cuota con el motor de amortización incluido. Los casos de interacción describen resultados esperados por inspección del código. No se realizaron operaciones sobre datos reales de Firebase ni una prueba integral de interfaz.
