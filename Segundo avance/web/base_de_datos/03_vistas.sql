CREATE OR REPLACE VIEW V_INVENTARIO_DETALLADO AS
SELECT
    s.nombre AS sucursal,
    p.codigo_barras,
    p.nombre AS producto,
    c.nombre AS categoria,
    pr.nombre AS proveedor,
    p.precio,
    i.stock,
    CASE
        WHEN i.stock <= 6 THEN 'STOCK CRÍTICO'
        WHEN i.stock <= 15 THEN 'STOCK MEDIO'
        ELSE 'ABASTECIDO'
    END AS estado_alerta
FROM INVENTARIO i
INNER JOIN SUCURSAL s ON i.id_sucursal = s.id_sucursal
INNER JOIN PRODUCTO p ON i.id_producto = p.id_producto
INNER JOIN CATEGORIA c ON p.id_categoria = c.id_categoria
INNER JOIN PROVEEDOR pr ON p.id_proveedor = pr.id_proveedor;

CREATE OR REPLACE VIEW V_RESUMEN_VENTAS AS
SELECT
    v.id_venta,
    v.fecha_hora,
    s.nombre AS sucursal,
    e.nombre AS empleado,
    cl.nombre AS cliente,
    v.metodo_pago,
    SUM(dv.cantidad * dv.precio_unitario) AS total_venta
FROM VENTA v
INNER JOIN SUCURSAL s ON v.id_sucursal = s.id_sucursal
INNER JOIN EMPLEADO e ON v.id_empleado = e.id_empleado
INNER JOIN CLIENTE cl ON v.id_cliente = cl.id_cliente
INNER JOIN DETALLE_VENTA dv ON v.id_venta = dv.id_venta
GROUP BY v.id_venta, v.fecha_hora, s.nombre, e.nombre, cl.nombre, v.metodo_pago;


-- Tercera vista: productos que necesitan reposicion (umbral del sistema: 6).
CREATE OR REPLACE VIEW V_STOCK_CRITICO AS
SELECT sucursal, codigo_barras, producto, categoria, proveedor, stock
FROM V_INVENTARIO_DETALLADO WHERE stock <= 6;
