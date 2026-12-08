# Mr. 5 — Aplicación web de inventario y ventas

Esta carpeta reúne la página, el servidor Python y el código de MySQL. Es una aplicación web aunque se abra en localhost. Para usarla por Internet hace falta alojar el servidor Python y una base MySQL; GitHub Pages por sí solo no ejecuta esta aplicación.

## Estructura
- `app.py`: consultas y operaciones de ventas e inventario.
- `index.html`, `styles.css`, `script.js`: interfaz de usuario.
- `acceso.py`: acceso privado, sesiones por navegador y protección de formularios.
- `configuracion.py`: carga la configuración local o del alojamiento.
- `base_de_datos/`: esquema, datos de prueba, vistas y consultas.
- `.env.example`: ejemplo de configuración sin contraseñas.
- `Dockerfile`: empaquetado del servidor para un alojamiento compatible.

## Ejecutar en tu computadora
1. Instala Python 3.10 o posterior y MySQL 8.4.
2. En esta carpeta ejecuta `python -m pip install -r requirements.txt`.
3. Si recibiste el ZIP, copia `.env.example` como `.env`. Configura tu conexión MySQL y dos contraseñas diferentes de al menos 12 caracteres. La carpeta instalada en esta computadora ya tiene configuración local; el ZIP no contiene esas contraseñas.
4. Si ya existe la base `mr5`, no la vuelvas a importar. Para una instalación nueva, crea una base vacía en Workbench, selecciónala y ejecuta `01_estructura.sql`, `02_datos_demo.sql` y `03_vistas.sql`, en ese orden.
5. Abre `iniciar.cmd` o ejecuta `python app.py`.
6. Entra a http://localhost:8081 e ingresa con el usuario y contraseña configurados en `.env`.

El acceso inicial es privado para el administrador que presenta el proyecto. Dentro de la aplicación puede cambiar el turno para demostrar el rol vendedor. El personal todavía utiliza una contraseña compartida; no es un sistema de cuentas individuales de empleados.

## Base de datos
Las nueve tablas son PROVEEDOR, CATEGORIA, SUCURSAL, CLIENTE, PRODUCTO, EMPLEADO, INVENTARIO, VENTA y DETALLE_VENTA. INVENTARIO distingue las existencias de cada producto por sucursal. DETALLE_VENTA conserva el precio aplicado en cada operación.

`script_mr5_original.sql` conserva el script anterior completo e incluye DROP DATABASE: recrea la base y borra lo existente. No se ejecuta automáticamente. Los archivos numerados permiten instalar en una base vacía sin ejecutar ese borrado. El archivo 04 incluye consultas y una transacción de ejemplo que sí modifica datos.

## Publicar en Internet
Elige un alojamiento compatible con Python o Docker y MySQL 8.4. Configura las variables de `.env.example` en el panel del proveedor; no subas `.env`. Usa una cuenta MySQL exclusiva para esta aplicación, no root. Para la instalación ejecuta los archivos 01, 02 y 03 en la base vacía asignada por el proveedor.

Publica el contenedor detrás del HTTPS del proveedor. Define `MR5_HOST=0.0.0.0`, el `PORT` que indique el proveedor y `MR5_COOKIE_SECURE=1`. Si la base requiere un certificado CA, configura `DB_SSL_CA`. Mantén una sola instancia: las sesiones están en memoria y se pierden al reiniciar.

Esta entrega sirve como demostración académica privada. Utiliza el servidor HTTP estándar de Python; para operación comercial continua requiere migración a un servidor de aplicación de producción, cuentas individuales y revisión de permisos y concurrencia. No se ha publicado una URL de Internet como parte del empaquetado.

## Cambios de esta entrega
Se conservaron el diseño y las operaciones de BD1. Se ordenó el SQL, se quitaron las claves del código distribuible, se añadió una pantalla de acceso, sesiones independientes, cierre de sesión y protección CSRF. Los originales de BD1 no se modifican.
