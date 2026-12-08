# Informe de consultas — Mr. 5

Validación realizada en MySQL 8.4 sobre una base temporal vacía, utilizando únicamente los datos de demostración del SQL entregado. La base operativa `mr5` no fue modificada.

Se ejecutó el script completo y se verificaron tres vistas y las 15 consultas. Los resultados siguientes fueron obtenidos realmente durante esa ejecución. Son tablas de resultados, no capturas de Workbench.

Las consultas 3 y 12 usan la fecha del servidor MySQL; sus resultados cambian con el día de ejecución. La venta de ejemplo se fecha al ejecutar el script. El valor del inventario de la consulta 11 está calculado al precio de venta, no al costo de compra.

## 1. Catálogo con categoría y proveedor

Resultado: 6 filas.

| id_producto | nombre | categoria | proveedor | precio |
| --- | --- | --- | --- | --- |
| 4 | Balde plástico reforzado 20L | Artículos plásticos | Plásticos del Oriente S.A. | 25.00 |
| 5 | Caja organizadora transparente 40L | Artículos plásticos | Plásticos del Oriente S.A. | 65.00 |
| 2 | Cuaderno anillado 100 hojas | Útiles escolares | Importadora Escolar Papelbol | 8.00 |
| 1 | Escoba plástica modelo A | Limpieza | Distribuidora Norte S.R.L. | 15.00 |
| 3 | Mochila escolar impermeable azul | Útiles escolares | Importadora Escolar Papelbol | 100.00 |
| 6 | Termo acero inoxidable 1L | Novedades y Bazar | Mayorista Novedades Cruz | 85.00 |

## 2. Existencias por sucursal

Resultado: 12 filas.

| sucursal | codigo_barras | producto | categoria | proveedor | precio | stock | estado_alerta |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Sucursal Centro | 7770004004 | Balde plástico reforzado 20L | Artículos plásticos | Plásticos del Oriente S.A. | 25.00 | 15 | STOCK MEDIO |
| Sucursal Centro | 7770005005 | Caja organizadora transparente 40L | Artículos plásticos | Plásticos del Oriente S.A. | 65.00 | 8 | STOCK MEDIO |
| Sucursal Centro | 7770002002 | Cuaderno anillado 100 hojas | Útiles escolares | Importadora Escolar Papelbol | 8.00 | 45 | ABASTECIDO |
| Sucursal Centro | 7770001001 | Escoba plástica modelo A | Limpieza | Distribuidora Norte S.R.L. | 15.00 | 20 | ABASTECIDO |
| Sucursal Centro | 7770003003 | Mochila escolar impermeable azul | Útiles escolares | Importadora Escolar Papelbol | 100.00 | 10 | STOCK MEDIO |
| Sucursal Centro | 7770006006 | Termo acero inoxidable 1L | Novedades y Bazar | Mayorista Novedades Cruz | 85.00 | 12 | STOCK MEDIO |
| Sucursal Mercado | 7770004004 | Balde plástico reforzado 20L | Artículos plásticos | Plásticos del Oriente S.A. | 25.00 | 22 | ABASTECIDO |
| Sucursal Mercado | 7770005005 | Caja organizadora transparente 40L | Artículos plásticos | Plásticos del Oriente S.A. | 65.00 | 10 | STOCK MEDIO |
| Sucursal Mercado | 7770002002 | Cuaderno anillado 100 hojas | Útiles escolares | Importadora Escolar Papelbol | 8.00 | 35 | ABASTECIDO |
| Sucursal Mercado | 7770001001 | Escoba plástica modelo A | Limpieza | Distribuidora Norte S.R.L. | 15.00 | 14 | STOCK MEDIO |
| Sucursal Mercado | 7770003003 | Mochila escolar impermeable azul | Útiles escolares | Importadora Escolar Papelbol | 100.00 | 6 | STOCK CRÍTICO |
| Sucursal Mercado | 7770006006 | Termo acero inoxidable 1L | Novedades y Bazar | Mayorista Novedades Cruz | 85.00 | 5 | STOCK CRÍTICO |

## 3. Ventas por empleado en los últimos 30 días

Resultado: 4 filas.

| id_empleado | nombre | ventas |
| --- | --- | --- |
| 1 | Luis Peñaranda | 1 |
| 2 | Marta Soliz | 0 |
| 3 | Jorge Flores | 0 |
| 4 | Sofía Vargas | 0 |

## 4. Productos con stock crítico

Resultado: 2 filas.

| sucursal | codigo_barras | producto | categoria | proveedor | stock |
| --- | --- | --- | --- | --- | --- |
| Sucursal Mercado | 7770006006 | Termo acero inoxidable 1L | Novedades y Bazar | Mayorista Novedades Cruz | 5 |
| Sucursal Mercado | 7770003003 | Mochila escolar impermeable azul | Útiles escolares | Importadora Escolar Papelbol | 6 |

## 5. Historial del cliente 1

Resultado: 4 filas.

| id_venta | fecha_hora | nombre | cantidad | precio_unitario | subtotal |
| --- | --- | --- | --- | --- | --- |
| 1 | 2026-10-20 10:00:00 | Escoba plástica modelo A | 2 | 15.00 | 30.00 |
| 1 | 2026-10-20 10:00:00 | Cuaderno anillado 100 hojas | 3 | 8.00 | 24.00 |
| 3 | 2026-10-22 15:45:00 | Escoba plástica modelo A | 1 | 15.00 | 15.00 |
| 3 | 2026-10-22 15:45:00 | Balde plástico reforzado 20L | 2 | 25.00 | 50.00 |

## 6. Importe promedio de venta por sucursal

Resultado: 2 filas.

| sucursal | promedio_venta |
| --- | --- |
| Sucursal Centro | 53.00 |
| Sucursal Mercado | 115.00 |

## 7. Cinco productos más vendidos

Resultado: 5 filas.

| id_producto | nombre | unidades |
| --- | --- | --- |
| 2 | Cuaderno anillado 100 hojas | 8 |
| 1 | Escoba plástica modelo A | 3 |
| 4 | Balde plástico reforzado 20L | 2 |
| 5 | Caja organizadora transparente 40L | 2 |
| 3 | Mochila escolar impermeable azul | 1 |

## 8. Productos sin ventas

Resultado: 1 filas.

| id_producto | nombre |
| --- | --- |
| 6 | Termo acero inoxidable 1L |

## 9. Ingresos por empleado

Resultado: 4 filas.

| id_empleado | nombre | ingresos |
| --- | --- | --- |
| 4 | Sofía Vargas | 130.00 |
| 2 | Marta Soliz | 100.00 |
| 1 | Luis Peñaranda | 94.00 |
| 3 | Jorge Flores | 65.00 |

## 10. Clientes con más de una compra

Resultado: 1 filas.

| id_cliente | nombre | compras |
| --- | --- | --- |
| 1 | Ana García | 2 |

## 11. Unidades y valor del inventario por sucursal

Resultado: 2 filas.

| id_sucursal | nombre | unidades | valor_a_precio_de_venta |
| --- | --- | --- | --- |
| 1 | Sucursal Centro | 110 | 3575.00 |
| 2 | Sucursal Mercado | 92 | 2715.00 |

## 12. Detalle de ventas de hoy

Resultado: 1 filas.

| id_venta | fecha_hora | nombre | cantidad | precio_unitario |
| --- | --- | --- | --- | --- |
| 5 | 2026-12-08 07:03:45 | Cuaderno anillado 100 hojas | 5 | 8.00 |

## 13. Acumulado de compras por cliente y ranking de ventas

Resultado: 5 filas.

| id_venta | id_cliente | fecha_hora | total | acumulado | puesto |
| --- | --- | --- | --- | --- | --- |
| 1 | 1 | 2026-10-20 10:00:00 | 54.00 | 54.00 | 4 |
| 3 | 1 | 2026-10-22 15:45:00 | 65.00 | 119.00 | 3 |
| 2 | 2 | 2026-10-20 11:30:00 | 100.00 | 100.00 | 2 |
| 4 | 3 | 2026-10-25 17:10:00 | 130.00 | 130.00 | 1 |
| 5 | 4 | 2026-12-08 07:03:45 | 40.00 | 40.00 | 5 |

## 14. Precio promedio del catálogo por categoría

Resultado: 4 filas.

| id_categoria | nombre | productos | precio_promedio |
| --- | --- | --- | --- |
| 1 | Limpieza | 1 | 15.00 |
| 2 | Útiles escolares | 2 | 54.00 |
| 3 | Artículos plásticos | 2 | 45.00 |
| 4 | Novedades y Bazar | 1 | 85.00 |

## 15. Personal por sucursal y cargo

Resultado: 4 filas.

| sucursal | cargo | empleados |
| --- | --- | --- |
| Sucursal Centro | Atención de ventas | 1 |
| Sucursal Centro | Encargado de local | 1 |
| Sucursal Mercado | Atención de ventas | 1 |
| Sucursal Mercado | Encargada de local | 1 |

## Alcance de esta validación

Se comprobó la instalación desde cero, las consultas y la tercera vista. La versión web recibió previamente pruebas de acceso, seis módulos, CSRF y sesiones separadas. No se probó un despliegue público ni se efectuó una auditoría de todos los flujos de escritura de la aplicación.

La guía del profesor utiliza el caso hospitalario. Estas consultas son una adaptación al caso Mr. 5, no una reproducción literal de las consultas de hospital.
