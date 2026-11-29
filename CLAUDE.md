# CLAUDE.md

Contexto para trabajar en este repositorio. El usuario habla español: responde en español.

## Qué es
App personal de presupuesto por quincenas, con una hoja para seguir un crédito.
Stack: React 19 + Vite + Tailwind 3, Firebase (Auth con Google + Firestore). Probablemente desplegada en Vercel (`.vercel` en `.gitignore`).

```bash
npm install
npm run dev     # servidor local
npm run lint    # debe quedar sin errores ni advertencias
npm run build
```

No hay tests automatizados. Para probar la UI sin tocar la base real se puede crear
un config de Vite temporal que haga alias de `firebase/app`, `firebase/auth` y
`firebase/firestore` a mocks en memoria y manejar la app con Playwright
(Chromium en `/opt/pw-browsers`). No dejes ese config en el repositorio.

## Estructura
- `src/App.jsx`: estado, suscripciones a Firestore, handlers y layout. Las operaciones
  de datos sin estado (`copiarPlantilla`, `sembrarPlantillaInicial`, `ensureCreditCategories`)
  están arriba, fuera del componente.
- `src/firebase.js`: inicialización y rutas (`mesPath`, `creditoPath`...). La config web
  de Firebase es pública por diseño; la seguridad la dan las reglas.
- `src/components/`: `QuincenaView`, `Resumen`, `Movimientos`, `Credito`, `Split`, `Ajustes`, `Modal`, `AvisoPlan`.
  Los componentes van a nivel de módulo, nunca definidos dentro de otro componente.
- `src/lib/credit.js`: cálculo del crédito, lógica pura.
- `src/lib/split.js`: helpers de cuentas compartidas (`splitBase`, agrupar por persona).
- `src/lib/plantillas.js`: plantilla base de gastos, categorías vinculadas al crédito, orden,
  «Otros» y plan de quincenas (`planQuincenas`).
- `src/lib/arrastre.js`: `useArrastre`, reordenar una lista arrastrando con eventos de puntero
  (dedo o mouse, sin librerías) desde una agarradera con `touch-action: none`.
- `src/lib/tema.js`: modo claro/oscuro/sistema y color de acento (`useTema`), guardado en
  localStorage. `index.html` lo aplica antes de cargar React para que no parpadee.
  `fondoOscuro` de cada acento debe coincidir con el fondo de `OSCUROS` en `tailwind.config.js`.
- `src/lib/utils.js`: fechas, meses (`YYYY-MM`), dinero (`formatMoney`, `round2`).
- `firestore.rules`: versión corta a pedido del usuario (la larga, con validación de campos,
  le daba problemas al publicarla): cada usuario solo lee y escribe bajo
  `artifacts/{appId}/users/{uid}`. No valida campos, así que los campos o colecciones nuevas
  no requieren cambiarlas. Se prueban con el emulador (`firebase emulators:exec`, requiere Java)
  y `@firebase/rules-unit-testing`, instalados fuera del repositorio.
- `firebase.json`, `.firebaserc`, `firestore.indexes.json`: configuración de Firebase CLI.

## Datos (Firestore)
```
artifacts/mi-presupuesto-personal/users/{uid}/
  meses/{YYYY-MM}                 doc del mes (debe existir para que el mes se liste)
    settings/incomes              { 1: ingreso Q1, 2: ingreso Q2 }   (claves "1" y "2")
    categories/{id}               { id, name, budget, type: 'fijo'|'variable', quincena: 1|2, orden, creditKind?, resto? }
    transactions/{id}             { id, categoryId, categoryName, quincena, amount, date: 'YYYY-MM-DD', description, creditAbonoId?, splitId? }
    ingresos/{id}                 { id, tipo: 'extra'|'devolucion', quincena, amount, date, description, splitId? }
  perfil/principal                { ingresos: { 1, 2 }, personas?: [nombre] }   salario por quincena (Ajustes)
                                  y nombres guardados de Split
  credito/principal               configuración del crédito (ver CREDITO_DEFAULT)
    abonos/{id}                   { id, amount, date }
  split/{id}                      { id, tipo: 'cobrar'|'pagar', persona, amount, description, date, saldado,
                                    fechaSaldado?, movMes?, movId?, compensacionId?, netoDe? }
```
- Firestore no lista documentos que solo tienen subcolecciones. Las versiones viejas no
  creaban el doc del mes; al iniciar sesión la app busca los últimos 24 meses por su
  `settings/incomes` o sus categorías (y hasta 3 meses adelante) y crea el doc padre que falte.
- Las escrituras de varios documentos van en `writeBatch` (atómicas).

## Interfaz
- Pensada para móvil: una columna (`max-w-3xl`), encabezado fijo arriba y navegación inferior
  en móvil (pestañas en el encabezado desde `sm`). Tarjetas planas y filas de una línea.
- Temas: `tailwind.config.js` define las paletas `slate`, `blue`, `indigo`, `violet`, `emerald`,
  `amber`, `red` y el color `card` como variables CSS. Con la clase `dark` en `<html>` las neutras
  se invierten y los acentos cambian sus fondos suaves (50-200) y textos oscuros (700-900).
  `data-accent` reemplaza la paleta `blue` (violeta, verde, rosa, naranja). En oscuro cada acento
  trae también sus neutras (`OSCUROS`): azul-pizarra para azul; violeta, todo en morados (el
  usuario pidió quitar el khaki): fondo y tarjetas de Velvet Purple #643a71 oscurecido, fondos
  suaves Velvet, acento Lavender #8b5fbf y textos de acento Pink Orchid #ffc8fb; verde, rosa y
  naranja con fondos teñidos de su color. Por eso se usan las
  clases normales (`bg-card` para tarjetas, nunca `bg-white`) y no hacen falta variantes `dark:`.
  Sobre fondos de color fuerte usar `text-white`/`text-white/80`, no tonos claros de la paleta.
- Presupuesto: resumen compacto del mes y la quincena en foco (la de hoy en el mes actual, la 1ª
  al planificar y la 2ª en meses cerrados). La otra se despliega debajo; en la 1ª quincena del
  mes actual la 2ª solo aparece en el resumen hasta tocarla. Movimientos, plegados al final.
  Tocar un gasto abre su historial con eliminar (papelera), "Editar" y "Registrar". El salario no se muestra en la
  quincena (se edita en Ajustes).
- "Te quedaría a fin de mes" (arriba del resumen): salario + extras − por cobrar − Σ por
  categoría max(límite, gastado). En meses cerrados es lo que sobró (ingresos − gastos). Semáforo
  sobre el sobrante planeado (salario − presupuesto del mes): verde mientras los excesos se coman
  menos del 50 %, amarillo desde 50 %, rojo desde 80 % o si el resultado es ≤ 0.

## Reglas de negocio
- Meses pasados: solo lectura. Mes actual y futuros: editables. Se pueden crear meses
  hasta `MESES_PLANIFICACION` (3) en adelante; los futuros llevan la etiqueta "Planificación".
- Toda escritura en un mes (gasto, ingreso, categoría) registra también el doc del mes
  (`commitMes`) para que aparezca en la lista.
- "Disponible Real" de Q2 incluye el remanente de Q1 (ingresos Q1 − gastado Q1 − pagado por otros Q1).
- Salario: se edita solo en Ajustes (perfil). Guardarlo actualiza `settings/incomes` del mes
  actual y los futuros; los meses cerrados conservan el suyo. Si un mes editable no tiene
  `settings/incomes`, se muestra el del perfil. El perfil se crea al iniciar sesión con el
  salario del mes actual (o el de la plantilla base).
- "Nuevo Mes" copia las categorías (no los movimientos) del mes anterior o de la
  plantilla base, y pone el salario del perfil.
- Gastos fijos: botón "Completar" (paga el restante) y "+" para montos parciales.
  Se consideran pagados con tolerancia de medio centavo.
- Ingresos extra (fuera del salario: regalos, pagos olvidados, devoluciones) van en `ingresos/`,
  no en `settings/incomes`. Suman al ingreso de su quincena y al "Disponible Real".
- Orden de categorías: campo `orden` y luego nombre (`ordenarCategorias`). El botón ⇅
  («Ordenar») de cada quincena activa el modo de ordenar: aparece una agarradera (⋮⋮) en cada
  gasto para arrastrarlo dentro de su grupo (fijos o variables), se ocultan los botones de la
  fila y «Listo» lo cierra. Al soltar se renumera `orden` en la quincena (`moverCategoria`).
  El usuario pidió solo arrastre (sin flechas) y la agarradera solo en ese modo. Solo afecta
  al mes que se ve; los meses nuevos copian el orden.
- Plan entre quincenas (`planQuincenas`, sin contar «Otros»): si los gastos de la 2ª pasan su
  salario, el faltante sale de lo que sobre de la 1ª y la 1ª tiene un tope (salario − faltante).
  Al crear o editar un gasto, `AvisoPlan` avisa en ámbar de ese tope y en rojo si se pasa o si
  no alcanza el salario del mes. La 1ª muestra «Reserva $X para la 2ª». El usuario tiene sus
  quincenas autocontenidas; esto es para otros usuarios.
- «Otros» (`resto: true`, solo variables): su límite es el salario de la quincena menos los demás
  gastos (en la 1ª, menos también lo que la 2ª necesite de ella), calculado al mostrar (`conResto`/`restoDeQuincena`); el `budget` guardado es solo
  referencia. Uno por quincena; se agrega con «Agregar «Otros»» en Variables o marcando
  «Usar el restante del salario» al editar. En «Te quedaría a fin de mes» cuenta solo lo gastado
  de Otros (no su límite) y el semáforo se mide sin él, así Otros es el margen libre.

## Plantilla base (`PLANTILLA_BASE`)
Llena octubre 2026 automáticamente **una sola vez** (`MES_PLANTILLA_INICIAL`, bandera
`plantillaBase: true` en el doc del mes). Si el mes ya tiene gastos, solo agrega los que
falten por nombre y quincena, y solo pone ingresos si estaban en cero.
- Ingresos: Q1 $801.52, Q2 $777.52.
- Q1 ($583.58): Alquiler 250 (fijo), Sostengo 32.60 (fijo), Gasolina 70, Almuerzos Mes 115,
  Youtube 15.99 (fijo), Netflix 9.99 (fijo), Hormiga 60, Clases 30 (fijo).
- Q2 ($647.03): Desc. Nómina 286 (fijo, crédito), Abono Extra 114 (fijo, crédito),
  Claro Hogar 42 (fijo), Claro Pospago 19 (fijo), Gasolina 70, Alimentación 60,
  Hormiga 52.44, Plus 3.59 (fijo).
- El tipo fijo/variable lo asignó Claude; el usuario puede cambiarlo.

## Crédito
Datos del usuario (`CREDITO_DEFAULT`): $18,000, tasa nominal 9.25%, 96 meses, apertura
22/09/2026, primera cuota 03/11/2026 (luego el día 3 de cada mes). La cuota de nómina
es de $286: capital e interés $264.93, seguro de deuda $16.30 y seguro de desempleo $4.77.
En realidad se descuenta cada quincena ($143 + $143): opción `cuotaQuincenal` en los datos del
crédito (checkbox). El usuario abona
$114 extra al mes para pagar $400 en total y reducir intereses.

Modelo de `src/lib/credit.js`, que reproduce al centavo las dos primeras cuotas del banco:
- interés del periodo = saldo × tasa × días reales / 365
  (42 días → $191.59; 30 días → $136.29)
- seguro de deuda = saldo × 0.0009057 (→ $16.30, luego $16.24); seguro de desempleo fijo
- cuota fija; capital = cuota − interés − seguros; la última cuota liquida el saldo
- saldo tras la cuota 1 = **17,926.66**. El usuario escribió 17,923.66, pero es un error
  de tipeo: 18,000 − 73.34 = 17,926.66, y la cuota 2 deja 17,797.96, que sí cuadra.
- un abono extra reduce el capital desde su fecha (asumido; el banco podría diferir unos centavos)
- las cuotas se consideran pagadas cuando llega su fecha (descuento automático por nómina)
- la proyección suma el abono planeado (`abonoPlan`) a fin de cada mes sin abono real

Vínculo con el presupuesto: las categorías con `creditKind: 'cuota' | 'abono'`
(ids `credito-cuota`, `credito-cuota-q1` y `credito-abono`) se buscan por `creditKind` y quincena
(`claveCredito`), no por id. Con `cuotaQuincenal`, `creditCats` da una cuota en cada quincena
(mitad cada una; el centavo impar en la 2ª). `alinearConCredito` ajusta un mes a la configuración:
corrige montos, crea la cuota que falte (o vincula un gasto de esa quincena cuyo nombre tenga
«nómina», «crédito» o «préstamo») y, si una quincena deja de llevar cuota, la borra o la
desvincula si tiene movimientos. Se aplica al guardar el crédito (mes actual y futuros que ya
tengan gastos vinculados) y al copiar un mes.
Registrar o borrar un abono en el presupuesto o en la hoja de Crédito actualiza ambos lados
(`transactions/{id}.creditAbonoId` ↔ `abonos/{id}`).

## Split (cuentas compartidas)
Pestaña "Split": lo que me deben (`cobrar`) y lo que debo (`pagar`), un documento por persona y cuenta.
- "Me deben" puede registrar la cuenta en el presupuesto (botón "Dividir en partes iguales"
  incluye mi parte): **mi parte** va como gasto en la categoría elegida y lo de los demás como
  una transacción con `categoryId: 'split-prestado'` (`SPLIT_PRESTADO`, "Por cobrar"), que no
  existe en `categories`. Esa transacción no cuenta en "Total Gastado" ni en el límite de
  ninguna categoría, pero sí resta del "Disponible Real" ("Pagado por otros"). No se guarda
  vínculo entre estas transacciones y las cuentas.
- "Cobrado" crea un ingreso `tipo: 'devolucion'` en el mes y la quincena de la fecha de cobro.
  "Pagado" crea un gasto si se elige categoría. La fecha de liquidación va del día 1 del mes
  actual a hoy. Se admite pago parcial (una sola cuenta): lo cobrado pasa a una cuenta nueva
  saldada y lo que falta queda en la original.
- Borrar ese movimiento en el presupuesto, o "Deshacer" en Split, deja la cuenta pendiente otra
  vez (y la junta con su resto si venía de un pago parcial). Quitar una cuenta saldada del
  historial conserva el movimiento.
- Las categorías del crédito no se ofrecen en Split.
- Nombres guardados (`perfil.personas`): al escribir un nombre se sugieren los guardados
  (`CampoPersona`), también los parecidos para atajar errores de tipeo («¿Es Fernanda?»,
  `sugerirPersonas`). Al guardar, un nombre igual salvo mayúsculas, acentos o espacios toma la
  forma guardada (`nombreCanonico`) y los nuevos se agregan a la lista. Mientras el perfil no
  tenga la lista, se arma con los nombres de las cuentas. «Personas guardadas», al final de
  Split, permite agregar o quitar nombres. La agrupación por persona ignora acentos (`claveNombre`).
- Móvil: cada cuenta pendiente va en dos líneas (descripción y monto; fecha y botones) y
  «Cobrado/Pagado todo» va al pie del grupo. `index.css` da `min-width: 0` a los hijos de
  `.grid` y a los campos de fecha, que en iPhone se montaban sobre la casilla de al lado.
- Compensar (neteo): si alguien me debe y yo le debo, "Para compensar" lo muestra. Compensar
  salda todas sus cuentas pendientes sin movimiento (`compensacionId`) y crea una cuenta nueva
  por la diferencia (`netoDe` = el mismo id), que luego se cobra o paga normal. "Deshacer" en
  cualquiera de las compensadas revierte la compensación entera, salvo que el neto ya se haya
  saldado.

## Pendientes / notas
- El usuario debe publicar `firestore.rules` (`firebase deploy --only firestore:rules` o en
  Firebase Console).
- Ramas: solo `main` (estable) y `dev` (desarrollo). No crear otras salvo que el usuario lo pida.
- Claude no tiene acceso directo a Firebase. Si hiciera falta, la vía propuesta es una
  cuenta de servicio cuyo JSON se guarde en la variable de entorno
  `FIREBASE_SERVICE_ACCOUNT` del entorno de nube. Nunca debe pegarse en el chat.
- `vite.config.js` separa Firestore, el resto de Firebase y React en chunks propios (`codeSplitting`), así el
  bundle principal queda pequeño y Vite ya no advierte por tamaño.
