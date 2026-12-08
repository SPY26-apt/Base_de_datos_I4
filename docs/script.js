/* ==========================================================================
   Mr. 5 · Inventario y ventas — lógica del navegador
   Todo el HTML dinámico se arma con nodos del DOM y textContent, así ningún
   dato de la base puede inyectar etiquetas en la página.
   ========================================================================== */
'use strict';

const $ = (sel, raiz = document) => raiz.querySelector(sel);
const $$ = (sel, raiz = document) => Array.from(raiz.querySelectorAll(sel));

function leerJson(id, porDefecto) {
    const nodo = document.getElementById(id);
    const texto = nodo ? nodo.textContent.trim() : '';
    if (!texto || texto.startsWith('{{')) return porDefecto;
    try {
        return JSON.parse(texto);
    } catch (err) {
        console.warn('No se pudo leer ' + id, err);
        return porDefecto;
    }
}

const APP = leerJson('datos-app', {});
const DASH = leerJson('datos-dashboard', {});
const DATOS_RECIBOS = leerJson('datos-recibos-json', {});
const ROL = document.body.dataset.rol === 'vendedor' ? 'vendedor' : 'admin';
const UMBRAL_CRITICO = Number(APP.umbral_critico ?? 6);
const UMBRAL_MEDIO = Number(APP.umbral_medio ?? 15);
const MOVIMIENTO_REDUCIDO = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Animación de inicio: solo la primera vez que se abre el sistema en la pestaña (lo decide el <head>).
// En las demás cargas (filtros, guardar, cobrar) todo aparece al instante, sin contadores.
const INICIO = document.documentElement.hasAttribute('data-inicio') && !MOVIMIENTO_REDUCIDO;

/* ---------------------------- Formato ---------------------------- */
const fmt2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtEntero = new Intl.NumberFormat('en-US');

function bs(valor) {
    return 'Bs ' + fmt2.format(Number(valor) || 0);
}

function plural(n, uno, varios) {
    return fmtEntero.format(n) + ' ' + (n === 1 ? uno : varios);
}

function normalizar(texto) {
    return String(texto || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function formatearFecha(valor) {
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(String(valor || ''));
    if (!m) return String(valor || '');
    return `${m[3]}/${m[2]}/${m[1]}` + (m[4] ? ` ${m[4]}:${m[5]}` : '');
}

function nivelStock(stock) {
    if (stock <= UMBRAL_CRITICO) return 'critico';
    if (stock <= UMBRAL_MEDIO) return 'medio';
    return 'ok';
}

/* ---------------------------- DOM ---------------------------- */
function el(tag, attrs, ...hijos) {
    const nodo = document.createElement(tag);
    aplicarAtributos(nodo, attrs);
    agregarHijos(nodo, hijos);
    return nodo;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
function svgEl(tag, attrs, ...hijos) {
    const nodo = document.createElementNS(SVG_NS, tag);
    aplicarAtributos(nodo, attrs);
    agregarHijos(nodo, hijos);
    return nodo;
}

function aplicarAtributos(nodo, attrs) {
    if (!attrs) return;
    for (const [k, v] of Object.entries(attrs)) {
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') nodo.setAttribute('class', v);
        else if (k === 'text') nodo.textContent = v;
        else if (k === 'style') nodo.style.cssText = v;
        else if (k.startsWith('on') && typeof v === 'function') nodo.addEventListener(k.slice(2), v);
        else nodo.setAttribute(k, v === true ? '' : v);
    }
}

function agregarHijos(nodo, hijos) {
    for (const h of hijos.flat(Infinity)) {
        if (h === null || h === undefined || h === false) continue;
        nodo.append(h instanceof Node ? h : document.createTextNode(String(h)));
    }
}

// Iconos fijos del sistema (texto constante, nunca datos de la base)
const ICONOS = {
    critico: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>',
    medio: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    ok: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    subir: '<path d="M7 17 17 7M9 7h8v8"/>',
    bajar: '<path d="m7 7 10 10M17 9v8H9"/>',
    igual: '<path d="M5 12h14"/>',
    carrito: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 11.6a2 2 0 0 0 2 1.4h7.6a2 2 0 0 0 1.9-1.5L21 7H6"/>',
    eliminar: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/>',
    caja: '<path d="M21 8 12 3 3 8v8l9 5 9-5Z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
    mas: '<path d="M12 5v14M5 12h14"/>',
    buscar: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    dinero: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 10v4M18 10v4"/>',
    recibo: '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2Z"/><path d="M9 8h6M9 12h6"/>',
    etiqueta: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
};

function icono(nombre, clase = 'ico') {
    const s = svgEl('svg', { class: clase, viewBox: '0 0 24 24', 'aria-hidden': 'true' });
    s.innerHTML = ICONOS[nombre] || '';
    return s;
}

const ETIQUETA_NIVEL = { critico: 'Crítico', medio: 'Medio', ok: 'Abastecido' };
function badgeEstado(nivel) {
    return el('span', { class: 'status status-' + nivel }, icono(nivel), ETIQUETA_NIVEL[nivel]);
}

function vacio(texto, nombreIcono) {
    return el('div', { class: 'chart-empty' },
        el('div', null, nombreIcono ? icono(nombreIcono, 'ico') : null, el('div', null, texto)));
}

/* ---------------------------- Almacenamiento ---------------------------- */
const guardar = {
    leer(clave, porDefecto = null) {
        try {
            const v = sessionStorage.getItem(clave);
            return v === null ? porDefecto : JSON.parse(v);
        } catch (e) { return porDefecto; }
    },
    escribir(clave, valor) {
        try { sessionStorage.setItem(clave, JSON.stringify(valor)); } catch (e) { /* sin almacenamiento */ }
    },
    borrar(clave) {
        try { sessionStorage.removeItem(clave); } catch (e) { /* sin almacenamiento */ }
    },
};

/* ==========================================================================
   Navegación por pestañas
   ========================================================================== */
const TABS = {
    dashboard: ['Dashboard', 'Resumen del negocio con los datos de esta demostración'],
    pos: ['Punto de venta', 'Cada cobro guarda la venta y actualiza el inventario de este navegador'],
    ventas: ['Ventas', 'Historial de notas de venta guardadas en este navegador'],
    inventario: ['Inventario', 'Existencias por sucursal · vista V_INVENTARIO_DETALLADO'],
    entidades: ['Registros', 'Sucursales, empleados, clientes, proveedores y categorías'],
    analitica: ['Reportes SQL', 'Consultas de la Fase II: JOIN, GROUP BY, subconsultas, CTE y funciones de ventana'],
};
const TABS_VENDEDOR = ['pos', 'ventas', 'inventario'];

function cambiarTab(tab, { alCargar = false } = {}) {
    if (!TABS[tab]) tab = ROL === 'vendedor' ? 'pos' : 'dashboard';
    if (ROL === 'vendedor' && !TABS_VENDEDOR.includes(tab)) tab = 'pos';

    $$('.tab').forEach(s => s.classList.toggle('active', s.id === 'tab-' + tab));
    $$('.nav-item').forEach(b => {
        const activo = b.dataset.tab === tab;
        b.classList.toggle('active', activo);
        if (activo) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });

    $('#titulo-tab').textContent = TABS[tab][0];
    $('#subtitulo-tab').textContent = TABS[tab][1];
    document.title = TABS[tab][0] + ' · Mr. 5';
    document.body.dataset.activeTab = tab;
    cerrarMenuMovil();

    try {
        const url = new URL(location.href);
        url.searchParams.set('tab', tab);
        ['ok', 'err', 'recibo', 'cliente', 'intro'].forEach(k => url.searchParams.delete(k));
        history.replaceState(null, '', url);
    } catch (e) { /* sin history API */ }

    // La pestaña ya es visible: leer su ancho fuerza el layout y la serie se dibuja al instante
    if (tab === 'dashboard') renderSerie();
    // Al recargar la página (filtros, formularios) no se anima: solo al cambiar de pestaña o en el inicio
    if (!alCargar || INICIO) animarEntradaTab($('#tab-' + tab));
    if (tab === 'pos' && ESCRITORIO.matches && !hayModalAbierto()) {
        setTimeout(() => $('#pos-buscar')?.focus({ preventScroll: true }), 40);
    }
}

// Las tarjetas de la pestaña entran escalonadas, de arriba hacia abajo (rápido; más lento en el inicio).
// El punto de venta se deja quieto al cambiar de pestaña: es la pantalla de trabajo.
const GRUPOS_ENTRADA = '.kpi-row, .kpi-grid, .dash-grid, .report-grid';
function animarEntradaTab(seccion) {
    if (MOVIMIENTO_REDUCIDO || !seccion || (seccion.id === 'tab-pos' && !INICIO)) return;
    const piezas = $$(`:scope > *, ${GRUPOS_ENTRADA.split(', ').map(g => `:scope ${g} > *`).join(', ')}`, seccion)
        .filter(n => !n.matches(GRUPOS_ENTRADA) && !n.hidden && !n.matches('.sub-panel:not(.active)'));
    piezas.forEach((n, i) => {
        n.classList.remove('pieza-entra');
        n.style.setProperty('--i', Math.min(i, 10));
    });
    void seccion.offsetWidth;   // reinicia la animación si se vuelve a la misma pestaña
    piezas.forEach(n => n.classList.add('pieza-entra'));
    clearTimeout(seccion._entrada);
    seccion._entrada = setTimeout(() => piezas.forEach(n => n.classList.remove('pieza-entra')), INICIO ? 2000 : 800);
}

function iniciarNavegacion() {
    $$('.nav-item[data-tab]').forEach(b => b.addEventListener('click', () => cambiarTab(b.dataset.tab)));

    // Fecha del día en la barra superior
    const hoy = new Date().toLocaleDateString('es-BO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    $('#fecha-hoy').textContent = hoy.charAt(0).toUpperCase() + hoy.slice(1);

    // Tema claro / oscuro (se guarda para la próxima visita)
    $('#btn-tema').addEventListener('click', () => {
        const raiz = document.documentElement;
        const oscuro = raiz.dataset.theme === 'dark';
        if (oscuro) raiz.removeAttribute('data-theme'); else raiz.dataset.theme = 'dark';
        try { localStorage.setItem('mr5_tema', oscuro ? 'light' : 'dark'); } catch (e) { /* nada */ }
    });

    // Menú del usuario
    const btnUsuario = $('#btn-usuario');
    const menu = $('#menu-usuario');
    btnUsuario.addEventListener('click', e => {
        e.stopPropagation();
        const abierto = !menu.classList.contains('open');
        cerrarMenuUsuario();
        menu.classList.toggle('open', abierto);
        btnUsuario.setAttribute('aria-expanded', String(abierto));
    });

    // Menú "+ Nuevo": accesos directos para registrar desde cualquier pestaña
    const btnCrear = $('#btn-crear');
    const listaCrear = $('#lista-crear');
    btnCrear.addEventListener('click', e => {
        e.stopPropagation();
        const abierto = !listaCrear.classList.contains('open');
        cerrarMenuUsuario();
        listaCrear.classList.toggle('open', abierto);
        btnCrear.setAttribute('aria-expanded', String(abierto));
    });
    listaCrear.addEventListener('click', () => cerrarMenuUsuario());

    // Menú lateral: en escritorio se oculta / muestra (y se recuerda); en pantallas chicas es un cajón
    $$('.sidebar .nav > *').forEach((n, i) => n.style.setProperty('--i', i + 1));
    $('#btn-menu').addEventListener('click', e => {
        e.stopPropagation();
        if (ESCRITORIO.matches) {
            const raiz = document.documentElement;
            const ocultar = raiz.dataset.nav !== 'colapsada';
            if (ocultar) raiz.dataset.nav = 'colapsada'; else { delete raiz.dataset.nav; animarEntradaMenu(); }
            try { localStorage.setItem('mr5_nav', ocultar ? 'colapsada' : 'abierta'); } catch (err) { /* nada */ }
        } else {
            if ($('#app').classList.toggle('nav-open')) animarEntradaMenu();
        }
        actualizarBotonMenu();
    });
    ESCRITORIO.addEventListener('change', () => { cerrarMenuMovil(); actualizarBotonMenu(); });
    actualizarBotonMenu();

    document.addEventListener('click', e => {
        if (!e.target.closest('.user-menu')) cerrarMenuUsuario();
        if ($('#app').classList.contains('nav-open') && !e.target.closest('.sidebar')) cerrarMenuMovil();
    });
}

const ESCRITORIO = window.matchMedia('(min-width: 961px)');

function menuVisible() {
    return ESCRITORIO.matches ? document.documentElement.dataset.nav !== 'colapsada' : $('#app').classList.contains('nav-open');
}

function actualizarBotonMenu() {
    const btn = $('#btn-menu');
    const visible = menuVisible();
    const texto = visible ? (ESCRITORIO.matches ? 'Ocultar menú lateral' : 'Cerrar menú') : 'Mostrar menú lateral';
    btn.setAttribute('aria-expanded', String(visible));
    btn.setAttribute('aria-label', texto);
    btn.title = texto;
}

function cerrarMenuMovil() {
    $('#app').classList.remove('nav-open');
    actualizarBotonMenu();
}

// Los botones del menú entran escalonados cada vez que el panel vuelve a aparecer
function animarEntradaMenu() {
    const sidebar = $('#sidebar');
    sidebar.classList.remove('entrando');
    void sidebar.offsetWidth;          // reinicia la animación si se pulsa seguido
    sidebar.classList.add('entrando');
    clearTimeout(animarEntradaMenu.t);
    animarEntradaMenu.t = setTimeout(() => sidebar.classList.remove('entrando'), 900);
}

function cerrarMenuUsuario() {
    $('#menu-usuario').classList.remove('open');
    $('#btn-usuario').setAttribute('aria-expanded', 'false');
    $('#lista-crear').classList.remove('open');
    $('#btn-crear').setAttribute('aria-expanded', 'false');
}

/* ==========================================================================
   Notificaciones (toasts)
   ========================================================================== */
function prepararToast(t) {
    if (t.dataset.listo) return;
    t.dataset.listo = '1';
    const tipo = t.classList.contains('toast-error') ? 'error' : t.classList.contains('toast-success') ? 'ok' : 'info';
    t.setAttribute('role', tipo === 'error' ? 'alert' : 'status');

    const contenido = el('div');
    while (t.firstChild) contenido.append(t.firstChild);
    const nombreIcono = tipo === 'error' ? 'critico' : tipo === 'ok' ? 'ok' : 'info';
    t.append(
        icono(nombreIcono, 'ico toast-ico'),
        contenido,
        el('button', { type: 'button', class: 'toast-close', 'aria-label': 'Cerrar aviso', onclick: () => cerrarToast(t) }, '×')
    );
    if (!t.dataset.persist) setTimeout(() => cerrarToast(t), tipo === 'error' ? 9000 : 5500);
}

function cerrarToast(t) {
    if (!t.isConnected || t.classList.contains('saliendo')) return;
    t.classList.add('saliendo');
    setTimeout(() => t.remove(), 260);
}

function toast(texto, tipo = 'info', titulo = '') {
    const clase = tipo === 'ok' ? 'toast-success' : tipo === 'error' ? 'toast-error' : 'toast-info';
    const t = el('div', { class: 'toast ' + clase }, titulo ? el('strong', null, titulo) : null, el('span', null, texto));
    $('#toasts').append(t);
    prepararToast(t);
}

/* ==========================================================================
   Modales
   ========================================================================== */
const AL_ABRIR = {};
let focoPrevio = null;

function hayModalAbierto() {
    return $$('.modal.open').length > 0;
}

function abrirModal(id) {
    const m = document.getElementById(id);
    if (!m) return;
    cerrarMenuUsuario();
    if (!hayModalAbierto()) focoPrevio = document.activeElement;
    if (AL_ABRIR[id]) AL_ABRIR[id](m);
    m.classList.add('open');
    m.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    setTimeout(() => {
        const destino = m.querySelector('[data-autofocus]')
            || m.querySelector('.modal-body input:not([type=hidden]):not([disabled]), .modal-body select')
            || m.querySelector('.btn-primary, .btn');
        destino?.focus();
    }, 40);
}

function cerrarModal(m) {
    if (typeof m === 'string') m = document.getElementById(m);
    if (!m || !m.classList.contains('open')) return;
    m.classList.remove('open');
    m.setAttribute('aria-hidden', 'true');
    if (m.id === 'modal-recibo') document.body.classList.remove('imprimiendo-ticket');
    if (!hayModalAbierto()) {
        document.body.style.overflow = '';
        if (focoPrevio && focoPrevio.isConnected) focoPrevio.focus({ preventScroll: true });
        focoPrevio = null;
    }
}

function iniciarModales() {
    document.addEventListener('click', e => {
        const cerrar = e.target.closest('[data-close]');
        if (cerrar) { cerrarModal(cerrar.closest('.modal')); return; }
        if (e.target.classList && e.target.classList.contains('modal')) cerrarModal(e.target);
    });

    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        const abiertos = $$('.modal.open');
        if (abiertos.length) { cerrarModal(abiertos[abiertos.length - 1]); return; }
        cerrarMenuUsuario();
        cerrarMenuMovil();
    });

    // Confirmación antes de eliminar / anular (formularios con data-confirm)
    let formPendiente = null;
    document.addEventListener('submit', e => {
        const f = e.target;
        if (!f.matches('form[data-confirm]') || f.dataset.confirmado) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        formPendiente = f;
        const boton = f.querySelector('[type=submit]');
        const accion = boton ? boton.textContent.trim() : 'Continuar';
        $('#confirm-titulo').textContent = accion === 'Anular' ? '¿Anular esta venta?' : '¿Eliminar este registro?';
        $('#confirm-texto').textContent = f.dataset.confirm;
        $('#confirm-ok').textContent = 'Sí, ' + accion.toLowerCase();
        abrirModal('modal-confirm');
    }, true);

    $('#confirm-ok').addEventListener('click', () => {
        if (!formPendiente) return;
        const f = formPendiente;
        formPendiente = null;
        f.dataset.confirmado = '1';
        cerrarModal('modal-confirm');
        if (f.requestSubmit) f.requestSubmit(); else f.submit();
    });

    // Estado "procesando" en el botón al enviar cualquier formulario POST
    document.addEventListener('submit', e => {
        if (e.defaultPrevented) return;
        const f = e.target;
        if ((f.getAttribute('method') || 'get').toLowerCase() !== 'post') return;
        const boton = e.submitter || f.querySelector('[type=submit]');
        if (boton) {
            boton.classList.add('is-loading');
            setTimeout(() => { boton.disabled = true; }, 0);
        }
    });

    // Al volver con el botón "atrás" el navegador puede restaurar botones deshabilitados
    window.addEventListener('pageshow', ev => {
        if (!ev.persisted) return;
        $$('.is-loading').forEach(b => { b.classList.remove('is-loading'); b.disabled = false; });
        $$('form[data-confirmado]').forEach(f => delete f.dataset.confirmado);
        actualizarPago();
    });

    // Al iniciar sesión con otra cuenta se descarta el carrito del turno anterior
    $('#modal-sesion form').addEventListener('submit', () => guardar.borrar('mr5_carrito'));
}

/* ----------------------------- Inicio de sesión ----------------------------- */
function seleccionarTipoLogin(tipo) {
    const admin = tipo === 'admin';
    $('#input-tipo-cuenta').value = admin ? 'admin' : 'empleado';
    $('#btn-tipo-admin').classList.toggle('active', admin);
    $('#btn-tipo-emp').classList.toggle('active', !admin);
    $('#btn-tipo-admin').setAttribute('aria-pressed', String(admin));
    $('#btn-tipo-emp').setAttribute('aria-pressed', String(!admin));
    $('#panel-login-admin').hidden = !admin;
    $('#panel-login-emp').hidden = admin;
    const foco = admin ? $('#panel-login-admin input') : $('#panel-login-emp input[type=password]');
    setTimeout(() => foco?.focus(), 30);
}

function abrirModalSesion() {
    seleccionarTipoLogin('empleado');
    abrirModal('modal-sesion');
}

/* ----------------------------- Modales de edición ----------------------------- */
function campo(etiqueta, control) {
    return el('label', { class: 'field' }, el('span', null, etiqueta), control);
}

function entrada(nombre, valor, extra = {}) {
    const input = el('input', Object.assign({ type: 'text', name: nombre, class: 'input' }, extra));
    input.value = valor ?? '';
    return input;
}

function selectDesdePlantilla(nombre, idPlantilla, valor) {
    const s = el('select', { name: nombre, required: true });
    s.innerHTML = document.getElementById(idPlantilla).innerHTML;
    s.value = String(valor ?? '');
    return s;
}

function configurarModalEditar(titulo, sub, accion, tab, idNombre, idValor, campos) {
    $('#modal-editar-titulo').textContent = titulo;
    $('#modal-editar-sub').textContent = sub;
    $('#edit-accion').value = accion;
    $('#edit-tab').value = tab;
    const idInput = $('#edit-id-input');
    idInput.name = idNombre;
    idInput.value = idValor;
    $('#edit-campos').replaceChildren(...campos);
    abrirModal('modal-editar');
}

function abrirModalProducto(btn) {
    const d = btn.dataset;
    configurarModalEditar(
        'Editar producto #' + d.id, 'UPDATE PRODUCTO … WHERE id_producto = ' + d.id,
        'editar_producto', 'inventario', 'id_producto', d.id,
        [
            campo('Nombre del producto', entrada('nombre', d.nombre, { required: true, maxlength: 100 })),
            el('div', { class: 'grid-2' },
                campo('Código de barras', entrada('codigo_barras', d.codigo, { maxlength: 50, placeholder: 'Opcional' })),
                campo('Precio (Bs)', entrada('precio', d.precio, { type: 'number', min: '0.01', step: '0.01', required: true }))),
            el('div', { class: 'grid-2' },
                campo('Categoría', selectDesdePlantilla('id_categoria', 'template-opciones-categoria', d.cat)),
                campo('Proveedor', selectDesdePlantilla('id_proveedor', 'template-opciones-proveedor', d.prov))),
        ]
    );
}

function abrirModalSucursal(btn) {
    const d = btn.dataset;
    configurarModalEditar(
        'Editar sucursal #' + d.id, 'UPDATE SUCURSAL … WHERE id_sucursal = ' + d.id,
        'editar_sucursal', 'entidades', 'id_sucursal', d.id,
        [
            campo('Nombre', entrada('nombre', d.nombre, { required: true, maxlength: 100 })),
            campo('Dirección', entrada('direccion', d.direccion, { required: true, maxlength: 150 })),
            campo('Teléfono', entrada('telefono', d.telefono, { required: true, maxlength: 20, inputmode: 'tel' })),
        ]
    );
}

function abrirModalEmpleado(btn) {
    const d = btn.dataset;
    configurarModalEditar(
        'Editar empleado #' + d.id, 'UPDATE EMPLEADO … WHERE id_empleado = ' + d.id,
        'editar_empleado', 'entidades', 'id_empleado', d.id,
        [
            campo('Nombre completo', entrada('nombre', d.nombre, { required: true, maxlength: 100 })),
            el('div', { class: 'grid-2' },
                campo('Cargo', entrada('cargo', d.cargo, { required: true, maxlength: 50, list: 'lista-cargos' })),
                campo('Sucursal', selectDesdePlantilla('id_sucursal', 'template-opciones-sucursal', d.sucursal))),
            el('div', { class: 'hint-box' }, icono('info'),
                el('span', null, 'El cargo define el rol: Encargado o Administrador tiene acceso total; Vendedor solo caja e inventario.')),
        ]
    );
}

function abrirModalCliente(btn) {
    const d = btn.dataset;
    configurarModalEditar(
        'Editar cliente #' + d.id, 'UPDATE CLIENTE … WHERE id_cliente = ' + d.id,
        'editar_cliente', 'entidades', 'id_cliente', d.id,
        [campo('Nombre o razón social', entrada('nombre', d.nombre, { required: true, maxlength: 100 }))]
    );
}

function abrirModalProveedor(btn) {
    const d = btn.dataset;
    configurarModalEditar(
        'Editar proveedor #' + d.id, 'UPDATE PROVEEDOR … WHERE id_proveedor = ' + d.id,
        'editar_proveedor', 'entidades', 'id_proveedor', d.id,
        [
            campo('Nombre', entrada('nombre', d.nombre, { required: true, maxlength: 100 })),
            campo('Teléfono', entrada('telefono', d.telefono, { required: true, maxlength: 20, inputmode: 'tel' })),
        ]
    );
}

function abrirModalCategoria(btn) {
    const d = btn.dataset;
    configurarModalEditar(
        'Editar categoría #' + d.id, 'UPDATE CATEGORIA … WHERE id_categoria = ' + d.id,
        'editar_categoria', 'entidades', 'id_categoria', d.id,
        [
            campo('Nombre', entrada('nombre', d.nombre, { required: true, maxlength: 50 })),
            campo('Descripción', entrada('descripcion', d.descripcion, { required: true, maxlength: 150 })),
        ]
    );
}

/* ----------------------------- Reponer stock / precio ----------------------------- */
const productoPorId = new Map((APP.productos || []).map(p => [Number(p.id), p]));
const sucursalPorId = new Map((APP.sucursales || []).map(s => [Number(s.id), s]));

function stockEn(producto, idSucursal) {
    return Number((producto && producto.stock || {})[String(idSucursal)] || 0);
}

function actualizarReponer() {
    const p = productoPorId.get(Number($('#reponer-producto').value));
    const s = sucursalPorId.get(Number($('#reponer-sucursal').value));
    const destino = $('#reponer-actual');
    if (!p || !s) { destino.replaceChildren(); destino.hidden = true; return; }
    const stock = stockEn(p, s.id);
    destino.hidden = false;
    destino.replaceChildren(
        badgeEstado(nivelStock(stock)),
        el('span', null, 'Stock actual de ', el('b', null, p.nombre), ' en ', el('b', null, s.nombre), ': ',
            el('b', null, plural(stock, 'unidad', 'unidades')))
    );
}

function abrirReponerDesdeFila(btn) {
    const fila = btn.closest('tr');
    const suc = (APP.sucursales || []).find(s => s.nombre === fila.dataset.suc);
    const prod = (APP.productos || []).find(p => p.nombre === fila.dataset.producto
        || (fila.dataset.codigo && p.codigo === fila.dataset.codigo));
    if (suc) $('#reponer-sucursal').value = String(suc.id);
    if (prod) $('#reponer-producto').value = String(prod.id);
    abrirModal('modal-reponer');
}

function abrirReponer(idSucursal, idProducto) {
    $('#reponer-sucursal').value = String(idSucursal);
    $('#reponer-producto').value = String(idProducto);
    abrirModal('modal-reponer');
}

function actualizarPrecio() {
    const p = productoPorId.get(Number($('#precio-producto').value));
    const destino = $('#precio-actual');
    if (!p) { destino.hidden = true; return; }
    destino.hidden = false;
    destino.replaceChildren(icono('info'),
        el('span', null, 'Precio actual: ', el('b', null, bs(p.precio)), p.categoria ? ' · ' + p.categoria : ''));
    const nuevo = $('#modal-precio input[name=nuevo_precio]');
    nuevo.placeholder = 'Ej. ' + fmt2.format(p.precio);
}

// Alta de producto: se puede abrir desde Inventario, el POS o el menú "+ Nuevo"
function abrirNuevoProducto(previo = {}) {
    abrirModal('modal-producto');
    const form = $('#modal-producto form');
    if (previo.nombre) form.elements.nombre.value = previo.nombre;
    if (previo.codigo) form.elements.codigo_barras.value = previo.codigo;
}

function prepararModalProducto(m) {
    $('form', m).reset();
    // Vuelve a la pestaña desde la que se abrió (en el POS el producto aparece al instante en la grilla)
    $('#producto-tab-retorno').value = document.body.dataset.activeTab === 'pos' ? 'pos' : 'inventario';
}

function iniciarModalesInventario() {
    $('#producto-stock-inicial').replaceChildren(...(APP.sucursales || []).map(suc => el('label', { class: 'field' },
        el('span', null, suc.nombre),
        el('input', { type: 'number', name: 'stock_inicial_' + suc.id, min: '0', step: '1', inputmode: 'numeric', placeholder: '0' }))));
    AL_ABRIR['modal-producto'] = prepararModalProducto;
    AL_ABRIR['modal-reponer'] = actualizarReponer;
    AL_ABRIR['modal-precio'] = actualizarPrecio;
    $('#reponer-producto').addEventListener('change', actualizarReponer);
    $('#reponer-sucursal').addEventListener('change', actualizarReponer);
    $('#precio-producto').addEventListener('change', actualizarPrecio);
}

/* ==========================================================================
   Nota de venta (recibo)
   ========================================================================== */
function verNotaVenta(id) {
    const d = DATOS_RECIBOS[id] || DATOS_RECIBOS[String(id)];
    if (!d) {
        toast('No se encontró el detalle de la venta #' + id + '.', 'error');
        return;
    }
    const suc = (APP.sucursales || []).find(s => s.nombre === d.sucursal);
    $('#recibo-sucursal').textContent = d.sucursal;
    $('#recibo-direccion').textContent = suc
        ? [suc.direccion, suc.telefono ? 'Tel. ' + suc.telefono : ''].filter(Boolean).join(' · ')
        : '';
    $('#recibo-id').textContent = 'N.º ' + String(d.id_venta).padStart(6, '0');
    $('#recibo-fecha').textContent = formatearFecha(d.fecha_hora);
    $('#recibo-empleado').textContent = d.empleado;
    $('#recibo-cliente').textContent = d.cliente;

    $('#recibo-items').replaceChildren(...(d.items || []).map(it => el('tr', null,
        el('td', null, fmtEntero.format(it.cantidad)),
        el('td', null, it.producto),
        el('td', { class: 'r' }, fmt2.format(it.precio_unitario)),
        el('td', { class: 'r' }, fmt2.format(it.subtotal))
    )));

    $('#recibo-total').textContent = bs(d.total);
    $('#recibo-pago').textContent = d.metodo_pago === 'QR' ? 'QR' : 'Efectivo';

    const extra = $('#recibo-pago-extra');
    extra.replaceChildren();
    const pago = guardar.leer('mr5_pago');
    if (pago && String(pago.venta) === String(d.id_venta) && d.metodo_pago === 'EFECTIVO' && pago.recibido > 0) {
        extra.append(
            el('div', { class: 't-row' }, el('span', null, 'Recibido'), el('span', null, bs(pago.recibido))),
            el('div', { class: 't-row' }, el('span', null, 'Cambio'), el('span', null, bs(Math.max(0, pago.recibido - d.total))))
        );
    }
    abrirModal('modal-recibo');
}

function imprimirTicket() {
    document.body.classList.add('imprimiendo-ticket');
    window.addEventListener('afterprint', () => document.body.classList.remove('imprimiendo-ticket'), { once: true });
    window.print();
}

/* ==========================================================================
   Resaltado de SQL (tokens en <span>, sin innerHTML)
   ========================================================================== */
const SQL_KW = new Set(('SELECT FROM WHERE AND OR NOT IN IS NULL AS ON JOIN INNER LEFT RIGHT OUTER GROUP BY ORDER ' +
    'HAVING LIMIT DESC ASC DISTINCT CASE WHEN THEN ELSE END WITH OVER PARTITION UNION ALL INSERT INTO VALUES ' +
    'UPDATE SET DELETE BETWEEN LIKE EXISTS INTERVAL START TRANSACTION COMMIT ROLLBACK FOR DUPLICATE KEY CREATE ' +
    'VIEW REPLACE TRUE FALSE').split(' '));
const SQL_FN = new Set(('SUM COUNT AVG MIN MAX COALESCE ROUND DATE DATE_FORMAT HOUR NOW CURDATE DENSE_RANK RANK ' +
    'ROW_NUMBER IFNULL CONCAT DATE_SUB DATE_ADD YEAR MONTH DAY LAG LEAD CAST GREATEST LEAST').split(' '));

function resaltarSql(pre) {
    if (pre.dataset.resaltado) return;
    pre.dataset.resaltado = '1';
    const texto = pre.textContent;
    const re = /(--[^\n]*|\/\*[\s\S]*?\*\/)|('(?:''|[^'])*')|([A-Za-z_][A-Za-z0-9_]*)/g;
    const frag = document.createDocumentFragment();
    let ultimo = 0;
    let m;
    while ((m = re.exec(texto))) {
        if (m.index > ultimo) frag.append(texto.slice(ultimo, m.index));
        let clase = null;
        if (m[1]) clase = 'cm';
        else if (m[2]) clase = 'str';
        else {
            const palabra = m[3].toUpperCase();
            const siguiente = texto.slice(re.lastIndex).match(/^\s*(.)/);
            if (SQL_FN.has(palabra) && siguiente && siguiente[1] === '(') clase = 'fn';
            else if (SQL_KW.has(palabra)) clase = 'kw';
        }
        frag.append(clase ? el('span', { class: clase }, m[0]) : m[0]);
        ultimo = re.lastIndex;
    }
    if (ultimo < texto.length) frag.append(texto.slice(ultimo));
    pre.replaceChildren(frag);
}

function bloqueSql(texto) {
    const pre = el('pre', { class: 'sql' }, texto || '-- Sin consulta');
    resaltarSql(pre);
    return pre;
}

/* ==========================================================================
   Tooltip único
   ========================================================================== */
const tooltip = $('#tooltip');

function mostrarTooltip(ev, valor, etiqueta) {
    tooltip.replaceChildren(el('strong', null, valor), etiqueta ? el('span', null, etiqueta) : null);
    tooltip.classList.add('on');
    moverTooltip(ev);
}

function moverTooltip(ev) {
    const sep = 14;
    const r = tooltip.getBoundingClientRect();
    let x = ev.clientX + sep;
    let y = ev.clientY + sep;
    if (x + r.width > window.innerWidth - 8) x = ev.clientX - r.width - sep;
    if (y + r.height > window.innerHeight - 8) y = ev.clientY - r.height - sep;
    tooltip.style.transform = `translate(${Math.max(8, x)}px, ${Math.max(8, y)}px)`;
}

function ocultarTooltip() {
    tooltip.classList.remove('on');
}

function conTooltip(nodo, valor, etiqueta) {
    nodo.addEventListener('mouseenter', e => mostrarTooltip(e, valor, etiqueta));
    nodo.addEventListener('mousemove', moverTooltip);
    nodo.addEventListener('mouseleave', ocultarTooltip);
    return nodo;
}

// Cuenta de 0 hasta el valor final (efecto de "contador" al entrar)
function contarHasta(nodo, valor, formato, ms = 900) {
    valor = Number(valor) || 0;
    if (MOVIMIENTO_REDUCIDO || !valor) { nodo.textContent = formato(valor); return; }
    const inicio = performance.now();
    const paso = ahora => {
        // El tiempo del cuadro puede ser un poco anterior a "inicio": se limita a [0, 1]
        const t = Math.min(Math.max((ahora - inicio) / ms, 0), 1);
        nodo.textContent = formato(valor * (1 - Math.pow(1 - t, 3)));
        if (t < 1) requestAnimationFrame(paso);
    };
    nodo.textContent = formato(0);
    requestAnimationFrame(paso);
}

// Gráfico de dona: cada porción es un círculo con trazo discontinuo (pathLength = 100)
function graficoDona(items, total, etiquetaCentro) {
    const R = 46, GROSOR = 16, C = 60;
    const visibles = items.filter(it => it.valor > 0);
    const HUECO = visibles.length > 1 ? 0.8 : 0;          // 2 px de separación entre porciones
    const svg = svgEl('svg', { class: 'dona', viewBox: '0 0 120 120', role: 'img',
        'aria-label': visibles.map(it => `${it.nombre} ${it.porcentaje.toFixed(0)}%`).join(', ') },
        svgEl('circle', { class: 'dona-pista', cx: C, cy: C, r: R, 'stroke-width': GROSOR }));

    const centroValor = el('strong');
    const centroTexto = el('small', null, etiquetaCentro);
    const mostrarCentro = it => {
        if (it) { centroValor.textContent = bs(it.valor); centroTexto.textContent = `${it.nombre} · ${it.porcentaje.toFixed(0)}%`; }
        else { centroValor.textContent = bs(total); centroTexto.textContent = etiquetaCentro; }
    };

    const segmentos = [];
    const resaltar = i => {
        svg.classList.toggle('enfocando', i !== null);
        segmentos.forEach((s, j) => s.classList.toggle('activo', j === i));
        leyenda.querySelectorAll('.legend-item').forEach((n, j) => n.classList.toggle('activo', j === i));
        mostrarCentro(i === null ? null : visibles[i]);
    };

    let acumulado = 0;
    visibles.forEach((it, i) => {
        const largo = Math.max(it.porcentaje - HUECO, 0.4);
        const seg = svgEl('circle', {
            class: 'dona-seg', cx: C, cy: C, r: R, pathLength: 100, 'stroke-width': GROSOR,
            transform: `rotate(-90 ${C} ${C})`,
            style: `stroke:${it.color};stroke-dasharray:0 100;stroke-dashoffset:${-(acumulado + HUECO / 2)};--retraso:${(i * 0.18).toFixed(2)}s`,
        });
        seg.dataset.final = `${largo} ${100 - largo}`;
        seg.addEventListener('mouseenter', () => resaltar(i));
        seg.addEventListener('mouseleave', () => resaltar(null));
        conTooltip(seg, bs(it.valor), `${it.nombre} · ${it.porcentaje.toFixed(0)}% · ${it.detalle}`);
        segmentos.push(seg);
        svg.append(seg);
        acumulado += it.porcentaje;
    });

    const leyenda = el('div', { class: 'legend' }, visibles.map((it, i) => {
        const fila = el('div', { class: 'legend-item' },
            el('span', { class: 'legend-swatch', style: `background:${it.color}` }),
            el('span', { class: 'legend-name' }, it.nombre, el('small', null, it.detalle)),
            el('span', { class: 'legend-value' }, el('strong', null, bs(it.valor)), el('small', null, it.porcentaje.toFixed(0) + '%')));
        fila.addEventListener('mouseenter', () => resaltar(i));
        fila.addEventListener('mouseleave', () => resaltar(null));
        return fila;
    }));

    // En el inicio la dona "se dibuja" y el total cuenta desde 0; después aparece completa al instante
    mostrarCentro(null);
    if (INICIO) {
        setTimeout(() => segmentos.forEach(s => { s.style.strokeDasharray = s.dataset.final; }), 450);
        setTimeout(() => contarHasta(centroValor, total, bs, 1100), 450);
    } else {
        segmentos.forEach(s => { s.style.transition = 'none'; s.style.strokeDasharray = s.dataset.final; });
    }

    return el('div', { class: 'dona-wrap' },
        el('div', { class: 'dona-fig' }, svg, el('div', { class: 'dona-centro' }, centroValor, centroTexto)),
        leyenda);
}

/* ==========================================================================
   Dashboard
   ========================================================================== */
function deltaNodo(actual, previo) {
    if (previo === null || previo === undefined) return null;
    actual = Number(actual) || 0;
    previo = Number(previo) || 0;
    let clase = 'flat';
    let texto = 'sin cambio';
    if (previo === 0 && actual > 0) { clase = 'up'; texto = 'Nuevo'; }
    else if (previo > 0) {
        const pct = (actual - previo) / previo * 100;
        if (Math.abs(pct) >= 0.5) {
            clase = pct > 0 ? 'up' : 'down';
            texto = (pct > 0 ? '+' : '−') + Math.abs(pct).toFixed(0) + '%';
        }
    }
    const nombreIcono = clase === 'up' ? 'subir' : clase === 'down' ? 'bajar' : 'igual';
    return el('span', { class: 'delta delta-' + clase }, icono(nombreIcono), texto);
}

// Sin periodo anterior (filtro «Todo») el pie explica cómo se calcula el número.
// Con periodo anterior: etiqueta de cambio (+12 %, −5 %, Nuevo) y el valor anterior al pasar el mouse.
function pieKpi(id, actual, previo, formato, explicacion, conValor = false) {
    const pie = document.getElementById(id);
    const d = deltaNodo(actual, previo);
    if (!d) { pie.replaceChildren(el('span', null, explicacion)); pie.removeAttribute('title'); return; }
    const anterior = formato(previo || 0);
    const texto = !Number(previo) && Number(actual) > 0 ? 'sin ventas en el periodo anterior'
        : 'vs. periodo anterior' + (conValor ? ` (${anterior})` : '');
    pie.replaceChildren(d, el('span', null, texto));
    pie.title = 'Periodo anterior: ' + anterior;
}

// Ícono del indicador, en un recuadro de color suave a la derecha del título
function iconoKpi(idNumero, nombre, tono = '') {
    const etiqueta = document.getElementById(idNumero).closest('.card').querySelector('.kpi-label');
    etiqueta.querySelector('.kpi-icono')?.remove();
    etiqueta.append(el('span', { class: ('kpi-icono ' + tono).trim() }, icono(nombre)));
}

function renderKpis() {
    const k = DASH.kpi || {};
    const p = DASH.kpi_prev || null;
    const previo = clave => (p ? Number(p[clave]) || 0 : null);

    const numIngresos = el('span', null, fmt2.format(k.ingresos || 0));
    $('#kpi-ingresos').replaceChildren(el('small', null, 'Bs'), numIngresos);
    pieKpi('kpi-ingresos-foot', k.ingresos, previo('ingresos'), bs, 'Acumulado · ' + (DASH.rango || 'todas las ventas'), true);
    iconoKpi('kpi-ingresos', 'dinero');
    iconoKpi('kpi-ventas', 'recibo');
    iconoKpi('kpi-ticket', 'etiqueta');
    iconoKpi('kpi-unidades', 'caja');

    $('#kpi-ventas').textContent = fmtEntero.format(k.ventas || 0);
    pieKpi('kpi-ventas-foot', k.ventas, previo('ventas'), n => fmtEntero.format(n), 'Notas de venta registradas');

    const numTicket = el('span', null, fmt2.format(k.ticket || 0));
    $('#kpi-ticket').replaceChildren(el('small', null, 'Bs'), numTicket);
    pieKpi('kpi-ticket-foot', k.ticket, previo('ticket'), bs, 'Ingresos ÷ número de ventas');

    $('#kpi-unidades').textContent = fmtEntero.format(k.unidades || 0);
    pieKpi('kpi-unidades-foot', k.unidades, previo('unidades'), n => fmtEntero.format(n), 'Suma de cantidades vendidas');

    // Efecto contador solo en la animación de inicio; al cambiar filtros el número aparece directo
    if (INICIO && (document.body.dataset.activeTab || 'dashboard') === 'dashboard') {
        const entero = v => fmtEntero.format(Math.round(v));
        const dinero = v => fmt2.format(v);
        [[numIngresos, k.ingresos, dinero], [$('#kpi-ventas'), k.ventas, entero],
         [numTicket, k.ticket, dinero], [$('#kpi-unidades'), k.unidades, entero]].forEach(([nodo, v, f]) => {
            nodo.textContent = f(0);
            setTimeout(() => contarHasta(nodo, v, f, 1000), 350);
        });
    }

    const alertas = DASH.alertas || [];
    const criticos = alertas.filter(a => nivelStock(Number(a.stock)) === 'critico').length;
    const medios = alertas.length - criticos;
    $('#kpi-criticos').textContent = fmtEntero.format(criticos);
    iconoKpi('kpi-criticos', criticos ? 'critico' : 'ok', criticos ? 'tono-crit' : 'tono-ok');
    $('#kpi-criticos-foot').replaceChildren(el('span', null,
        `≤ ${UMBRAL_CRITICO} unid. · y ${fmtEntero.format(medios)} en stock medio`));

    $('#dash-rango').textContent = [DASH.rango, DASH.sucursal].filter(Boolean).join(' · ');
}

// Monta las vistas Gráfico / Tabla / SQL dentro de una tarjeta
function montarTarjeta(nombre, vistas) {
    const card = $(`.chart-card[data-chart="${nombre}"]`);
    if (!card) return null;
    const cuerpo = $('[data-chart-body]', card);
    const nodos = {};
    for (const [vista, contenido] of Object.entries(vistas)) {
        if (!contenido) continue;
        nodos[vista] = el('div', { class: 'chart-view', 'data-view': vista }, contenido);
    }
    cuerpo.replaceChildren(...Object.values(nodos));

    const botones = $$('.seg-btn[data-view]', card);
    const activar = vista => {
        botones.forEach(b => {
            const activo = b.dataset.view === vista;
            b.classList.toggle('active', activo);
            b.setAttribute('aria-pressed', String(activo));
        });
        Object.entries(nodos).forEach(([v, n]) => { n.hidden = v !== vista; });
        if (nombre === 'serie' && vista === 'grafico') renderSerie();
    };
    botones.forEach(b => {
        if (!nodos[b.dataset.view]) { b.hidden = true; return; }
        b.addEventListener('click', () => activar(b.dataset.view));
    });
    activar('grafico');
    return nodos;
}

function tablaSimple(columnas, filas) {
    return el('table', { class: 'table' },
        el('thead', null, el('tr', null, columnas.map(c => el('th', { class: c.num ? 'num' : null }, c.t)))),
        el('tbody', null, filas.length
            ? filas.map(f => el('tr', null, f.map((v, i) => el('td', { class: columnas[i].num ? 'num' : null }, v))))
            : el('tr', null, el('td', { colspan: columnas.length, class: 'empty-row' }, 'Sin datos en este periodo')))
    );
}

function barrasHorizontales(items, { valor, etiqueta, detalle, formato, formatoTooltip }) {
    if (!items.length || items.every(it => !valor(it))) return vacio('Sin ventas en este periodo');
    const max = Math.max(...items.map(valor)) || 1;
    return el('div', { class: 'hbars' }, items.map(it => {
        const v = valor(it);
        const fila = el('div', { class: 'hbar' },
            el('div', { class: 'hbar-label' },
                el('strong', null, etiqueta(it)),
                detalle ? el('small', null, detalle(it)) : null),
            el('div', { class: 'hbar-track' }, el('div', { class: 'hbar-fill', style: `width:${(v / max * 100).toFixed(2)}%` })),
            el('div', { class: 'hbar-value' }, formato(v))
        );
        return conTooltip(fila, (formatoTooltip || formato)(v), etiqueta(it) + (detalle ? ' · ' + detalle(it) : ''));
    }));
}

/* --------------- Columnas de ingresos (SVG propio, sin librerías) --------------- */
function escalaBonita(max, pasosDeseados = 4) {
    if (max <= 0) return [0, 1];
    const bruto = max / pasosDeseados;
    const mag = Math.pow(10, Math.floor(Math.log10(bruto)));
    const norm = bruto / mag;
    const paso = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
    const ticks = [];
    for (let v = 0; v < max + paso * 0.999; v += paso) ticks.push(Math.round(v * 100) / 100);
    if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + paso);
    return ticks;
}

function textoTick(v) {
    if (v >= 1000) return (v / 1000).toFixed(v % 1000 ? 1 : 0) + 'k';
    return fmtEntero.format(v);
}

function caminoBarra(x, y, ancho, alto) {
    // Extremo de datos redondeado (4px), base recta sobre el eje
    const r = Math.min(4, ancho / 2, alto);
    const base = y + alto;
    return `M${x},${base}V${y + r}A${r},${r} 0 0 1 ${x + r},${y}H${x + ancho - r}` +
        `A${r},${r} 0 0 1 ${x + ancho},${y + r}V${base}Z`;
}

function renderSerie() {
    const card = $('.chart-card[data-chart="serie"]');
    const cont = card && $('.chart-view[data-view="grafico"]', card);
    if (!cont || cont.hidden) return;
    const W = Math.floor(cont.clientWidth);
    if (!W) return;

    const puntos = (DASH.serie && DASH.serie.puntos) || [];
    if (!puntos.length || puntos.every(p => !Number(p.ingresos))) {
        cont.replaceChildren(vacio('No hay ventas en este periodo. Prueba con «Todo» o con otra sucursal.'));
        return;
    }

    const H = Math.max(240, Math.floor(cont.clientHeight) || 270);
    const m = { t: 24, r: 6, b: 30, l: 44 };
    const iw = W - m.l - m.r;
    const ih = H - m.t - m.b;
    const valores = puntos.map(p => Number(p.ingresos) || 0);
    const ticks = escalaBonita(Math.max(...valores));
    const tope = ticks[ticks.length - 1];
    const y = v => m.t + ih - (v / tope) * ih;

    const n = puntos.length;
    const slot = iw / n;
    const ancho = Math.max(2, Math.min(24, slot - Math.max(2, slot * 0.3)));
    const idxMax = valores.indexOf(Math.max(...valores));

    const s = svgEl('svg', { class: 'chart-svg', width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img',
        'aria-label': `Ingresos por ${DASH.serie.tipo}: máximo ${bs(valores[idxMax])} en ${puntos[idxMax].detalle || puntos[idxMax].etiqueta}` });

    // Bandas de hover detrás de todo
    const bandas = puntos.map((p, i) => svgEl('rect', { class: 'hover-band', x: m.l + i * slot, y: m.t, width: slot, height: ih, rx: 4 }));
    s.append(...bandas);

    // Rejilla y eje Y (recesivos)
    ticks.forEach(t => {
        const yy = Math.round(y(t)) + 0.5;
        s.append(svgEl('line', { class: t === 0 ? 'baseline' : 'gridline', x1: m.l, x2: W - m.r, y1: yy, y2: yy }));
        s.append(svgEl('text', { class: 'tick', x: m.l - 8, y: yy + 4, 'text-anchor': 'end' }, textoTick(t)));
    });
    s.append(svgEl('text', { class: 'tick', x: m.l - 8, y: m.t - 10, 'text-anchor': 'end' }, 'Bs'));

    // Etiquetas X: se reducen para que no choquen
    const maxEtiquetas = Math.max(1, Math.floor(iw / 46));
    const cada = Math.ceil(n / maxEtiquetas);

    const barras = [];
    puntos.forEach((p, i) => {
        const v = valores[i];
        const cx = m.l + i * slot + slot / 2;
        if (v > 0) {
            const alto = Math.max(1, (v / tope) * ih);
            const barra = svgEl('path', { class: 'bar', d: caminoBarra(cx - ancho / 2, m.t + ih - alto, ancho, alto), style: `--i:${Math.min(i, 24)}` });
            barras[i] = barra;
            s.append(barra);
        }
        if (i % cada === 0 || (cada > 1 && i === n - 1 && (n - 1) % cada > cada / 2)) {
            s.append(svgEl('text', { class: 'tick', x: cx, y: H - 10, 'text-anchor': 'middle' }, p.etiqueta));
        }
    });

    // Rótulo directo solo en el máximo
    const cxMax = m.l + idxMax * slot + slot / 2;
    const xRotulo = Math.min(W - m.r - 30, Math.max(m.l + 30, cxMax));
    s.append(svgEl('text', { class: 'direct-label', x: xRotulo, y: y(valores[idxMax]) - 8, 'text-anchor': 'middle' },
        bs(valores[idxMax])));

    // Zonas de hover (más grandes que la barra)
    puntos.forEach((p, i) => {
        const hit = svgEl('rect', { class: 'hit', x: m.l + i * slot, y: m.t, width: slot, height: ih + 6 });
        const etiqueta = (p.detalle || p.etiqueta) + ' · ' + plural(Number(p.ventas) || 0, 'venta', 'ventas');
        hit.addEventListener('mouseenter', e => {
            bandas[i].classList.add('on');
            barras[i]?.classList.add('is-hover');
            mostrarTooltip(e, bs(valores[i]), etiqueta);
        });
        hit.addEventListener('mousemove', moverTooltip);
        hit.addEventListener('mouseleave', () => {
            bandas[i].classList.remove('on');
            barras[i]?.classList.remove('is-hover');
            ocultarTooltip();
        });
        s.append(hit);
    });

    cont.replaceChildren(s);
}

function renderDashboard() {
    if (ROL !== 'admin' || !DASH || !DASH.kpi) return;
    const sql = DASH.sql || {};
    renderKpis();

    // Serie temporal
    const serie = DASH.serie || { tipo: 'dia', puntos: [] };
    const titulos = { hora: 'Ingresos por hora', dia: 'Ingresos por día', mes: 'Ingresos por mes' };
    const card = $('.chart-card[data-chart="serie"]');
    $('[data-chart-title]', card).textContent = titulos[serie.tipo] || 'Ingresos';
    $('[data-chart-sub]', card).textContent = [DASH.periodo_texto, DASH.sucursal].filter(Boolean).join(' · ');
    montarTarjeta('serie', {
        grafico: el('div'),
        tabla: tablaSimple([{ t: 'Periodo' }, { t: 'Ventas', num: true }, { t: 'Ingresos', num: true }],
            serie.puntos.filter(p => Number(p.ventas) > 0).map(p => [p.detalle || p.etiqueta, fmtEntero.format(p.ventas), bs(p.ingresos)])),
        sql: bloqueSql(sql.serie),
    });

    // Métodos de pago: gráfico de dona (pastel con hueco) + leyenda con montos y %
    const pagos = DASH.pagos || [];
    const totalPagos = pagos.reduce((a, p) => a + (Number(p.ingresos) || 0), 0);
    const colorPago = metodo => (metodo === 'QR' ? 'var(--c2)' : 'var(--c1)');
    const nombrePago = metodo => (metodo === 'QR' ? 'QR' : 'Efectivo');
    const pct = v => (totalPagos ? (v / totalPagos * 100) : 0);
    const graficoPagos = !totalPagos ? vacio('Sin ventas en este periodo') : graficoDona(pagos.map(p => ({
        nombre: nombrePago(p.metodo),
        valor: Number(p.ingresos) || 0,
        color: colorPago(p.metodo),
        porcentaje: pct(p.ingresos),
        detalle: plural(Number(p.ventas) || 0, 'venta', 'ventas'),
    })), totalPagos, 'Total cobrado');
    montarTarjeta('pagos', {
        grafico: graficoPagos,
        tabla: tablaSimple([{ t: 'Método' }, { t: 'Ventas', num: true }, { t: 'Ingresos', num: true }, { t: '%', num: true }],
            pagos.map(p => [nombrePago(p.metodo), fmtEntero.format(p.ventas || 0), bs(p.ingresos), pct(p.ingresos).toFixed(1) + '%'])),
        sql: bloqueSql(sql.pagos),
    });

    // Sucursales (solo cuando no hay filtro de sucursal)
    const sucs = DASH.sucursales || [];
    montarTarjeta('sucursales', {
        grafico: sucs.length
            ? barrasHorizontales(sucs, { valor: s => Number(s.ingresos) || 0, etiqueta: s => s.nombre,
                detalle: s => plural(Number(s.ventas) || 0, 'venta', 'ventas'), formato: bs })
            : vacio('Filtrando por ' + DASH.sucursal + '. Elige «Todas las sucursales» para compararlas.'),
        tabla: sucs.length ? tablaSimple([{ t: 'Sucursal' }, { t: 'Ventas', num: true }, { t: 'Ingresos', num: true }],
            sucs.map(s => [s.nombre, fmtEntero.format(s.ventas || 0), bs(s.ingresos)])) : null,
        sql: sql.sucursales ? bloqueSql(sql.sucursales) : null,
    });

    // Productos más vendidos (por unidades)
    const top = DASH.top || [];
    montarTarjeta('top', {
        grafico: barrasHorizontales(top, { valor: t => Number(t.unidades) || 0, etiqueta: t => t.nombre,
            detalle: t => bs(t.ingresos), formato: v => plural(v, 'unid.', 'unid.') }),
        tabla: tablaSimple([{ t: 'Producto' }, { t: 'Unidades', num: true }, { t: 'Ingresos', num: true }],
            top.map(t => [t.nombre, fmtEntero.format(t.unidades || 0), bs(t.ingresos)])),
        sql: bloqueSql(sql.top),
    });

    // Ventas por categoría (por ingresos)
    const cats = DASH.categorias || [];
    montarTarjeta('categorias', {
        grafico: barrasHorizontales(cats, { valor: c => Number(c.ingresos) || 0, etiqueta: c => c.nombre,
            detalle: c => plural(Number(c.unidades) || 0, 'unidad', 'unidades'), formato: bs }),
        tabla: tablaSimple([{ t: 'Categoría' }, { t: 'Unidades', num: true }, { t: 'Ingresos', num: true }],
            cats.map(c => [c.nombre, fmtEntero.format(c.unidades || 0), bs(c.ingresos)])),
        sql: bloqueSql(sql.categorias),
    });

    // Rendimiento por empleado
    const emps = DASH.empleados || [];
    montarTarjeta('empleados', {
        grafico: barrasHorizontales(emps, { valor: e => Number(e.ingresos) || 0, etiqueta: e => e.nombre,
            detalle: e => `${e.detalle} · ${plural(Number(e.ventas) || 0, 'venta', 'ventas')}`, formato: bs }),
        tabla: tablaSimple([{ t: 'Empleado' }, { t: 'Sucursal' }, { t: 'Ventas', num: true }, { t: 'Ingresos', num: true }],
            emps.map(e => [e.nombre, e.detalle, fmtEntero.format(e.ventas || 0), bs(e.ingresos)])),
        sql: bloqueSql(sql.empleados),
    });

    // Alertas de stock
    const alertas = (DASH.alertas || []).slice().sort((a, b) => a.stock - b.stock);
    const MAX_ALERTAS = 6;
    let listaAlertas;
    if (!alertas.length) listaAlertas = vacio('Todo el inventario está abastecido.', 'ok');
    else {
        listaAlertas = el('div', { class: 'alert-list' },
            alertas.slice(0, MAX_ALERTAS).map(a => {
                const prod = (APP.productos || []).find(p => p.nombre === a.producto);
                const suc = (APP.sucursales || []).find(s => s.nombre === a.sucursal);
                return el('div', { class: 'alert-item alert-item-stock' },
                    el('div', null,
                        el('strong', null, a.producto),
                        el('small', { class: 'alert-meta' }, badgeEstado(nivelStock(Number(a.stock))), a.sucursal)),
                    el('div', { class: 'alert-stock' },
                        el('span', null, el('strong', null, fmtEntero.format(a.stock)), ' unid.'),
                        prod && suc ? el('button', { type: 'button', class: 'btn btn-sm', onclick: () => abrirReponer(suc.id, prod.id) }, 'Reponer') : null)
                );
            }),
            alertas.length > MAX_ALERTAS
                ? el('button', { type: 'button', class: 'card-link', onclick: () => cambiarTab('inventario') },
                    'Ver ' + plural(alertas.length - MAX_ALERTAS, 'alerta más', 'alertas más') + ' en Inventario')
                : null
        );
    }
    montarTarjeta('alertas', { grafico: listaAlertas, sql: bloqueSql(sql.alertas) });

    // Últimas ventas
    const ultimas = DASH.ultimas || [];
    montarTarjeta('ultimas', {
        grafico: ultimas.length
            ? el('div', { class: 'alert-list' }, ultimas.map(u => el('div', {
                class: 'alert-item ultima-item', role: 'button', tabindex: '0', title: 'Ver nota de venta',
                onclick: () => verNotaVenta(u.id),
                onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); verNotaVenta(u.id); } },
            },
                el('span', { class: 'id-chip' }, '#' + u.id),
                el('div', null, el('strong', null, u.cliente), el('small', null, formatearFecha(u.fecha) + ' · ' + u.sucursal)),
                el('div', { class: 'alert-stock' },
                    el('span', { class: 'pago pago-' + (u.metodo === 'QR' ? 'qr' : 'efectivo') }, el('i'), u.metodo === 'QR' ? 'QR' : 'Efectivo'),
                    el('strong', null, bs(u.total)))
            )))
            : vacio('Todavía no hay ventas en este periodo.'),
        sql: bloqueSql(sql.ultimas),
    });

    // Redibuja la serie cuando cambia el tamaño de su tarjeta (ventana, tema, o una
    // tarjeta vecina que pasa a Tabla/SQL y cambia el alto de la fila)
    const vistaSerie = $('.chart-card[data-chart="serie"] .chart-view[data-view="grafico"]');
    let espera = null;
    const redibujar = () => { cancelAnimationFrame(espera); espera = requestAnimationFrame(renderSerie); };
    if (window.ResizeObserver && vistaSerie) {
        let tamano = '';
        new ResizeObserver(() => {
            const actual = vistaSerie.clientWidth + 'x' + vistaSerie.clientHeight;
            if (actual !== tamano) { tamano = actual; redibujar(); }
        }).observe(vistaSerie);
    } else {
        window.addEventListener('resize', redibujar);
    }
}

/* ==========================================================================
   Punto de venta
   ========================================================================== */
const POS = { categoria: 'todas', busqueda: '', carrito: new Map(), metodo: 'EFECTIVO', total: 0 };

function sucursalPos() {
    if (ROL === 'vendedor') return Number(APP.id_sucursal);
    return Number($('#pos-sucursal').value) || Number(APP.id_sucursal) || 0;
}

function stockPos(p) {
    return stockEn(p, sucursalPos());
}

function iniciales(nombre) {
    const partes = String(nombre).trim().split(/\s+/).filter(w => w.length > 2 || /^[A-ZÁÉÍÓÚÑ]/.test(w));
    return ((partes[0] || nombre)[0] + ((partes[1] || '')[0] || '')).toUpperCase();
}

function llenarEmpleadosPos() {
    const select = $('#pos-empleado');
    const suc = sucursalPos();
    const lista = (APP.empleados || []).filter(e => Number(e.id_sucursal) === suc);
    const anterior = Number(select.value) || Number(APP.id_empleado);
    select.replaceChildren(...lista.map(e => el('option', { value: e.id, title: e.cargo }, e.nombre)));
    if (lista.some(e => Number(e.id) === anterior)) select.value = String(anterior);
    if (!lista.length) select.append(el('option', { value: '' }, 'Sin empleados en esta sucursal'));
}

function contextoVendedor() {
    const suc = sucursalPorId.get(Number(APP.id_sucursal));
    const emp = (APP.empleados || []).find(e => Number(e.id) === Number(APP.id_empleado));
    $('#pos-contexto-texto').replaceChildren(
        el('b', null, suc ? suc.nombre : '—'), ' · atiende ', el('b', null, emp ? emp.nombre : '—'));
}

function renderChips() {
    const productos = APP.productos || [];
    const conteo = new Map();
    productos.forEach(p => conteo.set(Number(p.id_categoria), (conteo.get(Number(p.id_categoria)) || 0) + 1));
    const chip = (valor, texto, n) => el('button', {
        type: 'button', class: 'chip' + (String(POS.categoria) === String(valor) ? ' active' : ''),
        'aria-pressed': String(String(POS.categoria) === String(valor)),
        onclick: () => { POS.categoria = valor; renderChips(); renderCatalogo(); },
    }, texto, el('span', { class: 'chip-count' }, n));
    $('#pos-chips').replaceChildren(
        chip('todas', 'Todas', productos.length),
        ...(APP.categorias || []).filter(c => conteo.get(Number(c.id))).map(c => chip(c.id, c.nombre, conteo.get(Number(c.id))))
    );
}

function productosFiltrados() {
    const q = normalizar(POS.busqueda.trim());
    return (APP.productos || []).filter(p =>
        (POS.categoria === 'todas' || Number(p.id_categoria) === Number(POS.categoria)) &&
        (!q || normalizar(p.nombre).includes(q) || normalizar(p.codigo).includes(q)));
}

function renderCatalogo() {
    const grid = $('#pos-grid');
    const lista = productosFiltrados();
    if (!lista.length) {
        const buscado = POS.busqueda.trim();
        // Como en un POS real: si el código o nombre no existe, el encargado puede darlo de alta ahí mismo
        const alta = ROL === 'admin' && buscado
            ? el('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: () => abrirNuevoProducto(
                /^\d{4,}$/.test(buscado) ? { codigo: buscado } : { nombre: buscado }) },
                icono('mas', 'ico'), 'Registrar como producto nuevo')
            : null;
        grid.replaceChildren(el('div', { class: 'pos-empty' },
            el('div', null, buscado ? 'Ningún producto coincide con «' + buscado + '».' : 'No hay productos en esta categoría.'),
            alta));
        return;
    }
    grid.replaceChildren(...lista.map(p => {
        const stock = stockPos(p);
        const enCarrito = POS.carrito.get(Number(p.id)) || 0;
        const nivel = nivelStock(stock);
        const agotado = stock <= 0;
        return el('button', {
            type: 'button', class: 'prod-card' + (enCarrito ? ' en-carrito' : ''), disabled: agotado,
            title: agotado ? 'Sin stock en esta sucursal' : 'Agregar ' + p.nombre,
            onclick: () => agregarAlCarrito(Number(p.id)),
        },
            el('div', { class: 'prod-thumb', 'aria-hidden': 'true' }, iniciales(p.nombre)),
            el('div', { class: 'prod-name' }, p.nombre),
            el('div', { class: 'prod-cat' }, p.categoria + (p.codigo ? ' · ' + p.codigo : '')),
            el('div', { class: 'prod-foot' },
                el('span', { class: 'prod-price' }, bs(p.precio)),
                el('span', { class: 'prod-stock ' + nivel }, icono(nivel), agotado ? 'Agotado' : stock + ' en stock')),
            enCarrito ? el('span', { class: 'prod-in-cart', 'aria-label': enCarrito + ' en el carrito' }, enCarrito) : null
        );
    }));
}

function agregarAlCarrito(id, cantidad = 1) {
    const p = productoPorId.get(id);
    if (!p) return;
    const stock = stockPos(p);
    const actual = POS.carrito.get(id) || 0;
    if (actual + cantidad > stock) {
        toast(`Solo hay ${plural(stock, 'unidad', 'unidades')} de ${p.nombre} en esta sucursal.`, 'info', 'Stock insuficiente');
        if (actual >= stock) return;
        cantidad = stock - actual;
    }
    POS.carrito.set(id, actual + cantidad);
    renderCarrito();
}

function fijarCantidad(id, cantidad) {
    const p = productoPorId.get(id);
    if (!p) return;
    const stock = stockPos(p);
    if (!Number.isFinite(cantidad) || cantidad <= 0) POS.carrito.delete(id);
    else {
        if (cantidad > stock) toast(`Máximo ${plural(stock, 'unidad', 'unidades')} de ${p.nombre}.`, 'info');
        POS.carrito.set(id, Math.min(cantidad, stock));
    }
    renderCarrito();
}

function renderCarrito() {
    const lineas = $('#cart-lines');
    const ocultos = $('#cart-hidden');
    let unidades = 0;
    let total = 0;
    const nodos = [];
    const camposOcultos = [];

    for (const [id, cant] of POS.carrito) {
        const p = productoPorId.get(id);
        if (!p) continue;
        const stock = stockPos(p);
        const subtotal = Number(p.precio) * cant;
        unidades += cant;
        total += subtotal;

        const input = el('input', { type: 'number', min: '1', max: String(stock), value: String(cant), inputmode: 'numeric', 'aria-label': 'Cantidad de ' + p.nombre });
        input.addEventListener('change', () => fijarCantidad(id, parseInt(input.value, 10)));
        input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } });

        nodos.push(el('div', { class: 'cart-line' },
            el('div', null,
                el('div', { class: 'cart-line-name' }, p.nombre),
                el('div', { class: 'cart-line-price' }, bs(p.precio) + ' c/u')),
            el('div', { class: 'cart-line-sub' }, bs(subtotal)),
            el('div', { class: 'cart-line-ctrl' },
                el('div', { class: 'stepper' },
                    el('button', { type: 'button', 'aria-label': 'Quitar una unidad', onclick: () => fijarCantidad(id, cant - 1) }, '−'),
                    input,
                    el('button', { type: 'button', 'aria-label': 'Agregar una unidad', disabled: cant >= stock, onclick: () => fijarCantidad(id, cant + 1) }, '+')),
                el('span', { class: 'cart-line-max' }, `de ${stock} disponibles`),
                el('button', { type: 'button', class: 'icon-btn', title: 'Quitar del carrito', 'aria-label': 'Quitar ' + p.nombre, onclick: () => fijarCantidad(id, 0) }, icono('eliminar')))
        ));
        camposOcultos.push(
            el('input', { type: 'hidden', name: 'id_producto[]', value: String(id) }),
            el('input', { type: 'hidden', name: 'cantidad[]', value: String(cant) }));
    }

    if (!nodos.length) {
        nodos.push(el('div', { class: 'cart-empty' }, icono('carrito'),
            el('div', null, el('b', null, 'El carrito está vacío')),
            el('div', null, 'Toca un producto o escanea su código de barras.')));
    }
    lineas.replaceChildren(...nodos);
    ocultos.replaceChildren(...camposOcultos);

    POS.total = Math.round(total * 100) / 100;
    $('#cart-unidades').textContent = fmtEntero.format(unidades);
    $('#cart-total').textContent = bs(POS.total);
    $('#cart-count').textContent = POS.carrito.size
        ? `${plural(POS.carrito.size, 'producto', 'productos')} · ${plural(unidades, 'unidad', 'unidades')}`
        : 'Carrito vacío';
    $('#btn-vaciar').disabled = !POS.carrito.size;
    $('#pos-barra-movil').hidden = !POS.carrito.size;
    $('#pos-barra-cant').textContent = plural(unidades, 'unidad', 'unidades');
    $('#pos-barra-total').textContent = bs(POS.total);

    renderEfectivoRapido();
    actualizarPago();
    renderCatalogo();
    guardarCarrito();
}

function renderEfectivoRapido() {
    const total = POS.total;
    const cont = $('#cash-quick');
    if (!total) { cont.replaceChildren(); return; }
    const montos = [total];
    [10, 20, 50, 100, 200].forEach(b => {
        const redondeo = Math.ceil(total / b) * b;
        if (redondeo > total && !montos.includes(redondeo)) montos.push(redondeo);
    });
    cont.replaceChildren(...montos.slice(0, 4).map((v, i) => el('button', {
        type: 'button', class: 'btn btn-sm',
        onclick: () => { $('#pos-recibido').value = v.toFixed(2); actualizarPago(); },
    }, i === 0 ? 'Exacto' : 'Bs ' + fmtEntero.format(v))));
}

function actualizarPago() {
    const total = POS.total || 0;
    const efectivo = POS.metodo === 'EFECTIVO';
    $('#pos-metodo').value = POS.metodo;
    $$('#pos-pago-seg .seg-btn').forEach(b => {
        const activo = b.dataset.metodo === POS.metodo;
        b.classList.toggle('active', activo);
        b.setAttribute('aria-pressed', String(activo));
    });
    $('#pago-efectivo').hidden = !efectivo;
    $('#pago-qr').hidden = efectivo;

    const texto = $('#pos-recibido').value.trim();
    const recibido = texto === '' ? null : parseFloat(texto);
    const cambio = $('#pos-cambio');
    const falta = efectivo && recibido !== null && recibido < total;
    if (recibido === null || !total) cambio.replaceChildren(el('span', null, 'Cambio'), el('strong', null, bs(0)));
    else if (falta) cambio.replaceChildren(el('span', null, 'Le faltan para completar el total'), el('strong', null, bs(total - recibido)));
    else cambio.replaceChildren(el('span', null, 'Cambio'), el('strong', null, bs(recibido - total)));

    const boton = $('#btn-cobrar');
    if (boton.classList.contains('is-loading')) return;
    const sinCliente = !$('#pos-cliente').value;
    boton.disabled = !POS.carrito.size || falta || sinCliente;
    boton.textContent = !POS.carrito.size ? 'Agrega productos'
        : sinCliente ? 'Elige un cliente'
            : falta ? 'El efectivo no alcanza el total'
                : 'Cobrar ' + bs(total);
}

function guardarCarrito() {
    guardar.escribir('mr5_carrito', {
        sucursal: sucursalPos(),
        items: Array.from(POS.carrito.entries()),
        metodo: POS.metodo,
        cliente: $('#pos-cliente').value,
    });
}

function restaurarCarrito() {
    const datos = guardar.leer('mr5_carrito');
    if (!datos) return;
    if (ROL === 'admin' && datos.sucursal && sucursalPorId.has(Number(datos.sucursal))) {
        $('#pos-sucursal').value = String(datos.sucursal);
    }
    let ajustado = false;
    (datos.items || []).forEach(([id, cant]) => {
        const p = productoPorId.get(Number(id));
        if (!p) { ajustado = true; return; }
        const stock = stockPos(p);
        const c = Math.min(Number(cant) || 0, stock);
        if (c !== Number(cant)) ajustado = true;
        if (c > 0) POS.carrito.set(Number(id), c);
    });
    if (datos.metodo === 'QR' || datos.metodo === 'EFECTIVO') POS.metodo = datos.metodo;
    if (datos.cliente && $(`#pos-cliente option[value="${CSS.escape(String(datos.cliente))}"]`)) {
        $('#pos-cliente').value = String(datos.cliente);
    }
    if (ajustado) toast('Se ajustó el carrito al stock disponible actualmente en la base.', 'info', 'Carrito actualizado');
}

function iniciarPos() {
    if (!$('#tab-pos')) return;
    $('#pos-barra-movil').addEventListener('click', () => $('.pos-cart').scrollIntoView({ behavior: 'smooth', block: 'start' }));
    const reciboNuevo = document.body.dataset.recibo;
    const clienteNuevo = document.body.dataset.clienteNuevo;

    if (ROL === 'admin') {
        if (APP.id_sucursal && sucursalPorId.has(Number(APP.id_sucursal))) $('#pos-sucursal').value = String(APP.id_sucursal);
    } else {
        contextoVendedor();
    }

    if (reciboNuevo) guardar.borrar('mr5_carrito');
    else restaurarCarrito();
    if (ROL === 'admin') llenarEmpleadosPos();
    if (clienteNuevo && $(`#pos-cliente option[value="${CSS.escape(clienteNuevo)}"]`)) $('#pos-cliente').value = clienteNuevo;

    renderChips();
    renderCarrito();

    $('#pos-buscar').addEventListener('input', e => { POS.busqueda = e.target.value; renderCatalogo(); });
    $('#pos-buscar').addEventListener('keydown', e => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const q = POS.busqueda.trim();
        if (!q) return;
        // Lector de código de barras: el escáner "teclea" el código y envía Enter
        const porCodigo = (APP.productos || []).find(p => p.codigo && normalizar(p.codigo) === normalizar(q));
        const visibles = productosFiltrados();
        const elegido = porCodigo || (visibles.length === 1 ? visibles[0] : null);
        if (elegido) {
            agregarAlCarrito(Number(elegido.id));
            POS.busqueda = '';
            e.target.value = '';
            renderCatalogo();
        } else if (!visibles.length) {
            toast('No existe un producto con el código o nombre «' + q + '».', 'error');
        }
    });

    document.addEventListener('keydown', e => {
        if (e.key !== 'F2') return;
        e.preventDefault();
        if (hayModalAbierto()) return;
        cambiarTab('pos');
        $('#pos-buscar').focus();
        $('#pos-buscar').select();
    });

    $('#btn-vaciar').addEventListener('click', () => {
        POS.carrito.clear();
        $('#pos-recibido').value = '';
        renderCarrito();
    });

    $$('#pos-pago-seg .seg-btn').forEach(b => b.addEventListener('click', () => {
        POS.metodo = b.dataset.metodo;
        actualizarPago();
        guardarCarrito();
        if (POS.metodo === 'EFECTIVO') $('#pos-recibido').focus();
    }));
    $('#pos-recibido').addEventListener('input', actualizarPago);
    $('#pos-cliente').addEventListener('change', () => { actualizarPago(); guardarCarrito(); });

    if (ROL === 'admin') {
        $('#pos-sucursal').addEventListener('change', () => {
            llenarEmpleadosPos();
            let ajustado = false;
            for (const [id, cant] of Array.from(POS.carrito)) {
                const stock = stockPos(productoPorId.get(id));
                if (cant > stock) {
                    ajustado = true;
                    if (stock > 0) POS.carrito.set(id, stock); else POS.carrito.delete(id);
                }
            }
            if (ajustado) toast('Algunas cantidades se ajustaron al stock de la nueva sucursal.', 'info');
            renderCarrito();
        });
    }

    $('#form-venta').addEventListener('submit', e => {
        actualizarPago();
        if ($('#btn-cobrar').disabled) { e.preventDefault(); return; }
        const texto = $('#pos-recibido').value.trim();
        guardar.escribir('mr5_pago', {
            recibido: POS.metodo === 'EFECTIVO' && texto ? parseFloat(texto) : 0,
            total: POS.total,
            venta: null,
        });
    });

    // Tras un cobro correcto el servidor redirige con ?recibo=<id>
    const pago = guardar.leer('mr5_pago');
    if (reciboNuevo && pago && pago.venta === null) guardar.escribir('mr5_pago', Object.assign(pago, { venta: reciboNuevo }));
    if (!reciboNuevo && pago && pago.venta === null) guardar.borrar('mr5_pago');
}

/* ==========================================================================
   Historial de ventas
   ========================================================================== */
function iniciarVentas() {
    const tabla = $('#tabla-ventas');
    if (!tabla) return;
    const selSuc = $('#ventas-suc');
    (APP.sucursales || []).forEach(s => selSuc.append(el('option', { value: s.nombre }, s.nombre)));

    const filas = $$('tbody tr[data-texto]', tabla);
    const filaVacia = el('tr', { hidden: true }, el('td', { colspan: '9', class: 'empty-row' }, 'Ninguna venta coincide con el filtro.'));
    $('tbody', tabla).append(filaVacia);

    // Meses con ventas (el más reciente primero), para el reporte mensual
    const selMes = $('#ventas-mes');
    const porMes = new Map();
    filas.forEach(tr => {
        const m = (tr.dataset.fecha || '').slice(0, 7);
        if (m) porMes.set(m, (porMes.get(m) || 0) + 1);
    });
    [...porMes.keys()].sort().reverse().forEach(m =>
        selMes.append(el('option', { value: m }, `${etiquetaMes(m)} · ${plural(porMes.get(m), 'venta', 'ventas')}`)));

    const filtrar = () => {
        const q = normalizar($('#ventas-buscar').value.trim());
        const suc = selSuc.value;
        const pago = $('#ventas-pago').value;
        const mes = selMes.value;
        let n = 0;
        let total = 0;
        filas.forEach(tr => {
            const visible = (!q || normalizar(tr.dataset.texto).includes(q))
                && (!suc || tr.dataset.suc === suc)
                && (!pago || tr.dataset.pago === pago)
                && (!mes || (tr.dataset.fecha || '').startsWith(mes));
            tr.hidden = !visible;
            if (visible) { n++; total += parseFloat(tr.dataset.total) || 0; }
        });
        filaVacia.hidden = !filas.length || n > 0;
        const resumen = $('#ventas-resumen');
        // El rol Vendedor no ve totales de dinero (sección 11.3)
        if (ROL === 'vendedor') resumen.replaceChildren(el('strong', null, plural(n, 'venta', 'ventas')), ' en la lista');
        else resumen.replaceChildren(el('strong', null, plural(n, 'venta', 'ventas')), ' · total ', el('strong', null, bs(total)));
    };
    ['input', 'change'].forEach(ev => {
        $('#ventas-buscar').addEventListener(ev, filtrar);
        selSuc.addEventListener(ev, filtrar);
        $('#ventas-pago').addEventListener(ev, filtrar);
        selMes.addEventListener(ev, filtrar);
    });
    filtrar();

    $('#btn-exportar-excel')?.addEventListener('click', exportarExcel);
    $('#btn-exportar-pdf')?.addEventListener('click', imprimirReporte);
}

/* ==========================================================================
   Exportar ventas: Excel (.xlsx) y reporte para imprimir / guardar en PDF.
   Ambos usan exactamente las ventas que se ven en la tabla con los filtros activos.
   ========================================================================== */
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const etiquetaMes = clave => { const [a, m] = clave.split('-'); return MESES[Number(m) - 1] + ' ' + a; };
const fechaLegible = iso => {
    const [f, h = ''] = (iso || '').split('T');
    const [a, m, d] = f.split('-');
    return `${d}/${m}/${a}${h ? ' ' + h : ''}`;
};
const redondear = v => Math.round((Number(v) || 0) * 100) / 100;
const nombreMetodo = m => (m === 'QR' ? 'QR' : 'Efectivo');

function ventasExportables() {
    return $$('#tabla-ventas tbody tr[data-id]').filter(tr => !tr.hidden).map(tr => {
        const r = DATOS_RECIBOS[tr.dataset.id] || {};
        return {
            id: Number(tr.dataset.id), fecha: tr.dataset.fecha || '', sucursal: tr.dataset.suc, pago: tr.dataset.pago,
            total: redondear(tr.dataset.total), empleado: r.empleado || '', cliente: r.cliente || '',
            unidades: Number(r.unidades) || 0, items: r.items || [],
        };
    }).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id - b.id);   // orden cronológico
}

function contextoReporte(ventas) {
    const mes = $('#ventas-mes').value;
    const fechas = ventas.map(v => v.fecha.slice(0, 10)).sort();
    const periodo = mes ? etiquetaMes(mes)
        : fechas.length ? `Del ${fechaLegible(fechas[0])} al ${fechaLegible(fechas[fechas.length - 1])}` : 'Sin ventas';
    const q = $('#ventas-buscar').value.trim();
    const filtros = [
        $('#ventas-suc').value ? 'Sucursal: ' + $('#ventas-suc').value : 'Todas las sucursales',
        $('#ventas-pago').value ? 'Pago: ' + nombreMetodo($('#ventas-pago').value) : 'Todos los métodos de pago',
        q ? `Búsqueda: «${q}»` : null,
    ].filter(Boolean).join(' · ');
    const ahora = new Date();
    const dosDigitos = n => String(n).padStart(2, '0');
    const generado = `${dosDigitos(ahora.getDate())}/${dosDigitos(ahora.getMonth() + 1)}/${ahora.getFullYear()} ${dosDigitos(ahora.getHours())}:${dosDigitos(ahora.getMinutes())}`;
    const usuario = $('#menu-usuario .dropdown-head strong')?.textContent.trim() || '';
    const detalle = $('#menu-usuario .dropdown-head small')?.textContent.trim() || '';

    const total = redondear(ventas.reduce((a, v) => a + v.total, 0));
    const unidades = ventas.reduce((a, v) => a + v.unidades, 0);
    const agrupar = clave => {
        const mapa = new Map();
        ventas.forEach(v => {
            const g = mapa.get(v[clave]) || { nombre: clave === 'pago' ? nombreMetodo(v[clave]) : v[clave], ventas: 0, total: 0 };
            g.ventas++;
            g.total = redondear(g.total + v.total);
            mapa.set(v[clave], g);
        });
        return [...mapa.values()].sort((a, b) => b.total - a.total);
    };
    const productos = new Map();
    ventas.forEach(v => v.items.forEach(it => {
        const p = productos.get(it.producto) || { nombre: it.producto, unidades: 0, total: 0 };
        p.unidades += Number(it.cantidad) || 0;
        p.total = redondear(p.total + (Number(it.subtotal) || 0));
        productos.set(it.producto, p);
    }));

    return {
        mes, periodo, filtros, generado, usuario, detalle, total, unidades,
        n: ventas.length, ticket: ventas.length ? redondear(total / ventas.length) : 0,
        porPago: agrupar('pago'), porSucursal: agrupar('sucursal'),
        productos: [...productos.values()].sort((a, b) => b.total - a.total || b.unidades - a.unidades),
    };
}

function nombreArchivo(ctx, extension) {
    const hoy = new Date();
    const sufijo = ctx.mes || `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
    return `Mr5_ventas_${ctx.mes ? '' : 'al_'}${sufijo}.${extension}`;
}

/* ------------------------------ Excel (.xlsx) ------------------------------
   Un .xlsx es un ZIP con archivos XML (formato Office Open XML). Se arma aquí
   mismo, sin librerías: celdas con formato de fecha y moneda, totales con
   fórmula SUM, autofiltro, encabezado fijo y configuración de impresión A4. */
const Xlsx = (() => {
    const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    const codificar = new TextEncoder();
    const TABLA_CRC = new Uint32Array(256).map((_, n) => {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
        return c >>> 0;
    });
    const crc32 = bytes => {
        let c = 0xFFFFFFFF;
        for (let i = 0; i < bytes.length; i++) c = TABLA_CRC[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
        return (c ^ 0xFFFFFFFF) >>> 0;
    };

    // ZIP sin compresión (método "stored"): encabezado local + datos, directorio central y registro final
    function zip(archivos) {
        const t = new Date();
        const hora = (t.getHours() << 11) | (t.getMinutes() << 5) | (t.getSeconds() >> 1);
        const dia = ((t.getFullYear() - 1980) << 9) | ((t.getMonth() + 1) << 5) | t.getDate();
        const partes = [];
        const central = [];
        let desplazamiento = 0;
        for (const a of archivos) {
            const nombre = codificar.encode(a.nombre);
            const datos = codificar.encode(a.datos);
            const crc = crc32(datos);

            const local = new DataView(new ArrayBuffer(30));
            local.setUint32(0, 0x04034b50, true);
            local.setUint16(4, 20, true);
            local.setUint16(6, 0x0800, true);          // nombres en UTF-8
            local.setUint16(8, 0, true);               // stored
            local.setUint16(10, hora, true);
            local.setUint16(12, dia, true);
            local.setUint32(14, crc, true);
            local.setUint32(18, datos.length, true);
            local.setUint32(22, datos.length, true);
            local.setUint16(26, nombre.length, true);
            partes.push(new Uint8Array(local.buffer), nombre, datos);

            const cd = new DataView(new ArrayBuffer(46));
            cd.setUint32(0, 0x02014b50, true);
            cd.setUint16(4, 20, true);
            cd.setUint16(6, 20, true);
            cd.setUint16(8, 0x0800, true);
            cd.setUint16(10, 0, true);
            cd.setUint16(12, hora, true);
            cd.setUint16(14, dia, true);
            cd.setUint32(16, crc, true);
            cd.setUint32(20, datos.length, true);
            cd.setUint32(24, datos.length, true);
            cd.setUint16(28, nombre.length, true);
            cd.setUint32(42, desplazamiento, true);
            central.push(new Uint8Array(cd.buffer), nombre);
            desplazamiento += 30 + nombre.length + datos.length;
        }
        const tamCentral = central.reduce((a, p) => a + p.length, 0);
        const fin = new DataView(new ArrayBuffer(22));
        fin.setUint32(0, 0x06054b50, true);
        fin.setUint16(8, archivos.length, true);
        fin.setUint16(10, archivos.length, true);
        fin.setUint32(12, tamCentral, true);
        fin.setUint32(16, desplazamiento, true);
        return new Blob([...partes, ...central, new Uint8Array(fin.buffer)], { type: MIME });
    }

    const xml = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
    const columna = i => { let s = ''; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
    const absoluto = rango => rango.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2');   // A5:H12 -> $A$5:$H$12

    // Estilos de celda (índices dentro de cellXfs)
    const E = { titulo: 1, sub: 2, enc: 3, texto: 4, entero: 5, dinero: 6, fecha: 7, totTexto: 8, totDinero: 9, totEntero: 10, pct: 11, encDer: 12, totPct: 13 };
    const ESTILOS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0.00"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy hh:mm"/><numFmt numFmtId="166" formatCode="0.0%"/></numFmts>
<fonts count="5"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="16"/><color rgb="FF1C5CAB"/><name val="Calibri"/><family val="2"/></font><font><sz val="10"/><color rgb="FF5B6170"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts>
<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2A78D6"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEAF2FC"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFD0D5DD"/></left><right style="thin"><color rgb="FFD0D5DD"/></right><top style="thin"><color rgb="FFD0D5DD"/></top><bottom style="thin"><color rgb="FFD0D5DD"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="14">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>
<xf numFmtId="3" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left"/></xf>
<xf numFmtId="0" fontId="4" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="164" fontId="4" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="3" fontId="4" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="166" fontId="4" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

    function celda(c, ref) {
        if (c === null || c === undefined || c === '') return '';
        if (typeof c !== 'object') c = { v: c };
        const s = c.s ? ` s="${c.s}"` : '';
        if (c.f) return `<c r="${ref}"${s}><f>${xml(c.f)}</f>${typeof c.v === 'number' ? `<v>${c.v}</v>` : ''}</c>`;
        if (typeof c.v === 'number') return `<c r="${ref}"${s}><v>${c.v}</v></c>`;
        if (c.v === null || c.v === undefined || c.v === '') return s ? `<c r="${ref}"${s}/>` : '';
        return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xml(c.v)}</t></is></c>`;
    }

    function hoja(h, indice) {
        const filas = h.filas.map((fila, i) =>
            `<row r="${i + 1}"${i === 0 ? ' ht="24" customHeight="1"' : ''}>${(fila || []).map((c, j) => celda(c, columna(j) + (i + 1))).join('')}</row>`).join('');
        const sel = indice === 0 ? ' tabSelected="1"' : '';
        const vista = h.congelar
            ? `<sheetViews><sheetView workbookViewId="0"${sel}><pane ySplit="${h.congelar}" topLeftCell="A${h.congelar + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
            : `<sheetViews><sheetView workbookViewId="0"${sel}/></sheetViews>`;
        const cols = `<cols>${h.anchos.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`;
        const filtro = h.autofiltro ? `<autoFilter ref="${h.autofiltro}"/>` : '';
        const combinar = h.combinar?.length ? `<mergeCells count="${h.combinar.length}">${h.combinar.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '';
        return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>${vista}<sheetFormatPr defaultRowHeight="15"/>${cols}<sheetData>${filas}</sheetData>${filtro}${combinar}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${h.horizontal ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>&amp;L&amp;8Mr. 5 · Inventario y ventas&amp;R&amp;8Página &amp;P de &amp;N</oddFooter></headerFooter></worksheet>`;
    }

    function libro(hojas) {
        const nombres = [];
        hojas.forEach((h, i) => {
            if (h.autofiltro) nombres.push(`<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${xml(h.nombre)}'!${absoluto(h.autofiltro)}</definedName>`);
            if (h.repetir) nombres.push(`<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${xml(h.nombre)}'!$${h.repetir}:$${h.repetir}</definedName>`);
        });
        const cabeceraXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
        const archivos = [
            { nombre: '[Content_Types].xml', datos: cabeceraXml + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>` },
            { nombre: '_rels/.rels', datos: cabeceraXml + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>` },
            { nombre: 'docProps/core.xml', datos: cabeceraXml + `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>Mr. 5 · Reporte de ventas</dc:title><dc:creator>Mr. 5 · Inventario y ventas</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>` },
            { nombre: 'xl/workbook.xml', datos: cabeceraXml + `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${hojas.map((h, i) => `<sheet name="${xml(h.nombre)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${nombres.length ? `<definedNames>${nombres.join('')}</definedNames>` : ''}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>` },
            { nombre: 'xl/_rels/workbook.xml.rels', datos: cabeceraXml + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${hojas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
            { nombre: 'xl/styles.xml', datos: ESTILOS },
            ...hojas.map((h, i) => ({ nombre: `xl/worksheets/sheet${i + 1}.xml`, datos: hoja(h, i) })),
        ];
        return zip(archivos);
    }

    // Fecha ISO local (AAAA-MM-DDTHH:MM) -> número de serie de fecha de Excel
    const serial = iso => {
        const [f, h = '00:00'] = iso.split('T');
        const [a, m, d] = f.split('-').map(Number);
        const [hh, mm] = h.split(':').map(Number);
        return (Date.UTC(a, m - 1, d, hh || 0, mm || 0) - Date.UTC(1899, 11, 30)) / 86400000;
    };

    return { libro, E, serial };
})();

function descargarArchivo(blob, nombre) {
    const url = URL.createObjectURL(blob);
    const enlace = el('a', { href: url, download: nombre, hidden: true });
    document.body.append(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function libroDeVentas(ventas, ctx) {
    const { E, serial } = Xlsx;
    const cabecera = () => [
        [{ v: 'Mr. 5 · Reporte de ventas', s: E.titulo }],
        [{ v: `Periodo: ${ctx.periodo} · ${ctx.filtros}`, s: E.sub }],
        [{ v: `Generado el ${ctx.generado}${ctx.usuario ? ' por ' + ctx.usuario : ''}${ctx.detalle ? ' (' + ctx.detalle + ')' : ''} · Fuente: base mr5 (MySQL 8.4)`, s: E.sub }],
        [],
    ];
    const combinarCabecera = ultima => [`A1:${ultima}1`, `A2:${ultima}2`, `A3:${ultima}3`];
    const parte = v => (ctx.total ? v / ctx.total : 0);

    // Hoja 1: Resumen del periodo
    const resumen = cabecera();
    resumen.push([{ v: 'Indicador', s: E.enc }, { v: 'Valor', s: E.encDer }]);
    resumen.push([{ v: 'Ventas realizadas', s: E.texto }, { v: ctx.n, s: E.entero }]);
    resumen.push([{ v: 'Ingresos (Bs)', s: E.texto }, { v: ctx.total, s: E.dinero }]);
    resumen.push([{ v: 'Ticket promedio (Bs)', s: E.texto }, { v: ctx.ticket, s: E.dinero }]);
    resumen.push([{ v: 'Unidades vendidas', s: E.texto }, { v: ctx.unidades, s: E.entero }]);
    const bloque = (titulo, grupos) => {
        resumen.push([]);
        resumen.push([{ v: titulo, s: E.enc }, { v: 'Ventas', s: E.encDer }, { v: 'Ingresos (Bs)', s: E.encDer }, { v: '% ingresos', s: E.encDer }]);
        const desde = resumen.length + 1;
        grupos.forEach(g => resumen.push([{ v: g.nombre, s: E.texto }, { v: g.ventas, s: E.entero }, { v: g.total, s: E.dinero }, { v: parte(g.total), s: E.pct }]));
        const hasta = resumen.length;
        resumen.push([{ v: 'Total', s: E.totTexto }, { f: `SUM(B${desde}:B${hasta})`, v: ctx.n, s: E.totEntero },
            { f: `SUM(C${desde}:C${hasta})`, v: ctx.total, s: E.totDinero }, { f: `SUM(D${desde}:D${hasta})`, v: 1, s: E.totPct }]);
    };
    bloque('Método de pago', ctx.porPago);
    bloque('Sucursal', ctx.porSucursal);

    // Hoja 2: Ventas (una fila por nota de venta)
    const hojaVentas = cabecera();
    hojaVentas.push(['N.º venta', 'Fecha y hora', 'Sucursal', 'Atendió', 'Cliente', 'Método de pago', 'Unidades', 'Total (Bs)']
        .map((t, i) => ({ v: t, s: i >= 6 ? E.encDer : E.enc })));
    const v0 = hojaVentas.length + 1;
    ventas.forEach(v => hojaVentas.push([
        { v: v.id, s: E.entero }, { v: serial(v.fecha), s: E.fecha }, { v: v.sucursal, s: E.texto }, { v: v.empleado, s: E.texto },
        { v: v.cliente, s: E.texto }, { v: nombreMetodo(v.pago), s: E.texto }, { v: v.unidades, s: E.entero }, { v: v.total, s: E.dinero },
    ]));
    const v1 = hojaVentas.length;
    hojaVentas.push([{ v: `Total · ${plural(ctx.n, 'venta', 'ventas')}`, s: E.totTexto }, ...Array(5).fill({ s: E.totTexto }),
        { f: `SUM(G${v0}:G${v1})`, v: ctx.unidades, s: E.totEntero }, { f: `SUM(H${v0}:H${v1})`, v: ctx.total, s: E.totDinero }]);

    // Hoja 3: Detalle (una fila por producto de cada venta = DETALLE_VENTA)
    const detalle = cabecera();
    detalle.push(['N.º venta', 'Fecha y hora', 'Sucursal', 'Producto', 'Cantidad', 'Precio unit. (Bs)', 'Subtotal (Bs)']
        .map((t, i) => ({ v: t, s: i >= 4 ? E.encDer : E.enc })));
    const d0 = detalle.length + 1;
    ventas.forEach(v => v.items.forEach(it => detalle.push([
        { v: v.id, s: E.entero }, { v: serial(v.fecha), s: E.fecha }, { v: v.sucursal, s: E.texto }, { v: it.producto, s: E.texto },
        { v: Number(it.cantidad) || 0, s: E.entero }, { v: redondear(it.precio_unitario), s: E.dinero }, { v: redondear(it.subtotal), s: E.dinero },
    ])));
    const d1 = detalle.length;
    detalle.push([{ v: 'Total', s: E.totTexto }, ...Array(3).fill({ s: E.totTexto }),
        { f: `SUM(E${d0}:E${d1})`, v: ctx.unidades, s: E.totEntero }, { s: E.totTexto }, { f: `SUM(G${d0}:G${d1})`, v: ctx.total, s: E.totDinero }]);

    // Hoja 4: Productos más vendidos
    const prods = cabecera();
    prods.push(['Producto', 'Unidades vendidas', 'Ingresos (Bs)', '% ingresos'].map((t, i) => ({ v: t, s: i ? E.encDer : E.enc })));
    const p0 = prods.length + 1;
    ctx.productos.forEach(p => prods.push([{ v: p.nombre, s: E.texto }, { v: p.unidades, s: E.entero }, { v: p.total, s: E.dinero }, { v: parte(p.total), s: E.pct }]));
    const p1 = prods.length;
    prods.push([{ v: 'Total', s: E.totTexto }, { f: `SUM(B${p0}:B${p1})`, v: ctx.unidades, s: E.totEntero },
        { f: `SUM(C${p0}:C${p1})`, v: ctx.total, s: E.totDinero }, { f: `SUM(D${p0}:D${p1})`, v: 1, s: E.totPct }]);

    return Xlsx.libro([
        { nombre: 'Resumen', filas: resumen, anchos: [26, 14, 16, 13], combinar: combinarCabecera('D') },
        { nombre: 'Ventas', filas: hojaVentas, anchos: [11, 17, 22, 22, 28, 15, 11, 14], combinar: combinarCabecera('H'),
            congelar: 5, autofiltro: `A5:H${v1}`, repetir: 5, horizontal: true },
        { nombre: 'Detalle', filas: detalle, anchos: [11, 17, 22, 34, 11, 16, 15], combinar: combinarCabecera('G'),
            congelar: 5, autofiltro: `A5:G${d1}`, repetir: 5, horizontal: true },
        { nombre: 'Productos', filas: prods, anchos: [34, 18, 16, 13], combinar: combinarCabecera('D'), congelar: 5, repetir: 5 },
    ]);
}

function exportarExcel() {
    const ventas = ventasExportables();
    if (!ventas.length) { toast('No hay ventas con los filtros actuales para exportar.', 'error'); return; }
    const ctx = contextoReporte(ventas);
    const nombre = nombreArchivo(ctx, 'xlsx');
    descargarArchivo(libroDeVentas(ventas, ctx), nombre);
    toast(`${nombre} · ${plural(ctx.n, 'venta', 'ventas')} · ${bs(ctx.total)}. Ábrelo con Excel o Google Sheets.`, 'ok', 'Excel descargado');
}

/* --------------------------- Reporte para imprimir / PDF --------------------------- */
function armarReporte(ventas, ctx) {
    const tabla = (columnas, filas, pie) => el('table', { class: 'rep-tabla' },
        el('thead', null, el('tr', null, columnas.map(c => el('th', { class: c.num ? 'num' : null }, c.t)))),
        el('tbody', null, filas.map(f => el('tr', null, f.map((v, i) => el('td', { class: columnas[i].num ? 'num' : null }, v))))),
        pie ? el('tfoot', null, el('tr', null, pie.map((v, i) => el('td', { class: columnas[i].num ? 'num' : null }, v)))) : null);
    const parte = v => (ctx.total ? v / ctx.total : 0);
    const pctTexto = v => (parte(v) * 100).toFixed(1) + '%';
    const barra = v => el('span', { class: 'rep-barra' }, el('span', { style: `width:${Math.max(parte(v) * 100, 1).toFixed(1)}%` }));
    const grupo = (titulo, columna, grupos) => el('div', null, el('h2', null, titulo),
        tabla([{ t: columna }, { t: 'Ventas', num: true }, { t: 'Ingresos', num: true }, { t: '%', num: true }],
            grupos.map(g => [g.nombre, fmtEntero.format(g.ventas), bs(g.total), pctTexto(g.total)])));

    $('#reporte').replaceChildren(
        el('header', { class: 'rep-head' },
            el('div', { class: 'rep-logo' }, 'M5'),
            el('div', { class: 'rep-titulo' }, el('h1', null, 'Reporte de ventas'), el('p', null, 'Mr. 5 · Sistema de inventario y ventas')),
            el('dl', { class: 'rep-meta' },
                el('div', null, el('dt', null, 'Periodo'), el('dd', null, ctx.periodo)),
                el('div', null, el('dt', null, 'Generado'), el('dd', null, ctx.generado)),
                ctx.usuario ? el('div', null, el('dt', null, 'Por'), el('dd', null, ctx.usuario)) : null)),
        el('p', { class: 'rep-filtros' }, 'Filtros: ', ctx.filtros),
        el('section', { class: 'rep-kpis' },
            [['Ingresos', bs(ctx.total)], ['Ventas', fmtEntero.format(ctx.n)], ['Ticket promedio', bs(ctx.ticket)], ['Unidades vendidas', fmtEntero.format(ctx.unidades)]]
                .map(([t, v]) => el('div', { class: 'rep-kpi' }, el('span', null, t), el('strong', null, v)))),
        el('section', { class: 'rep-dos' },
            grupo('Por método de pago', 'Método', ctx.porPago),
            grupo('Por sucursal', 'Sucursal', ctx.porSucursal)),
        el('h2', null, `Detalle de ventas · ${plural(ctx.n, 'nota', 'notas')} de venta`),
        tabla([{ t: 'N.º' }, { t: 'Fecha' }, { t: 'Sucursal' }, { t: 'Atendió' }, { t: 'Cliente' }, { t: 'Pago' }, { t: 'Unid.', num: true }, { t: 'Total', num: true }],
            ventas.map(v => ['#' + v.id, fechaLegible(v.fecha), v.sucursal, v.empleado, v.cliente, nombreMetodo(v.pago), fmtEntero.format(v.unidades), bs(v.total)]),
            ['Total', '', '', '', '', '', fmtEntero.format(ctx.unidades), bs(ctx.total)]),
        el('h2', null, 'Productos vendidos'),
        tabla([{ t: 'Producto' }, { t: 'Unidades', num: true }, { t: 'Ingresos', num: true }, { t: 'Participación' }],
            ctx.productos.map(p => [p.nombre, fmtEntero.format(p.unidades), bs(p.total), el('span', { class: 'rep-part' }, barra(p.total), pctTexto(p.total))]),
            ['Total', fmtEntero.format(ctx.unidades), bs(ctx.total), '100%']),
        el('footer', { class: 'rep-firmas' }, el('div', null, 'Firma del encargado'), el('div', null, 'Firma de caja')),
        el('p', { class: 'rep-fuente' }, 'Fuente: vista V_RESUMEN_VENTAS y tabla DETALLE_VENTA · base mr5 · MySQL 8.4 · INF112 Base de Datos I · UAGRM'));
}

function imprimirReporte() {
    const ventas = ventasExportables();
    if (!ventas.length) { toast('No hay ventas con los filtros actuales para el reporte.', 'error'); return; }
    const ctx = contextoReporte(ventas);
    armarReporte(ventas, ctx);

    const tituloPrevio = document.title;
    document.title = nombreArchivo(ctx, 'pdf').replace(/\.pdf$/, '');   // nombre sugerido al «Guardar como PDF»
    document.body.classList.add('imprimiendo-reporte');
    window.addEventListener('afterprint', () => {
        document.body.classList.remove('imprimiendo-reporte');
        document.title = tituloPrevio;
    }, { once: true });
    toast('En «Destino» elige «Guardar como PDF» para obtener el archivo, o tu impresora para imprimirlo.', 'info', 'Reporte listo');
    setTimeout(() => window.print(), 80);
}

/* ==========================================================================
   Inventario y registros
   ========================================================================== */
function iniciarInventario() {
    const tabla = $('#tabla-inventario');
    if (!tabla) return;
    const filas = $$('tbody tr[data-producto]', tabla);
    const columnas = $$('thead th', tabla).length;
    const filaVacia = el('tr', { hidden: true }, el('td', { colspan: String(columnas), class: 'empty-row' }, 'Ningún producto coincide con la búsqueda.'));
    $('tbody', tabla).append(filaVacia);

    const buscar = $('#inv-buscar');
    const filtrar = () => {
        const q = normalizar(buscar.value.trim());
        let n = 0;
        filas.forEach(tr => {
            const visible = !q || normalizar(tr.dataset.producto + ' ' + (tr.dataset.codigo || '')).includes(q);
            tr.hidden = !visible;
            if (visible) n++;
        });
        filaVacia.hidden = !filas.length || n > 0;
        $('#inv-resumen').replaceChildren('Mostrando ', el('strong', null, fmtEntero.format(n)), ' de ', el('strong', null, fmtEntero.format(filas.length)), ' registros');
    };
    buscar.addEventListener('input', filtrar);
    buscar.addEventListener('keydown', e => { if (e.key === 'Enter') e.preventDefault(); });
    filtrar();

    // Existencias / Catálogo (solo administrador)
    const botones = $$('#inv-switch .seg-btn[data-inv-panel]');
    const activar = panel => {
        if (ROL === 'vendedor') panel = 'existencias';
        botones.forEach(b => {
            const activo = b.dataset.invPanel === panel;
            b.classList.toggle('active', activo);
            b.setAttribute('aria-pressed', String(activo));
        });
        $$('#tab-inventario .sub-panel[data-inv]').forEach(p => p.classList.toggle('active', p.dataset.inv === panel));
        guardar.escribir('mr5_inv_panel', panel);
    };
    botones.forEach(b => b.addEventListener('click', () => activar(b.dataset.invPanel)));
    activar(guardar.leer('mr5_inv_panel', 'existencias'));
}

function iniciarRegistros() {
    const botones = $$('#ent-subtabs .subtab[data-sub]');
    if (!botones.length) return;
    const activar = sub => {
        if (!botones.some(b => b.dataset.sub === sub)) sub = botones[0].dataset.sub;
        botones.forEach(b => {
            const activo = b.dataset.sub === sub;
            b.classList.toggle('active', activo);
            b.setAttribute('aria-selected', String(activo));
        });
        $$('#tab-entidades .sub-panel[data-ent]').forEach(p => p.classList.toggle('active', p.dataset.ent === sub));
        guardar.escribir('mr5_ent_sub', sub);
    };
    botones.forEach(b => b.addEventListener('click', () => activar(b.dataset.sub)));
    activar(guardar.leer('mr5_ent_sub', 'sucursales'));
}

/* ==========================================================================
   Arranque
   ========================================================================== */
/* Al terminar la animación de inicio se quita la marca: las tarjetas que se dibujen
   después (por ejemplo al cambiar a Tabla y volver a Gráfico) ya no se animan. */
function terminarInicio() {
    const raiz = document.documentElement;
    if (!raiz.hasAttribute('data-inicio')) return;
    if (!INICIO) { raiz.removeAttribute('data-inicio'); return; }
    setTimeout(() => raiz.removeAttribute('data-inicio'), 2300);
}

function iniciar() {
    iniciarNavegacion();
    iniciarModales();
    iniciarModalesInventario();
    $$('#toasts .toast').forEach(prepararToast);
    $$('pre.sql').forEach(resaltarSql);

    try { renderDashboard(); } catch (err) { console.error('Dashboard:', err); }
    iniciarPos();
    iniciarVentas();
    iniciarInventario();
    iniciarRegistros();

    cambiarTab(document.body.dataset.activeTab || (ROL === 'vendedor' ? 'pos' : 'dashboard'), { alCargar: true });
    terminarInicio();

    const recibo = document.body.dataset.recibo;
    if (recibo) verNotaVenta(recibo);
}

iniciar();
