# Mi Presupuesto

Aplicación personal en español para planificar el salario en dos quincenas, registrar gastos e ingresos, proyectar un crédito y llevar cuentas por cobrar y pagar con Split. Los importes se expresan en USD. Construida con React 19, Vite 8, Tailwind CSS 3 y Firebase 12.

## Ejecutar en Windows, macOS o Linux

1. Extrae el ZIP y abre la carpeta que contiene este archivo y package.json.
2. Usa Node.js 22.12 o posterior. En la terminal de esa carpeta ejecuta:

```sh
npm ci
npm run dev
```

3. Abre la dirección local que imprima Vite. Para usar los módulos, pulsa **Continuar con Google**.

La configuración incluida en src/firebase.js usa el proyecto Firebase del código original. Iniciar sesión puede inicializar documentos de tu usuario. Para trabajar con otro proyecto, configura su aplicación web en ese archivo, habilita Google en Authentication, autoriza el dominio que usarás (localhost para desarrollo), crea Cloud Firestore y aplica firestore.rules en ese proyecto. Las reglas restringen los datos por UID.

## Comprobar el proyecto

```sh
npm test
npm run lint
npm run build
npm run preview
```

Las pruebas de dominio usan el ejecutor integrado de Node y datos ficticios. La carpeta dist contiene una compilación lista para servir por HTTP. Después de cambiar la configuración Firebase, vuelve a compilar para que dist use el nuevo destino.

## Continuar el desarrollo

La lógica de crédito, plantillas y Split está en src/lib. Los componentes están en src/components y App.jsx coordina los movimientos y suscripciones. SPEC.md describe las reglas funcionales. PLAN.md y TASKS.md organizan las tareas. docs/ESTADO.md registra las comprobaciones y docs/VERIFICACION.md contiene los escenarios reproducibles.
