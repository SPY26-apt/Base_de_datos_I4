import os
import json
import http.server
import socketserver
import urllib.parse
import html as html_lib
from datetime import date, datetime, timedelta
from decimal import Decimal
import mysql.connector

from configuracion import DB_CONFIG, PORT, HOST, ADMIN_USER, ADMIN_PASS, EMPLEADO_PASS
from acceso import AccesoWeb
BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# Permisos por rol (seccion 11.3 del documento): el Vendedor solo usa la caja,
# consulta inventario, registra clientes e imprime comprobantes de sus ventas.
TABS_POR_ROL = {
    "admin": ("dashboard", "pos", "ventas", "inventario", "entidades", "analitica"),
    "vendedor": ("pos", "ventas", "inventario"),
}
ACCIONES_VENDEDOR = ("iniciar_sesion", "registrar_venta", "nuevo_cliente")

# Mismos umbrales que usa la vista V_INVENTARIO_DETALLADO
UMBRAL_CRITICO = 6
UMBRAL_MEDIO = 15

PERIODOS = (
    ("hoy", "Hoy", 1),
    ("7d", "7 días", 7),
    ("30d", "30 días", 30),
    ("todo", "Todo", None),
)

MESES = ("ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic")
MESES_LARGO = ("enero", "febrero", "marzo", "abril", "mayo", "junio", "julio",
               "agosto", "septiembre", "octubre", "noviembre", "diciembre")
DIAS_SEMANA = ("lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo")


# ---------------------------------------------------------------------------
# Consultas SQL (se ejecutan y tambien se muestran en la pestana Reportes SQL)
# ---------------------------------------------------------------------------

SQL_STATS_PRODUCTO = """
SELECT COUNT(*) AS total_productos,
       COALESCE(ROUND(AVG(precio), 2), 0) AS precio_promedio,
       COALESCE(MIN(precio), 0) AS producto_mas_barato,
       COALESCE(MAX(precio), 0) AS producto_mas_caro
FROM PRODUCTO;
"""

SQL_RENDIMIENTO_SUCURSAL = """
SELECT s.nombre AS sucursal,
       COUNT(DISTINCT v.id_venta) AS cantidad_ventas,
       COALESCE(SUM(dv.cantidad * dv.precio_unitario), 0) AS total_recaudado
FROM SUCURSAL s
LEFT JOIN VENTA v ON s.id_sucursal = v.id_sucursal
LEFT JOIN DETALLE_VENTA dv ON v.id_venta = dv.id_venta
GROUP BY s.id_sucursal, s.nombre
ORDER BY s.id_sucursal;
"""

SQL_DETALLE_VENTAS = """
SELECT v.id_venta, v.fecha_hora, cl.nombre AS cliente,
       s.nombre AS sucursal, e.nombre AS empleado,
       p.nombre AS producto, dv.cantidad, dv.precio_unitario,
       (dv.cantidad * dv.precio_unitario) AS subtotal, v.metodo_pago
FROM VENTA v
INNER JOIN CLIENTE cl ON v.id_cliente = cl.id_cliente
INNER JOIN SUCURSAL s ON v.id_sucursal = s.id_sucursal
INNER JOIN EMPLEADO e ON v.id_empleado = e.id_empleado
INNER JOIN DETALLE_VENTA dv ON v.id_venta = dv.id_venta
INNER JOIN PRODUCTO p ON dv.id_producto = p.id_producto
{where}
ORDER BY v.id_venta DESC, p.nombre ASC;
"""

SQL_SIN_VENTA = """
SELECT p.id_producto, p.codigo_barras, p.nombre, p.precio
FROM PRODUCTO p
LEFT JOIN DETALLE_VENTA dv ON p.id_producto = dv.id_producto
WHERE dv.id_venta IS NULL;
"""

SQL_RANKING_CTE = """
WITH totales_por_venta AS (
    SELECT v.id_venta, v.id_cliente, cl.nombre AS cliente,
           v.fecha_hora, SUM(dv.cantidad * dv.precio_unitario) AS monto_venta
    FROM VENTA v
    INNER JOIN CLIENTE cl ON v.id_cliente = cl.id_cliente
    INNER JOIN DETALLE_VENTA dv ON v.id_venta = dv.id_venta
    GROUP BY v.id_venta, v.id_cliente, cl.nombre, v.fecha_hora
)
SELECT id_venta, cliente, fecha_hora, monto_venta,
       SUM(monto_venta) OVER (PARTITION BY id_cliente ORDER BY fecha_hora ASC) AS acumulado_cliente,
       DENSE_RANK() OVER (ORDER BY monto_venta DESC) AS ranking_mayor_venta
FROM totales_por_venta
ORDER BY ranking_mayor_venta ASC, fecha_hora DESC;
"""

SQL_RESUMEN_VENTAS = """
SELECT * FROM V_RESUMEN_VENTAS
{where}
ORDER BY id_venta DESC;
"""

SQL_DASH_KPI = """
SELECT COUNT(DISTINCT v.id_venta) AS num_ventas,
       COALESCE(SUM(dv.cantidad * dv.precio_unitario), 0) AS ingresos,
       COALESCE(SUM(dv.cantidad), 0) AS unidades
FROM VENTA v
INNER JOIN DETALLE_VENTA dv ON v.id_venta = dv.id_venta
WHERE {filtro};
"""

SQL_DASH_POR_DIA = """
SELECT DATE(v.fecha_hora) AS dia,
       COUNT(DISTINCT v.id_venta) AS num_ventas,
       SUM(dv.cantidad * dv.precio_unitario) AS ingresos
FROM VENTA v
INNER JOIN DETALLE_VENTA dv ON v.id_venta = dv.id_venta
WHERE {filtro}
GROUP BY DATE(v.fecha_hora)
ORDER BY dia;
"""

SQL_DASH_POR_HORA = """
SELECT HOUR(v.fecha_hora) AS hora,
       COUNT(DISTINCT v.id_venta) AS num_ventas,
       SUM(dv.cantidad * dv.precio_unitario) AS ingresos
FROM VENTA v
INNER JOIN DETALLE_VENTA dv ON v.id_venta = dv.id_venta
WHERE {filtro}
GROUP BY HOUR(v.fecha_hora)
ORDER BY hora;
"""

SQL_DASH_PAGOS = """
SELECT v.metodo_pago,
       COUNT(DISTINCT v.id_venta) AS num_ventas,
       SUM(dv.cantidad * dv.precio_unitario) AS ingresos
FROM VENTA v
INNER JOIN DETALLE_VENTA dv ON v.id_venta = dv.id_venta
WHERE {filtro}
GROUP BY v.metodo_pago;
"""

SQL_DASH_TOP_PRODUCTOS = """
SELECT p.nombre AS producto,
       SUM(dv.cantidad) AS unidades,
       SUM(dv.cantidad * dv.precio_unitario) AS ingresos
FROM DETALLE_VENTA dv
INNER JOIN VENTA v ON dv.id_venta = v.id_venta
INNER JOIN PRODUCTO p ON dv.id_producto = p.id_producto
WHERE {filtro}
GROUP BY p.id_producto, p.nombre
ORDER BY unidades DESC, ingresos DESC
LIMIT 5;
"""

SQL_DASH_CATEGORIAS = """
SELECT c.nombre AS categoria,
       SUM(dv.cantidad) AS unidades,
       SUM(dv.cantidad * dv.precio_unitario) AS ingresos
FROM DETALLE_VENTA dv
INNER JOIN VENTA v ON dv.id_venta = v.id_venta
INNER JOIN PRODUCTO p ON dv.id_producto = p.id_producto
INNER JOIN CATEGORIA c ON p.id_categoria = c.id_categoria
WHERE {filtro}
GROUP BY c.id_categoria, c.nombre
ORDER BY ingresos DESC;
"""

SQL_DASH_EMPLEADOS = """
SELECT e.nombre AS empleado, s.nombre AS sucursal,
       COUNT(DISTINCT v.id_venta) AS num_ventas,
       SUM(dv.cantidad * dv.precio_unitario) AS ingresos
FROM VENTA v
INNER JOIN EMPLEADO e ON v.id_empleado = e.id_empleado
INNER JOIN SUCURSAL s ON e.id_sucursal = s.id_sucursal
INNER JOIN DETALLE_VENTA dv ON v.id_venta = dv.id_venta
WHERE {filtro}
GROUP BY e.id_empleado, e.nombre, s.nombre
ORDER BY ingresos DESC;
"""

SQL_DASH_SUCURSALES = """
SELECT s.nombre AS sucursal,
       COUNT(DISTINCT v.id_venta) AS num_ventas,
       COALESCE(SUM(dv.cantidad * dv.precio_unitario), 0) AS ingresos
FROM SUCURSAL s
LEFT JOIN VENTA v ON v.id_sucursal = s.id_sucursal{filtro_join}
LEFT JOIN DETALLE_VENTA dv ON dv.id_venta = v.id_venta
GROUP BY s.id_sucursal, s.nombre
ORDER BY ingresos DESC;
"""

SQL_DASH_ALERTAS = """
SELECT sucursal, producto, stock, estado_alerta
FROM V_INVENTARIO_DETALLADO
WHERE estado_alerta <> 'ABASTECIDO'{filtro_suc}
ORDER BY stock ASC, producto;
"""

SQL_DASH_ULTIMAS = """
SELECT id_venta, fecha_hora, sucursal, cliente, metodo_pago, total_venta
FROM V_RESUMEN_VENTAS
WHERE {filtro}
ORDER BY fecha_hora DESC
LIMIT 6;
"""


# ---------------------------------------------------------------------------
# Acceso a datos
# ---------------------------------------------------------------------------

def obtener_conexion():
    return mysql.connector.connect(**DB_CONFIG)


def consultar_bd(query, params=None, conn=None):
    propia = conn is None
    if propia:
        conn = obtener_conexion()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(query, params or ())
        return cursor.fetchall()
    finally:
        cursor.close()
        if propia:
            conn.close()


def ejecutar_dml(query, params=None):
    conn = obtener_conexion()
    cursor = conn.cursor()
    try:
        conn.start_transaction()
        cursor.execute(query, params or ())
        nuevo_id = cursor.lastrowid
        conn.commit()
        return nuevo_id
    except Exception as err:
        conn.rollback()
        raise err
    finally:
        cursor.close()
        conn.close()


def es_cargo_admin(cargo_texto):
    c = (cargo_texto or "").lower()
    return "encargad" in c or "admin" in c or "propiet" in c or "gerent" in c


def registrar_venta_transaccional(id_sucursal, id_empleado, id_cliente, metodo_pago, items_venta):
    if metodo_pago not in ("EFECTIVO", "QR"):
        raise ValueError("El metodo de pago debe ser EFECTIVO o QR.")

    productos_agrupados = {}
    for id_prod, cant in items_venta:
        if cant <= 0:
            raise ValueError("La cantidad vendida debe ser mayor a cero.")
        productos_agrupados[id_prod] = productos_agrupados.get(id_prod, 0) + cant

    if not productos_agrupados:
        raise ValueError("Seleccione al menos un producto para registrar la venta.")

    conn = obtener_conexion()
    cursor = conn.cursor(dictionary=True)

    try:
        conn.start_transaction()
        lineas_confirmadas = []

        for id_prod, cant_solicitada in productos_agrupados.items():
            cursor.execute(
                """
                SELECT p.nombre, p.precio, i.stock
                FROM PRODUCTO p
                LEFT JOIN INVENTARIO i
                    ON p.id_producto = i.id_producto AND i.id_sucursal = %s
                WHERE p.id_producto = %s
                FOR UPDATE;
                """,
                (id_sucursal, id_prod)
            )
            prod = cursor.fetchone()
            if not prod:
                raise ValueError(f"El producto #{id_prod} no existe.")

            stock_disp = prod["stock"] if prod["stock"] is not None else 0
            if stock_disp < cant_solicitada:
                raise ValueError(
                    f"Stock insuficiente para '{prod['nombre']}' en esta sucursal "
                    f"(Disponible: {stock_disp} | Solicitado: {cant_solicitada})."
                )

            lineas_confirmadas.append({
                "id_producto": id_prod,
                "cantidad": cant_solicitada,
                "precio_unitario": prod["precio"]
            })

        cursor.execute(
            """
            INSERT INTO VENTA (id_sucursal, id_empleado, id_cliente, fecha_hora, metodo_pago)
            VALUES (%s, %s, %s, NOW(), %s);
            """,
            (id_sucursal, id_empleado, id_cliente, metodo_pago)
        )
        id_venta_nueva = cursor.lastrowid

        for item in lineas_confirmadas:
            cursor.execute(
                """
                INSERT INTO DETALLE_VENTA (id_venta, id_producto, cantidad, precio_unitario)
                VALUES (%s, %s, %s, %s);
                """,
                (id_venta_nueva, item["id_producto"], item["cantidad"], item["precio_unitario"])
            )
            cursor.execute(
                """
                UPDATE INVENTARIO
                SET stock = stock - %s
                WHERE id_sucursal = %s AND id_producto = %s;
                """,
                (item["cantidad"], id_sucursal, item["id_producto"])
            )

        conn.commit()
        return id_venta_nueva

    except Exception as err:
        conn.rollback()
        raise err
    finally:
        cursor.close()
        conn.close()


def anular_venta_transaccional(id_venta):
    conn = obtener_conexion()
    cursor = conn.cursor(dictionary=True)
    try:
        conn.start_transaction()
        cursor.execute("SELECT id_sucursal FROM VENTA WHERE id_venta = %s FOR UPDATE;", (id_venta,))
        venta = cursor.fetchone()
        if not venta:
            raise ValueError(f"La venta #{id_venta} no existe.")

        cursor.execute(
            "SELECT id_producto, cantidad FROM DETALLE_VENTA WHERE id_venta = %s;",
            (id_venta,)
        )
        detalles = cursor.fetchall()

        for item in detalles:
            cursor.execute(
                """
                INSERT INTO INVENTARIO (id_sucursal, id_producto, stock)
                VALUES (%s, %s, %s)
                ON DUPLICATE KEY UPDATE stock = stock + VALUES(stock);
                """,
                (venta["id_sucursal"], item["id_producto"], item["cantidad"])
            )

        cursor.execute("DELETE FROM VENTA WHERE id_venta = %s;", (id_venta,))
        conn.commit()
    except Exception as err:
        conn.rollback()
        raise err
    finally:
        cursor.close()
        conn.close()


def crear_producto_con_inventario_inicial(id_proveedor, id_categoria, codigo_barras, nombre, precio, stock_inicial=None):
    """INSERT en PRODUCTO + una fila de INVENTARIO por sucursal, todo en una sola transaccion.
    stock_inicial es un dict {id_sucursal: cantidad}; las sucursales que no aparecen quedan en 0."""
    stock_inicial = stock_inicial or {}
    codigo_limpio = codigo_barras.strip() if codigo_barras and codigo_barras.strip() else None
    conn = obtener_conexion()
    cursor = conn.cursor(dictionary=True)
    try:
        conn.start_transaction()
        cursor.execute(
            """
            INSERT INTO PRODUCTO (id_proveedor, id_categoria, codigo_barras, nombre, precio)
            VALUES (%s, %s, %s, %s, %s);
            """,
            (id_proveedor, id_categoria, codigo_limpio, nombre.strip(), precio)
        )
        id_prod = cursor.lastrowid

        cursor.execute("SELECT id_sucursal FROM SUCURSAL;")
        for suc in cursor.fetchall():
            cursor.execute(
                "INSERT INTO INVENTARIO (id_sucursal, id_producto, stock) VALUES (%s, %s, %s);",
                (suc["id_sucursal"], id_prod, stock_inicial.get(suc["id_sucursal"], 0))
            )
        conn.commit()
        return id_prod
    except Exception as err:
        conn.rollback()
        raise err
    finally:
        cursor.close()
        conn.close()


def eliminar_producto_transaccional(id_producto):
    conn = obtener_conexion()
    cursor = conn.cursor()
    try:
        conn.start_transaction()
        cursor.execute("SELECT COUNT(*) FROM DETALLE_VENTA WHERE id_producto = %s;", (id_producto,))
        if cursor.fetchone()[0] > 0:
            raise ValueError("No se puede eliminar el producto porque ya tiene ventas registradas.")
        cursor.execute("DELETE FROM INVENTARIO WHERE id_producto = %s;", (id_producto,))
        cursor.execute("DELETE FROM PRODUCTO WHERE id_producto = %s;", (id_producto,))
        conn.commit()
    except Exception as err:
        conn.rollback()
        raise err
    finally:
        cursor.close()
        conn.close()


def eliminar_sucursal_transaccional(id_sucursal):
    conn = obtener_conexion()
    cursor = conn.cursor()
    try:
        conn.start_transaction()
        cursor.execute("DELETE FROM INVENTARIO WHERE id_sucursal = %s AND stock = 0;", (id_sucursal,))
        cursor.execute("DELETE FROM SUCURSAL WHERE id_sucursal = %s;", (id_sucursal,))
        conn.commit()
    except Exception as err:
        conn.rollback()
        raise err
    finally:
        cursor.close()
        conn.close()


# ---------------------------------------------------------------------------
# Utilidades de presentacion
# ---------------------------------------------------------------------------

def num(valor):
    return float(valor or 0)


def bs(valor):
    return f"Bs {num(valor):,.2f}"


def esc(valor):
    return html_lib.escape(str(valor if valor is not None else ""), quote=True)


def fecha_corta(valor):
    if isinstance(valor, datetime):
        return valor.strftime("%d/%m/%Y %H:%M")
    return str(valor)


def fecha_iso(valor):
    """AAAA-MM-DDTHH:MM, para que el navegador filtre por mes y exporte fechas reales a Excel."""
    if isinstance(valor, datetime):
        return valor.strftime("%Y-%m-%dT%H:%M")
    return str(valor)[:16].replace(" ", "T")


def json_para_html(obj):
    def por_defecto(v):
        if isinstance(v, Decimal):
            return float(v)
        if isinstance(v, (datetime, date)):
            return v.isoformat()
        return str(v)
    # "<" escapado para que ningun dato pueda cerrar la etiqueta <script>
    return json.dumps(obj, ensure_ascii=False, default=por_defecto).replace("<", "\\u003c")


def sql_legible(query, params=()):
    """Devuelve la consulta con los valores reales, para mostrarla en pantalla."""
    texto = "\n".join(l.rstrip() for l in query.strip().splitlines() if l.strip())
    for p in params:
        if isinstance(p, datetime):
            literal = f"'{p:%Y-%m-%d %H:%M:%S}'"
        elif isinstance(p, str):
            literal = "'" + p.replace("'", "''") + "'"
        else:
            literal = str(p)
        texto = texto.replace("%s", literal, 1)
    return texto


def traducir_error(err):
    if isinstance(err, mysql.connector.Error):
        if err.errno == 1451:
            return ("El registro está siendo usado en otra tabla y la llave foránea "
                    "(ON DELETE RESTRICT) impide borrarlo.")
        if err.errno == 1452:
            return "El registro relacionado no existe (violación de llave foránea)."
        if err.errno == 1062:
            return "Ya existe un registro con ese valor único (por ejemplo, el código de barras)."
        if err.errno == 3819:
            return "Los datos no cumplen una restricción CHECK de la base de datos."
        if err.errno == 1406:
            return "Uno de los textos es más largo de lo que permite la columna."
        if err.errno in (2003, 2005, 1045, 1049):
            return f"No se pudo conectar con MySQL ({err.msg})."
        return f"Error de MySQL {err.errno}: {err.msg}"
    if isinstance(err, ValueError) and str(err).startswith(("invalid literal", "could not convert")):
        return "Faltan datos o hay un valor no válido en el formulario."
    return str(err)


ICONOS = {
    "editar": "<path d='M12 20h9'/><path d='M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z'/>",
    "eliminar": "<path d='M3 6h18'/><path d='M8 6V4h8v2'/><path d='m19 6-1 14H6L5 6'/>",
    "recibo": "<path d='M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2Z'/><path d='M9 8h6M9 12h6'/>",
    "anular": "<path d='M3 7v6h6'/><path d='M21 17a9 9 0 0 0-15-6.7L3 13'/>",
    "mas": "<path d='M12 5v14M5 12h14'/>",
    "critico": "<path d='M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z'/><path d='M12 9v4M12 17h.01'/>",
    "medio": "<circle cx='12' cy='12' r='9'/><path d='M12 7v5l3 2'/>",
    "ok": "<circle cx='12' cy='12' r='9'/><path d='m8 12 3 3 5-6'/>",
    "efectivo": "<rect x='2' y='6' width='20' height='12' rx='2'/><circle cx='12' cy='12' r='2.5'/>",
    "qr": "<rect x='3' y='3' width='7' height='7' rx='1'/><rect x='14' y='3' width='7' height='7' rx='1'/><rect x='3' y='14' width='7' height='7' rx='1'/><path d='M14 14h3v3h-3zM21 14v.01M14 21h.01M17 21h4v-4'/>",
}


def icono(nombre):
    return f"<svg class='ico' viewBox='0 0 24 24' aria-hidden='true'>{ICONOS[nombre]}</svg>"


def nivel_stock(stock):
    if stock <= UMBRAL_CRITICO:
        return "critico"
    if stock <= UMBRAL_MEDIO:
        return "medio"
    return "ok"


def badge_estado(estado):
    if estado == "STOCK CRÍTICO":
        return f"<span class='status status-critico'>{icono('critico')}Crítico</span>"
    if estado == "STOCK MEDIO":
        return f"<span class='status status-medio'>{icono('medio')}Medio</span>"
    return f"<span class='status status-ok'>{icono('ok')}Abastecido</span>"


def celda_stock(stock):
    porcentaje = min(100, round(stock / (UMBRAL_MEDIO * 2) * 100))
    return (
        f"<div class='stock-cell'><span class='stock-num'>{stock}</span>"
        f"<span class='meter meter-{nivel_stock(stock)}'><span style='width:{porcentaje}%'></span></span></div>"
    )


def badge_pago(metodo):
    clase = "pago-efectivo" if metodo == "EFECTIVO" else "pago-qr"
    texto = "Efectivo" if metodo == "EFECTIVO" else "QR"
    return f"<span class='pago {clase}'><i></i>{texto}</span>"


def form_eliminar(accion, campo, valor, tab, pregunta, texto_boton="Eliminar", icono_boton="eliminar"):
    return (
        f"<form method='POST' action='/' class='inline-form' data-confirm='{esc(pregunta)}'>"
        f"<input type='hidden' name='accion' value='{accion}'>"
        f"<input type='hidden' name='tab_retorno' value='{tab}'>"
        f"<input type='hidden' name='{campo}' value='{valor}'>"
        f"<button type='submit' class='btn btn-sm btn-danger-ghost'>{icono(icono_boton)}{texto_boton}</button>"
        f"</form>"
    )


def boton_editar(funcion, datos):
    atributos = " ".join(f"data-{k}='{esc(v)}'" for k, v in datos.items())
    return (
        f"<button type='button' class='btn btn-sm btn-ghost' {atributos} "
        f"onclick='{funcion}(this)'>{icono('editar')}Editar</button>"
    )


def fila_vacia(columnas, texto):
    return f"<tr><td colspan='{columnas}' class='empty-row'>{texto}</td></tr>"


def iniciales(nombre):
    partes = [p for p in (nombre or "").split() if p]
    return "".join(p[0] for p in partes[:2]).upper() or "M5"


# ---------------------------------------------------------------------------
# Dashboard (cada grafico sale de una consulta con GROUP BY)
# ---------------------------------------------------------------------------

def resumen_kpi(fila):
    ventas = int(fila["num_ventas"] or 0)
    ingresos = num(fila["ingresos"])
    return {
        "ventas": ventas,
        "ingresos": ingresos,
        "unidades": int(fila["unidades"] or 0),
        "ticket": round(ingresos / ventas, 2) if ventas else 0,
    }


def datos_dashboard(conn, clave_periodo, id_suc, nombre_suc):
    dias = dict((k, d) for k, _, d in PERIODOS)[clave_periodo]
    hoy = date.today()
    desde = hasta = desde_prev = None
    if dias:
        desde = datetime.combine(hoy - timedelta(days=dias - 1), datetime.min.time())
        hasta = datetime.combine(hoy + timedelta(days=1), datetime.min.time())
        desde_prev = desde - timedelta(days=dias)

    def filtro(d, h, suc, col_fecha="v.fecha_hora", col_suc="v.id_sucursal"):
        cond, params = [], []
        if d:
            cond.append(f"{col_fecha} >= %s")
            params.append(d)
        if h:
            cond.append(f"{col_fecha} < %s")
            params.append(h)
        if suc is not None:
            cond.append(f"{col_suc} = %s")
            params.append(suc)
        return cond, params

    sql = {}

    def ejecutar(nombre, plantilla, cond, params, **extra):
        texto = plantilla.format(filtro=" AND ".join(cond) or "1 = 1", **extra)
        sql[nombre] = sql_legible(texto, params)
        return consultar_bd(texto, params, conn)

    cond, params = filtro(desde, hasta, id_suc)

    kpi = resumen_kpi(ejecutar("kpi", SQL_DASH_KPI, cond, params)[0])
    kpi_prev = None
    if dias:
        cond_p, params_p = filtro(desde_prev, desde, id_suc)
        kpi_prev = resumen_kpi(
            consultar_bd(SQL_DASH_KPI.format(filtro=" AND ".join(cond_p)), params_p, conn)[0]
        )

    puntos = []
    if clave_periodo == "hoy":
        filas = ejecutar("serie", SQL_DASH_POR_HORA, cond, params)
        por_hora = {int(f["hora"]): f for f in filas}
        horas = list(por_hora) + [8, 21]
        for h in range(min(horas), max(horas) + 1):
            f = por_hora.get(h)
            puntos.append({
                "etiqueta": f"{h:02d}h",
                "detalle": f"{h:02d}:00 a {h:02d}:59",
                "ingresos": num(f["ingresos"]) if f else 0,
                "ventas": int(f["num_ventas"]) if f else 0,
            })
        tipo_serie = "hora"
    else:
        filas = ejecutar("serie", SQL_DASH_POR_DIA, cond, params)
        por_dia = {f["dia"]: f for f in filas}
        if dias:
            inicio = desde.date()
        else:
            inicio = min(por_dia) if por_dia else hoy
        fin = max([hoy] + list(por_dia))
        d = inicio
        while d <= fin:
            f = por_dia.get(d)
            puntos.append({
                "etiqueta": f"{d.day} {MESES[d.month - 1]}",
                "detalle": f"{DIAS_SEMANA[d.weekday()]} {d.day} de {MESES_LARGO[d.month - 1]}",
                "ingresos": num(f["ingresos"]) if f else 0,
                "ventas": int(f["num_ventas"]) if f else 0,
            })
            d += timedelta(days=1)
        tipo_serie = "dia"
        if len(puntos) > 62:
            # Rango muy largo: se agrupa por mes para que las columnas sigan siendo legibles
            por_mes = {}
            for dia_v, f in por_dia.items():
                clave = (dia_v.year, dia_v.month)
                acc = por_mes.setdefault(clave, {"ingresos": 0.0, "ventas": 0})
                acc["ingresos"] += num(f["ingresos"])
                acc["ventas"] += int(f["num_ventas"])
            puntos = []
            a, m = inicio.year, inicio.month
            while (a, m) <= (fin.year, fin.month):
                acc = por_mes.get((a, m), {"ingresos": 0.0, "ventas": 0})
                puntos.append({"etiqueta": f"{MESES[m - 1]} {str(a)[2:]}",
                               "detalle": f"{MESES_LARGO[m - 1]} de {a}",
                               "ingresos": acc["ingresos"], "ventas": acc["ventas"]})
                a, m = (a + 1, 1) if m == 12 else (a, m + 1)
            tipo_serie = "mes"

    por_metodo = {f["metodo_pago"]: f for f in ejecutar("pagos", SQL_DASH_PAGOS, cond, params)}
    pagos = [{
        "metodo": m,
        "ventas": int(por_metodo[m]["num_ventas"]) if m in por_metodo else 0,
        "ingresos": num(por_metodo[m]["ingresos"]) if m in por_metodo else 0,
    } for m in ("EFECTIVO", "QR")]

    top = [{"nombre": f["producto"], "unidades": int(f["unidades"]), "ingresos": num(f["ingresos"])}
           for f in ejecutar("top", SQL_DASH_TOP_PRODUCTOS, cond, params)]

    categorias = [{"nombre": f["categoria"], "unidades": int(f["unidades"]), "ingresos": num(f["ingresos"])}
                  for f in ejecutar("categorias", SQL_DASH_CATEGORIAS, cond, params)]

    empleados = [{"nombre": f["empleado"], "detalle": f["sucursal"],
                  "ventas": int(f["num_ventas"]), "ingresos": num(f["ingresos"])}
                 for f in ejecutar("empleados", SQL_DASH_EMPLEADOS, cond, params)]

    sucursales = []
    if id_suc is None:
        cond_f, params_f = filtro(desde, hasta, None)
        texto = SQL_DASH_SUCURSALES.format(filtro_join="".join(" AND " + c for c in cond_f))
        sql["sucursales"] = sql_legible(texto, params_f)
        sucursales = [{"nombre": f["sucursal"], "ventas": int(f["num_ventas"]), "ingresos": num(f["ingresos"])}
                      for f in consultar_bd(texto, params_f, conn)]

    texto = SQL_DASH_ALERTAS.format(filtro_suc=" AND sucursal = %s" if nombre_suc else "")
    params_a = [nombre_suc] if nombre_suc else []
    sql["alertas"] = sql_legible(texto, params_a)
    alertas = [{"sucursal": f["sucursal"], "producto": f["producto"], "stock": int(f["stock"]),
                "estado": f["estado_alerta"]}
               for f in consultar_bd(texto, params_a, conn)]

    cond_u, params_u = filtro(desde, hasta, nombre_suc, col_fecha="fecha_hora", col_suc="sucursal")
    ultimas = [{"id": f["id_venta"], "fecha": fecha_corta(f["fecha_hora"]), "sucursal": f["sucursal"],
                "cliente": f["cliente"], "metodo": f["metodo_pago"], "total": num(f["total_venta"])}
               for f in ejecutar("ultimas", SQL_DASH_ULTIMAS, cond_u, params_u)]

    if puntos:
        rango = f"Hoy, {hoy.day} de {MESES_LARGO[hoy.month - 1]}" if tipo_serie == "hora" else \
            f"{puntos[0]['etiqueta']} – {puntos[-1]['etiqueta']}"
    else:
        rango = ""

    return {
        "periodo": clave_periodo,
        "periodo_texto": dict((k, e) for k, e, _ in PERIODOS)[clave_periodo],
        "dias": dias,
        "sucursal": nombre_suc or "Todas las sucursales",
        "rango": rango,
        "kpi": kpi,
        "kpi_prev": kpi_prev,
        "serie": {"tipo": tipo_serie, "puntos": puntos},
        "pagos": pagos,
        "top": top,
        "categorias": categorias,
        "empleados": empleados,
        "sucursales": sucursales,
        "alertas": alertas,
        "ultimas": ultimas,
        "umbral_critico": UMBRAL_CRITICO,
        "umbral_medio": UMBRAL_MEDIO,
        "sql": sql,
    }


# ---------------------------------------------------------------------------
# Servidor HTTP
# ---------------------------------------------------------------------------

class Mr5Handler(AccesoWeb, http.server.SimpleHTTPRequestHandler):

    def do_GET(self):
        if not self.autorizar_get():
            return
        parsed_url = urllib.parse.urlparse(self.path)
        ruta = parsed_url.path

        if ruta == "/styles.css":
            self.servir_archivo_estatico("styles.css", "text/css; charset=utf-8")
            return

        if ruta == "/script.js":
            self.servir_archivo_estatico("script.js", "application/javascript; charset=utf-8")
            return

        if ruta not in ("/", "/index.html"):
            self.send_error(404, "Recurso no encontrado")
            return

        query_params = urllib.parse.parse_qs(parsed_url.query)
        self.renderizar_index({k: v[0] for k, v in query_params.items()})

    def servir_archivo_estatico(self, nombre_archivo, content_type):
        ruta_completa = os.path.join(BASE_DIR, nombre_archivo)
        if not os.path.exists(ruta_completa):
            self.send_error(404, f"Archivo no encontrado: {nombre_archivo}")
            return
        self.send_response(200)
        self.send_header("Content-type", content_type)
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        with open(ruta_completa, "rb") as f:
            self.wfile.write(f.read())

    def do_POST(self):
        if not self.autorizar_post():
            return
        content_length = int(self.headers.get("Content-Length", 0))
        post_body = self.rfile.read(content_length).decode("utf-8")
        form = urllib.parse.parse_qs(post_body)

        accion = form.get("accion", [""])[0]
        tab_retorno = form.get("tab_retorno", ["pos"])[0]
        msg_ok = ""
        msg_err = ""
        extra_redirect = {}

        try:
            if self.sesion["rol"] != "admin" and accion not in ACCIONES_VENDEDOR:
                tab_retorno = "pos"
                raise PermissionError(
                    "Acceso denegado: el rol Vendedor no puede realizar esta operación "
                    "(solo el Encargado de local o el Administrador)."
                )

            if accion == "iniciar_sesion":
                tipo_cuenta = form.get("tipo_cuenta", ["empleado"])[0]

                if tipo_cuenta == "admin":
                    usuario_ing = form.get("usuario_admin", [""])[0].strip()
                    clave_ing = form.get("clave_admin", [""])[0].strip()
                    if usuario_ing != ADMIN_USER or clave_ing != ADMIN_PASS:
                        raise PermissionError("Usuario o contraseña de Administrador incorrectos.")
                    self.sesion["rol"] = "admin"
                    self.sesion["id_empleado"] = None
                    tab_retorno = "dashboard"
                    msg_ok = "Sesión iniciada como Administrador (propietario)."
                else:
                    id_emp_sel = int(form.get("id_empleado_login", [0])[0])
                    clave_emp = form.get("clave_empleado", [""])[0].strip()
                    if clave_emp != EMPLEADO_PASS:
                        raise PermissionError("Contraseña de personal incorrecta.")
                    emp_rows = consultar_bd(
                        "SELECT id_empleado, nombre, cargo FROM EMPLEADO WHERE id_empleado = %s;",
                        (id_emp_sel,)
                    )
                    if not emp_rows:
                        raise ValueError("El empleado seleccionado no existe.")
                    emp = emp_rows[0]
                    # El Encargado de local tiene permisos de Administrador (seccion 11.3)
                    self.sesion["rol"] = "admin" if es_cargo_admin(emp["cargo"]) else "vendedor"
                    self.sesion["id_empleado"] = emp["id_empleado"]
                    tab_retorno = "dashboard" if self.sesion["rol"] == "admin" else "pos"
                    permiso = "acceso de Encargado" if self.sesion["rol"] == "admin" else "acceso de Vendedor"
                    msg_ok = f"Turno iniciado por {emp['nombre']} ({emp['cargo']}, {permiso})."

            elif accion == "registrar_venta":
                if self.sesion["rol"] == "vendedor":
                    emp_info = consultar_bd(
                        "SELECT id_empleado, id_sucursal FROM EMPLEADO WHERE id_empleado = %s;",
                        (self.sesion["id_empleado"],)
                    )
                    if not emp_info:
                        raise ValueError("Empleado de turno no valido.")
                    id_empleado = emp_info[0]["id_empleado"]
                    id_sucursal = emp_info[0]["id_sucursal"]
                else:
                    id_sucursal = int(form.get("id_sucursal", [0])[0])
                    id_empleado = int(form.get("id_empleado", [0])[0])

                id_cliente = int(form.get("id_cliente", [0])[0])
                metodo_pago = form.get("metodo_pago", [""])[0]

                productos_ids = form.get("id_producto[]", [])
                cantidades = form.get("cantidad[]", [])
                items = [(int(p), int(c)) for p, c in zip(productos_ids, cantidades) if p and c]

                id_venta = registrar_venta_transaccional(
                    id_sucursal, id_empleado, id_cliente, metodo_pago, items
                )
                msg_ok = (f"Venta #{id_venta} registrada (COMMIT): se guardó la venta, "
                          f"su detalle y se descontó el stock.")
                extra_redirect["recibo"] = id_venta

            elif accion == "eliminar_venta":
                id_venta = int(form.get("id_venta", [0])[0])
                anular_venta_transaccional(id_venta)
                msg_ok = f"Venta #{id_venta} anulada y stock devuelto al inventario."

            elif accion == "reponer_stock":
                id_sucursal = int(form.get("id_sucursal", [0])[0])
                id_producto = int(form.get("id_producto", [0])[0])
                cantidad = int(form.get("cantidad", [0])[0])
                if cantidad <= 0:
                    raise ValueError("La cantidad a reponer debe ser mayor a cero.")
                ejecutar_dml(
                    """
                    INSERT INTO INVENTARIO (id_sucursal, id_producto, stock)
                    VALUES (%s, %s, %s)
                    ON DUPLICATE KEY UPDATE stock = stock + VALUES(stock);
                    """,
                    (id_sucursal, id_producto, cantidad)
                )
                msg_ok = f"Stock actualizado: se agregaron {cantidad} unidades."

            elif accion == "nuevo_producto":
                id_prov = int(form.get("id_proveedor", [0])[0])
                id_cat = int(form.get("id_categoria", [0])[0])
                codigo = form.get("codigo_barras", [""])[0]
                nombre = form.get("nombre", [""])[0]
                precio = float(form.get("precio", [0])[0])
                if not nombre.strip():
                    raise ValueError("El nombre del producto es obligatorio.")
                if precio <= 0:
                    raise ValueError("El precio debe ser mayor a cero.")
                # Stock inicial opcional por sucursal: campos stock_inicial_<id_sucursal>
                stock_inicial = {}
                for clave, valores in form.items():
                    if clave.startswith("stock_inicial_") and valores[0].strip():
                        cantidad = int(valores[0])
                        if cantidad < 0:
                            raise ValueError("El stock inicial no puede ser negativo.")
                        stock_inicial[int(clave[len("stock_inicial_"):])] = cantidad
                id_prod = crear_producto_con_inventario_inicial(id_prov, id_cat, codigo, nombre, precio, stock_inicial)
                total_inicial = sum(stock_inicial.values())
                detalle_stock = (f"{total_inicial} unidades repartidas entre las sucursales" if total_inicial
                                 else "stock inicial 0 en cada sucursal")
                msg_ok = f"Producto '{nombre.strip()}' registrado con ID #{id_prod} ({detalle_stock})."

            elif accion == "actualizar_precio":
                id_prod = int(form.get("id_producto", [0])[0])
                nuevo_precio = float(form.get("nuevo_precio", [0])[0])
                if nuevo_precio <= 0:
                    raise ValueError("El precio debe ser mayor a cero.")
                ejecutar_dml(
                    "UPDATE PRODUCTO SET precio = %s WHERE id_producto = %s;",
                    (nuevo_precio, id_prod)
                )
                msg_ok = f"Precio actualizado a Bs {nuevo_precio:.2f}."

            elif accion == "editar_producto":
                id_prod = int(form.get("id_producto", [0])[0])
                nombre = form.get("nombre", [""])[0].strip()
                codigo = form.get("codigo_barras", [""])[0].strip() or None
                precio = float(form.get("precio", [0])[0])
                id_cat = int(form.get("id_categoria", [0])[0])
                id_prov = int(form.get("id_proveedor", [0])[0])
                if not nombre or precio <= 0:
                    raise ValueError("Nombre y precio mayor a cero son obligatorios.")
                ejecutar_dml(
                    """
                    UPDATE PRODUCTO
                    SET nombre = %s, codigo_barras = %s, precio = %s, id_categoria = %s, id_proveedor = %s
                    WHERE id_producto = %s;
                    """,
                    (nombre, codigo, precio, id_cat, id_prov, id_prod)
                )
                msg_ok = f"Producto #{id_prod} actualizado correctamente."

            elif accion == "eliminar_producto":
                id_prod = int(form.get("id_producto", [0])[0])
                eliminar_producto_transaccional(id_prod)
                msg_ok = f"Producto #{id_prod} eliminado del catálogo."

            elif accion == "nuevo_cliente":
                nombre = form.get("nombre", [""])[0].strip()
                if not nombre:
                    raise ValueError("El nombre del cliente es obligatorio.")
                nuevo_id = ejecutar_dml("INSERT INTO CLIENTE (nombre) VALUES (%s);", (nombre,))
                msg_ok = f"Cliente '{nombre}' registrado con ID #{nuevo_id}."
                extra_redirect["cliente"] = nuevo_id

            elif accion == "editar_cliente":
                id_cli = int(form.get("id_cliente", [0])[0])
                nombre = form.get("nombre", [""])[0].strip()
                if not nombre:
                    raise ValueError("El nombre del cliente es obligatorio.")
                ejecutar_dml("UPDATE CLIENTE SET nombre = %s WHERE id_cliente = %s;", (nombre, id_cli))
                msg_ok = f"Cliente #{id_cli} actualizado a '{nombre}'."

            elif accion == "eliminar_cliente":
                id_cli = int(form.get("id_cliente", [0])[0])
                ejecutar_dml("DELETE FROM CLIENTE WHERE id_cliente = %s;", (id_cli,))
                msg_ok = f"Cliente #{id_cli} eliminado."

            elif accion == "nueva_sucursal":
                nombre = form.get("nombre", [""])[0].strip()
                direccion = form.get("direccion", [""])[0].strip()
                telefono = form.get("telefono", [""])[0].strip()
                nuevo_id = ejecutar_dml(
                    "INSERT INTO SUCURSAL (nombre, direccion, telefono) VALUES (%s, %s, %s);",
                    (nombre, direccion, telefono)
                )
                msg_ok = f"Sucursal '{nombre}' registrada con ID #{nuevo_id}."

            elif accion == "editar_sucursal":
                id_suc = int(form.get("id_sucursal", [0])[0])
                nombre = form.get("nombre", [""])[0].strip()
                direccion = form.get("direccion", [""])[0].strip()
                telefono = form.get("telefono", [""])[0].strip()
                ejecutar_dml(
                    "UPDATE SUCURSAL SET nombre = %s, direccion = %s, telefono = %s WHERE id_sucursal = %s;",
                    (nombre, direccion, telefono, id_suc)
                )
                msg_ok = f"Sucursal #{id_suc} actualizada."

            elif accion == "eliminar_sucursal":
                id_suc = int(form.get("id_sucursal", [0])[0])
                eliminar_sucursal_transaccional(id_suc)
                msg_ok = f"Sucursal #{id_suc} eliminada."

            elif accion == "nuevo_empleado":
                id_suc = int(form.get("id_sucursal", [0])[0])
                nombre = form.get("nombre", [""])[0].strip()
                cargo = form.get("cargo", [""])[0].strip()
                nuevo_id = ejecutar_dml(
                    "INSERT INTO EMPLEADO (id_sucursal, nombre, cargo) VALUES (%s, %s, %s);",
                    (id_suc, nombre, cargo)
                )
                msg_ok = f"Empleado '{nombre}' registrado con ID #{nuevo_id}."

            elif accion == "editar_empleado":
                id_emp = int(form.get("id_empleado", [0])[0])
                id_suc = int(form.get("id_sucursal", [0])[0])
                nombre = form.get("nombre", [""])[0].strip()
                cargo = form.get("cargo", [""])[0].strip()
                ejecutar_dml(
                    "UPDATE EMPLEADO SET nombre = %s, cargo = %s, id_sucursal = %s WHERE id_empleado = %s;",
                    (nombre, cargo, id_suc, id_emp)
                )
                msg_ok = f"Empleado #{id_emp} actualizado."

            elif accion == "eliminar_empleado":
                id_emp = int(form.get("id_empleado", [0])[0])
                ejecutar_dml("DELETE FROM EMPLEADO WHERE id_empleado = %s;", (id_emp,))
                msg_ok = f"Empleado #{id_emp} eliminado."

            elif accion == "nuevo_proveedor":
                nombre = form.get("nombre", [""])[0].strip()
                telefono = form.get("telefono", [""])[0].strip()
                nuevo_id = ejecutar_dml(
                    "INSERT INTO PROVEEDOR (nombre, telefono) VALUES (%s, %s);",
                    (nombre, telefono)
                )
                msg_ok = f"Proveedor '{nombre}' registrado con ID #{nuevo_id}."

            elif accion == "editar_proveedor":
                id_prov = int(form.get("id_proveedor", [0])[0])
                nombre = form.get("nombre", [""])[0].strip()
                telefono = form.get("telefono", [""])[0].strip()
                ejecutar_dml(
                    "UPDATE PROVEEDOR SET nombre = %s, telefono = %s WHERE id_proveedor = %s;",
                    (nombre, telefono, id_prov)
                )
                msg_ok = f"Proveedor #{id_prov} actualizado."

            elif accion == "eliminar_proveedor":
                id_prov = int(form.get("id_proveedor", [0])[0])
                ejecutar_dml("DELETE FROM PROVEEDOR WHERE id_proveedor = %s;", (id_prov,))
                msg_ok = f"Proveedor #{id_prov} eliminado."

            elif accion == "nueva_categoria":
                nombre = form.get("nombre", [""])[0].strip()
                descripcion = form.get("descripcion", [""])[0].strip()
                nuevo_id = ejecutar_dml(
                    "INSERT INTO CATEGORIA (nombre, descripcion) VALUES (%s, %s);",
                    (nombre, descripcion)
                )
                msg_ok = f"Categoría '{nombre}' registrada con ID #{nuevo_id}."

            elif accion == "editar_categoria":
                id_cat = int(form.get("id_categoria", [0])[0])
                nombre = form.get("nombre", [""])[0].strip()
                descripcion = form.get("descripcion", [""])[0].strip()
                ejecutar_dml(
                    "UPDATE CATEGORIA SET nombre = %s, descripcion = %s WHERE id_categoria = %s;",
                    (nombre, descripcion, id_cat)
                )
                msg_ok = f"Categoría #{id_cat} actualizada."

            elif accion == "eliminar_categoria":
                id_cat = int(form.get("id_categoria", [0])[0])
                ejecutar_dml("DELETE FROM CATEGORIA WHERE id_categoria = %s;", (id_cat,))
                msg_ok = f"Categoría #{id_cat} eliminada."

        except Exception as e:
            if accion == "registrar_venta":
                msg_err = (f"Venta no registrada: {traducir_error(e)} "
                           f"La transacción se revirtió (ROLLBACK) y el inventario no cambió.")
            else:
                msg_err = f"No se pudo completar la operación: {traducir_error(e)}"

        params_redirect = {"tab": tab_retorno}
        if msg_ok:
            params_redirect["ok"] = msg_ok
            params_redirect.update(extra_redirect)
        if msg_err:
            params_redirect["err"] = msg_err

        self.send_response(303)
        self.send_header("Location", "/?" + urllib.parse.urlencode(params_redirect))
        self.end_headers()

    def renderizar_index(self, qp):
        ruta_html = os.path.join(BASE_DIR, "index.html")
        if not os.path.exists(ruta_html):
            self.send_error(500, "No se encontro el archivo index.html")
            return

        with open(ruta_html, "r", encoding="utf-8") as f:
            plantilla = f.read()

        rol_activo = self.sesion["rol"]
        tabs_permitidas = TABS_POR_ROL[rol_activo]
        tab_activa = qp.get("tab", tabs_permitidas[0])
        if tab_activa not in tabs_permitidas:
            tab_activa = tabs_permitidas[0]

        filtro_sucursal = qp.get("sucursal", "TODAS")
        filtro_alerta = qp.get("alerta", "TODAS")
        d_per = qp.get("d_per", "todo")
        if d_per not in [p[0] for p in PERIODOS]:
            d_per = "todo"
        d_suc_txt = qp.get("d_suc", "TODAS")

        conn = None
        error_bd_html = ""
        try:
            conn = obtener_conexion()

            def q(sql, params=None):
                return consultar_bd(sql, params, conn)

            sucursales = q("SELECT * FROM SUCURSAL ORDER BY id_sucursal;")
            proveedores = q("SELECT * FROM PROVEEDOR ORDER BY id_proveedor;")
            categorias = q("SELECT * FROM CATEGORIA ORDER BY id_categoria;")
            clientes = q("SELECT * FROM CLIENTE ORDER BY id_cliente DESC;")
            empleados = q(
                """
                SELECT e.id_empleado, e.id_sucursal, e.nombre, e.cargo, s.nombre AS sucursal_nombre
                FROM EMPLEADO e
                INNER JOIN SUCURSAL s ON e.id_sucursal = s.id_sucursal
                ORDER BY e.id_empleado;
                """
            )
            productos = q(
                """
                SELECT p.*, c.nombre AS categoria_nombre, pr.nombre AS proveedor_nombre
                FROM PRODUCTO p
                INNER JOIN CATEGORIA c ON p.id_categoria = c.id_categoria
                INNER JOIN PROVEEDOR pr ON p.id_proveedor = pr.id_proveedor
                ORDER BY p.nombre;
                """
            )
            stock_base = q("SELECT id_sucursal, id_producto, stock FROM INVENTARIO;")

            emp_actual = None
            if self.sesion["id_empleado"] is not None:
                emp_actual = next((e for e in empleados if e["id_empleado"] == self.sesion["id_empleado"]), None)
            if rol_activo == "vendedor" and not emp_actual and empleados:
                emp_actual = empleados[0]
                self.sesion["id_empleado"] = emp_actual["id_empleado"]

            stats_prod = q(SQL_STATS_PRODUCTO)[0]
            stats_sucursal = q(SQL_RENDIMIENTO_SUCURSAL)

            sql_inv = "SELECT * FROM V_INVENTARIO_DETALLADO WHERE 1=1"
            params_inv = []
            if filtro_sucursal != "TODAS":
                sql_inv += " AND sucursal = %s"
                params_inv.append(filtro_sucursal)
            if filtro_alerta != "TODAS":
                sql_inv += " AND estado_alerta = %s"
                params_inv.append(filtro_alerta)
            sql_inv += " ORDER BY sucursal, producto;"
            inventario = q(sql_inv, params_inv)

            # El vendedor solo ve sus propias ventas (no ve las ganancias globales)
            if rol_activo == "vendedor" and emp_actual:
                where_ventas = "WHERE id_venta IN (SELECT id_venta FROM VENTA WHERE id_empleado = %s)"
                where_detalle = "WHERE v.id_empleado = %s"
                params_scope = (emp_actual["id_empleado"],)
            else:
                where_ventas = where_detalle = ""
                params_scope = ()
            ventas = q(SQL_RESUMEN_VENTAS.format(where=where_ventas), params_scope)
            detalles_recibos = q(SQL_DETALLE_VENTAS.format(where=where_detalle), params_scope)

            sin_venta = q(SQL_SIN_VENTA)
            ranking_cte = q(SQL_RANKING_CTE)

            dashboard = {}
            if rol_activo == "admin":
                id_suc_dash = None
                nombre_suc_dash = None
                for s in sucursales:
                    if str(s["id_sucursal"]) == d_suc_txt:
                        id_suc_dash = s["id_sucursal"]
                        nombre_suc_dash = s["nombre"]
                if id_suc_dash is None:
                    d_suc_txt = "TODAS"
                dashboard = datos_dashboard(conn, d_per, id_suc_dash, nombre_suc_dash)
        except Exception as e:
            sucursales, proveedores, categorias, clientes, empleados, productos = [], [], [], [], [], []
            stock_base, inventario, ventas, detalles_recibos, sin_venta, ranking_cte = [], [], [], [], [], []
            stats_sucursal = []
            stats_prod = {"total_productos": 0, "precio_promedio": 0, "producto_mas_barato": 0, "producto_mas_caro": 0}
            emp_actual = None
            dashboard = {}
            sql_inv = "SELECT * FROM V_INVENTARIO_DETALLADO;"
            params_inv = []
            error_bd_html = (f'<div class="toast toast-error" data-persist="1"><strong>Error de base de datos</strong>'
                             f'<span>{esc(traducir_error(e))}</span></div>')
        finally:
            if conn is not None:
                conn.close()

        # --- Sesion -----------------------------------------------------------
        if rol_activo == "admin" and not emp_actual:
            etiqueta_rol = "Administrador"
            clase_badge_rol = "role-admin"
            nombre_sesion = "Administrador Mr. 5"
            detalle_sesion = "Propietario · Acceso total"
        elif rol_activo == "admin":
            etiqueta_rol = "Encargado"
            clase_badge_rol = "role-admin"
            nombre_sesion = emp_actual["nombre"]
            detalle_sesion = f"{emp_actual['cargo']} · {emp_actual['sucursal_nombre']}"
        else:
            etiqueta_rol = "Vendedor"
            clase_badge_rol = "role-emp"
            nombre_sesion = emp_actual["nombre"] if emp_actual else "Empleado"
            cargo_s = emp_actual["cargo"] if emp_actual else "Ventas"
            suc_s = emp_actual["sucursal_nombre"] if emp_actual else "Sucursal"
            detalle_sesion = f"{cargo_s} · {suc_s}"

        notificaciones = error_bd_html
        if qp.get("ok"):
            notificaciones += f'<div class="toast toast-success"><span>{esc(qp["ok"])}</span></div>'
        if qp.get("err"):
            notificaciones += f'<div class="toast toast-error"><span>{esc(qp["err"])}</span></div>'

        # --- Opciones de formularios ------------------------------------------
        op_sucursal = "".join(
            f'<option value="{s["id_sucursal"]}">{esc(s["nombre"])}</option>' for s in sucursales
        )
        op_empleado_login = "".join(
            f'<option value="{e["id_empleado"]}" {"selected" if self.sesion["id_empleado"] == e["id_empleado"] else ""}>'
            f'{esc(e["nombre"])} · {esc(e["cargo"])} ({esc(e["sucursal_nombre"])})</option>'
            for e in empleados
        )
        op_cliente = "".join(
            f'<option value="{c["id_cliente"]}">{esc(c["nombre"])} (#{c["id_cliente"]})</option>' for c in clientes
        )
        op_producto = "".join(
            f'<option value="{p["id_producto"]}" data-precio="{p["precio"]}">{esc(p["nombre"])} · Bs {p["precio"]}</option>'
            for p in productos
        )
        op_proveedor = "".join(
            f'<option value="{pr["id_proveedor"]}">{esc(pr["nombre"])}</option>' for pr in proveedores
        )
        op_categoria = "".join(
            f'<option value="{cat["id_categoria"]}">{esc(cat["nombre"])}</option>' for cat in categorias
        )
        op_filtro_suc = '<option value="TODAS">Todas las sucursales</option>' + "".join(
            f'<option value="{esc(s["nombre"])}" {"selected" if filtro_sucursal == s["nombre"] else ""}>{esc(s["nombre"])}</option>'
            for s in sucursales
        )
        estados = [("TODAS", "Todos los estados"), ("STOCK CRÍTICO", "Stock crítico"),
                   ("STOCK MEDIO", "Stock medio"), ("ABASTECIDO", "Abastecido")]
        op_filtro_alerta = "".join(
            f'<option value="{v}" {"selected" if filtro_alerta == v else ""}>{t}</option>' for v, t in estados
        )

        op_dash_suc = f'<option value="TODAS" {"selected" if d_suc_txt == "TODAS" else ""}>Todas las sucursales</option>' + "".join(
            f'<option value="{s["id_sucursal"]}" {"selected" if d_suc_txt == str(s["id_sucursal"]) else ""}>{esc(s["nombre"])}</option>'
            for s in sucursales
        )
        botones_periodo = "".join(
            f"<a class='seg-btn{' active' if k == d_per else ''}' "
            f"href='{esc('/?' + urllib.parse.urlencode({'tab': 'dashboard', 'd_per': k, 'd_suc': d_suc_txt}))}'>{etiqueta}</a>"
            for k, etiqueta, _ in PERIODOS
        )

        # --- Recibos (JSON para el ticket) ------------------------------------
        recibos_por_venta = {}
        for d in detalles_recibos:
            vid = d["id_venta"]
            if vid not in recibos_por_venta:
                recibos_por_venta[vid] = {
                    "id_venta": vid,
                    "fecha_hora": fecha_corta(d["fecha_hora"]),
                    "sucursal": d["sucursal"],
                    "empleado": d["empleado"],
                    "cliente": d["cliente"],
                    "metodo_pago": d["metodo_pago"],
                    "items": [],
                    "unidades": 0,
                    "total": 0.0
                }
            recibos_por_venta[vid]["items"].append({
                "producto": d["producto"],
                "cantidad": int(d["cantidad"]),
                "precio_unitario": float(d["precio_unitario"]),
                "subtotal": float(d["subtotal"])
            })
            recibos_por_venta[vid]["unidades"] += int(d["cantidad"])
            recibos_por_venta[vid]["total"] += float(d["subtotal"])

        # --- Filas de tablas ---------------------------------------------------
        es_admin = rol_activo == "admin"

        filas_ventas = []
        for r in ventas:
            unidades = recibos_por_venta.get(r["id_venta"], {}).get("unidades", 0)
            texto_busqueda = f"#{r['id_venta']} {r['cliente']} {r['empleado']} {r['sucursal']}".lower()
            anular = form_eliminar(
                "eliminar_venta", "id_venta", r["id_venta"], "ventas",
                f"¿Anular la venta #{r['id_venta']}? Se devolverá el stock al inventario y se borrará su detalle.",
                "Anular", "anular"
            ) if es_admin else ""
            filas_ventas.append(
                f"<tr data-id='{r['id_venta']}' data-fecha='{fecha_iso(r['fecha_hora'])}' "
                f"data-suc='{esc(r['sucursal'])}' data-pago='{esc(r['metodo_pago'])}' "
                f"data-total='{num(r['total_venta'])}' data-texto='{esc(texto_busqueda)}'>"
                f"<td><span class='id-chip'>#{r['id_venta']}</span></td>"
                f"<td class='nowrap'>{fecha_corta(r['fecha_hora'])}</td>"
                f"<td>{esc(r['sucursal'])}</td>"
                f"<td>{esc(r['empleado'])}</td>"
                f"<td><strong>{esc(r['cliente'])}</strong></td>"
                f"<td>{badge_pago(r['metodo_pago'])}</td>"
                f"<td class='num'>{unidades}</td>"
                f"<td class='num'><strong>{bs(r['total_venta'])}</strong></td>"
                f"<td class='acciones'>"
                f"<button type='button' class='btn btn-sm btn-ghost' onclick='verNotaVenta({r['id_venta']})'>{icono('recibo')}Recibo</button>"
                f"{anular}</td></tr>"
            )
        filas_ventas_html = "".join(filas_ventas) or fila_vacia(9, "Todavía no hay ventas registradas.")

        filas_inv = "".join(
            f"<tr data-suc='{esc(r['sucursal'])}' data-producto='{esc(r['producto'])}' data-codigo='{esc(r['codigo_barras'] or '')}'>"
            f"<td><div class='cell-title'>{esc(r['producto'])}</div>"
            f"<div class='cell-sub mono'>{esc(r['codigo_barras'] or 'Sin código')}</div></td>"
            f"<td>{esc(r['sucursal'])}</td>"
            f"<td>{esc(r['categoria'])}</td>"
            f"<td class='muted'>{esc(r['proveedor'])}</td>"
            f"<td class='num'>{bs(r['precio'])}</td>"
            f"<td>{celda_stock(int(r['stock']))}</td>"
            f"<td>{badge_estado(r['estado_alerta'])}</td>"
            f"<td class='acciones admin-only'><button type='button' class='btn btn-sm btn-ghost' "
            f"onclick='abrirReponerDesdeFila(this)'>{icono('mas')}Reponer</button></td></tr>"
            for r in inventario
        ) or fila_vacia(8, "Sin registros para este filtro.")

        inv_unidades = sum(int(r["stock"]) for r in inventario)
        inv_criticos = sum(1 for r in inventario if r["estado_alerta"] == "STOCK CRÍTICO")
        inv_medios = sum(1 for r in inventario if r["estado_alerta"] == "STOCK MEDIO")

        filas_catalogo_prod = "".join(
            f"<tr><td><span class='id-chip'>#{p['id_producto']}</span></td>"
            f"<td><div class='cell-title'>{esc(p['nombre'])}</div>"
            f"<div class='cell-sub mono'>{esc(p['codigo_barras'] or 'Sin código')}</div></td>"
            f"<td>{esc(p['categoria_nombre'])}</td>"
            f"<td class='muted'>{esc(p['proveedor_nombre'])}</td>"
            f"<td class='num'><strong>{bs(p['precio'])}</strong></td>"
            f"<td class='acciones'>"
            + boton_editar("abrirModalProducto", {
                "id": p["id_producto"], "nombre": p["nombre"], "codigo": p["codigo_barras"] or "",
                "precio": p["precio"], "cat": p["id_categoria"], "prov": p["id_proveedor"]})
            + form_eliminar("eliminar_producto", "id_producto", p["id_producto"], "inventario",
                            f"¿Eliminar el producto '{p['nombre']}'? Solo es posible si no tiene ventas.")
            + "</td></tr>"
            for p in productos
        ) or fila_vacia(6, "No hay productos registrados.")

        filas_rendimiento_suc = "".join(
            f"<tr><td><strong>{esc(s['sucursal'])}</strong></td>"
            f"<td class='num'>{s['cantidad_ventas']}</td>"
            f"<td class='num'><strong>{bs(s['total_recaudado'])}</strong></td></tr>"
            for s in stats_sucursal
        ) or fila_vacia(3, "Sin sucursales.")

        filas_recibos = "".join(
            f"<tr><td><span class='id-chip'>#{r['id_venta']}</span></td>"
            f"<td class='nowrap'>{fecha_corta(r['fecha_hora'])}</td>"
            f"<td>{esc(r['sucursal'])}</td>"
            f"<td>{esc(r['empleado'])}</td>"
            f"<td>{esc(r['cliente'])}</td>"
            f"<td><strong>{esc(r['producto'])}</strong></td>"
            f"<td class='num'>{r['cantidad']}</td>"
            f"<td class='num'>{bs(r['precio_unitario'])}</td>"
            f"<td class='num'><strong>{bs(r['subtotal'])}</strong></td>"
            f"<td>{badge_pago(r['metodo_pago'])}</td></tr>"
            for r in detalles_recibos
        ) or fila_vacia(10, "Sin ventas registradas.")

        filas_sin = "".join(
            f"<tr><td><span class='id-chip'>#{r['id_producto']}</span></td>"
            f"<td class='mono'>{esc(r['codigo_barras'] or 'Sin código')}</td>"
            f"<td><strong>{esc(r['nombre'])}</strong></td>"
            f"<td class='num'>{bs(r['precio'])}</td></tr>"
            for r in sin_venta
        ) or fila_vacia(4, "Todos los productos tienen ventas registradas.")

        filas_cte = "".join(
            f"<tr><td><span class='rank rank-{min(int(r['ranking_mayor_venta']), 4)}'>{r['ranking_mayor_venta']}</span></td>"
            f"<td><span class='id-chip'>#{r['id_venta']}</span></td>"
            f"<td><strong>{esc(r['cliente'])}</strong></td>"
            f"<td class='nowrap'>{fecha_corta(r['fecha_hora'])}</td>"
            f"<td class='num'>{bs(r['monto_venta'])}</td>"
            f"<td class='num'><strong>{bs(r['acumulado_cliente'])}</strong></td></tr>"
            for r in ranking_cte
        ) or fila_vacia(6, "Sin ventas registradas.")

        filas_sucursales = "".join(
            f"<tr><td><span class='id-chip'>#{s['id_sucursal']}</span></td><td><strong>{esc(s['nombre'])}</strong></td>"
            f"<td>{esc(s['direccion'])}</td><td class='mono'>{esc(s['telefono'])}</td>"
            f"<td class='acciones'>"
            + boton_editar("abrirModalSucursal", {
                "id": s["id_sucursal"], "nombre": s["nombre"],
                "direccion": s["direccion"], "telefono": s["telefono"]})
            + form_eliminar("eliminar_sucursal", "id_sucursal", s["id_sucursal"], "entidades",
                            f"¿Eliminar la sucursal '{s['nombre']}'? Se bloqueará si tiene empleados, ventas o stock.")
            + "</td></tr>"
            for s in sucursales
        ) or fila_vacia(5, "No hay sucursales.")

        filas_empleados = "".join(
            f"<tr><td><span class='id-chip'>#{e['id_empleado']}</span></td>"
            f"<td><div class='person'><span class='avatar-sm'>{esc(iniciales(e['nombre']))}</span><strong>{esc(e['nombre'])}</strong></div></td>"
            f"<td>{esc(e['cargo'])} "
            f"{'<span class=\"tag tag-admin\">Encargado</span>' if es_cargo_admin(e['cargo']) else '<span class=\"tag\">Vendedor</span>'}</td>"
            f"<td>{esc(e['sucursal_nombre'])}</td>"
            f"<td class='acciones'>"
            + boton_editar("abrirModalEmpleado", {
                "id": e["id_empleado"], "nombre": e["nombre"], "cargo": e["cargo"], "sucursal": e["id_sucursal"]})
            + form_eliminar("eliminar_empleado", "id_empleado", e["id_empleado"], "entidades",
                            f"¿Eliminar al empleado '{e['nombre']}'? Se bloqueará si tiene ventas registradas.")
            + "</td></tr>"
            for e in empleados
        ) or fila_vacia(5, "No hay empleados.")

        filas_clientes = "".join(
            f"<tr><td><span class='id-chip'>#{c['id_cliente']}</span></td>"
            f"<td><div class='person'><span class='avatar-sm'>{esc(iniciales(c['nombre']))}</span><strong>{esc(c['nombre'])}</strong></div></td>"
            f"<td class='acciones'>"
            + boton_editar("abrirModalCliente", {"id": c["id_cliente"], "nombre": c["nombre"]})
            + form_eliminar("eliminar_cliente", "id_cliente", c["id_cliente"], "entidades",
                            f"¿Eliminar al cliente '{c['nombre']}'? Se bloqueará si tiene compras registradas.")
            + "</td></tr>"
            for c in clientes
        ) or fila_vacia(3, "No hay clientes.")

        filas_proveedores = "".join(
            f"<tr><td><span class='id-chip'>#{pr['id_proveedor']}</span></td><td><strong>{esc(pr['nombre'])}</strong></td>"
            f"<td class='mono'>{esc(pr['telefono'])}</td>"
            f"<td class='acciones'>"
            + boton_editar("abrirModalProveedor", {
                "id": pr["id_proveedor"], "nombre": pr["nombre"], "telefono": pr["telefono"]})
            + form_eliminar("eliminar_proveedor", "id_proveedor", pr["id_proveedor"], "entidades",
                            f"¿Eliminar al proveedor '{pr['nombre']}'? Se bloqueará si tiene productos.")
            + "</td></tr>"
            for pr in proveedores
        ) or fila_vacia(4, "No hay proveedores.")

        filas_categorias = "".join(
            f"<tr><td><span class='id-chip'>#{cat['id_categoria']}</span></td><td><strong>{esc(cat['nombre'])}</strong></td>"
            f"<td class='muted'>{esc(cat['descripcion'])}</td>"
            f"<td class='acciones'>"
            + boton_editar("abrirModalCategoria", {
                "id": cat["id_categoria"], "nombre": cat["nombre"], "descripcion": cat["descripcion"]})
            + form_eliminar("eliminar_categoria", "id_categoria", cat["id_categoria"], "entidades",
                            f"¿Eliminar la categoría '{cat['nombre']}'? Se bloqueará si tiene productos.")
            + "</td></tr>"
            for cat in categorias
        ) or fila_vacia(4, "No hay categorías.")

        if not es_admin:
            # Lo que no corresponde al Vendedor ni siquiera se envia al navegador
            filas_catalogo_prod = filas_rendimiento_suc = filas_recibos = filas_sin = filas_cte = ""
            filas_sucursales = filas_empleados = filas_clientes = filas_proveedores = filas_categorias = ""

        # --- Datos para el punto de venta (JSON) -------------------------------
        stock_por_producto = {}
        for fila in stock_base:
            stock_por_producto.setdefault(fila["id_producto"], {})[str(fila["id_sucursal"])] = int(fila["stock"])

        datos_app = {
            "rol": rol_activo,
            "id_empleado": emp_actual["id_empleado"] if emp_actual else None,
            "id_sucursal": emp_actual["id_sucursal"] if emp_actual else None,
            "umbral_critico": UMBRAL_CRITICO,
            "umbral_medio": UMBRAL_MEDIO,
            "sucursales": [{"id": s["id_sucursal"], "nombre": s["nombre"], "direccion": s["direccion"],
                            "telefono": s["telefono"]} for s in sucursales],
            "empleados": [{"id": e["id_empleado"], "nombre": e["nombre"], "cargo": e["cargo"],
                           "id_sucursal": e["id_sucursal"]} for e in empleados],
            "categorias": [{"id": c["id_categoria"], "nombre": c["nombre"]} for c in categorias],
            "productos": [{
                "id": p["id_producto"], "nombre": p["nombre"], "codigo": p["codigo_barras"] or "",
                "precio": num(p["precio"]), "id_categoria": p["id_categoria"],
                "categoria": p["categoria_nombre"], "stock": stock_por_producto.get(p["id_producto"], {}),
            } for p in productos],
        }

        if es_admin:
            ventas_subtitulo = f"Todas las sucursales · {len(ventas)} ventas registradas"
        else:
            ventas_subtitulo = "Solo se muestran tus ventas (rol Vendedor)"

        reemplazos = {
            "{{NOTIFICACIONES}}": notificaciones,
            "{{ROL_ACTIVO}}": esc(rol_activo),
            "{{ETIQUETA_ROL}}": etiqueta_rol,
            "{{CLASE_BADGE_ROL}}": clase_badge_rol,
            "{{NOMBRE_SESION}}": esc(nombre_sesion),
            "{{DETALLE_SESION}}": esc(detalle_sesion),
            "{{INICIALES_SESION}}": esc(iniciales(nombre_sesion if emp_actual else "Mr 5")),
            "{{TAB_ACTIVA}}": esc(tab_activa),
            "{{RECIBO_AUTO}}": esc(qp.get("recibo", "")),
            "{{CLIENTE_NUEVO}}": esc(qp.get("cliente", "")),
            "{{KPI_TOTAL_PROD}}": str(stats_prod["total_productos"]),
            "{{KPI_PRECIO_PROM}}": bs(stats_prod["precio_promedio"]),
            "{{KPI_PRECIO_MIN}}": bs(stats_prod["producto_mas_barato"]),
            "{{KPI_PRECIO_MAX}}": bs(stats_prod["producto_mas_caro"]),
            "{{INV_REGISTROS}}": str(len(inventario)),
            "{{INV_UNIDADES}}": f"{inv_unidades:,}",
            "{{INV_CRITICOS}}": str(inv_criticos),
            "{{INV_MEDIOS}}": str(inv_medios),
            "{{N_SUCURSALES}}": str(len(sucursales)),
            "{{N_EMPLEADOS}}": str(len(empleados)),
            "{{N_CLIENTES}}": str(len(clientes)),
            "{{N_PROVEEDORES}}": str(len(proveedores)),
            "{{N_CATEGORIAS}}": str(len(categorias)),
            "{{N_PRODUCTOS}}": str(len(productos)),
            "{{VENTAS_SUBTITULO}}": esc(ventas_subtitulo),
            "{{OPCIONES_SUCURSAL}}": op_sucursal,
            "{{OPCIONES_EMPLEADO_LOGIN}}": op_empleado_login,
            "{{OPCIONES_CLIENTE}}": op_cliente,
            "{{OPCIONES_PRODUCTO}}": op_producto,
            "{{OPCIONES_PROVEEDOR}}": op_proveedor,
            "{{OPCIONES_CATEGORIA}}": op_categoria,
            "{{OPCIONES_FILTRO_SUC}}": op_filtro_suc,
            "{{OPCIONES_FILTRO_ALERTA}}": op_filtro_alerta,
            "{{OPCIONES_DASH_SUC}}": op_dash_suc,
            "{{BOTONES_PERIODO}}": botones_periodo,
            "{{D_PER}}": esc(d_per),
            "{{FILAS_RENDIMIENTO_SUC}}": filas_rendimiento_suc,
            "{{FILAS_INVENTARIO}}": filas_inv,
            "{{FILAS_CATALOGO_PROD}}": filas_catalogo_prod,
            "{{FILAS_VENTAS}}": filas_ventas_html,
            "{{FILAS_RECIBOS}}": filas_recibos,
            "{{FILAS_SIN_VENTA}}": filas_sin,
            "{{FILAS_CTE}}": filas_cte,
            "{{FILAS_SUCURSALES}}": filas_sucursales,
            "{{FILAS_EMPLEADOS}}": filas_empleados,
            "{{FILAS_CLIENTES}}": filas_clientes,
            "{{FILAS_PROVEEDORES}}": filas_proveedores,
            "{{FILAS_CATEGORIAS}}": filas_categorias,
            "{{SQL_STATS}}": esc(sql_legible(SQL_STATS_PRODUCTO)),
            "{{SQL_RENDIMIENTO}}": esc(sql_legible(SQL_RENDIMIENTO_SUCURSAL)),
            "{{SQL_DETALLE}}": esc(sql_legible(SQL_DETALLE_VENTAS.format(where=""))),
            "{{SQL_SIN_VENTA}}": esc(sql_legible(SQL_SIN_VENTA)),
            "{{SQL_CTE}}": esc(sql_legible(SQL_RANKING_CTE)),
            "{{SQL_INVENTARIO}}": esc(sql_legible(sql_inv, params_inv)),
            "{{JSON_APP}}": json_para_html(datos_app),
            "{{JSON_DASHBOARD}}": json_para_html(dashboard),
            "{{JSON_RECIBOS}}": json_para_html(recibos_por_venta),
        }

        for clave, valor in reemplazos.items():
            plantilla = plantilla.replace(clave, valor)

        self.send_response(200)
        self.send_header("Content-type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(self.proteger_formularios(plantilla).encode("utf-8"))


class ServidorMr5(socketserver.ThreadingTCPServer):
    # Un hilo por petición: dos pestañas pueden cobrar a la vez y MySQL
    # resuelve la concurrencia con SELECT ... FOR UPDATE.
    daemon_threads = True
    # En Windows SO_REUSEADDR deja que dos servidores abran el mismo puerto
    # sin error; ahí se desactiva para que un segundo arranque avise.
    allow_reuse_address = os.name != "nt"


if __name__ == "__main__":
    try:
        httpd = ServidorMr5((HOST, PORT), Mr5Handler)
    except OSError:
        print(f"El puerto {PORT} ya está en uso: cierra el otro servidor (Ctrl+C en su terminal) y vuelve a intentarlo.")
        raise SystemExit(1)
    with httpd:
        print(f"Servidor activo en http://localhost:{PORT}  (Ctrl+C para detener)")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nServidor detenido.")
