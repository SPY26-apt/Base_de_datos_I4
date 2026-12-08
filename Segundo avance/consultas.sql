-- Consulta 1: Catálogo con categoría y proveedor
SELECT p.id_producto, p.nombre, c.nombre AS categoria, pr.nombre AS proveedor, p.precio
FROM PRODUCTO p JOIN CATEGORIA c ON c.id_categoria=p.id_categoria
JOIN PROVEEDOR pr ON pr.id_proveedor=p.id_proveedor ORDER BY p.nombre;

-- Consulta 2: Existencias por sucursal
SELECT * FROM V_INVENTARIO_DETALLADO ORDER BY sucursal, producto;

-- Consulta 3: Ventas por empleado en los últimos 30 días
SELECT e.id_empleado, e.nombre, COUNT(v.id_venta) AS ventas
FROM EMPLEADO e LEFT JOIN VENTA v ON v.id_empleado=e.id_empleado
AND v.fecha_hora >= CURRENT_TIMESTAMP - INTERVAL 30 DAY
GROUP BY e.id_empleado,e.nombre ORDER BY ventas DESC,e.id_empleado;

-- Consulta 4: Productos con stock crítico
SELECT * FROM V_STOCK_CRITICO ORDER BY stock, sucursal, producto;

-- Consulta 5: Historial del cliente 1
SELECT v.id_venta,v.fecha_hora,p.nombre,d.cantidad,d.precio_unitario,
d.cantidad*d.precio_unitario AS subtotal FROM VENTA v
JOIN DETALLE_VENTA d ON d.id_venta=v.id_venta JOIN PRODUCTO p ON p.id_producto=d.id_producto
WHERE v.id_cliente=1 ORDER BY v.fecha_hora,v.id_venta,p.id_producto;

-- Consulta 6: Importe promedio de venta por sucursal
SELECT sucursal,ROUND(AVG(total_venta),2) AS promedio_venta
FROM V_RESUMEN_VENTAS GROUP BY sucursal ORDER BY sucursal;

-- Consulta 7: Cinco productos más vendidos
SELECT p.id_producto,p.nombre,SUM(d.cantidad) AS unidades
FROM PRODUCTO p JOIN DETALLE_VENTA d ON d.id_producto=p.id_producto
GROUP BY p.id_producto,p.nombre ORDER BY unidades DESC,p.id_producto LIMIT 5;

-- Consulta 8: Productos sin ventas
SELECT p.id_producto,p.nombre FROM PRODUCTO p
WHERE NOT EXISTS (SELECT 1 FROM DETALLE_VENTA d WHERE d.id_producto=p.id_producto)
ORDER BY p.id_producto;

-- Consulta 9: Ingresos por empleado
SELECT e.id_empleado,e.nombre,COALESCE(SUM(d.cantidad*d.precio_unitario),0) AS ingresos
FROM EMPLEADO e LEFT JOIN VENTA v ON v.id_empleado=e.id_empleado
LEFT JOIN DETALLE_VENTA d ON d.id_venta=v.id_venta
GROUP BY e.id_empleado,e.nombre ORDER BY ingresos DESC,e.id_empleado;

-- Consulta 10: Clientes con más de una compra
SELECT c.id_cliente,c.nombre,COUNT(v.id_venta) AS compras
FROM CLIENTE c JOIN VENTA v ON v.id_cliente=c.id_cliente
GROUP BY c.id_cliente,c.nombre HAVING COUNT(v.id_venta)>1 ORDER BY compras DESC,c.id_cliente;

-- Consulta 11: Unidades y valor del inventario por sucursal
SELECT s.id_sucursal,s.nombre,COALESCE(SUM(i.stock),0) AS unidades,
COALESCE(SUM(i.stock*p.precio),0) AS valor_a_precio_de_venta FROM SUCURSAL s
LEFT JOIN INVENTARIO i ON i.id_sucursal=s.id_sucursal LEFT JOIN PRODUCTO p ON p.id_producto=i.id_producto
GROUP BY s.id_sucursal,s.nombre ORDER BY s.id_sucursal;

-- Consulta 12: Detalle de ventas de hoy
SELECT v.id_venta,v.fecha_hora,p.nombre,d.cantidad,d.precio_unitario
FROM VENTA v JOIN DETALLE_VENTA d ON d.id_venta=v.id_venta
JOIN PRODUCTO p ON p.id_producto=d.id_producto WHERE DATE(v.fecha_hora)=CURRENT_DATE
ORDER BY v.id_venta,p.id_producto;

-- Consulta 13: Acumulado de compras por cliente y ranking de ventas
WITH totales AS (
SELECT v.id_venta,v.id_cliente,v.fecha_hora,SUM(d.cantidad*d.precio_unitario) AS total
FROM VENTA v JOIN DETALLE_VENTA d ON d.id_venta=v.id_venta
GROUP BY v.id_venta,v.id_cliente,v.fecha_hora)
SELECT *,SUM(total) OVER(PARTITION BY id_cliente ORDER BY fecha_hora,id_venta ROWS UNBOUNDED PRECEDING) AS acumulado,
DENSE_RANK() OVER(ORDER BY total DESC) AS puesto FROM totales ORDER BY id_cliente,fecha_hora,id_venta;

-- Consulta 14: Precio promedio del catálogo por categoría
SELECT c.id_categoria,c.nombre,COUNT(p.id_producto) AS productos,ROUND(AVG(p.precio),2) AS precio_promedio
FROM CATEGORIA c LEFT JOIN PRODUCTO p ON p.id_categoria=c.id_categoria
GROUP BY c.id_categoria,c.nombre ORDER BY c.id_categoria;

-- Consulta 15: Personal por sucursal y cargo
SELECT s.nombre AS sucursal,e.cargo,COUNT(*) AS empleados FROM EMPLEADO e
JOIN SUCURSAL s ON s.id_sucursal=e.id_sucursal GROUP BY s.id_sucursal,s.nombre,e.cargo ORDER BY s.nombre,e.cargo;
