# Plan de continuidad

## Punto de partida

Presupuesto, Crédito, Split y Ajustes ya están implementados. Esta primera iteración propuesta busca que el próximo cambio funcional se pueda verificar y retomar en otra sesión. El proyecto usa React 19, Vite 8 y Firebase 12. El paquete original contiene scripts de desarrollo, lint, build y preview. La primera tarea establece qué pasa al ejecutarlos en el entorno elegido.

## Hitos

| Hito | Tareas | Resultado verificable |
|---|---|---|
| 1. Preparar la ejecución | T01–T02 | Línea base reproducible y un comando de pruebas que descubre casos reales. |
| 2. Cubrir reglas monetarias | T03–T05 | Pruebas de presupuesto, amortización y Split con fechas y resultados fijos. |
| 3. Comprobar los flujos conectados | T06–T08 | Entorno aislado y evidencia de escrituras, reversión y compatibilidad mensual. |
| 4. Entregar la iteración | T09 | Resultados reproducibles, limitaciones conocidas y punto de reanudación. |

Después de T02 se puede escoger cualquiera de T03, T04, T05 o T06 según el cambio funcional que se quiera desarrollar. T07 y T08 dependen del entorno aislado. Las dependencias detalladas están en [TASKS.md](TASKS.md).

## Empezar desde el ZIP

Extrae los archivos **en la raíz del proyecto existente**, junto a `package.json` y `CLAUDE.md`. Si allí ya tienes una copia modificada de `SPEC.md`, conserva tu revisión y compara antes de sustituirla. Abre esa carpeta en tu herramienta de desarrollo y utiliza el mensaje inicial de [PROMPTS.md](docs/PROMPTS.md).

## Incorporar la próxima funcionalidad

Añade el objetivo al tablero con la [plantilla](docs/TAREA.md), citando su efecto esperado en Presupuesto, Crédito o Split. Si cambia una regla vigente, identifica la decisión en el ticket y actualiza el SPEC en la misma entrega. En este plan queda abierta la elección de la próxima funcionalidad de producto.
