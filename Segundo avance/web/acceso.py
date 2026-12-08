"""Acceso privado para la demostración web, sesiones independientes y formularios protegidos."""
import html
import io
import re
import secrets
import threading
import time
from http.cookies import SimpleCookie
from urllib.parse import parse_qs, urlparse
from configuracion import ADMIN_USER, ADMIN_PASS, COOKIE_SECURE

SESIONES = {}
INTENTOS = {}
CERROJO = threading.RLock()
DURACION = 8 * 60 * 60

class AccesoWeb:
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('Referrer-Policy', 'same-origin')
        super().end_headers()

    def cargar_sesion(self):
        cookies = SimpleCookie()
        try:
            cookies.load(self.headers.get('Cookie', ''))
            token = cookies['mr5_session'].value if 'mr5_session' in cookies else ''
        except Exception:
            return False
        with CERROJO:
            ahora = time.time()
            for key in list(SESIONES):
                if SESIONES[key]['vence'] < ahora:
                    del SESIONES[key]
            self.sesion = SESIONES.get(token)
        self.token_sesion = token
        return self.sesion is not None

    def cookie(self, token, borrar=False):
        valor = f'mr5_session={token}; Path=/; HttpOnly; SameSite=Strict; Max-Age={0 if borrar else DURACION}'
        if COOKIE_SECURE:
            valor += '; Secure'
        self.send_header('Set-Cookie', valor)

    def login(self, mensaje='', estado=200):
        self.send_response(estado)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.end_headers()
        pagina = """<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
        <title>Ingresar · Mr. 5</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#eef3f2;color:#193c34;font:16px system-ui}main{background:white;padding:40px;border-radius:20px;width:min(360px,80vw);box-shadow:0 16px 60px #193c3415}label{display:block;margin-top:18px}input,button{box-sizing:border-box;width:100%;padding:12px;margin-top:8px;border:1px solid #aabfb7;border-radius:8px;font:inherit}button{background:#176b52;color:white;cursor:pointer}p{line-height:1.5}</style>
        <main><h1>Mr. 5</h1><p>Inventario y ventas de tus sucursales.</p><form method="post" action="/ingresar"><label>Usuario<input name="usuario" autocomplete="username" required></label><label>Contraseña<input type="password" name="clave" autocomplete="current-password" required></label><button>Ingresar</button></form><p>MENSAJE</p></main></html>"""
        self.wfile.write(pagina.replace('MENSAJE', html.escape(mensaje)).encode())

    def autorizar_get(self):
        if self.cargar_sesion():
            return True
        self.login()
        return False

    def autorizar_post(self):
        origen = self.headers.get('Origin')
        if origen and urlparse(origen).netloc != self.headers.get('Host'):
            self.send_error(403, 'Origen no permitido')
            return False
        if self.headers.get('Sec-Fetch-Site') == 'cross-site':
            self.send_error(403)
            return False
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if not 0 < length <= 1048576:
                raise ValueError()
            body = self.rfile.read(length)
            form = parse_qs(body.decode('utf-8'))
        except (ValueError, UnicodeError):
            self.send_error(400, 'Formulario no valido')
            return False
        ruta = urlparse(self.path).path
        if ruta == '/ingresar':
            ip = self.client_address[0]
            now = time.time()
            with CERROJO:
                for key in list(INTENTOS):
                    if INTENTOS[key][1] < now - 300:
                        del INTENTOS[key]
                veces, inicio = INTENTOS.get(ip, (0, now))
                if veces >= 10:
                    self.login('Espera cinco minutos antes de volver a intentar.', 429)
                    return False
                INTENTOS[ip] = (veces + 1, inicio)
            usuario = form.get('usuario', [''])[0]
            clave = form.get('clave', [''])[0]
            if secrets.compare_digest(usuario.encode(), ADMIN_USER.encode()) and secrets.compare_digest(clave.encode(), ADMIN_PASS.encode()):
                token = secrets.token_urlsafe(32)
                with CERROJO:
                    INTENTOS.pop(ip, None)
                    SESIONES[token] = {'rol': 'admin', 'id_empleado': None, 'csrf': secrets.token_urlsafe(32), 'vence': now + DURACION}
                self.send_response(303)
                self.cookie(token)
                self.send_header('Location', '/')
                self.end_headers()
            else:
                self.login('Usuario o contraseña incorrectos.', 401)
            return False
        if not self.cargar_sesion():
            self.login('Inicia sesión para continuar.', 401)
            return False
        if not secrets.compare_digest(form.get('csrf', [''])[0], self.sesion['csrf']):
            self.send_error(403, 'Actualiza la pagina antes de enviar el formulario')
            return False
        if ruta == '/salir':
            with CERROJO:
                SESIONES.pop(self.token_sesion, None)
            self.send_response(303)
            self.cookie('', borrar=True)
            self.send_header('Location', '/')
            self.end_headers()
            return False
        if ruta != '/':
            self.send_error(404)
            return False
        self.rfile = io.BytesIO(body)
        return True

    def proteger_formularios(self, pagina):
        campo = '<input type="hidden" name="csrf" value="' + self.sesion['csrf'] + '">'
        return re.sub(r'(<form\b[^>]*>)', lambda m: m.group(1) + campo, pagina, flags=re.I)
