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

