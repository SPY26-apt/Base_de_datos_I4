# Fase 2 — Implementación de Mr. 5

La versión vigente de la aplicación está en [web](web/). Incluye Python, HTML, CSS, JavaScript y configuración sin contraseñas publicadas.

## Entrega

| Apartado | Archivo |
|---|---|
| SQL completo: DDL, datos, tres vistas y 15 consultas | [script_mr5.sql](script_mr5.sql) |
| Consultas comentadas por separado | [consultas.sql](consultas.sql) |
| Resultados y explicación | [informe_consultas.md](informe_consultas.md) |
| Aplicación e instrucciones | [web/README.md](web/README.md) |
| Diseño conceptual y normalización | [Primer avance](../Primer%20avance/README.md) |

El SQL completo se ejecuta una vez en una base vacía seleccionada en MySQL 8.4. No ejecutar sobre la base que ya contiene tus ventas. Los datos incluidos son de demostración; no son una copia de la base operativa.

## Relación con la guía del profesor

Se sigue la separación entre diseño conceptual/lógico (primer avance) e implementación SQL e informe (segundo avance) de la [guía de proyecto](https://github.com/profjcp/inf312-base-de-datos/tree/main/proyecto). La guía publicada corresponde a un hospital; las 15 consultas de esta entrega se adaptan al comercio Mr. 5. Esto no implica que el profesor haya aprobado equivalencias específicas. Se mantienen los nombres de carpetas originales del repositorio para conservar los enlaces de las entregas.

## Ejecutar y desplegar

Entra a `web`, configura `.env` siguiendo `.env.example`, instala `requirements.txt` y ejecuta `python app.py`. También funciona `python app.py` desde esta carpeta como acceso a la versión vigente. La URL local predeterminada es http://localhost:8081.

GitHub almacena el código. La aplicación completa necesita un alojamiento Python y MySQL para obtener una URL pública; el despliegue de Internet está pendiente de configurar. GitHub Pages solo admite contenido estático y no ejecuta este servidor.
