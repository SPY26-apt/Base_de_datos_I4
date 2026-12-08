import os
from pathlib import Path

# Las variables del alojamiento tienen prioridad sobre el archivo local.
archivo = Path(__file__).with_name('.env')
if archivo.exists():
    for linea in archivo.read_text(encoding='utf-8-sig').splitlines():
        if linea.strip() and not linea.lstrip().startswith('#') and '=' in linea:
            clave, valor = linea.split('=', 1)
            os.environ.setdefault(clave.strip(), valor.strip())

DB_CONFIG = {
    'host': os.getenv('DB_HOST', '127.0.0.1'),
    'port': int(os.getenv('DB_PORT', '3306')),
    'user': os.getenv('DB_USER', 'mr5_app'),
    'password': os.getenv('DB_PASSWORD', ''),
    'database': os.getenv('DB_NAME', 'mr5'),
    'connection_timeout': 10,
}
if os.getenv('DB_SSL_CA'):
    DB_CONFIG.update(ssl_ca=os.environ['DB_SSL_CA'], ssl_verify_cert=True, ssl_verify_identity=True)
PORT = int(os.getenv('PORT', os.getenv('MR5_PUERTO', '8081')))
HOST = os.getenv('MR5_HOST', '127.0.0.1')
ADMIN_USER = os.getenv('MR5_ADMIN_USER', 'admin')
ADMIN_PASS = os.getenv('MR5_ADMIN_PASSWORD', '')
EMPLEADO_PASS = os.getenv('MR5_EMPLEADO_PASSWORD', '')
if len(ADMIN_PASS) < 12 or len(EMPLEADO_PASS) < 12:
    raise RuntimeError('Configura contraseñas de al menos 12 caracteres en .env; consulta README.md.')
COOKIE_SECURE = os.getenv('MR5_COOKIE_SECURE', '0') == '1'
