-- Mr. 5: fase 2. Seleccionar una base VACIA antes de ejecutar. No elimina bases.

-- Ejecutar una sola vez dentro de una base vacia seleccionada en Workbench.
CREATE TABLE PROVEEDOR (
    id_proveedor INT NOT NULL AUTO_INCREMENT,
    nombre VARCHAR(100) NOT NULL,
    telefono VARCHAR(20) NOT NULL,
    PRIMARY KEY (id_proveedor)
) ENGINE = InnoDB;

CREATE TABLE CATEGORIA (
    id_categoria INT NOT NULL AUTO_INCREMENT,
    nombre VARCHAR(100) NOT NULL,
    descripcion VARCHAR(255) NOT NULL,
    PRIMARY KEY (id_categoria),
    CONSTRAINT uq_categoria_nombre UNIQUE (nombre)
) ENGINE = InnoDB;

CREATE TABLE SUCURSAL (
    id_sucursal INT NOT NULL AUTO_INCREMENT,
    nombre VARCHAR(100) NOT NULL,
    direccion VARCHAR(255) NOT NULL,
    telefono VARCHAR(20) NOT NULL,
    PRIMARY KEY (id_sucursal)
) ENGINE = InnoDB;

CREATE TABLE CLIENTE (
    id_cliente INT NOT NULL AUTO_INCREMENT,
    nombre VARCHAR(100) NOT NULL,
    PRIMARY KEY (id_cliente)
) ENGINE = InnoDB;

CREATE TABLE PRODUCTO (
    id_producto INT NOT NULL AUTO_INCREMENT,
    id_proveedor INT NOT NULL,
    id_categoria INT NOT NULL,
    codigo_barras VARCHAR(50),
    nombre VARCHAR(100) NOT NULL,
    precio DECIMAL(10,2) NOT NULL,
    PRIMARY KEY (id_producto),
    CONSTRAINT uq_producto_codigo UNIQUE (codigo_barras),
    CONSTRAINT ck_producto_precio CHECK (precio > 0),
    CONSTRAINT fk_producto_proveedor FOREIGN KEY (id_proveedor)
        REFERENCES PROVEEDOR (id_proveedor) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_producto_categoria FOREIGN KEY (id_categoria)
        REFERENCES CATEGORIA (id_categoria) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE = InnoDB;

CREATE TABLE EMPLEADO (
    id_empleado INT NOT NULL AUTO_INCREMENT,
    id_sucursal INT NOT NULL,
    nombre VARCHAR(100) NOT NULL,
    cargo VARCHAR(50) NOT NULL,
    PRIMARY KEY (id_empleado),
    CONSTRAINT fk_empleado_sucursal FOREIGN KEY (id_sucursal)
        REFERENCES SUCURSAL (id_sucursal) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE = InnoDB;

CREATE TABLE INVENTARIO (
    id_sucursal INT NOT NULL,
    id_producto INT NOT NULL,
    stock INT NOT NULL DEFAULT 0,
    PRIMARY KEY (id_sucursal, id_producto),
    CONSTRAINT ck_inventario_stock CHECK (stock >= 0),
    CONSTRAINT fk_inventario_sucursal FOREIGN KEY (id_sucursal)
        REFERENCES SUCURSAL (id_sucursal) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_inventario_producto FOREIGN KEY (id_producto)
        REFERENCES PRODUCTO (id_producto) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE = InnoDB;

CREATE TABLE VENTA (
    id_venta INT NOT NULL AUTO_INCREMENT,
    id_sucursal INT NOT NULL,
    id_empleado INT NOT NULL,
    id_cliente INT NOT NULL,
    fecha_hora DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    metodo_pago VARCHAR(20) NOT NULL,
    PRIMARY KEY (id_venta),
    CONSTRAINT ck_venta_pago CHECK (metodo_pago IN ('EFECTIVO', 'QR')),
    CONSTRAINT fk_venta_sucursal FOREIGN KEY (id_sucursal)
        REFERENCES SUCURSAL (id_sucursal) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_venta_empleado FOREIGN KEY (id_empleado)
        REFERENCES EMPLEADO (id_empleado) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_venta_cliente FOREIGN KEY (id_cliente)
        REFERENCES CLIENTE (id_cliente) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE = InnoDB;

CREATE TABLE DETALLE_VENTA (
    id_venta INT NOT NULL,
    id_producto INT NOT NULL,
    cantidad INT NOT NULL,
    precio_unitario DECIMAL(10,2) NOT NULL,
    PRIMARY KEY (id_venta, id_producto),
    CONSTRAINT ck_detalle_cantidad CHECK (cantidad > 0),
    CONSTRAINT ck_detalle_precio CHECK (precio_unitario > 0),
    CONSTRAINT fk_detalle_venta FOREIGN KEY (id_venta)
        REFERENCES VENTA (id_venta) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_detalle_producto FOREIGN KEY (id_producto)
        REFERENCES PRODUCTO (id_producto) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE = InnoDB;

CREATE INDEX idx_producto_nombre ON PRODUCTO(nombre);
CREATE INDEX idx_venta_fecha ON VENTA(fecha_hora);
CREATE INDEX idx_venta_cliente ON VENTA(id_cliente);


-- Datos de demostracion. Ejecutar solo una vez tras crear las tablas.
START TRANSACTION;

INSERT INTO PROVEEDOR (id_proveedor, nombre, telefono) VALUES
    (1, 'Distribuidora Norte S.R.L.', '71011223'),
    (2, 'Importadora Escolar Papelbol', '72144556'),
    (3, 'Plásticos del Oriente S.A.', '33456789'),
    (4, 'Mayorista Novedades Cruz', '76099887');

INSERT INTO CATEGORIA (id_categoria, nombre, descripcion) VALUES
    (1, 'Limpieza', 'Artículos para el aseo y limpieza del hogar.'),
    (2, 'Útiles escolares', 'Cuadernos, mochilas, lápices y material escolar.'),
    (3, 'Artículos plásticos', 'Baldes, bañadores, tapers y organizadores.'),
    (4, 'Novedades y Bazar', 'Artículos variados de regalo y uso doméstico.');

INSERT INTO SUCURSAL (id_sucursal, nombre, direccion, telefono) VALUES
    (1, 'Sucursal Centro', 'Calle Libertad #245, Zona Central', '33311001'),
    (2, 'Sucursal Mercado', 'Av. Grigotá #890, Comercial Chiriguano', '33322002');

INSERT INTO CLIENTE (id_cliente, nombre) VALUES
    (1, 'Ana García'),
    (2, 'Carlos Mamani'),
    (3, 'María López'),
    (4, 'Pedro Rojas');

INSERT INTO PRODUCTO (id_producto, id_proveedor, id_categoria, codigo_barras, nombre, precio) VALUES
    (1, 1, 1, '7770001001', 'Escoba plástica modelo A', 15.00),
    (2, 2, 2, '7770002002', 'Cuaderno anillado 100 hojas', 8.00),
    (3, 2, 2, '7770003003', 'Mochila escolar impermeable azul', 100.00),
    (4, 3, 3, '7770004004', 'Balde plástico reforzado 20L', 25.00),
    (5, 3, 3, '7770005005', 'Caja organizadora transparente 40L', 65.00),
    (6, 4, 4, '7770006006', 'Termo acero inoxidable 1L', 85.00);

INSERT INTO EMPLEADO (id_empleado, id_sucursal, nombre, cargo) VALUES
    (1, 1, 'Luis Peñaranda', 'Atención de ventas'),
    (2, 2, 'Marta Soliz', 'Encargada de local'),
    (3, 1, 'Jorge Flores', 'Encargado de local'),
    (4, 2, 'Sofía Vargas', 'Atención de ventas');

INSERT INTO INVENTARIO (id_sucursal, id_producto, stock) VALUES
    (1, 1, 20), (1, 2, 50), (1, 3, 10), (1, 4, 15), (1, 5, 8),  (1, 6, 12),
    (2, 1, 14), (2, 2, 35), (2, 3, 6),  (2, 4, 22), (2, 5, 10), (2, 6, 5);

INSERT INTO VENTA (id_venta, id_sucursal, id_empleado, id_cliente, fecha_hora, metodo_pago) VALUES
    (1, 1, 1, 1, '2026-10-20 10:00:00', 'QR'),
    (2, 2, 2, 2, '2026-10-20 11:30:00', 'EFECTIVO'),
    (3, 1, 3, 1, '2026-10-22 15:45:00', 'EFECTIVO'),
    (4, 2, 4, 3, '2026-10-25 17:10:00', 'QR');

INSERT INTO DETALLE_VENTA (id_venta, id_producto, cantidad, precio_unitario) VALUES
    (1, 1, 2, 15.00),
    (1, 2, 3, 8.00),
    (2, 3, 1, 100.00),
    (3, 4, 2, 25.00),
    (3, 1, 1, 15.00),
    (4, 5, 2, 65.00);

COMMIT;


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

-- Venta de demostracion fechada hoy; hace comprobable la consulta del dia.
START TRANSACTION;
INSERT INTO VENTA (id_venta,id_sucursal,id_empleado,id_cliente,metodo_pago) VALUES (5,1,1,4,'QR');
INSERT INTO DETALLE_VENTA VALUES (5,2,5,8.00);
UPDATE INVENTARIO SET stock=stock-5 WHERE id_sucursal=1 AND id_producto=2;
COMMIT;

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
