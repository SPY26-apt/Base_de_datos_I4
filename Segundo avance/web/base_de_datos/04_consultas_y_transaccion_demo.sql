-- La seccion final registra una venta y modifica stock: usar en una base de pruebas.
SELECT
    COUNT(*) AS total_productos,
    ROUND(AVG(precio), 2) AS precio_promedio,
    MIN(precio) AS producto_mas_barato,
    MAX(precio) AS producto_mas_caro
FROM PRODUCTO;

SELECT
    v.id_venta,
    v.fecha_hora,
    cl.nombre AS cliente,
    s.nombre AS sucursal,
    p.nombre AS producto,
    dv.cantidad,
    dv.precio_unitario,
    (dv.cantidad * dv.precio_unitario) AS subtotal,
    v.metodo_pago
FROM VENTA v
INNER JOIN CLIENTE cl ON v.id_cliente = cl.id_cliente
INNER JOIN SUCURSAL s ON v.id_sucursal = s.id_sucursal
INNER JOIN DETALLE_VENTA dv ON v.id_venta = dv.id_venta
INNER JOIN PRODUCTO p ON dv.id_producto = p.id_producto
ORDER BY v.id_venta;

SELECT
    p.id_producto,
    p.codigo_barras,
    p.nombre AS producto_sin_ventas,
    p.precio
FROM PRODUCTO p
LEFT JOIN DETALLE_VENTA dv ON p.id_producto = dv.id_producto
WHERE dv.id_venta IS NULL;

WITH totales_por_venta AS (
    SELECT
        v.id_venta,
        v.id_cliente,
        cl.nombre AS cliente,
        v.fecha_hora,
        SUM(dv.cantidad * dv.precio_unitario) AS monto_venta
    FROM VENTA v
    INNER JOIN CLIENTE cl ON v.id_cliente = cl.id_cliente
    INNER JOIN DETALLE_VENTA dv ON v.id_venta = dv.id_venta
    GROUP BY v.id_venta, v.id_cliente, cl.nombre, v.fecha_hora
)
SELECT
    id_venta,
    cliente,
    fecha_hora,
    monto_venta,
    SUM(monto_venta) OVER (
        PARTITION BY id_cliente
        ORDER BY fecha_hora ASC
    ) AS acumulado_cliente,
    DENSE_RANK() OVER (
        ORDER BY monto_venta DESC
    ) AS ranking_mayor_venta
FROM totales_por_venta;


START TRANSACTION;

INSERT INTO VENTA (id_venta, id_sucursal, id_empleado, id_cliente, fecha_hora, metodo_pago)
VALUES (5, 1, 1, 4, NOW(), 'QR');

INSERT INTO DETALLE_VENTA (id_venta, id_producto, cantidad, precio_unitario)
VALUES (5, 2, 5, 8.00);

UPDATE INVENTARIO
SET stock = stock - 5
WHERE id_sucursal = 1 AND id_producto = 2;

COMMIT;

SELECT * FROM V_INVENTARIO_DETALLADO;
SELECT * FROM V_RESUMEN_VENTAS;
