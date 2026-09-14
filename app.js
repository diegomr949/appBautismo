const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxhXH1D0M2dOL6Ov57sTNe5_OJLiHFO3b_L8J0DMbA9hvbovFLIDgK6Qx5KOLACj5Su/exec';

// === CONFIGURA TUS USUARIOS AQUÍ ===
const USUARIOS = ["Ale", "Diego", "Eduardo", "Jose", "Monica", "Roxi", "Yesi"];
const MOMENTOS_MENU = ["Viernes Cena", "Sábado Almuerzo", "Sábado Cena", "Domingo Almuerzo", "Domingo Cena"];
const CACHE_KEY = 'bautismo_cache_v2';

let datosGlobales = { cuentas: [], menu: [], logistica: [], gastos: [], liquidaciones: [] };
let filtrandoTareas = false;

document.addEventListener("DOMContentLoaded", () => {
    inicializarDropdowns();
    cambiarVista('cuentas');
    cargarDesdeCache();
    cargarDatos();
    initPullToRefresh();
});

// --- Seguridad: escapar cualquier dato que venga de la hoja antes de inyectarlo ---
function esc(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function inicializarDropdowns() {
    const selectorYo = document.getElementById('yo-select');
    const selectorWelcome = document.getElementById('welcome-select'); // NUEVO
    const selectorGastoPagador = document.getElementById('gasto-pagador');
    const selectorLiqDe = document.getElementById('liq-de');
    const selectorLiqPara = document.getElementById('liq-para');
    const divInvolucrados = document.getElementById('gasto-involucrados');

    let checksHTML = '';
    let optionsHTML = '<option value="" disabled selected>-- Seleccioná tu nombre --</option>'; // NUEVO

    USUARIOS.forEach((u) => {
        const opt = `<option value="${esc(u)}">${esc(u)}</option>`;
        selectorYo.innerHTML += opt;
        optionsHTML += opt; // NUEVO
        selectorGastoPagador.innerHTML += opt;
        selectorLiqDe.innerHTML += opt;
        selectorLiqPara.innerHTML += opt;
        checksHTML += `<label><input type="checkbox" value="${esc(u)}" class="gasto-check" checked> ${esc(u)}</label>`;
    });

    divInvolucrados.innerHTML = checksHTML;
    selectorWelcome.innerHTML = optionsHTML; // NUEVO

    const guardado = localStorage.getItem('bautismo_yo');
    const overlay = document.getElementById('welcome-overlay');

    // Lógica para mostrar u ocultar la pantalla de bienvenida
    if (guardado && USUARIOS.includes(guardado)) {
        selectorYo.value = guardado;
        overlay.classList.add('hidden'); // Ya entró antes, ocultar pantalla
    } else {
        overlay.classList.remove('hidden'); // Primera vez, mostrar pantalla
    }

    selectorYo.addEventListener('change', () => {
        localStorage.setItem('bautismo_yo', selectorYo.value);
        actualizarVista();
    });
}

// NUEVA FUNCIÓN: Se ejecuta al tocar "Entrar" en la bienvenida
function entrarApp() {
    const selectorWelcome = document.getElementById('welcome-select');
    const seleccion = selectorWelcome.value;
    
    if (!seleccion) {
        mostrarToast('Por favor, seleccioná tu nombre para continuar', 'error');
        return;
    }
    
    // Guardar elección
    localStorage.setItem('bautismo_yo', seleccion);
    document.getElementById('yo-select').value = seleccion;
    
    // Ocultar pantalla de bienvenida
    document.getElementById('welcome-overlay').classList.add('hidden');
    
    // Refrescar vistas por si afecta "Mis Tareas"
    actualizarVista();
}

function getYo() { return document.getElementById('yo-select').value; }

// ---------- Navegación por pestañas ----------
function cambiarVista(nombre) {
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.getElementById('view-' + nombre).classList.add('active');
    document.querySelector(`.tab-btn[data-view="${nombre}"]`).classList.add('active');
}

function actualizarVista() {
    renderLogistica(datosGlobales.logistica);
}

// ---------- Toast ----------
let toastTimer;
function mostrarToast(msg, tipo = 'ok') {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.className = 'toast show' + (tipo === 'error' ? ' error' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
}

// ---------- Caché offline ----------
function guardarEnCache() {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ data: datosGlobales, ts: Date.now() })); }
    catch (e) { /* localStorage lleno o deshabilitado, no es crítico */ }
}

function cargarDesdeCache() {
    try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        datosGlobales = parsed.data;
        if (!datosGlobales.liquidaciones) datosGlobales.liquidaciones = [];
        renderAll();
    } catch (e) { /* caché corrupto, se ignora */ }
}

function mostrarBannerOffline(mostrar) {
    document.getElementById('offline-banner').classList.toggle('hidden', !mostrar);
}

async function cargarDatos() {
    if (SCRIPT_URL === 'URL_DE_TU_APPS_SCRIPT_AQUI') {
        mostrarToast('Modo prueba: conectá tu Apps Script en app.js', 'error');
        return;
    }
    toggleLoader(true);
    try {
        const response = await fetch(SCRIPT_URL);
        const json = await response.json();
        if (json.status === 'success') {
            datosGlobales = json.data;
            if (!datosGlobales.gastos) datosGlobales.gastos = [];
            if (!datosGlobales.liquidaciones) datosGlobales.liquidaciones = [];
            renderAll();
            guardarEnCache();
            mostrarBannerOffline(false);
        } else {
            mostrarToast('Error al cargar datos', 'error');
        }
    } catch (e) {
        mostrarBannerOffline(true);
        mostrarToast('Sin conexión, mostrando última info', 'error');
    } finally {
        toggleLoader(false);
    }
}

function renderAll() {
    renderCuentas(datosGlobales.cuentas);
    renderGastos(datosGlobales.gastos, datosGlobales.liquidaciones);
    renderMenu(datosGlobales.menu);
    renderLogistica(datosGlobales.logistica);
    
    // NUEVO: Refrescar vistas privadas si el panel está desbloqueado
    const adminContent = document.getElementById('admin-content');
    if (adminContent && !adminContent.classList.contains('hidden')) {
        renderCabanas(datosGlobales.cabanas);
        renderAsado(datosGlobales.asado);
    }
}

// ================= ALQUILER =================
function renderCuentas(cuentas) {
    const cont = document.getElementById('lista-cuentas');
    document.getElementById('count-cuentas').textContent = cuentas.length;
    cont.innerHTML = '';

    if (cuentas.length === 0) {
        cont.innerHTML = `<p class="empty-state">Sin registros todavía.</p>`;
        return;
    }

    cuentas.forEach(c => {
        const total = parseFloat(String(c.Total).replace(/[^0-9.-]/g, '')) || 0;
        const pagado = parseFloat(String(c.Pagado).replace(/[^0-9.-]/g, '')) || 0;
        const pct = total > 0 ? Math.min(100, Math.round((pagado / total) * 100)) : 0;
        const saldado = total > 0 && pagado >= total;

        cont.innerHTML += `
            <div class="cuenta-item">
                <div class="cuenta-top">
                    <strong>${esc(c.Nombre)}</strong>
                    <span class="mono ${saldado ? 'saldo-cero' : 'saldo-debe'}">${esc(c.Pagado)} / ${esc(c.Total)}</span>
                </div>
                <div class="progress-track">
                    <div class="progress-fill ${saldado ? 'full' : ''}" style="width:${pct}%"></div>
                </div>
                <small class="mono" style="color:var(--ink-soft);">${pct}% pagado ${saldado ? '· ✓ al día' : ''}</small>
            </div>`;
    });
}

// ================= GASTOS =================
function calcularSaldosNetos(gastos, liquidaciones) {
    let saldos = {};
    USUARIOS.forEach(u => saldos[u] = 0);

    gastos.forEach(g => {
        const monto = parseFloat(g.Monto);
        const involucrados = String(g.Involucrados).split(',').filter(Boolean);
        if (involucrados.length > 0 && monto > 0) {
            const cuota = monto / involucrados.length;
            if (saldos[g.Pagador] !== undefined) saldos[g.Pagador] += monto;
            involucrados.forEach(inv => { if (saldos[inv] !== undefined) saldos[inv] -= cuota; });
        }
    });

    // Un pago directo "De -> Para" salda deuda de De y reduce lo que se le debe a Para
    (liquidaciones || []).forEach(l => {
        const monto = parseFloat(l.Monto);
        if (!monto || monto <= 0) return;
        if (saldos[l.De] !== undefined) saldos[l.De] += monto;
        if (saldos[l.Para] !== undefined) saldos[l.Para] -= monto;
    });

    return saldos;
}

// Algoritmo greedy tipo Splitwise: minimiza la cantidad de transferencias necesarias
function calcularTransferenciasOptimas(saldos) {
    const deudores = [];
    const acreedores = [];
    for (const [user, saldo] of Object.entries(saldos)) {
        if (saldo < -1) deudores.push({ user, monto: -saldo });
        else if (saldo > 1) acreedores.push({ user, monto: saldo });
    }
    deudores.sort((a, b) => b.monto - a.monto);
    acreedores.sort((a, b) => b.monto - a.monto);

    const transferencias = [];
    let i = 0, j = 0;
    while (i < deudores.length && j < acreedores.length) {
        const monto = Math.min(deudores[i].monto, acreedores[j].monto);
        transferencias.push({ de: deudores[i].user, para: acreedores[j].user, monto: Math.round(monto) });
        deudores[i].monto -= monto;
        acreedores[j].monto -= monto;
        if (deudores[i].monto <= 1) i++;
        if (acreedores[j].monto <= 1) j++;
    }
    return transferencias;
}

function renderGastos(gastos, liquidaciones) {
    const lista = document.getElementById('lista-gastos');
    const resumen = document.getElementById('resumen-saldos');
    const desglose = document.getElementById('desglose-categorias');
    const transferenciasDiv = document.getElementById('transferencias-sugeridas');
    document.getElementById('count-gastos').textContent = gastos.length;
    lista.innerHTML = '';

    if (gastos.length === 0) {
        lista.innerHTML = `<p class="empty-state">Todavía no cargaron gastos.</p>`;
    }

    [...gastos].reverse().forEach(g => {
        const involucradosArr = String(g.Involucrados).split(',').filter(Boolean);
        lista.innerHTML += `
            <div class="list-item gasto-item">
                <div class="gasto-top">
                    <div><strong>${esc(g.Descripcion)}</strong> <span class="cat-tag">${esc(g.Categoria || 'Varios')}</span></div>
                    <span class="mono">$${esc(g.Monto)}</span>
                </div>
                <div class="gasto-bottom">
                    <small>Pagó ${esc(g.Pagador)} · dividido entre ${involucradosArr.length}</small>
                    <button class="btn-delete" onclick="borrarGasto('${esc(g.ID)}')" title="Borrar">🗑</button>
                </div>
            </div>`;
    });

    // Desglose por categoría
    const totalesPorCategoria = {};
    let totalGeneral = 0;
    gastos.forEach(g => {
        const monto = parseFloat(g.Monto) || 0;
        const cat = g.Categoria || 'Varios';
        totalesPorCategoria[cat] = (totalesPorCategoria[cat] || 0) + monto;
        totalGeneral += monto;
    });

    if (totalGeneral > 0) {
        let htmlCat = '<span class="titulo mono">Desglose por categoría</span>';
        Object.entries(totalesPorCategoria)
            .sort((a, b) => b[1] - a[1])
            .forEach(([cat, monto]) => {
                const pct = Math.round((monto / totalGeneral) * 100);
                htmlCat += `
                    <div class="cat-row">
                        <div class="cat-row-top"><span>${esc(cat)}</span><span class="mono">$${monto.toFixed(0)}</span></div>
                        <div class="progress-track thin"><div class="progress-fill cat" style="width:${pct}%"></div></div>
                    </div>`;
            });
        desglose.innerHTML = htmlCat;
    } else {
        desglose.innerHTML = '';
    }

    // Saldos netos + transferencias óptimas
    const saldos = calcularSaldosNetos(gastos, liquidaciones);
    let htmlResumen = '<span class="titulo mono">Estado de cuentas internas</span>';
    let alguienDebe = false;
    for (const [user, saldo] of Object.entries(saldos)) {
        if (Math.abs(saldo) > 1) {
            alguienDebe = true;
            if (saldo < 0) htmlResumen += `<div class="saldo-row"><span>📉 ${esc(user)}</span><span class="saldo-debe">debe $${Math.abs(saldo).toFixed(0)}</span></div>`;
            if (saldo > 0) htmlResumen += `<div class="saldo-row"><span>📈 ${esc(user)}</span><span class="saldo-cero">a favor $${saldo.toFixed(0)}</span></div>`;
        }
    }
    if (!alguienDebe) htmlResumen += '<div class="saldo-row" style="color:var(--ink-soft);">Todo saldado por ahora ✓</div>';
    resumen.innerHTML = htmlResumen;

    const transferencias = calcularTransferenciasOptimas(saldos);
    if (transferencias.length > 0) {
        let htmlT = '<span class="titulo mono">Transferencias sugeridas (mínimas)</span>';
        transferencias.forEach(t => {
            htmlT += `
                <div class="transferencia-row">
                    <span>${esc(t.de)} → ${esc(t.para)}</span>
                    <div style="display:flex;align-items:center;gap:8px;">
                        <span class="mono">$${t.monto}</span>
                        <button class="btn-mini" onclick="liquidarSugerida('${esc(t.de)}','${esc(t.para)}',${t.monto})">Marcar pagado</button>
                    </div>
                </div>`;
        });
        transferenciasDiv.innerHTML = htmlT;
    } else {
        transferenciasDiv.innerHTML = '';
    }
}

function liquidarSugerida(de, para, monto) {
    postData({ action: 'addLiquidacion', payload: { de, para, monto } });
}

function borrarGasto(id) {
    if (!confirm('¿Borrar este gasto?')) return;
    postData({ action: 'deleteGasto', payload: { id } });
}

// ================= MENÚ =================
function renderMenu(menu) {
    const contenedor = document.getElementById('lista-menu');
    document.getElementById('count-menu').textContent = menu.length;
    contenedor.innerHTML = '';

    if (menu.length === 0) {
        contenedor.innerHTML = `<p class="empty-state">Nadie propuso platos todavía.</p>`;
        return;
    }

    const yo = getYo();

    MOMENTOS_MENU.forEach(momento => {
        const propuestas = menu.filter(m => m.Momento === momento);
        if (propuestas.length === 0) return;

        const ganador = propuestas.find(m => m.Ganador === 'Si');

        contenedor.innerHTML += `
            <div class="menu-momento-titulo">
                <span class="mono">${esc(momento)}</span>
                ${ganador ? '' : `<button class="btn-mini" onclick="cerrarVotacion('${esc(momento)}')">Cerrar votación</button>`}
            </div>`;

        propuestas.forEach(m => {
            const votantes = String(m.Votantes || '').split(',').filter(Boolean);
            const yaVote = votantes.includes(yo);
            const esGanador = m.Ganador === 'Si';
            const bloqueado = !!ganador;

            let boton;
            if (esGanador) boton = `<span class="badge-ganador">🏆 Elegido</span>`;
            else if (bloqueado) boton = `<span class="mono" style="font-size:0.7rem;color:var(--ink-soft);">👍 ${esc(m.Votos || 0)}</span>`;
            else if (yaVote) boton = `<span class="mono" style="font-size:0.7rem;color:var(--dove);">✓ Votaste</span>`;
            else boton = `<button class="btn-vote" onclick="votarMenu('${esc(m.ID)}')">👍 ${esc(m.Votos || 0)}</button>`;

            contenedor.innerHTML += `
                <div class="list-item ${esGanador ? 'ganador' : ''}">
                    <div><h4>${esc(m['Plato Sugerido'])}</h4><small>Por ${esc(m['Propuesto por'])}</small></div>
                    ${boton}
                </div>`;
        });
    });

    const otros = menu.filter(m => !MOMENTOS_MENU.includes(m.Momento));
    if (otros.length > 0) {
        contenedor.innerHTML += `<div class="menu-momento-titulo"><span class="mono">Otros</span></div>`;
        otros.forEach(m => {
            contenedor.innerHTML += `
                <div class="list-item">
                    <div><small>${esc(m.Momento)}</small><h4>${esc(m['Plato Sugerido'])}</h4><small>Por ${esc(m['Propuesto por'])}</small></div>
                    <button class="btn-vote" onclick="votarMenu('${esc(m.ID)}')">👍 ${esc(m.Votos || 0)}</button>
                </div>`;
        });
    }
}

function cerrarVotacion(momento) {
    if (!confirm(`¿Cerrar la votación de "${momento}" y fijar el plato con más votos?`)) return;
    postData({ action: 'cerrarVotacion', payload: { momento } });
}

// ================= LOGÍSTICA =================
function toggleFiltroTareas() {
    filtrandoTareas = !filtrandoTareas;
    const btn = document.getElementById('btn-filtro-tareas');
    if (filtrandoTareas) {
        btn.classList.add('btn-active');
        btn.innerText = "Ver todas";
    } else {
        btn.classList.remove('btn-active');
        btn.innerText = "Ver mis tareas";
    }
    renderLogistica(datosGlobales.logistica);
}

const PRIORIDAD_ORDEN = { 'Alta': 0, 'Media': 1, 'Baja': 2 };
const PRIORIDAD_LABEL = { 'Alta': '🔴 Antes del viaje', 'Media': '🟡 Media', 'Baja': '🟢 Allá' };

function renderLogistica(logistica) {
    const contenedor = document.getElementById('lista-logistica');
    document.getElementById('count-logistica').textContent = logistica.length;
    contenedor.innerHTML = '';
    const yo = getYo();

    let visibles = logistica.filter(l => {
        if (!filtrandoTareas) return true;
        const responsables = parseResponsablesFront(l.Responsables);
        return responsables.some(r => r.nombre === yo);
    });

    visibles = [...visibles].sort((a, b) => (PRIORIDAD_ORDEN[a.Prioridad] ?? 1) - (PRIORIDAD_ORDEN[b.Prioridad] ?? 1));

    visibles.forEach(l => {
        const necesaria = Number(l.CantidadNecesaria) || 1;
        const responsables = parseResponsablesFront(l.Responsables);
        const totalAportado = responsables.reduce((s, r) => s + r.cantidad, 0);
        const listo = l.Estado === 'Listo';
        const pct = Math.min(100, Math.round((totalAportado / necesaria) * 100));
        const yoParticipo = responsables.some(r => r.nombre === yo);

        const chips = responsables.map(r => `
            <span class="resp-chip">${esc(r.nombre)}${r.cantidad > 1 ? ` ×${r.cantidad}` : ''}
                ${r.nombre === yo ? `<button class="chip-x" onclick="quitarseLogistica('${esc(l.ID)}')">×</button>` : ''}
            </span>`).join('');

        contenedor.innerHTML += `
            <div class="list-item log-item ${listo ? 'listo' : ''}">
                <div class="log-top">
                    <div>
                        <h4>${esc(l.Item)} ${necesaria > 1 ? `<span class="mono" style="font-weight:400;font-size:0.75rem;">(${totalAportado}/${necesaria})</span>` : ''}</h4>
                        <small>${esc(l.Categoria)} · ${PRIORIDAD_LABEL[l.Prioridad] || l.Prioridad}</small>
                    </div>
                    <button class="btn-delete" onclick="borrarLogistica('${esc(l.ID)}')" title="Borrar">🗑</button>
                </div>
                ${necesaria > 1 ? `<div class="progress-track thin"><div class="progress-fill ${listo ? 'full' : ''}" style="width:${pct}%"></div></div>` : ''}
                <div class="log-bottom">
                    <div class="resp-chips">${chips || '<small style="color:var(--ink-soft);">Nadie se anotó</small>'}</div>
                    ${!listo && !yoParticipo ? `<button class="btn btn-take" onclick="sumarseLogistica('${esc(l.ID)}', ${necesaria - totalAportado})">🙋‍♂️ Sumarme</button>` : ''}
                </div>
            </div>`;
    });

    if (visibles.length === 0) {
        contenedor.innerHTML = `<p class="empty-state">${filtrandoTareas ? 'No tenés tareas asignadas.' : 'No hay ítems todavía.'}</p>`;
    }
}

function parseResponsablesFront(str) {
    return String(str || '').split(',').filter(Boolean).map(par => {
        const [nombre, cantidad] = par.split(':');
        return { nombre, cantidad: Number(cantidad) || 1 };
    });
}

function sumarseLogistica(id, sugerida) {
    let cantidad = 1;
    if (sugerida > 1) {
        const respuesta = prompt(`¿Cuántos vas a llevar? (faltan ${sugerida})`, sugerida);
        if (respuesta === null) return;
        cantidad = Math.max(1, parseInt(respuesta, 10) || 1);
    }
    postData({ action: 'sumarseLogistica', payload: { id, responsable: getYo(), cantidad } });
}

function quitarseLogistica(id) {
    postData({ action: 'quitarseLogistica', payload: { id, responsable: getYo() } });
}

function borrarLogistica(id) {
    if (!confirm('¿Borrar este ítem?')) return;
    postData({ action: 'deleteLogistica', payload: { id } });
}

// ================= ACCIONES GENÉRICAS =================
async function postData(payload) {
    toggleLoader(true);
    try {
        const res = await fetch(SCRIPT_URL, { method: 'POST', body: JSON.stringify(payload) });
        const json = await res.json();
        if (json.status !== 'success') throw new Error(json.message || 'Error');
        await cargarDatos();
        mostrarToast('Guardado ✓');
    } catch (e) {
        mostrarToast(e.message || 'Error al guardar', 'error');
    } finally {
        toggleLoader(false);
    }
}

function agregarGasto() {
    const descInput = document.getElementById('gasto-desc');
    const montoInput = document.getElementById('gasto-monto');
    const desc = descInput.value.trim();
    const monto = montoInput.value;
    const pagador = document.getElementById('gasto-pagador').value;
    const categoria = document.getElementById('gasto-categoria').value;

    let involucrados = [];
    document.querySelectorAll('.gasto-check:checked').forEach(cb => involucrados.push(cb.value));

    if (!desc || !monto || Number(monto) <= 0 || involucrados.length === 0) {
        return mostrarToast('Completá descripción, monto y seleccioná al menos 1 persona', 'error');
    }

    postData({ action: 'addGasto', payload: { descripcion: desc, monto, pagador, categoria, involucrados } });

    descInput.value = '';
    montoInput.value = '';
}

function agregarLiquidacion() {
    const de = document.getElementById('liq-de').value;
    const para = document.getElementById('liq-para').value;
    const montoInput = document.getElementById('liq-monto');
    const monto = montoInput.value;

    if (de === para) return mostrarToast('El pagador y el receptor no pueden ser el mismo', 'error');
    if (!monto || Number(monto) <= 0) return mostrarToast('Ingresá un monto válido', 'error');

    postData({ action: 'addLiquidacion', payload: { de, para, monto } });
    montoInput.value = '';
}

function agregarMenu() {
    const momentoInput = document.getElementById('menu-momento');
    const platoInput = document.getElementById('menu-plato');
    const momento = momentoInput.value;
    const plato = platoInput.value.trim();
    if (!momento || !plato) return mostrarToast('Completá momento y plato', 'error');
    postData({ action: 'addMenu', payload: { momento, plato, propuestoPor: getYo() } });
    platoInput.value = '';
}

function votarMenu(id) { postData({ action: 'voteMenu', payload: { id, votante: getYo() } }); }

function agregarLogistica() {
    const itemInput = document.getElementById('log-item');
    const item = itemInput.value.trim();
    const categoria = document.getElementById('log-categoria').value;
    const cantidadNecesaria = document.getElementById('log-cantidad').value;
    const prioridad = document.getElementById('log-prioridad').value;
    if (!item) return mostrarToast('Escribí un ítem', 'error');
    postData({ action: 'addLogistica', payload: { item, categoria, cantidadNecesaria, prioridad } });
    itemInput.value = '';
}

// ================= UI HELPERS =================
function toggleLoader(show) {
    const l = document.getElementById('loader');
    show ? l.classList.remove('hidden') : l.classList.add('hidden');
}

// ---------- Pull to refresh (mobile) ----------
function initPullToRefresh() {
    const main = document.getElementById('main-scroll');
    const indicator = document.getElementById('pull-indicator');
    let startY = 0, pulling = false;

    main.addEventListener('touchstart', (e) => {
        if (window.scrollY <= 0) { startY = e.touches[0].clientY; pulling = true; }
    }, { passive: true });

    main.addEventListener('touchmove', (e) => {
        if (!pulling) return;
        const diff = e.touches[0].clientY - startY;
        if (diff > 60) {
            indicator.classList.remove('hidden');
            indicator.classList.add('ready');
        }
    }, { passive: true });

    main.addEventListener('touchend', () => {
        if (pulling && indicator.classList.contains('ready')) {
            cargarDatos();
        }
        indicator.classList.add('hidden');
        indicator.classList.remove('ready');
        pulling = false;
    });
}

// --- CONFIGURACIÓN DE SEGURIDAD ---
const EMAILS_ADMIN = ["diegomr949@gmail.com", "yesicaponcepaiva@gmail.com"]; 

// Callback que ejecuta Google al loguearse con éxito
function handleCredentialResponse(response) {
    const data = decodificarJWT(response.credential);
    
    if (EMAILS_ADMIN.includes(data.email)) {
        mostrarToast('¡Acceso autorizado!', 'ok');
        document.getElementById('login-container').classList.add('hidden');
        document.getElementById('admin-content').classList.remove('hidden');
        // Renderizar datos de las nuevas secciones
        renderCabanas(datosGlobales.cabanas);
        renderAsado(datosGlobales.asado);
    } else {
        mostrarToast('Acceso denegado. Email no autorizado.', 'error');
    }
}

// Función para abrir el token (JWT) sin librerías externas
function decodificarJWT(token) {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(window.atob(base64).split('').map(function(c) {
        return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
    }).join(''));
    return JSON.parse(jsonPayload);
}

// --- RENDERIZADO PRIVADO ---
function renderCabanas(cabanas = []) {
    const contenedor = document.getElementById('lista-cabanas');
    contenedor.innerHTML = '';
    
    // Agrupamos por cabaña para mostrarlo ordenado
    const agrupado = [1,2,3,4,5,6].map(num => `Cabaña ${num}`);
    
    agrupado.forEach(cabNombre => {
        const asignaciones = cabanas.filter(c => c.Cabana === cabNombre);
        let ocupantesHTML = asignaciones.length > 0 
            ? asignaciones.map(a => `<span class="resp-chip">${esc(a.Ocupantes)} <button class="chip-x" onclick="borrarCabana('${a.ID}')">×</button></span>`).join('')
            : '<small style="color:var(--ink-soft);">Vacía</small>';
            
        contenedor.innerHTML += `
            <div class="list-item" style="flex-direction:column; align-items:flex-start;">
                <strong>${cabNombre}</strong>
                <div class="resp-chips" style="margin-top:6px;">${ocupantesHTML}</div>
            </div>`;
    });
}

function renderAsado(asado = []) {
    const contenedor = document.getElementById('lista-asado');
    contenedor.innerHTML = '';
    asado.forEach(a => {
        const comprado = a.Comprado === 'Si';
        contenedor.innerHTML += `
            <div class="list-item ${comprado ? 'listo' : ''}">
                <span style="${comprado ? 'text-decoration:line-through; color:gray;' : ''}">${esc(a.Item)}</span>
                <div>
                    ${!comprado ? `<button class="btn-mini" onclick="marcarCompradoAsado('${esc(a.ID)}')">Marcar Comprado</button>` : '✅'}
                    <button class="btn-delete" onclick="borrarAsado('${esc(a.ID)}')">🗑</button>
                </div>
            </div>`;
    });
}

// --- POST DATA ---
function asignarCabana() {
    const cabana = document.getElementById('cabana-numero').value;
    const ocupantes = document.getElementById('cabana-ocupantes').value;
    if(!ocupantes) return;
    postData({ action: 'addCabana', payload: { cabana, ocupantes } });
}

function agregarItemAsado() {
    const item = document.getElementById('asado-item').value;
    if(!item) return;
    postData({ action: 'addAsado', payload: { item } });
}

function borrarCabana(id) { postData({ action: 'deleteCabana', payload: { id } }); }
function borrarAsado(id) { postData({ action: 'deleteAsado', payload: { id } }); }
function marcarCompradoAsado(id) { postData({ action: 'checkAsado', payload: { id } }); }