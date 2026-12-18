// 1. Conexión con Supabase
const SUPABASE_URL = "https://dkrinxkttflnxofqqqnb.supabase.co";
const SUPABASE_KEY = "sb_publishable_uVUEdJyu8K7pBFn7R_DNAA_WMhkFbnk";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// Elementos generales del DOM
const loginScreen = document.getElementById("login-screen");
const appScreen = document.getElementById("app-screen");
const loginForm = document.getElementById("login-form");
const loginError = document.getElementById("login-error");
const userEmailSpan = document.getElementById("user-email");
const userRoleSpan = document.getElementById("user-role");
const mainContainer = document.getElementById("main-container");

// Elementos de Documentos
const listaDocs = document.getElementById("lista-docs");
const buscador = document.getElementById("buscador");
const metricDocs = document.getElementById("metric-docs");
const btnNuevoDoc = document.getElementById("btn-nuevo-doc");
const modalNuevoDoc = document.getElementById("modal-nuevo-doc");
const filtroDocTipoSelect = document.getElementById("filtro-doc-tipo");
const docsContador = document.getElementById("docs-contador");

// Elementos de Personal
const btnNuevoPersonal = document.getElementById("btn-nuevo-personal");
const filtroPvcSelect = document.getElementById("filtro-pvc");
const filtroModalidadSelect = document.getElementById("filtro-modalidad");
const buscadorPersonal = document.getElementById("buscador-personal");
const modalPerfil = document.getElementById("modal-perfil-personal");
const modalEditar = document.getElementById("modal-editar-personal");
const btnAbrirModal = document.getElementById("btn-abrir-modal");
const btnEliminarPersonal = document.getElementById("btn-eliminar-personal");

// Elementos de Calendario
const btnNuevoEvento = document.getElementById("btn-nuevo-evento");
const modalNuevoEvento = document.getElementById("modal-nuevo-evento");
const modalDetalleEvento = document.getElementById("modal-detalle-evento");
const btnEliminarEvento = document.getElementById("btn-eliminar-evento");

let documentosCache = [];
let personalCache = [];
let eventosCache = [];
let esAdmin = false;
let personaActiva = null;
let radarChart = null;
let mapaRntam = null;
let marcadoresMapa = [];

// =========================================================================
// TEMA CLARO / OSCURO
// La clase .dark se aplica en <head> antes de pintar; aquí se sincroniza el
// interruptor, se guarda la preferencia y se repintan los gráficos.
// =========================================================================
const TEMA_STORAGE_KEY = "rntam-tema";
const btnTema = document.getElementById("btn-tema");

function colorTema(variable) {
  return getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
}

function temaOscuroActivo() {
  return document.documentElement.classList.contains("dark");
}

function aplicarDefaultsGraficos() {
  if (!window.Chart) return;
  Chart.defaults.font.family = "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif";
  Chart.defaults.color = colorTema("--text-muted");
  Chart.defaults.borderColor = colorTema("--border");
}

function sincronizarInterruptorTema() {
  const oscuro = temaOscuroActivo();
  btnTema.setAttribute("aria-checked", String(oscuro));
  btnTema.title = oscuro ? "Cambiar a modo claro" : "Cambiar a modo oscuro";
}

function repintarGraficosPorTema() {
  aplicarDefaultsGraficos();
  if (radarChart) {
    const datos = radarChart.data.datasets[0].data.slice();
    radarChart.destroy();
    radarChart = null;
    inicializarOActualizarRadar(datos);
  }
  if (typeof chartFondosCategoria !== "undefined" && (chartFondosCategoria || chartFondosFuente)) {
    chartFondosCategoria?.destroy();
    chartFondosFuente?.destroy();
    chartFondosCategoria = null;
    chartFondosFuente = null;
    try { renderizarGraficosFondos(); } catch (err) { console.warn("No se pudieron repintar los gráficos de Fondos:", err); }
  }
}

btnTema.addEventListener("click", () => {
  const oscuro = !temaOscuroActivo();
  document.documentElement.classList.toggle("dark", oscuro);
  try { localStorage.setItem(TEMA_STORAGE_KEY, oscuro ? "oscuro" : "claro"); } catch (e) {}
  sincronizarInterruptorTema();
  repintarGraficosPorTema();
});

sincronizarInterruptorTema();
aplicarDefaultsGraficos();
requestAnimationFrame(() => document.body.classList.add("theme-ready"));

// Estado de filtros de Documentos
let docFiltroTiempo = "todos"; // "todos" | "semana" | "mes_actual" | "mes_anterior"
const TIPOS_DOC_BASE = ["Informe", "Reporte", "Acta", "Oficio", "Memorándum"];

// Estado del Calendario
const fechaActual = new Date();
let calAnio = fechaActual.getFullYear();
let calMes = fechaActual.getMonth();
let calModoZoom = "mes";
let agendaCategoriaFiltro = "todos";
let eventoDetalleActivo = null;

const NOMBRES_MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
];

const NOMBRES_MESES_CORTO = [
  "ene", "feb", "mar", "abr", "may", "jun",
  "jul", "ago", "sep", "oct", "nov", "dic"
];

// 11 Ubicaciones exactas en WGS84 (convertidas desde UTM Zona 19S)
const PUNTOS_MAPA = [
  { valor: "Yarinal", etiqueta: "PVC Yarinal", tipo: "pvc", coords: [-12.930048, -69.666234] },
  { valor: "Sandoval", etiqueta: "PVC Sandoval", tipo: "pvc", coords: [-12.599793, -69.068731] },
  { valor: "Otorongo", etiqueta: "PVC Otorongo", tipo: "pvc", coords: [-13.033374, -70.077037] },
  { valor: "Malinowski", etiqueta: "PVC Malinowski", tipo: "pvc", coords: [-12.933939, -69.517436] },
  { valor: "La Torre", etiqueta: "PVC La Torre", tipo: "pvc", coords: [-12.828066, -69.289755] },
  { valor: "Jorge Chávez", etiqueta: "PVC Jorge Chávez", tipo: "pvc", coords: [-12.664918, -69.159184] },
  { valor: "Huisene", etiqueta: "PVC Huisene", tipo: "pvc", coords: [-12.516362, -68.815302] },
  { valor: "Briolo", etiqueta: "PVC Briolo", tipo: "pvc", coords: [-12.556381, -68.912483] },
  { valor: "Azul", etiqueta: "PVC Azul", tipo: "pvc", coords: [-13.043612, -69.911493] },
  { valor: "Base Temporal Fátima", etiqueta: "Base Temporal Fátima", tipo: "base", coords: [-13.009952, -70.006344] },
  { valor: "Sede Central", etiqueta: "Sede Administrativa RNTAM", tipo: "sede", coords: [-12.595154, -69.189338] }
];

// =========================================================================
// 2. AUTENTICACIÓN Y ROLES
// =========================================================================
async function verificarSesion() {
  const { data: { session } } = await db.auth.getSession();
  if (session) {
    await mostrarPortal(session.user);
  } else {
    loginScreen.classList.remove("hidden");
    appScreen.classList.add("hidden");
  }
}

async function mostrarPortal(user) {
  loginScreen.classList.add("hidden");
  appScreen.classList.remove("hidden");
  userEmailSpan.textContent = user.email;
  usuarioActualId = user.id;

  const { data: perfil } = await db
    .from("perfiles")
    .select("rol, nombre_completo, cargo")
    .eq("id", user.id)
    .single();

  esAdmin = perfil?.rol === "admin";
  pintarSaludoInicio(perfil?.nombre_completo, user.email);
  ["btn-gestionar-usuarios", "btn-nueva-noticia", "btn-nuevo-acceso", "btn-gestionar-galeria",
    "btn-exportar-csv", "btn-imprimir-fondos", "btn-exportar-word"]
    .forEach(id => document.getElementById(id).classList.toggle("hidden", !esAdmin));

  if (esAdmin) {
    btnNuevoDoc.classList.remove("hidden");
    btnNuevoPersonal.classList.remove("hidden");
    btnAbrirModal.classList.remove("hidden");
    btnEliminarPersonal.classList.remove("hidden");
    btnNuevoEvento.classList.remove("hidden");
    btnEliminarEvento.classList.remove("hidden");
    btnNuevoDron.classList.remove("hidden");
    btnNuevoMapa.classList.remove("hidden");
    btnNuevaFuente.classList.remove("hidden");
    btnNuevoGasto.classList.remove("hidden");
    userRoleSpan.textContent = ETIQUETAS_ROL.admin;
  } else {
    btnNuevoDoc.classList.add("hidden");
    btnNuevoPersonal.classList.add("hidden");
    btnAbrirModal.classList.add("hidden");
    btnEliminarPersonal.classList.add("hidden");
    btnNuevoEvento.classList.add("hidden");
    btnEliminarEvento.classList.add("hidden");
    btnNuevoDron.classList.add("hidden");
    btnNuevoMapa.classList.add("hidden");
    btnNuevaFuente.classList.add("hidden");
    btnNuevoGasto.classList.add("hidden");
    userRoleSpan.textContent = ETIQUETAS_ROL.lector;
  }

  await Promise.all([cargarDocumentos(), cargarPersonal(), cargarCalendario(), cargarDron360(), cargarMapas(), cargarFondos(), cargarInicio()]);
  renderizarResumenInicio();
}

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  loginError.textContent = "";

  const email = document.getElementById("login-email").value;
  const password = document.getElementById("login-password").value;

  const { data, error } = await db.auth.signInWithPassword({ email, password });

  if (error) {
    loginError.textContent = "Correo o contraseña incorrectos.";
  } else {
    loginForm.reset();
    await mostrarPortal(data.user);
  }
});

document.getElementById("btn-logout").addEventListener("click", async () => {
  await db.auth.signOut();
  esAdmin = false;
  limpiarVisorDron();
  limpiarVisorMapa();
  limpiarInicio();
  limpiarVisorDoc();
  loginScreen.classList.remove("hidden");
  appScreen.classList.add("hidden");
});

// =========================================================================
// 3. NAVEGACIÓN POR PESTAÑAS
// =========================================================================
const botones = document.querySelectorAll(".nav-btn[data-tab]");
const secciones = document.querySelectorAll(".tab-content");

botones.forEach(boton => {
  boton.addEventListener("click", () => {
    botones.forEach(b => b.classList.remove("active"));
    secciones.forEach(s => s.classList.remove("active"));

    boton.classList.add("active");
    const tabId = boton.dataset.tab;
    document.getElementById(tabId).classList.add("active");

    if (tabId === "inicio" || tabId === "documentos" || tabId === "personal" || tabId === "calendario" || tabId === "dron360" || tabId === "mapas" || tabId === "fondos") {
      mainContainer.classList.add("wide-mode");
    } else {
      mainContainer.classList.remove("wide-mode");
    }

    if (tabId === "personal") {
      inicializarMapaSiNoExiste();
      setTimeout(() => {
        if (mapaRntam) {
          mapaRntam.invalidateSize();
          ajustarEncuadreMapa();
        }
      }, 80);
    }

    if (tabId === "calendario") {
      renderizarAgendaYCalendario();
    }

    if (tabId === "dron360") {
      cargarIframeDronPendiente();
    }

    if (tabId === "mapas") {
      cargarVistaMapaPendiente();
    }

    if (tabId === "fondos") {
      renderizarFondos();
    }

    if (tabId === "inicio") {
      renderizarResumenInicio();
    }

    if (tabId === "documentos") {
      cargarVisorDocPendiente();
    }
  });
});

// =========================================================================
// 4. MÓDULO DOCUMENTOS (FILTROS DINÁMICOS, AGREGAR, EDITAR Y ELIMINAR)
// =========================================================================
function normalizarTipoDoc(texto) {
  const limpio = String(texto || "").trim();
  if (!limpio) return "General";
  return limpio.charAt(0).toUpperCase() + limpio.slice(1);
}

function formatearFechaPeru(fechaStr) {
  const dt = parsearFechaLocal(fechaStr);
  if (!dt) return "Sin fecha";
  const d = String(dt.getDate()).padStart(2, "0");
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  return `${d}/${m}/${dt.getFullYear()}`;
}

function obtenerFechaPublicacionDoc(doc) {
  if (doc.fecha_publicacion && /^\d{4}-\d{2}-\d{2}$/.test(doc.fecha_publicacion)) {
    return doc.fecha_publicacion;
  }
  if (doc.creado_en) {
    return String(doc.creado_en).slice(0, 10);
  }
  return "";
}

function actualizarTiposDocumento() {
  const mapaTipos = new Map();
  TIPOS_DOC_BASE.forEach(t => mapaTipos.set(t.toLowerCase(), t));

  documentosCache.forEach(doc => {
    const tipo = normalizarTipoDoc(doc.tipo_documento);
    if (!mapaTipos.has(tipo.toLowerCase())) {
      mapaTipos.set(tipo.toLowerCase(), tipo);
    }
  });

  const tiposOrdenados = Array.from(mapaTipos.values());

  const datalistTipos = document.getElementById("datalist-tipos-doc");
  datalistTipos.innerHTML = tiposOrdenados
    .map(t => `<option value="${escaparAtributo(t)}">`)
    .join("");

  const valorPrevio = filtroDocTipoSelect.value;
  filtroDocTipoSelect.innerHTML = `<option value="">Todos los tipos</option>` +
    tiposOrdenados
      .map(t => `<option value="${escaparAtributo(t)}">${t}</option>`)
      .join("");

  if (valorPrevio && mapaTipos.has(valorPrevio.toLowerCase())) {
    filtroDocTipoSelect.value = mapaTipos.get(valorPrevio.toLowerCase());
  }
}

function cumpleFiltroTiempoDoc(fechaISO) {
  if (docFiltroTiempo === "todos") return true;
  const dt = parsearFechaLocal(fechaISO);
  if (!dt) return false;

  const hoy = new Date();
  const hoyLocal = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());

  if (docFiltroTiempo === "semana") {
    const offsetLunes = (hoyLocal.getDay() + 6) % 7;
    const inicioSemana = new Date(hoyLocal.getFullYear(), hoyLocal.getMonth(), hoyLocal.getDate() - offsetLunes);
    const finSemana = new Date(inicioSemana.getFullYear(), inicioSemana.getMonth(), inicioSemana.getDate() + 6);
    return dt >= inicioSemana && dt <= finSemana;
  }

  if (docFiltroTiempo === "mes_actual") {
    return dt.getFullYear() === hoyLocal.getFullYear() && dt.getMonth() === hoyLocal.getMonth();
  }

  if (docFiltroTiempo === "mes_anterior") {
    const mesAnt = new Date(hoyLocal.getFullYear(), hoyLocal.getMonth() - 1, 1);
    return dt.getFullYear() === mesAnt.getFullYear() && dt.getMonth() === mesAnt.getMonth();
  }

  return true;
}

async function cargarDocumentos() {
  const { data, error } = await db
    .from("documentos")
    .select("*")
    .order("creado_en", { ascending: false });

  if (error) {
    console.error("Error al cargar documentos:", error);
    return;
  }

  documentosCache = (data || []).sort((a, b) =>
    obtenerFechaPublicacionDoc(b).localeCompare(obtenerFechaPublicacionDoc(a))
  );

  metricDocs.textContent = documentosCache.length;
  actualizarTiposDocumento();
  renderizarDocs();
  if (docSeleccionadoId !== null) {
    if (documentosCache.some(d => d.id === docSeleccionadoId)) {
      seleccionarDocumento(docSeleccionadoId);
    } else {
      limpiarVisorDoc();
    }
  }
}

function escaparAtributo(texto) {
  return String(texto).replace(/"/g, "&quot;");
}

function renderizarDocs() {
  listaDocs.innerHTML = "";
  const texto = buscador.value.toLowerCase().trim();
  const tipoFiltro = filtroDocTipoSelect.value.toLowerCase();

  const filtrados = documentosCache.filter(doc => {
    const tipoDoc = normalizarTipoDoc(doc.tipo_documento);
    const fechaPub = obtenerFechaPublicacionDoc(doc);

    const coincideTipo = !tipoFiltro || tipoDoc.toLowerCase() === tipoFiltro;
    const coincideTiempo = cumpleFiltroTiempoDoc(fechaPub);
    const coincideTexto =
      (doc.titulo || "").toLowerCase().includes(texto) ||
      tipoDoc.toLowerCase().includes(texto) ||
      (doc.sector || "").toLowerCase().includes(texto) ||
      (doc.responsable || "").toLowerCase().includes(texto);

    return coincideTipo && coincideTiempo && coincideTexto;
  });

  docsContador.textContent = `Mostrando: ${filtrados.length} ${filtrados.length === 1 ? "documento" : "documentos"}`;

  if (filtrados.length === 0) {
    listaDocs.innerHTML = `<li class="empty-roster">No hay documentos que coincidan con los filtros seleccionados.</li>`;
    return;
  }

  filtrados.forEach(doc => {
    const li = document.createElement("li");
    const enlace = analizarEnlaceDoc(doc.enlace);
    li.className = "mapa-item doc-sel-item" +
      (!enlace ? " sin-enlace" : enlace.externo ? " no-drive" : "") +
      (doc.id === docSeleccionadoId ? " selected" : "");
    li.tabIndex = 0;
    li.dataset.id = doc.id;

    const fechaPub = obtenerFechaPublicacionDoc(doc);
    const meta = [`<span>Publicado: ${escaparHTML(formatearFechaPeru(fechaPub))}</span>`];
    if (doc.fecha_elaboracion) meta.push(`<span>Elaborado: ${escaparHTML(formatearFechaPeru(doc.fecha_elaboracion))}</span>`);
    if (doc.sector) meta.push(`<span>${escaparHTML(doc.sector)}</span>`);
    if (doc.responsable) meta.push(`<span>${escaparHTML(doc.responsable)}</span>`);
    if (!enlace) meta.push(`<span>Sin enlace</span>`);

    li.innerHTML = `
      <div class="doc-title-row">
        <span class="doc-type-badge">${escaparHTML(normalizarTipoDoc(doc.tipo_documento))}</span>
      </div>
      <span class="doc-sel-titulo">${escaparHTML(doc.titulo || "(sin título)")}</span>
      <div class="doc-meta">${meta.join("")}</div>`;
    listaDocs.appendChild(li);
  });
}

// ---------- Vista previa de documentos ----------
let docSeleccionadoId = null;
let docIframePendiente = null;
const docIframe = document.getElementById("doc-iframe");
const docStage = document.getElementById("doc-stage");
const docEmptyState = document.getElementById("doc-empty-state");
const docAviso = document.createElement("div");
docAviso.className = "doc-aviso hidden";
docStage.appendChild(docAviso);

// Devuelve cómo mostrar el enlace: vista previa de Drive / Docs / carpeta, o externo (solo "Abrir").
function analizarEnlaceDoc(valor) {
  const texto = String(valor || "").trim();
  if (!texto) return null;
  let url;
  try {
    url = new URL(texto);
  } catch {
    const idSuelto = extraerIdDrive(texto);
    return idSuelto ? { ...urlsDocDrive(idSuelto), externo: false } : null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;

  const host = url.hostname.toLowerCase();
  if (host === "docs.google.com") {
    const m = url.pathname.match(/\/(document|spreadsheets|presentation|forms)\/d\/([\w-]{10,})/);
    if (m) {
      const base = `https://docs.google.com/${m[1]}/d/${encodeURIComponent(m[2])}`;
      const formatoPdf = m[1] === "forms" ? null : `${base}/export?format=pdf`;
      return {
        externo: false,
        preview: m[1] === "forms" ? `${base}/viewform?embedded=true` : `${base}/preview`,
        ver: url.href,
        descarga: formatoPdf
      };
    }
  }
  if (host === "drive.google.com") {
    const carpeta = url.pathname.match(/\/folders\/([\w-]{10,})/);
    if (carpeta) {
      return {
        externo: false,
        carpeta: true,
        preview: `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(carpeta[1])}#list`,
        ver: url.href,
        descarga: null
      };
    }
  }
  const idDrive = extraerIdDrive(texto);
  if (idDrive) return { ...urlsDocDrive(idDrive), externo: false };

  return { externo: true, preview: null, ver: url.href, descarga: null };
}

function urlsDocDrive(id) {
  const u = construirUrlsDrive(id);
  return { preview: u.preview, ver: u.ver, descarga: u.descarga };
}

function documentosVisible() {
  return document.getElementById("documentos").classList.contains("active");
}

function seleccionarDocumento(id) {
  const doc = documentosCache.find(d => d.id === id);
  if (!doc) return;
  docSeleccionadoId = id;
  listaDocs.querySelectorAll(".doc-sel-item").forEach(li =>
    li.classList.toggle("selected", Number(li.dataset.id) === id));

  document.getElementById("doc-visor-titulo").textContent = doc.titulo || "(sin título)";
  const meta = [`<span class="doc-type-badge">${escaparHTML(normalizarTipoDoc(doc.tipo_documento))}</span>`,
    `<span>Publicado: ${escaparHTML(formatearFechaPeru(obtenerFechaPublicacionDoc(doc)))}</span>`];
  if (doc.fecha_elaboracion) meta.push(`<span>Elaborado: ${escaparHTML(formatearFechaPeru(doc.fecha_elaboracion))}</span>`);
  if (doc.sector) meta.push(`<span>Sector: ${escaparHTML(doc.sector)}</span>`);
  if (doc.responsable) meta.push(`<span>Responsable: ${escaparHTML(doc.responsable)}</span>`);
  document.getElementById("doc-visor-meta").innerHTML = meta.join("");

  const enlace = analizarEnlaceDoc(doc.enlace);
  const btnAbrir = document.getElementById("btn-doc-abrir");
  const btnDescargar = document.getElementById("btn-doc-descargar");
  btnAbrir.classList.toggle("hidden", !enlace);
  btnDescargar.classList.toggle("hidden", !enlace?.descarga);
  if (enlace) {
    btnAbrir.href = enlace.ver;
    btnAbrir.textContent = enlace.externo ? "Abrir enlace ↗" : "Abrir en Drive ↗";
  }
  if (enlace?.descarga) btnDescargar.href = enlace.descarga;
  document.getElementById("btn-editar-doc").classList.toggle("hidden", !esAdmin);
  document.getElementById("btn-eliminar-doc").classList.toggle("hidden", !esAdmin);

  docEmptyState.classList.add("hidden");
  if (enlace?.preview) {
    docAviso.classList.add("hidden");
    docIframe.classList.remove("hidden");
    if (documentosVisible()) {
      docIframe.src = enlace.preview;
      docIframePendiente = null;
    } else {
      docIframePendiente = enlace.preview;
    }
    return;
  }

  docIframe.classList.add("hidden");
  docIframe.src = "about:blank";
  docIframePendiente = null;
  docAviso.classList.remove("hidden");
  docAviso.innerHTML = enlace
    ? `<strong>Vista previa no disponible</strong>
       <p>Este enlace no es de Google Drive, por eso no se puede mostrar dentro del portal. Ábrelo en una pestaña nueva.</p>
       <a class="btn-primary btn-sm" href="${escaparHTML(enlace.ver)}" target="_blank" rel="noopener noreferrer">Abrir enlace ↗</a>`
    : `<strong>Documento sin enlace</strong>
       <p>Este registro no tiene un archivo asociado.${esAdmin ? " Usa «Editar» para pegar el enlace de Google Drive." : ""}</p>`;
}

// Se llama al abrir la pestaña: carga el iframe pendiente o elige el primer documento.
function cargarVisorDocPendiente() {
  if (docIframePendiente) {
    docIframe.src = docIframePendiente;
    docIframePendiente = null;
    return;
  }
  if (docSeleccionadoId === null) {
    const primero = listaDocs.querySelector(".doc-sel-item");
    if (primero) seleccionarDocumento(Number(primero.dataset.id));
  }
}

function limpiarVisorDoc() {
  docSeleccionadoId = null;
  docIframePendiente = null;
  docIframe.src = "about:blank";
  docIframe.classList.add("hidden");
  docAviso.classList.add("hidden");
  docEmptyState.classList.remove("hidden");
  document.getElementById("doc-visor-titulo").textContent = "Selecciona un documento";
  document.getElementById("doc-visor-meta").innerHTML = "<span>Elige un documento de la lista para verlo aquí</span>";
  ["btn-doc-abrir", "btn-doc-descargar", "btn-editar-doc", "btn-eliminar-doc"]
    .forEach(id => document.getElementById(id).classList.add("hidden"));
}

listaDocs.addEventListener("click", (e) => {
  const item = e.target.closest(".doc-sel-item");
  if (item) seleccionarDocumento(Number(item.dataset.id));
});
listaDocs.addEventListener("keydown", (e) => {
  const item = e.target.closest(".doc-sel-item");
  if (item && (e.key === "Enter" || e.key === " ")) {
    e.preventDefault();
    seleccionarDocumento(Number(item.dataset.id));
  }
});

buscador.addEventListener("input", renderizarDocs);
filtroDocTipoSelect.addEventListener("change", renderizarDocs);

document.getElementById("filtro-doc-tiempo").addEventListener("click", (e) => {
  if (!e.target.classList.contains("chip-filter")) return;
  document.querySelectorAll("#filtro-doc-tiempo .chip-filter").forEach(b => b.classList.remove("active"));
  e.target.classList.add("active");
  docFiltroTiempo = e.target.dataset.tiempo;
  renderizarDocs();
});

// Abrir modal para AGREGAR nuevo documento
btnNuevoDoc.addEventListener("click", () => {
  if (!esAdmin) return;
  document.getElementById("form-doc").reset();
  document.getElementById("doc-id").value = "";
  document.getElementById("modal-doc-titulo").textContent = "Agregar Documento";
  document.getElementById("btn-submit-doc").textContent = "Guardar documento";
  const hoyISO = formatearISO(new Date());
  document.getElementById("doc-fecha-pub").value = hoyISO;
  document.getElementById("doc-fecha-elab").value = hoyISO;
  modalNuevoDoc.classList.remove("hidden");
});

const cerrarModalNuevoDoc = () => modalNuevoDoc.classList.add("hidden");
document.getElementById("btn-cerrar-doc").addEventListener("click", cerrarModalNuevoDoc);
document.getElementById("btn-cancelar-doc").addEventListener("click", cerrarModalNuevoDoc);
modalNuevoDoc.addEventListener("click", (e) => {
  if (e.target === modalNuevoDoc) cerrarModalNuevoDoc();
});

// Guardar (Insertar nuevo o Actualizar existente sin duplicar)
document.getElementById("form-doc").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!esAdmin) return;

  const idTexto = document.getElementById("doc-id").value;
  const datosDoc = {
    tipo_documento: normalizarTipoDoc(document.getElementById("doc-tipo").value),
    titulo: document.getElementById("doc-titulo").value.trim(),
    fecha_publicacion: document.getElementById("doc-fecha-pub").value,
    fecha_elaboracion: document.getElementById("doc-fecha-elab").value,
    enlace: document.getElementById("doc-enlace").value.trim() || null
  };

  let error = null;

  if (idTexto === "") {
    const res = await db.from("documentos").insert([datosDoc]);
    error = res.error;
  } else {
    const res = await db.from("documentos").update(datosDoc).eq("id", Number(idTexto));
    error = res.error;
  }

  if (error) {
    alert("Error al guardar el documento: " + error.message);
  } else {
    cerrarModalNuevoDoc();
    await cargarDocumentos();
  }
});

// Editar y Eliminar el documento abierto en el visor
document.getElementById("btn-editar-doc").addEventListener("click", () => {
  if (!esAdmin) return;
  const doc = documentosCache.find(d => d.id === docSeleccionadoId);
  if (!doc) return;

  document.getElementById("doc-id").value = doc.id;
  document.getElementById("modal-doc-titulo").textContent = "Editar Documento";
  document.getElementById("btn-submit-doc").textContent = "Actualizar documento";
  document.getElementById("doc-tipo").value = normalizarTipoDoc(doc.tipo_documento);
  document.getElementById("doc-titulo").value = doc.titulo || "";
  document.getElementById("doc-fecha-pub").value = obtenerFechaPublicacionDoc(doc);
  document.getElementById("doc-fecha-elab").value = doc.fecha_elaboracion || "";
  document.getElementById("doc-enlace").value = doc.enlace || "";

  modalNuevoDoc.classList.remove("hidden");
});

document.getElementById("btn-eliminar-doc").addEventListener("click", async () => {
  if (!esAdmin) return;
  const doc = documentosCache.find(d => d.id === docSeleccionadoId);
  if (!doc) return;
  if (!confirm(`¿Seguro que deseas eliminar "${doc.titulo}"?`)) return;

  const { error } = await db.from("documentos").delete().eq("id", doc.id);
  if (error) {
    alert("No se pudo eliminar: " + error.message);
  } else {
    await cargarDocumentos();
  }
});

// =========================================================================
// 5. MÓDULO PERSONAL RNTAM
// =========================================================================
function obtenerAvatar(persona) {
  if (persona && persona.foto_url && persona.foto_url.trim() !== "") {
    return persona.foto_url;
  }
  const n = (persona?.nombres || "?").trim()[0] || "";
  const a = (persona?.apellidos || "?").trim()[0] || "";
  const iniciales = (n + a).toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120">
    <rect width="120" height="120" fill="#30303f"/>
    <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle"
          fill="#ededf3" font-family="Inter, sans-serif" font-size="40" font-weight="500">${iniciales}</text>
  </svg>`;
  return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
}

function calcularEdad(fechaNac) {
  if (!fechaNac) return null;
  const hoy = new Date();
  const nac = new Date(fechaNac + "T00:00:00");
  if (isNaN(nac.getTime())) return null;
  let edad = hoy.getFullYear() - nac.getFullYear();
  const mes = hoy.getMonth() - nac.getMonth();
  if (mes < 0 || (mes === 0 && hoy.getDate() < nac.getDate())) {
    edad--;
  }
  return edad >= 0 ? edad : null;
}

function formatearNombreUbicacion(valor) {
  if (!valor) return "Sede Administrativa RNTAM";
  const encontrado = PUNTOS_MAPA.find(p => p.valor.toLowerCase() === valor.toLowerCase());
  return encontrado ? encontrado.etiqueta : valor;
}

function crearIconoMapa(tipo, activo = false) {
  return L.divIcon({
    className: "",
    html: `<div class="custom-pin pin-${tipo}${activo ? " pin-active" : ""}"></div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9]
  });
}

function ajustarEncuadreMapa() {
  if (!mapaRntam) return;
  const bounds = L.latLngBounds(PUNTOS_MAPA.map(p => p.coords));
  mapaRntam.fitBounds(bounds, { padding: [26, 26] });
}

function actualizarMarcadoresActivos() {
  const pvcActual = filtroPvcSelect.value.toLowerCase();
  marcadoresMapa.forEach(({ punto, marker }) => {
    const esActivo = pvcActual !== "" && punto.valor.toLowerCase() === pvcActual;
    marker.setIcon(crearIconoMapa(punto.tipo, esActivo));
  });
}

// Límites oficiales (convertidos de los shapefiles UTM 19S a GeoJSON WGS84 en /capas).
// Colores: ANP relleno RGB(255,255,115) y línea RGB(230,230,0); ZA relleno RGB(204,204,204) y línea RGB(104,104,104).
// Relleno con 75% de transparencia (opacidad 0.25) y línea opaca.
const CAPAS_LIMITES = [
  {
    archivo: "capas/za_rntam.geojson",
    nombre: "Zona de Amortiguamiento",
    estilo: { color: "rgb(104, 104, 104)", weight: 2, opacity: 1, fillColor: "rgb(204, 204, 204)", fillOpacity: 0.25 },
    popup: p => `<div class="capa-popup"><strong>Zona de Amortiguamiento</strong>RN ${escaparHTML(p.anp_nomb || "Tambopata")}` +
      (p.za_super ? `<br>Superficie: ${Number(p.za_super).toLocaleString("es-PE", { maximumFractionDigits: 2 })} ha` : "") +
      (p.za_baler ? `<br><small>${escaparHTML(p.za_baler)}</small>` : "") + `</div>`
  },
  {
    archivo: "capas/anp_rntam.geojson",
    nombre: "Reserva Nacional Tambopata",
    estilo: { color: "rgb(230, 230, 0)", weight: 2, opacity: 1, fillColor: "rgb(255, 255, 115)", fillOpacity: 0.25 },
    popup: p => `<div class="capa-popup"><strong>${escaparHTML(p.anp_cate || "Reserva Nacional")} ${escaparHTML(p.anp_nomb || "Tambopata")}</strong>` +
      (p.anp_suleg ? `Superficie legal: ${Number(p.anp_suleg).toLocaleString("es-PE")} ha` : "") +
      (p.anp_balec ? `<br><small>Creación: ${escaparHTML(p.anp_balec)}</small>` : "") + `</div>`
  }
];

async function cargarCapasLimites(controlCapas) {
  for (const capa of CAPAS_LIMITES) {
    try {
      const resp = await fetch(capa.archivo);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const datos = await resp.json();
      const capaGeo = L.geoJSON(datos, {
        style: () => capa.estilo,
        onEachFeature: (feature, layer) => layer.bindPopup(capa.popup(feature.properties || {}))
      });
      if (!mapaRntam) return; // se cerró sesión mientras cargaba
      capaGeo.addTo(mapaRntam);
      controlCapas.addOverlay(capaGeo, capa.nombre);
    } catch (err) {
      console.error(`No se pudo cargar la capa ${capa.nombre}:`, err.message);
    }
  }
}

function inicializarMapaSiNoExiste() {
  if (mapaRntam) return;
  mapaRntam = L.map("mapa-rntam").setView([-12.78, -69.45], 9);

  // Capa base por defecto: satélite (Esri World Imagery, sin API key)
  const capaSatelite = L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    {
      maxZoom: 19,
      attribution: "Imágenes &copy; Esri, Maxar, Earthstar Geographics | RNTAM"
    }
  ).addTo(mapaRntam);

  // Alternativa: calles (OpenStreetMap). La clase permite oscurecerla en modo oscuro.
  const capaCalles = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    className: "tiles-calles",
    attribution: "&copy; OpenStreetMap | RNTAM"
  });

  const controlCapas = L.control.layers(
    { "Satélite": capaSatelite, "Calles": capaCalles },
    null,
    { position: "topright" }
  ).addTo(mapaRntam);
  cargarCapasLimites(controlCapas);

  marcadoresMapa = PUNTOS_MAPA.map(punto => {
    const marker = L.marker(punto.coords, {
      icon: crearIconoMapa(punto.tipo, false)
    }).addTo(mapaRntam);

    marker.bindTooltip(punto.etiqueta, { direction: "top", offset: [0, -8] });
    marker.bindPopup(`<strong>${punto.etiqueta}</strong><br><small>Personal filtrado en el panel izquierdo</small>`);

    marker.on("click", () => {
      filtroPvcSelect.value = punto.valor;
      actualizarMarcadoresActivos();
      renderizarRosterYStats();
    });

    return { punto, marker };
  });

  ajustarEncuadreMapa();
}

function inicializarOActualizarRadar(datosSkills) {
  const ctx = document.getElementById("radar-skills").getContext("2d");

  if (!radarChart) {
    radarChart = new Chart(ctx, {
      type: "radar",
      data: {
        labels: ["Moto", "Carro", "Carguero", "Peque-peque", "Fuera de borda"],
        datasets: [{
          label: "Nivel de Habilidad",
          data: datosSkills,
          backgroundColor: colorTema("--accent-ring"),
          borderColor: colorTema("--accent"),
          borderWidth: 2,
          pointBackgroundColor: colorTema("--c-amber"),
          pointBorderColor: colorTema("--surface"),
          pointRadius: 4.5
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: 8 },
        plugins: { legend: { display: false } },
        scales: {
          r: {
            min: 0,
            max: 3,
            ticks: {
              stepSize: 1,
              backdropColor: "transparent",
              color: colorTema("--text-muted"),
              font: { size: 11, weight: "500" }
            },
            grid: { color: colorTema("--border") },
            angleLines: { color: colorTema("--border-strong") },
            pointLabels: {
              color: colorTema("--text"),
              font: { size: 12, weight: "500" }
            }
          }
        }
      }
    });
  } else {
    radarChart.data.datasets[0].data = datosSkills;
    radarChart.resize();
    radarChart.update();
  }
}

function poblarDatalistPersonal() {
  const datalist = document.getElementById("datalist-personal-rntam");
  if (!datalist) return;
  datalist.innerHTML = personalCache
    .map(p => `<option value="${escaparAtributo(p.nombres + " " + p.apellidos)}">`)
    .join("");
}

async function cargarPersonal() {
  const { data, error } = await db
    .from("personal")
    .select("*")
    .order("apellidos", { ascending: true });

  if (error) {
    console.error("Error al cargar personal:", error);
    return;
  }

  personalCache = data || [];
  poblarDatalistPersonal();
  renderizarRosterYStats();
  renderizarAgendaYCalendario();
}

function abrirVentanaPerfil(persona) {
  personaActiva = persona;
  const edad = calcularEdad(persona.fecha_nacimiento);

  document.getElementById("det-foto").src = obtenerAvatar(persona);
  document.getElementById("det-nombre").textContent = `${persona.nombres} ${persona.apellidos}`;
  document.getElementById("det-cargo").textContent = persona.cargo || "-";
  document.getElementById("det-dni").textContent = persona.dni || "-";
  document.getElementById("det-edad").textContent = edad !== null ? `${edad} años` : "No registrada";
  document.getElementById("det-modalidad").textContent = persona.modalidad || "-";
  document.getElementById("det-pvc").textContent = formatearNombreUbicacion(persona.pvc_asignado);

  document.querySelectorAll(".avatar-card").forEach(card => {
    card.classList.toggle("selected", Number(card.dataset.id) === persona.id);
  });

  modalPerfil.classList.remove("hidden");

  requestAnimationFrame(() => {
    inicializarOActualizarRadar([
      persona.skill_moto || 0,
      persona.skill_carro || 0,
      persona.skill_carguero || 0,
      persona.skill_peque_peque || 0,
      persona.skill_fuera_borda || 0
    ]);
  });
}

function cerrarVentanaPerfil() {
  modalPerfil.classList.add("hidden");
}

function actualizarConteoHabilidad(lista, campo, prefijo) {
  let avz = 0, int = 0, bas = 0, nul = 0;

  lista.forEach(p => {
    const val = Number(p[campo] || 0);
    if (val === 3) avz++;
    else if (val === 2) int++;
    else if (val === 1) bas++;
    else nul++;
  });

  document.getElementById(`${prefijo}-op`).textContent = avz + int + bas;
  document.getElementById(`${prefijo}-avz`).textContent = avz;
  document.getElementById(`${prefijo}-int`).textContent = int;
  document.getElementById(`${prefijo}-bas`).textContent = bas;
  document.getElementById(`${prefijo}-nul`).textContent = nul;
}

function renderizarRosterYStats() {
  const grid = document.getElementById("roster-grid");
  const pvcFiltro = filtroPvcSelect.value;
  const modFiltro = filtroModalidadSelect.value;
  const textoBuscador = buscadorPersonal.value.toLowerCase().trim();

  const filtrados = personalCache.filter(p => {
    const pvcPersona = (p.pvc_asignado || "Sede Central").toLowerCase();
    const modPersona = (p.modalidad || "").toLowerCase();
    const cargoPersona = (p.cargo || "").toLowerCase();

    let coincidePvc = true;
    if (pvcFiltro) {
      if (pvcFiltro.toLowerCase() === "sede central") {
        coincidePvc = pvcPersona === "sede central" || pvcPersona.includes("administrativa");
      } else {
        coincidePvc = pvcPersona === pvcFiltro.toLowerCase();
      }
    }

    let coincideMod = true;
    if (modFiltro === "LEY_31991") {
      coincideMod = modPersona.includes("31991") || modPersona.includes("ley");
    } else if (modFiltro === "CAS") {
      coincideMod = modPersona.includes("cas");
    } else if (modFiltro === "LOCADOR") {
      coincideMod = modPersona.includes("orden") || modPersona.includes("locador") || cargoPersona.includes("locador");
    } else if (modFiltro === "SKILL_CARRO") {
      coincideMod = Number(p.skill_carro || 0) >= 1;
    } else if (modFiltro === "SKILL_MOTO") {
      coincideMod = Number(p.skill_moto || 0) >= 1;
    } else if (modFiltro === "SKILL_FLUVIAL") {
      coincideMod = Number(p.skill_peque_peque || 0) >= 1 || Number(p.skill_fuera_borda || 0) >= 1;
    }

    const coincideTexto =
      (p.nombres || "").toLowerCase().includes(textoBuscador) ||
      (p.apellidos || "").toLowerCase().includes(textoBuscador) ||
      (p.dni || "").includes(textoBuscador) ||
      cargoPersona.includes(textoBuscador);

    return coincidePvc && coincideMod && coincideTexto;
  });

  const etiquetaPvc = pvcFiltro ? formatearNombreUbicacion(pvcFiltro) : "Todos los sectores";
  document.getElementById("filtro-activo-texto").textContent =
    `Mostrando: ${etiquetaPvc} (${filtrados.length} ${filtrados.length === 1 ? "persona" : "personas"})`;

  grid.innerHTML = "";
  if (filtrados.length === 0) {
    grid.innerHTML = `<p class="empty-roster">No hay personal registrado con este filtro.</p>`;
  } else {
    filtrados.forEach(p => {
      const primerNombre = (p.nombres || "").trim().split(" ")[0];
      const avatarFallback = obtenerAvatar({ ...p, foto_url: "" });
      const card = document.createElement("div");
      card.className = "avatar-card" + (personaActiva && personaActiva.id === p.id ? " selected" : "");
      card.dataset.id = p.id;
      card.title = `${p.nombres} ${p.apellidos} — ${formatearNombreUbicacion(p.pvc_asignado)}`;
      card.innerHTML = `
        <img src="${obtenerAvatar(p)}" alt="${primerNombre}" onerror="this.src='${avatarFallback}'">
        <span>${primerNombre}</span>
      `;
      card.addEventListener("click", () => abrirVentanaPerfil(p));
      grid.appendChild(card);
    });
  }

  document.getElementById("stat-total").textContent = filtrados.length;

  let totalCas = 0, totalLey = 0, totalLocador = 0;
  filtrados.forEach(p => {
    const mod = (p.modalidad || "").toLowerCase();
    const cargo = (p.cargo || "").toLowerCase();
    if (mod.includes("cas")) totalCas++;
    else if (mod.includes("31991") || mod.includes("ley")) totalLey++;
    else if (mod.includes("orden") || mod.includes("locador") || cargo.includes("locador")) totalLocador++;
  });

  document.getElementById("stat-cas").textContent = totalCas;
  document.getElementById("stat-ley").textContent = totalLey;
  document.getElementById("stat-locador").textContent = totalLocador;

  actualizarConteoHabilidad(filtrados, "skill_carro", "carro");
  actualizarConteoHabilidad(filtrados, "skill_moto", "moto");
  actualizarConteoHabilidad(filtrados, "skill_carguero", "carguero");
  actualizarConteoHabilidad(filtrados, "skill_peque_peque", "peque");
  actualizarConteoHabilidad(filtrados, "skill_fuera_borda", "fuera");
}

filtroPvcSelect.addEventListener("change", () => {
  actualizarMarcadoresActivos();
  renderizarRosterYStats();

  const pvcSel = filtroPvcSelect.value;
  if (!mapaRntam) return;

  if (!pvcSel) {
    ajustarEncuadreMapa();
  } else {
    const encontrado = marcadoresMapa.find(m => m.punto.valor.toLowerCase() === pvcSel.toLowerCase());
    if (encontrado) {
      mapaRntam.setView(encontrado.punto.coords, 11, { animate: true });
      encontrado.marker.openPopup();
    }
  }
});

filtroModalidadSelect.addEventListener("change", renderizarRosterYStats);
buscadorPersonal.addEventListener("input", renderizarRosterYStats);

document.getElementById("btn-limpiar-filtros-personal").addEventListener("click", () => {
  filtroPvcSelect.value = "";
  filtroModalidadSelect.value = "";
  buscadorPersonal.value = "";
  actualizarMarcadoresActivos();
  renderizarRosterYStats();
  if (mapaRntam) {
    mapaRntam.closePopup();
    ajustarEncuadreMapa();
  }
});

document.getElementById("btn-cerrar-perfil").addEventListener("click", cerrarVentanaPerfil);
modalPerfil.addEventListener("click", (e) => {
  if (e.target === modalPerfil) cerrarVentanaPerfil();
});

btnNuevoPersonal.addEventListener("click", () => {
  if (!esAdmin) return;
  document.getElementById("edit-id").value = "";
  document.getElementById("modal-titulo").textContent = "Agregar Nuevo Personal";
  document.getElementById("edit-nombres").value = "";
  document.getElementById("edit-apellidos").value = "";
  document.getElementById("edit-dni").value = "";
  document.getElementById("edit-nacimiento").value = "";
  document.getElementById("edit-cargo").value = "GUARDAPARQUE";
  document.getElementById("edit-modalidad").value = "LEY N° 31991";
  document.getElementById("edit-pvc").value = filtroPvcSelect.value || "Sede Central";
  document.getElementById("edit-foto").value = "";
  document.getElementById("edit-moto").value = "0";
  document.getElementById("edit-carro").value = "0";
  document.getElementById("edit-carguero").value = "0";
  document.getElementById("edit-peque").value = "0";
  document.getElementById("edit-fuera").value = "0";
  modalEditar.classList.remove("hidden");
});

btnAbrirModal.addEventListener("click", () => {
  if (!esAdmin || !personaActiva) return;
  cerrarVentanaPerfil();
  document.getElementById("edit-id").value = personaActiva.id;
  document.getElementById("modal-titulo").textContent = "Editar Perfil / Skills";
  document.getElementById("edit-nombres").value = personaActiva.nombres || "";
  document.getElementById("edit-apellidos").value = personaActiva.apellidos || "";
  document.getElementById("edit-dni").value = personaActiva.dni || "";
  document.getElementById("edit-nacimiento").value = personaActiva.fecha_nacimiento || "";
  document.getElementById("edit-cargo").value = personaActiva.cargo || "GUARDAPARQUE";
  document.getElementById("edit-modalidad").value = personaActiva.modalidad || "LEY N° 31991";
  document.getElementById("edit-pvc").value = personaActiva.pvc_asignado || "Sede Central";
  document.getElementById("edit-foto").value = personaActiva.foto_url || "";
  document.getElementById("edit-moto").value = personaActiva.skill_moto || 0;
  document.getElementById("edit-carro").value = personaActiva.skill_carro || 0;
  document.getElementById("edit-carguero").value = personaActiva.skill_carguero || 0;
  document.getElementById("edit-peque").value = personaActiva.skill_peque_peque || 0;
  document.getElementById("edit-fuera").value = personaActiva.skill_fuera_borda || 0;
  modalEditar.classList.remove("hidden");
});

const cerrarModalEditar = () => modalEditar.classList.add("hidden");
document.getElementById("btn-cerrar-modal").addEventListener("click", cerrarModalEditar);
document.getElementById("btn-cancelar-modal").addEventListener("click", cerrarModalEditar);
modalEditar.addEventListener("click", (e) => {
  if (e.target === modalEditar) cerrarModalEditar();
});

document.getElementById("form-editar-personal").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!esAdmin) return;

  const idTexto = document.getElementById("edit-id").value;
  const datos = {
    nombres: document.getElementById("edit-nombres").value.trim().toUpperCase(),
    apellidos: document.getElementById("edit-apellidos").value.trim().toUpperCase(),
    dni: document.getElementById("edit-dni").value.trim(),
    fecha_nacimiento: document.getElementById("edit-nacimiento").value,
    cargo: document.getElementById("edit-cargo").value.trim().toUpperCase(),
    modalidad: document.getElementById("edit-modalidad").value.trim().toUpperCase(),
    pvc_asignado: document.getElementById("edit-pvc").value,
    foto_url: document.getElementById("edit-foto").value.trim(),
    skill_moto: Number(document.getElementById("edit-moto").value),
    skill_carro: Number(document.getElementById("edit-carro").value),
    skill_carguero: Number(document.getElementById("edit-carguero").value),
    skill_peque_peque: Number(document.getElementById("edit-peque").value),
    skill_fuera_borda: Number(document.getElementById("edit-fuera").value)
  };

  let personaGuardada = null;

  if (idTexto === "") {
    const { data, error } = await db.from("personal").insert([datos]).select().single();
    if (error) {
      alert("Error al agregar personal: " + error.message);
      return;
    }
    personaGuardada = data;
  } else {
    const { data, error } = await db.from("personal").update(datos).eq("id", Number(idTexto)).select().single();
    if (error) {
      alert("Error al actualizar perfil: " + error.message);
      return;
    }
    personaGuardada = data;
  }

  cerrarModalEditar();
  await cargarPersonal();
  if (personaGuardada) abrirVentanaPerfil(personaGuardada);
});

btnEliminarPersonal.addEventListener("click", async () => {
  if (!esAdmin || !personaActiva) return;

  const nombreCompleto = `${personaActiva.nombres} ${personaActiva.apellidos}`;
  if (!confirm(`¿Seguro que deseas quitar a ${nombreCompleto} del registro de personal?`)) return;

  const { error } = await db.from("personal").delete().eq("id", personaActiva.id);
  if (error) {
    alert("No se pudo eliminar: " + error.message);
  } else {
    personaActiva = null;
    cerrarVentanaPerfil();
    await cargarPersonal();
  }
});

// =========================================================================
// 6. MÓDULO CALENDARIO DEL PERSONAL Y GESTIÓN OPERATIVA
// =========================================================================
function parsearFechaLocal(fechaStr) {
  if (!fechaStr || !/^\d{4}-\d{2}-\d{2}$/.test(fechaStr)) return null;
  const [y, m, d] = fechaStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatearISO(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function sumarDiasCalendario(fechaStr, dias) {
  const base = parsearFechaLocal(fechaStr);
  if (!base) return "";
  const resultado = new Date(base.getFullYear(), base.getMonth(), base.getDate() + Number(dias));
  return formatearISO(resultado);
}

function calcularDiferenciaDias(fechaStr) {
  const hoy = new Date();
  const hoyLocal = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const objetivo = parsearFechaLocal(fechaStr);
  if (!objetivo) return 0;
  return Math.round((objetivo - hoyLocal) / (1000 * 60 * 60 * 24));
}

function formatearFechaHumana(fechaStr) {
  const dt = parsearFechaLocal(fechaStr);
  if (!dt) return fechaStr;
  return `${dt.getDate()} de ${NOMBRES_MESES[dt.getMonth()].toLowerCase()}`;
}

function formatearEtiquetaRelativa(diffDias, fechaStr) {
  const fechaCorta = formatearFechaHumana(fechaStr);
  if (diffDias === 0) return `Hoy (${fechaCorta})`;
  if (diffDias === 1) return `Mañana (${fechaCorta})`;
  if (diffDias > 1) return `En ${diffDias} días (${fechaCorta})`;
  if (diffDias === -1) return `Ayer (${fechaCorta})`;
  return `Hace ${Math.abs(diffDias)} días (${fechaCorta})`;
}

const ETIQUETAS_CATEGORIA = {
  os: "Orden de Servicio",
  cumpleanos: "Cumpleaños",
  tarea: "Delegación",
  feriado: "Feriado"
};

async function cargarCalendario() {
  const { data, error } = await db
    .from("calendario_eventos")
    .select("*")
    .order("fecha", { ascending: true });

  if (error) {
    console.warn("Tabla calendario_eventos aún no disponible o sin registros:", error.message);
    eventosCache = [];
  } else {
    eventosCache = data || [];
  }

  renderizarAgendaYCalendario();
}

function obtenerEventosProyectadosParaAnio(anio) {
  const lista = [];

  eventosCache.forEach(ev => {
    const dt = parsearFechaLocal(ev.fecha);
    if (!dt) return;

    if (ev.es_anual || ev.categoria === "cumpleanos") {
      const fechaAnio = formatearISO(new Date(anio, dt.getMonth(), dt.getDate()));
      lista.push({ ...ev, fechaEfectiva: fechaAnio, origen: "bd" });
    } else if (dt.getFullYear() === anio) {
      lista.push({ ...ev, fechaEfectiva: ev.fecha, origen: "bd" });
    }
  });

  personalCache.forEach(p => {
    const dtNac = parsearFechaLocal(p.fecha_nacimiento);
    if (!dtNac) return;

    const fechaCumple = formatearISO(new Date(anio, dtNac.getMonth(), dtNac.getDate()));
    const nombreCompleto = `${p.nombres} ${p.apellidos}`.trim();

    lista.push({
      id: `personal-${p.id}-${anio}`,
      categoria: "cumpleanos",
      titulo: `Cumpleaños de ${nombreCompleto}`,
      fecha: p.fecha_nacimiento,
      fechaEfectiva: fechaCumple,
      es_anual: true,
      responsable: nombreCompleto,
      descripcion: `Personal asignado a ${formatearNombreUbicacion(p.pvc_asignado)} (${p.cargo})`,
      origen: "personal"
    });
  });

  return lista;
}

function obtenerProximosEventosOrdenados() {
  const hoy = new Date();
  const anioActual = hoy.getFullYear();
  const candidatos = [
    ...obtenerEventosProyectadosParaAnio(anioActual),
    ...obtenerEventosProyectadosParaAnio(anioActual + 1)
  ];

  const vistos = new Set();
  const futuros = [];

  candidatos
    .map(ev => ({ ...ev, diffDias: calcularDiferenciaDias(ev.fechaEfectiva) }))
    .filter(ev => ev.diffDias >= 0)
    .sort((a, b) => a.diffDias - b.diffDias)
    .forEach(ev => {
      const claveUnica = `${ev.origen}-${ev.id}-${ev.categoria}-${ev.titulo}`;
      if (!vistos.has(claveUnica)) {
        vistos.add(claveUnica);
        futuros.push(ev);
      }
    });

  return futuros;
}

function renderizarAgendaCronologica() {
  const contenedor = document.getElementById("agenda-lista");
  const proximos = obtenerProximosEventosOrdenados().filter(ev =>
    agendaCategoriaFiltro === "todos" || ev.categoria === agendaCategoriaFiltro
  );

  document.getElementById("agenda-subtitulo").textContent =
    `${proximos.length} ${proximos.length === 1 ? "evento próximo" : "eventos próximos"}`;

  if (proximos.length === 0) {
    contenedor.innerHTML = `<p class="empty-roster">No hay eventos próximos en esta categoría.</p>`;
    return;
  }

  contenedor.innerHTML = "";
  proximos.forEach(ev => {
    const esAlertaAmbar = ev.categoria === "os" && ev.diffDias <= 5;
    const item = document.createElement("div");
    item.className = `agenda-item cat-${ev.categoria}${esAlertaAmbar ? " alerta-ambar" : ""}`;

    const textoRelativo = formatearEtiquetaRelativa(ev.diffDias, ev.fechaEfectiva);
    const detalleSub = ev.categoria === "os"
      ? `${ev.codigo_os || "OS"} · Resp: ${ev.responsable || "Sin asignar"}`
      : ev.responsable
        ? `Responsable: ${ev.responsable}`
        : ev.descripcion || "";

    item.innerHTML = `
      <div class="agenda-item-top">
        <span class="rel-time">${esAlertaAmbar ? "⚠️ " : ""}${textoRelativo}</span>
        <span class="cat-badge badge-${ev.categoria}">${ETIQUETAS_CATEGORIA[ev.categoria]}</span>
      </div>
      <div class="agenda-item-title">${ev.titulo}</div>
      ${detalleSub ? `<div class="agenda-item-sub">${detalleSub}</div>` : ""}
    `;

    item.addEventListener("click", () => abrirDetalleEvento(ev));
    contenedor.appendChild(item);
  });
}

function renderizarVistaMensual() {
  document.getElementById("cal-titulo-periodo").textContent = `${NOMBRES_MESES[calMes]} ${calAnio}`;
  const grid = document.getElementById("cal-grid-mes");
  grid.innerHTML = "";

  const eventosAnio = obtenerEventosProyectadosParaAnio(calAnio);
  const mapaPorFecha = new Map();
  eventosAnio.forEach(ev => {
    if (!mapaPorFecha.has(ev.fechaEfectiva)) mapaPorFecha.set(ev.fechaEfectiva, []);
    mapaPorFecha.get(ev.fechaEfectiva).push(ev);
  });

  const hoyISO = formatearISO(new Date());
  const primerDiaMes = new Date(calAnio, calMes, 1);
  const offsetInicio = (primerDiaMes.getDay() + 6) % 7;
  const diasEnMes = new Date(calAnio, calMes + 1, 0).getDate();
  const totalCeldas = Math.ceil((offsetInicio + diasEnMes) / 7) * 7;

  for (let i = 0; i < totalCeldas; i++) {
    const fechaCelda = new Date(calAnio, calMes, 1 - offsetInicio + i);
    const iso = formatearISO(fechaCelda);
    const esMesActual = fechaCelda.getMonth() === calMes;
    const eventosDia = mapaPorFecha.get(iso) || [];
    const tieneFeriado = eventosDia.some(e => e.categoria === "feriado");

    const celda = document.createElement("div");
    celda.className = "cal-day-cell"
      + (!esMesActual ? " other-month" : "")
      + (tieneFeriado ? " is-holiday" : "")
      + (iso === hoyISO ? " is-today" : "");

    const headerDia = document.createElement("div");
    headerDia.className = "cal-day-num";
    headerDia.innerHTML = `<span>${fechaCelda.getDate()}</span>${iso === hoyISO ? '<span class="today-pill">Hoy</span>' : ""}`;
    celda.appendChild(headerDia);

    const stack = document.createElement("div");
    stack.className = "cal-events-stack";

    eventosDia.forEach(ev => {
      const diff = calcularDiferenciaDias(ev.fechaEfectiva);
      const alerta = ev.categoria === "os" && diff >= 0 && diff <= 5;
      const chip = document.createElement("div");
      chip.className = `cal-chip cat-${ev.categoria}${alerta ? " alerta-ambar" : ""}`;
      chip.textContent = ev.titulo;
      chip.title = `${ev.titulo} (${ETIQUETAS_CATEGORIA[ev.categoria]})`;
      chip.addEventListener("click", (e) => {
        e.stopPropagation();
        abrirDetalleEvento(ev);
      });
      stack.appendChild(chip);
    });

    celda.appendChild(stack);
    grid.appendChild(celda);
  }
}

function renderizarVistaAnual() {
  document.getElementById("cal-titulo-periodo").textContent = `Año ${calAnio}`;
  const gridAnio = document.getElementById("cal-grid-anio");
  gridAnio.innerHTML = "";

  const eventosAnio = obtenerEventosProyectadosParaAnio(calAnio);
  const conteoPorFecha = new Map();
  eventosAnio.forEach(ev => {
    conteoPorFecha.set(ev.fechaEfectiva, (conteoPorFecha.get(ev.fechaEfectiva) || 0) + 1);
  });

  const hoy = new Date();
  const hoyISO = formatearISO(hoy);

  for (let m = 0; m < 12; m++) {
    const card = document.createElement("div");
    const esMesActual = calAnio === hoy.getFullYear() && m === hoy.getMonth();
    card.className = "mini-month-card" + (esMesActual ? " current-month" : "");

    const primerDia = new Date(calAnio, m, 1);
    const offset = (primerDia.getDay() + 6) % 7;
    const diasMes = new Date(calAnio, m + 1, 0).getDate();

    let totalEventosMes = 0;
    let celdasHTML = "";

    for (let b = 0; b < offset; b++) {
      celdasHTML += `<span class="mini-day"></span>`;
    }

    for (let d = 1; d <= diasMes; d++) {
      const iso = formatearISO(new Date(calAnio, m, d));
      const carga = conteoPorFecha.get(iso) || 0;
      totalEventosMes += carga;
      const heatClass = carga >= 3 ? " heat-3" : carga === 2 ? " heat-2" : carga === 1 ? " heat-1" : "";
      const todayClass = iso === hoyISO ? " is-today-mini" : "";
      celdasHTML += `<span class="mini-day${heatClass}${todayClass}">${d}</span>`;
    }

    card.innerHTML = `
      <div class="mini-month-title">
        <span>${NOMBRES_MESES[m]}</span>
        <span class="mini-month-count">${totalEventosMes} ev.</span>
      </div>
      <div class="mini-days-grid">${celdasHTML}</div>
    `;

    card.addEventListener("click", () => {
      calMes = m;
      cambiarZoomCalendario("mes");
    });

    gridAnio.appendChild(card);
  }
}

function cambiarZoomCalendario(nuevoModo) {
  calModoZoom = nuevoModo;
  const vistaMes = document.getElementById("cal-vista-mes");
  const vistaAnio = document.getElementById("cal-vista-anio");
  const btnZoom = document.getElementById("btn-cal-zoom");

  if (calModoZoom === "anio") {
    vistaMes.classList.add("hidden");
    vistaAnio.classList.remove("hidden");
    btnZoom.textContent = "Vista Mensual (Zoom In)";
    renderizarVistaAnual();
  } else {
    vistaAnio.classList.add("hidden");
    vistaMes.classList.remove("hidden");
    btnZoom.textContent = "Vista Anual (Zoom Out)";
    renderizarVistaMensual();
  }
}

function renderizarAgendaYCalendario() {
  renderizarAgendaCronologica();
  if (calModoZoom === "anio") {
    renderizarVistaAnual();
  } else {
    renderizarVistaMensual();
  }
}

document.getElementById("btn-cal-prev").addEventListener("click", () => {
  if (calModoZoom === "anio") {
    calAnio--;
  } else {
    calMes--;
    if (calMes < 0) {
      calMes = 11;
      calAnio--;
    }
  }
  renderizarAgendaYCalendario();
});

document.getElementById("btn-cal-next").addEventListener("click", () => {
  if (calModoZoom === "anio") {
    calAnio++;
  } else {
    calMes++;
    if (calMes > 11) {
      calMes = 0;
      calAnio++;
    }
  }
  renderizarAgendaYCalendario();
});

document.getElementById("btn-cal-hoy").addEventListener("click", () => {
  const hoy = new Date();
  calAnio = hoy.getFullYear();
  calMes = hoy.getMonth();
  cambiarZoomCalendario("mes");
});

document.getElementById("btn-cal-zoom").addEventListener("click", () => {
  cambiarZoomCalendario(calModoZoom === "mes" ? "anio" : "mes");
});

const calSurface = document.getElementById("cal-zoom-surface");
calSurface.addEventListener("wheel", (e) => {
  if (!e.ctrlKey) return;
  e.preventDefault();
  if (e.deltaY > 0 && calModoZoom === "mes") {
    cambiarZoomCalendario("anio");
  } else if (e.deltaY < 0 && calModoZoom === "anio") {
    cambiarZoomCalendario("mes");
  }
}, { passive: false });

let distanciaPellizcoInicial = null;
calSurface.addEventListener("touchstart", (e) => {
  if (e.touches.length === 2) {
    distanciaPellizcoInicial = Math.hypot(
      e.touches[0].clientX - e.touches[1].clientX,
      e.touches[0].clientY - e.touches[1].clientY
    );
  }
}, { passive: true });

calSurface.addEventListener("touchmove", (e) => {
  if (e.touches.length === 2 && distanciaPellizcoInicial !== null) {
    const distActual = Math.hypot(
      e.touches[0].clientX - e.touches[1].clientX,
      e.touches[0].clientY - e.touches[1].clientY
    );
    if (distActual < distanciaPellizcoInicial - 35 && calModoZoom === "mes") {
      cambiarZoomCalendario("anio");
      distanciaPellizcoInicial = null;
    } else if (distActual > distanciaPellizcoInicial + 35 && calModoZoom === "anio") {
      cambiarZoomCalendario("mes");
      distanciaPellizcoInicial = null;
    }
  }
}, { passive: true });

document.getElementById("agenda-filtros").addEventListener("click", (e) => {
  if (!e.target.classList.contains("chip-filter")) return;
  document.querySelectorAll("#agenda-filtros .chip-filter").forEach(b => b.classList.remove("active"));
  e.target.classList.add("active");
  agendaCategoriaFiltro = e.target.dataset.cat;
  renderizarAgendaCronologica();
});

// =========================================================================
// 7. MODAL DE REGISTRO DE EVENTOS Y ÓRDENES DE SERVICIO (SOLO ADMIN)
// =========================================================================
const evCategoriaSelect = document.getElementById("ev-categoria");
const bloqueSimple = document.getElementById("bloque-evento-simple");
const bloqueOs = document.getElementById("bloque-evento-os");
const osEntregablesLista = document.getElementById("os-entregables-lista");

function actualizarVistaFormularioEvento() {
  const cat = evCategoriaSelect.value;
  if (cat === "os") {
    bloqueOs.classList.remove("hidden");
    bloqueSimple.classList.add("hidden");
  } else {
    bloqueOs.classList.add("hidden");
    bloqueSimple.classList.remove("hidden");

    const lblTitulo = document.getElementById("lbl-ev-titulo");
    const grpResp = document.getElementById("grupo-ev-responsable");
    const grpAnual = document.getElementById("grupo-ev-anual");
    const chkAnual = document.getElementById("ev-es-anual");

    if (cat === "cumpleanos") {
      lblTitulo.textContent = "Nombre del Cumpleañero(a)";
      grpResp.classList.add("hidden");
      grpAnual.classList.remove("hidden");
      chkAnual.checked = true;
    } else if (cat === "feriado") {
      lblTitulo.textContent = "Nombre del Feriado";
      grpResp.classList.add("hidden");
      grpAnual.classList.remove("hidden");
      chkAnual.checked = false;
    } else {
      lblTitulo.textContent = "Tarea / Función Delegada";
      grpResp.classList.remove("hidden");
      grpAnual.classList.add("hidden");
      chkAnual.checked = false;
    }
  }
}

function recalcularFechasEntregablesOS() {
  const fechaEmision = document.getElementById("os-fecha-emision").value;
  const modo = document.getElementById("os-modo-plazo").value;
  const filas = osEntregablesLista.querySelectorAll(".os-entregable-row");

  let fechaCursor = fechaEmision;

  filas.forEach((fila, index) => {
    fila.querySelector(".ent-label").textContent = `Entregable ${index + 1}:`;
    const dias = parseInt(fila.querySelector(".ent-dias").value, 10);
    const previewSpan = fila.querySelector(".os-preview-date");

    if (!fechaEmision || isNaN(dias) || dias <= 0) {
      previewSpan.textContent = "Define emisión y días";
      return;
    }

    const baseCalculo = modo === "secuencial" ? fechaCursor : fechaEmision;
    const fechaVenc = sumarDiasCalendario(baseCalculo, dias);
    fechaCursor = fechaVenc;

    const dt = parsearFechaLocal(fechaVenc);
    previewSpan.textContent = dt
      ? `Vence: ${dt.getDate()} ${NOMBRES_MESES_CORTO[dt.getMonth()]} ${dt.getFullYear()}`
      : "-";
  });
}

function agregarFilaEntregableOS(diasDefecto = 25) {
  const fila = document.createElement("div");
  fila.className = "os-entregable-row";
  fila.innerHTML = `
    <strong class="ent-label">Entregable:</strong>
    <input type="number" class="ent-dias" min="1" max="365" value="${diasDefecto}" placeholder="Días" required>
    <span class="os-preview-date">-</span>
    <button type="button" class="btn-remove-ent" title="Quitar entregable">&times;</button>
  `;

  fila.querySelector(".ent-dias").addEventListener("input", recalcularFechasEntregablesOS);
  fila.querySelector(".btn-remove-ent").addEventListener("click", () => {
    if (osEntregablesLista.children.length > 1) {
      fila.remove();
      recalcularFechasEntregablesOS();
    }
  });

  osEntregablesLista.appendChild(fila);
  recalcularFechasEntregablesOS();
}

evCategoriaSelect.addEventListener("change", actualizarVistaFormularioEvento);
document.getElementById("os-fecha-emision").addEventListener("change", recalcularFechasEntregablesOS);
document.getElementById("os-modo-plazo").addEventListener("change", recalcularFechasEntregablesOS);
document.getElementById("btn-add-entregable").addEventListener("click", () => agregarFilaEntregableOS(25));

btnNuevoEvento.addEventListener("click", () => {
  if (!esAdmin) return;
  document.getElementById("form-nuevo-evento").reset();
  evCategoriaSelect.value = "os";
  const hoyISO = formatearISO(new Date());
  document.getElementById("ev-fecha").value = hoyISO;
  document.getElementById("os-fecha-emision").value = hoyISO;

  osEntregablesLista.innerHTML = "";
  agregarFilaEntregableOS(25);
  agregarFilaEntregableOS(25);

  actualizarVistaFormularioEvento();
  modalNuevoEvento.classList.remove("hidden");
});

const cerrarModalNuevoEvento = () => modalNuevoEvento.classList.add("hidden");
document.getElementById("btn-cerrar-evento").addEventListener("click", cerrarModalNuevoEvento);
document.getElementById("btn-cancelar-evento").addEventListener("click", cerrarModalNuevoEvento);
modalNuevoEvento.addEventListener("click", (e) => {
  if (e.target === modalNuevoEvento) cerrarModalNuevoEvento();
});

document.getElementById("form-nuevo-evento").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!esAdmin) return;

  const cat = evCategoriaSelect.value;
  let registrosAInsertar = [];

  if (cat === "os") {
    const codigo = document.getElementById("os-codigo").value.trim();
    const responsable = document.getElementById("os-responsable").value.trim();
    const fechaEmision = document.getElementById("os-fecha-emision").value;
    const modo = document.getElementById("os-modo-plazo").value;

    if (!codigo || !fechaEmision) {
      alert("Ingresa el código de la Orden de Servicio y la Fecha de Emisión.");
      return;
    }

    const filas = osEntregablesLista.querySelectorAll(".os-entregable-row");
    const grupoOs = `OS-${Date.now()}`;
    let fechaCursor = fechaEmision;

    filas.forEach((fila, idx) => {
      const dias = parseInt(fila.querySelector(".ent-dias").value, 10);
      if (isNaN(dias) || dias <= 0) return;

      const base = modo === "secuencial" ? fechaCursor : fechaEmision;
      const fechaVenc = sumarDiasCalendario(base, dias);
      fechaCursor = fechaVenc;

      registrosAInsertar.push({
        categoria: "os",
        titulo: `Entregable ${idx + 1} – ${codigo}`,
        fecha: fechaVenc,
        es_anual: false,
        responsable,
        descripcion: `Plazo de ${dias} días (${modo}) desde emisión ${fechaEmision}`,
        codigo_os: codigo,
        fecha_emision: fechaEmision,
        entregable_num: idx + 1,
        plazo_dias: dias,
        grupo_os: grupoOs
      });
    });

    if (registrosAInsertar.length === 0) {
      alert("Agrega al menos un entregable con días válidos.");
      return;
    }
  } else {
    const tituloRaw = document.getElementById("ev-titulo").value.trim();
    const fecha = document.getElementById("ev-fecha").value;
    if (!tituloRaw || !fecha) {
      alert("Completa el título y la fecha.");
      return;
    }

    const tituloFinal = cat === "cumpleanos" && !tituloRaw.toLowerCase().startsWith("cumpleaños")
      ? `Cumpleaños de ${tituloRaw}`
      : tituloRaw;

    registrosAInsertar.push({
      categoria: cat,
      titulo: tituloFinal,
      fecha,
      es_anual: cat === "cumpleanos" ? true : document.getElementById("ev-es-anual").checked,
      responsable: cat === "tarea" ? document.getElementById("ev-responsable").value.trim() : "",
      descripcion: document.getElementById("ev-descripcion").value.trim()
    });
  }

  const { error } = await db.from("calendario_eventos").insert(registrosAInsertar);
  if (error) {
    alert("Error al guardar en el calendario: " + error.message);
    return;
  }

  cerrarModalNuevoEvento();
  await cargarCalendario();
});

function abrirDetalleEvento(ev) {
  eventoDetalleActivo = ev;
  const badge = document.getElementById("det-ev-badge");
  badge.className = `cat-badge badge-${ev.categoria}`;
  badge.textContent = ETIQUETAS_CATEGORIA[ev.categoria];

  document.getElementById("det-ev-titulo").textContent = ev.titulo;

  const diff = calcularDiferenciaDias(ev.fechaEfectiva);
  const items = [
    `<li><strong>Fecha:</strong> ${ev.fechaEfectiva} (${formatearEtiquetaRelativa(diff, ev.fechaEfectiva)})</li>`
  ];

  if (ev.categoria === "os") {
    items.push(`<li><strong>Orden de Servicio:</strong> ${ev.codigo_os || "-"}</li>`);
    items.push(`<li><strong>Proveedor / Responsable:</strong> ${ev.responsable || "-"}</li>`);
    items.push(`<li><strong>Fecha de Emisión:</strong> ${ev.fecha_emision || "-"}</li>`);
    items.push(`<li><strong>Entregable:</strong> #${ev.entregable_num || 1} (${ev.plazo_dias || 0} días)</li>`);
  } else if (ev.responsable) {
    items.push(`<li><strong>Responsable:</strong> ${ev.responsable}</li>`);
  }

  if (ev.descripcion) {
    items.push(`<li><strong>Detalle:</strong> ${ev.descripcion}</li>`);
  }

  if (ev.origen === "personal") {
    items.push(`<li><small>Sincronizado automáticamente desde la ficha de Personal.</small></li>`);
  }

  document.getElementById("det-ev-lista").innerHTML = items.join("");

  if (esAdmin && ev.origen === "bd") {
    btnEliminarEvento.classList.remove("hidden");
  } else {
    btnEliminarEvento.classList.add("hidden");
  }

  modalDetalleEvento.classList.remove("hidden");
}

const cerrarModalDetalleEvento = () => modalDetalleEvento.classList.add("hidden");
document.getElementById("btn-cerrar-det-evento").addEventListener("click", cerrarModalDetalleEvento);
document.getElementById("btn-ok-det-evento").addEventListener("click", cerrarModalDetalleEvento);
modalDetalleEvento.addEventListener("click", (e) => {
  if (e.target === modalDetalleEvento) cerrarModalDetalleEvento();
});

btnEliminarEvento.addEventListener("click", async () => {
  if (!esAdmin || !eventoDetalleActivo || eventoDetalleActivo.origen !== "bd") return;

  if (!confirm(`¿Eliminar "${eventoDetalleActivo.titulo}" del calendario?`)) return;

  const { error } = await db
    .from("calendario_eventos")
    .delete()
    .eq("id", eventoDetalleActivo.id);

  if (error) {
    alert("No se pudo eliminar: " + error.message);
  } else {
    cerrarModalDetalleEvento();
    await cargarCalendario();
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    cerrarModalNuevoDoc();
    cerrarVentanaPerfil();
    cerrarModalEditar();
    cerrarModalNuevoEvento();
    cerrarModalDetalleEvento();
    cerrarModalDron();
    cerrarModalMapa();
    cerrarModalFuente();
    cerrarModalGasto();
    cerrarModalNoticia();
    cerrarModalAcceso();
    cerrarModalGaleria();
    cerrarModalUsuarios();
  }
});

// =========================================================================
// 7. MÓDULO DRON 360° (KUULA = VISTAS PÚBLICAS / MOMENTO360 = VUELOS INTERNOS)
//    Las imágenes viven en Kuula / Momento360; Supabase solo guarda el enlace.
// =========================================================================
const btnNuevoDron = document.getElementById("btn-nuevo-dron");
const modalDron = document.getElementById("modal-dron360");
const formDron = document.getElementById("form-dron360");
const filtroDronSector = document.getElementById("filtro-dron-sector");
const buscadorDron = document.getElementById("buscador-dron");
const btnEditarDron = document.getElementById("btn-editar-dron");
const btnEliminarDron = document.getElementById("btn-eliminar-dron");
const btnDronExterno = document.getElementById("btn-dron-abrir-externo");
const dronIframe = document.getElementById("dron-iframe");
const dronEmbedInput = document.getElementById("dron-embed");
const dronEmbedAyuda = document.getElementById("dron-embed-ayuda");

let dronCache = [];
let dronActivo = null;
let dronFiltroPrivacidad = "todos";
let dronUrlPendiente = null; // URL a cargar cuando la pestaña sea visible

function escaparHTML(texto) {
  return String(texto ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Si se pega un código <iframe ... src="...">, se extrae solo la URL.
function extraerUrlEmbed(entrada) {
  const texto = String(entrada || "").trim();
  const matchSrc = texto.match(/src\s*=\s*["']([^"']+)["']/i);
  const url = matchSrc ? matchSrc[1] : texto;
  return url.trim().replace(/&amp;/g, "&");
}

// Valida el enlace (solo https) y detecta la plataforma.
// Convierte enlaces de publicación de Kuula (/post/ID) a su forma incrustable (/share/ID).
function analizarEnlace360(entrada) {
  const crudo = extraerUrlEmbed(entrada);
  if (!crudo) return null;

  let url;
  try {
    url = new URL(crudo);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;

  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  let plataforma = "Otro";

  if (host === "kuula.co" || host.endsWith(".kuula.co")) {
    plataforma = "Kuula";
    const matchPost = url.pathname.match(/^\/post\/([^/]+)/);
    if (matchPost) {
      url.pathname = `/share/${matchPost[1]}`;
      if (!url.search) url.search = "?logo=1&info=1&fs=1&vr=0&thumbs=1";
    }
  } else if (host === "momento360.com" || host.endsWith(".momento360.com")) {
    plataforma = "Momento360";
  }

  return { url: url.toString(), plataforma };
}

function claseBadgePlataforma(plataforma) {
  if (plataforma === "Kuula") return "badge-kuula";
  if (plataforma === "Momento360") return "badge-momento";
  return "badge-otro";
}

function claseBadgePrivacidad(privacidad) {
  return privacidad === "Interna" ? "badge-interna" : "badge-publica";
}

// Autodetección de plataforma y privacidad al pegar el enlace
dronEmbedInput.addEventListener("input", () => {
  const analisis = analizarEnlace360(dronEmbedInput.value);
  dronEmbedAyuda.classList.remove("ok", "error");

  if (!dronEmbedInput.value.trim()) {
    dronEmbedAyuda.textContent = "Se detecta la plataforma automáticamente.";
    return;
  }
  if (!analisis) {
    dronEmbedAyuda.textContent = "Enlace no válido: debe empezar con https://";
    dronEmbedAyuda.classList.add("error");
    return;
  }

  dronEmbedAyuda.textContent = `Detectado: ${analisis.plataforma === "Otro" ? "otro visor" : analisis.plataforma}`;
  dronEmbedAyuda.classList.add("ok");

  document.getElementById("dron-plataforma").value = analisis.plataforma;
  if (analisis.plataforma === "Kuula") {
    document.getElementById("dron-privacidad").value = "Pública";
  } else if (analisis.plataforma === "Momento360") {
    document.getElementById("dron-privacidad").value = "Interna";
  }
});

async function cargarDron360() {
  const { data, error } = await db
    .from("dron_360")
    .select("*")
    .order("fecha_vuelo", { ascending: false })
    .order("id", { ascending: false });

  if (error) {
    console.warn("Tabla dron_360 aún no disponible o sin registros:", error.message);
    dronCache = [];
  } else {
    dronCache = data || [];
  }

  renderizarListaDron();

  if (dronCache.length > 0) {
    const seleccionado = (dronActivo && dronCache.find(d => d.id === dronActivo.id)) || dronCache[0];
    seleccionarVistaDron(seleccionado);
  } else {
    limpiarVisorDron();
  }
}

function pestanaDronVisible() {
  return document.getElementById("dron360").classList.contains("active");
}

// El iframe solo se carga cuando la pestaña Dron 360° está abierta (ahorra datos y GPU).
function cargarIframeDronPendiente() {
  if (!dronUrlPendiente) return;
  dronIframe.src = dronUrlPendiente;
  dronUrlPendiente = null;
}

function limpiarVisorDron() {
  dronActivo = null;
  dronUrlPendiente = null;
  document.getElementById("dron-visor-titulo").textContent = "Selecciona una vista 360°";
  document.getElementById("dron-visor-meta").innerHTML =
    `<span>Elige un vuelo de la lista izquierda para explorar el entorno en 360°</span>`;
  dronIframe.src = "about:blank";
  dronIframe.classList.add("hidden");
  document.getElementById("dron-empty-state").classList.remove("hidden");
  document.getElementById("dron-visor-notas").classList.add("hidden");
  btnDronExterno.classList.add("hidden");
  btnEditarDron.classList.add("hidden");
  btnEliminarDron.classList.add("hidden");
}

function seleccionarVistaDron(item) {
  const analisis = analizarEnlace360(item.embed_url);
  dronActivo = item;

  document.getElementById("dron-visor-titulo").textContent = item.titulo;

  const meta = [
    `<span class="cat-badge ${claseBadgePlataforma(item.plataforma)}">${escaparHTML(item.plataforma)}</span>`,
    `<span class="cat-badge ${claseBadgePrivacidad(item.privacidad)}">${escaparHTML(item.privacidad)}</span>`,
    `<span><strong>Sector:</strong> ${escaparHTML(formatearNombreUbicacion(item.sector))}</span>`,
    `<span><strong>Vuelo:</strong> ${formatearFechaPeru(item.fecha_vuelo)}</span>`
  ];
  if (item.altura_m) {
    meta.push(`<span><strong>Altura:</strong> ${escaparHTML(item.altura_m)}</span>`);
  }
  document.getElementById("dron-visor-meta").innerHTML = meta.join("");

  if (analisis) {
    if (dronIframe.src === analisis.url) {
      dronUrlPendiente = null;
    } else {
      if (pestanaDronVisible()) {
        dronIframe.src = analisis.url;
        dronUrlPendiente = null;
      } else {
        dronUrlPendiente = analisis.url;
      }
    }
    dronIframe.classList.remove("hidden");
    document.getElementById("dron-empty-state").classList.add("hidden");
    btnDronExterno.href = analisis.url;
    btnDronExterno.classList.remove("hidden");
  } else {
    dronIframe.src = "about:blank";
    dronIframe.classList.add("hidden");
    document.getElementById("dron-empty-state").classList.remove("hidden");
    btnDronExterno.classList.add("hidden");
  }

  btnEditarDron.classList.toggle("hidden", !esAdmin);
  btnEliminarDron.classList.toggle("hidden", !esAdmin);

  const notasDiv = document.getElementById("dron-visor-notas");
  if (item.notas && item.notas.trim() !== "") {
    notasDiv.textContent = "Notas del vuelo: " + item.notas;
    notasDiv.classList.remove("hidden");
  } else {
    notasDiv.classList.add("hidden");
  }

  document.querySelectorAll(".dron-item").forEach(el => {
    el.classList.toggle("selected", Number(el.dataset.id) === item.id);
  });
}

function renderizarListaDron() {
  const contenedor = document.getElementById("dron-lista");
  const sectorFiltro = filtroDronSector.value.toLowerCase();
  const texto = buscadorDron.value.toLowerCase().trim();

  const filtrados = dronCache.filter(item => {
    const coincideSector = !sectorFiltro || (item.sector || "").toLowerCase() === sectorFiltro;
    const coincidePriv = dronFiltroPrivacidad === "todos" || item.privacidad === dronFiltroPrivacidad;
    const coincideTexto =
      (item.titulo || "").toLowerCase().includes(texto) ||
      (item.notas || "").toLowerCase().includes(texto) ||
      (item.plataforma || "").toLowerCase().includes(texto);
    return coincideSector && coincidePriv && coincideTexto;
  });

  document.getElementById("dron-contador").textContent =
    `${filtrados.length} ${filtrados.length === 1 ? "captura registrada" : "capturas registradas"}`;

  if (filtrados.length === 0) {
    contenedor.innerHTML = `<p class="empty-roster">${
      dronCache.length === 0 ? "Aún no hay vistas 360° registradas." : "No hay vistas 360° en este filtro."
    }</p>`;
    return;
  }

  contenedor.innerHTML = "";
  filtrados.forEach(item => {
    const card = document.createElement("div");
    card.className = "dron-item"
      + (item.privacidad === "Interna" ? " priv-interna" : "")
      + (dronActivo && dronActivo.id === item.id ? " selected" : "");
    card.dataset.id = item.id;
    card.tabIndex = 0;
    card.setAttribute("role", "button");

    card.innerHTML = `
      <div class="dron-badges">
        <span class="cat-badge ${claseBadgePlataforma(item.plataforma)}">${escaparHTML(item.plataforma)}</span>
        <span class="cat-badge ${claseBadgePrivacidad(item.privacidad)}">${escaparHTML(item.privacidad)}</span>
      </div>
      <div class="agenda-item-title">${escaparHTML(item.titulo)}</div>
      <div class="agenda-item-sub">${escaparHTML(formatearNombreUbicacion(item.sector))} · ${formatearFechaPeru(item.fecha_vuelo)}</div>
    `;

    card.addEventListener("click", () => seleccionarVistaDron(item));
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        seleccionarVistaDron(item);
      }
    });
    contenedor.appendChild(card);
  });
}

filtroDronSector.addEventListener("change", renderizarListaDron);
buscadorDron.addEventListener("input", renderizarListaDron);

document.getElementById("filtro-dron-privacidad").addEventListener("click", (e) => {
  if (!e.target.classList.contains("chip-filter")) return;
  document.querySelectorAll("#filtro-dron-privacidad .chip-filter").forEach(b => b.classList.remove("active"));
  e.target.classList.add("active");
  dronFiltroPrivacidad = e.target.dataset.priv;
  renderizarListaDron();
});

// Modal Agregar / Editar Dron 360°
function cerrarModalDron() {
  modalDron.classList.add("hidden");
}
document.getElementById("btn-cerrar-dron").addEventListener("click", cerrarModalDron);
document.getElementById("btn-cancelar-dron").addEventListener("click", cerrarModalDron);
modalDron.addEventListener("click", (e) => {
  if (e.target === modalDron) cerrarModalDron();
});

function reiniciarAyudaEmbed() {
  dronEmbedAyuda.classList.remove("ok", "error");
  dronEmbedAyuda.textContent = "Se detecta la plataforma automáticamente.";
}

btnNuevoDron.addEventListener("click", () => {
  if (!esAdmin) return;
  formDron.reset();
  reiniciarAyudaEmbed();
  document.getElementById("dron-id").value = "";
  document.getElementById("modal-dron-titulo").textContent = "Agregar Vista Dron 360°";
  document.getElementById("btn-submit-dron").textContent = "Guardar vista 360°";
  document.getElementById("dron-fecha").value = formatearISO(new Date());
  document.getElementById("dron-sector").value = filtroDronSector.value || "Sede Central";
  modalDron.classList.remove("hidden");
  document.getElementById("dron-titulo").focus();
});

btnEditarDron.addEventListener("click", () => {
  if (!esAdmin || !dronActivo) return;
  reiniciarAyudaEmbed();
  document.getElementById("dron-id").value = dronActivo.id;
  document.getElementById("modal-dron-titulo").textContent = "Editar Vista Dron 360°";
  document.getElementById("btn-submit-dron").textContent = "Actualizar vista 360°";
  document.getElementById("dron-titulo").value = dronActivo.titulo || "";
  document.getElementById("dron-sector").value = dronActivo.sector || "Sede Central";
  document.getElementById("dron-fecha").value = dronActivo.fecha_vuelo || "";
  dronEmbedInput.value = dronActivo.embed_url || "";
  document.getElementById("dron-plataforma").value = dronActivo.plataforma || "Kuula";
  document.getElementById("dron-privacidad").value = dronActivo.privacidad || "Pública";
  document.getElementById("dron-altura").value = dronActivo.altura_m || "";
  document.getElementById("dron-notas").value = dronActivo.notas || "";
  modalDron.classList.remove("hidden");
});

formDron.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!esAdmin) return;

  const analisis = analizarEnlace360(dronEmbedInput.value);
  if (!analisis) {
    alert("Ingresa un enlace válido (https://...) o el código <iframe> completo de Kuula o Momento360.");
    dronEmbedInput.focus();
    return;
  }

  const btnSubmit = document.getElementById("btn-submit-dron");
  const idTexto = document.getElementById("dron-id").value;
  const datos = {
    titulo: document.getElementById("dron-titulo").value.trim(),
    sector: document.getElementById("dron-sector").value,
    fecha_vuelo: document.getElementById("dron-fecha").value,
    embed_url: analisis.url,
    plataforma: document.getElementById("dron-plataforma").value,
    privacidad: document.getElementById("dron-privacidad").value,
    altura_m: document.getElementById("dron-altura").value.trim(),
    notas: document.getElementById("dron-notas").value.trim()
  };

  btnSubmit.disabled = true;
  const consulta = idTexto === ""
    ? db.from("dron_360").insert([datos])
    : db.from("dron_360").update(datos).eq("id", Number(idTexto));
  const { data, error } = await consulta.select().single();
  btnSubmit.disabled = false;

  if (error) {
    alert("Error al guardar la vista 360°: " + error.message);
    return;
  }

  dronActivo = data;
  cerrarModalDron();
  await cargarDron360();
});

btnEliminarDron.addEventListener("click", async () => {
  if (!esAdmin || !dronActivo) return;
  if (!confirm(`¿Seguro que deseas eliminar "${dronActivo.titulo}"?\n(La imagen seguirá en Kuula / Momento360; solo se quita del portal.)`)) return;

  const { error } = await db.from("dron_360").delete().eq("id", dronActivo.id);
  if (error) {
    alert("No se pudo eliminar: " + error.message);
  } else {
    dronActivo = null;
    await cargarDron360();
  }
});

// =========================================================================
// 8. MÓDULO MAPAS (CATÁLOGO DESDE GOOGLE DRIVE)
//    Los archivos viven en Google Drive; Supabase solo guarda el ID y los datos.
// =========================================================================
const btnNuevoMapa = document.getElementById("btn-nuevo-mapa");
const modalMapa = document.getElementById("modal-mapa");
const formMapa = document.getElementById("form-mapa");
const filtroMapaCategoria = document.getElementById("filtro-mapa-categoria");
const filtroMapaAnio = document.getElementById("filtro-mapa-anio");
const filtroMapaSector = document.getElementById("filtro-mapa-sector");
const buscadorMapa = document.getElementById("buscador-mapa");
const mapaStage = document.getElementById("mapa-stage");
const mapaIframe = document.getElementById("mapa-iframe");
const mapaImgViewport = document.getElementById("mapa-img-viewport");
const mapaImg = document.getElementById("mapa-img");
const mapaZoomControls = document.getElementById("mapa-zoom-controls");
const mapaAviso = document.getElementById("mapa-aviso");
const btnMapaPantalla = document.getElementById("btn-mapa-pantalla");
const btnMapaAbrir = document.getElementById("btn-mapa-abrir");
const btnMapaDescargar = document.getElementById("btn-mapa-descargar");
const btnEditarMapa = document.getElementById("btn-editar-mapa");
const btnEliminarMapa = document.getElementById("btn-eliminar-mapa");
const mapaEnlaceInput = document.getElementById("mapa-enlace");
const mapaEnlaceAyuda = document.getElementById("mapa-enlace-ayuda");
const mapaPreviewMini = document.getElementById("mapa-preview-mini");
const mapaPreviewMiniIframe = document.getElementById("mapa-preview-mini-iframe");

const CATEGORIAS_MAPA_BASE = [
  "Cartografía base",
  "Zonificación",
  "Patrullaje y vigilancia",
  "Monitoreo de amenazas",
  "Hidrografía",
  "Infraestructura y accesos",
  "Imagen satelital"
];
const AYUDA_ENLACE_MAPA = 'El archivo debe estar compartido como "Cualquier persona con el enlace".';

let mapasCache = [];
let mapaActivo = null;
let mapaFiltroFormato = "todos";
let mapaVistaPendiente = false; // la vista se monta cuando la pestaña es visible
let mapaPreviewMiniTimer = null;

// ---------- Parser de enlaces de Google Drive ----------
// Acepta: /file/d/ID/view, /open?id=ID, /uc?id=ID, /thumbnail?id=ID,
// docs.google.com/.../d/ID, un <iframe src="..."> pegado, o el ID suelto.
function extraerIdDrive(entrada) {
  const texto = extraerUrlEmbed(entrada);
  if (!texto) return null;
  if (/^[\w-]{20,}$/.test(texto)) return texto;

  let url;
  try {
    url = new URL(texto);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || !/(^|\.)(drive|docs)\.google\.com$/.test(host)) return null;

  const matchRuta = url.pathname.match(/\/d\/([\w-]{10,})/);
  if (matchRuta) return matchRuta[1];

  const idParam = url.searchParams.get("id");
  if (idParam && /^[\w-]{10,}$/.test(idParam)) return idParam;

  return null;
}

function construirUrlsDrive(fileId) {
  const id = encodeURIComponent(fileId);
  return {
    preview: `https://drive.google.com/file/d/${id}/preview`,
    ver: `https://drive.google.com/file/d/${id}/view`,
    descarga: `https://drive.google.com/uc?export=download&id=${id}`,
    imagen: `https://drive.google.com/thumbnail?id=${id}&sz=w4000`
  };
}

// ---------- Carga y filtros ----------
async function cargarMapas() {
  const { data, error } = await db
    .from("mapas")
    .select("*")
    .order("fecha_mapa", { ascending: false })
    .order("id", { ascending: false });

  if (error) {
    console.warn("Tabla mapas aún no disponible o sin registros:", error.message);
    mapasCache = [];
  } else {
    mapasCache = data || [];
  }

  actualizarOpcionesFiltroMapas();
  renderizarListaMapas();

  if (mapasCache.length > 0) {
    const seleccionado = (mapaActivo && mapasCache.find(m => m.id === mapaActivo.id)) || mapasCache[0];
    seleccionarMapa(seleccionado);
  } else {
    limpiarVisorMapa();
  }
}

function anioDeMapa(mapa) {
  return String(mapa.fecha_mapa || "").slice(0, 4);
}

function actualizarOpcionesFiltroMapas() {
  const categorias = new Map();
  CATEGORIAS_MAPA_BASE.forEach(c => categorias.set(c.toLowerCase(), c));
  mapasCache.forEach(m => {
    const c = String(m.categoria || "").trim();
    if (c && !categorias.has(c.toLowerCase())) categorias.set(c.toLowerCase(), c);
  });
  const listaCategorias = Array.from(categorias.values());

  document.getElementById("datalist-categorias-mapa").innerHTML = listaCategorias
    .map(c => `<option value="${escaparHTML(c)}">`)
    .join("");

  const catPrevia = filtroMapaCategoria.value;
  filtroMapaCategoria.innerHTML = `<option value="">Todas las categorías</option>` +
    listaCategorias.map(c => `<option value="${escaparHTML(c)}">${escaparHTML(c)}</option>`).join("");
  if (listaCategorias.includes(catPrevia)) filtroMapaCategoria.value = catPrevia;

  const anios = [...new Set(mapasCache.map(anioDeMapa).filter(Boolean))].sort().reverse();
  const anioPrevio = filtroMapaAnio.value;
  filtroMapaAnio.innerHTML = `<option value="">Todos los años</option>` +
    anios.map(a => `<option value="${a}">${a}</option>`).join("");
  if (anios.includes(anioPrevio)) filtroMapaAnio.value = anioPrevio;
}

function renderizarListaMapas() {
  const contenedor = document.getElementById("mapa-lista");
  const categoria = filtroMapaCategoria.value.toLowerCase();
  const anio = filtroMapaAnio.value;
  const sector = filtroMapaSector.value.toLowerCase();
  const texto = buscadorMapa.value.toLowerCase().trim();

  const filtrados = mapasCache.filter(m => {
    const coincideCat = !categoria || (m.categoria || "").toLowerCase() === categoria;
    const coincideAnio = !anio || anioDeMapa(m) === anio;
    const coincideSector = !sector || (m.sector || "").toLowerCase() === sector;
    const coincideFormato = mapaFiltroFormato === "todos" || m.formato === mapaFiltroFormato;
    const coincideTexto = !texto || [m.titulo, m.descripcion, m.autor, m.fuente, m.categoria]
      .some(v => (v || "").toLowerCase().includes(texto));
    return coincideCat && coincideAnio && coincideSector && coincideFormato && coincideTexto;
  });

  document.getElementById("mapa-contador").textContent =
    `${filtrados.length} ${filtrados.length === 1 ? "mapa registrado" : "mapas registrados"}`;

  if (filtrados.length === 0) {
    contenedor.innerHTML = `<p class="empty-roster">${
      mapasCache.length === 0 ? "Aún no hay mapas registrados." : "No hay mapas con estos filtros."
    }</p>`;
    return;
  }

  contenedor.innerHTML = "";
  filtrados.forEach(m => {
    const card = document.createElement("div");
    card.className = "mapa-item"
      + (m.formato === "Imagen" ? " fmt-imagen" : "")
      + (mapaActivo && mapaActivo.id === m.id ? " selected" : "");
    card.dataset.id = m.id;
    card.tabIndex = 0;
    card.setAttribute("role", "button");

    card.innerHTML = `
      <div class="mapa-badges">
        <span class="cat-badge ${m.formato === "Imagen" ? "badge-imagen" : "badge-pdf"}">${escaparHTML(m.formato)}</span>
        <span class="cat-badge badge-cat">${escaparHTML(m.categoria)}</span>
      </div>
      <div class="agenda-item-title">${escaparHTML(m.titulo)}</div>
      <div class="agenda-item-sub">${escaparHTML(formatearNombreUbicacion(m.sector))} · ${formatearFechaPeru(m.fecha_mapa)}</div>
      ${m.descripcion ? `<div class="mapa-item-desc">${escaparHTML(m.descripcion)}</div>` : ""}
    `;

    card.addEventListener("click", () => seleccionarMapa(m));
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        seleccionarMapa(m);
      }
    });
    contenedor.appendChild(card);
  });
}

[filtroMapaCategoria, filtroMapaAnio, filtroMapaSector].forEach(sel =>
  sel.addEventListener("change", renderizarListaMapas)
);
buscadorMapa.addEventListener("input", renderizarListaMapas);

document.getElementById("filtro-mapa-formato").addEventListener("click", (e) => {
  if (!e.target.classList.contains("chip-filter")) return;
  document.querySelectorAll("#filtro-mapa-formato .chip-filter").forEach(b => b.classList.remove("active"));
  e.target.classList.add("active");
  mapaFiltroFormato = e.target.dataset.formato;
  renderizarListaMapas();
});

// ---------- Visor (panel derecho) ----------
function pestanaMapasVisible() {
  return document.getElementById("mapas").classList.contains("active");
}

function ocultarCapasVisorMapa() {
  mapaIframe.classList.add("hidden");
  mapaImgViewport.classList.add("hidden");
  mapaZoomControls.classList.add("hidden");
  mapaAviso.classList.add("hidden");
}

function limpiarVisorMapa() {
  mapaActivo = null;
  mapaVistaPendiente = false;
  document.getElementById("mapa-visor-titulo").textContent = "Selecciona un mapa";
  document.getElementById("mapa-visor-meta").innerHTML =
    `<span>Elige un mapa del catálogo izquierdo para visualizarlo aquí</span>`;
  ocultarCapasVisorMapa();
  mapaIframe.src = "about:blank";
  mapaImg.removeAttribute("src");
  document.getElementById("mapa-empty-state").classList.remove("hidden");
  document.getElementById("mapa-visor-notas").classList.add("hidden");
  [btnMapaPantalla, btnMapaAbrir, btnMapaDescargar, btnEditarMapa, btnEliminarMapa]
    .forEach(b => b.classList.add("hidden"));
}

function seleccionarMapa(mapa) {
  mapaActivo = mapa;
  const urls = construirUrlsDrive(mapa.drive_id);

  document.getElementById("mapa-visor-titulo").textContent = mapa.titulo;

  const meta = [
    `<span class="cat-badge ${mapa.formato === "Imagen" ? "badge-imagen" : "badge-pdf"}">${escaparHTML(mapa.formato)}</span>`,
    `<span class="cat-badge badge-cat">${escaparHTML(mapa.categoria)}</span>`,
    `<span><strong>Fecha:</strong> ${formatearFechaPeru(mapa.fecha_mapa)}</span>`,
    `<span><strong>Sector:</strong> ${escaparHTML(formatearNombreUbicacion(mapa.sector))}</span>`
  ];
  if (mapa.autor) meta.push(`<span><strong>Autor:</strong> ${escaparHTML(mapa.autor)}</span>`);
  if (mapa.fuente) meta.push(`<span><strong>Fuente:</strong> ${escaparHTML(mapa.fuente)}</span>`);
  document.getElementById("mapa-visor-meta").innerHTML = meta.join("");

  btnMapaAbrir.href = urls.ver;
  btnMapaDescargar.href = urls.descarga;
  [btnMapaPantalla, btnMapaAbrir, btnMapaDescargar].forEach(b => b.classList.remove("hidden"));
  btnEditarMapa.classList.toggle("hidden", !esAdmin);
  btnEliminarMapa.classList.toggle("hidden", !esAdmin);

  const notas = document.getElementById("mapa-visor-notas");
  if (mapa.descripcion && mapa.descripcion.trim() !== "") {
    notas.textContent = mapa.descripcion;
    notas.classList.remove("hidden");
  } else {
    notas.classList.add("hidden");
  }

  document.getElementById("mapa-empty-state").classList.add("hidden");
  document.querySelectorAll(".mapa-item").forEach(el => {
    el.classList.toggle("selected", Number(el.dataset.id) === mapa.id);
  });

  if (pestanaMapasVisible()) {
    montarVistaMapa();
  } else {
    mapaVistaPendiente = true;
  }
}

// Monta el PDF (iframe de Drive) o la imagen (con zoom) del mapa activo.
function montarVistaMapa() {
  mapaVistaPendiente = false;
  if (!mapaActivo) return;
  const urls = construirUrlsDrive(mapaActivo.drive_id);
  ocultarCapasVisorMapa();

  if (mapaActivo.formato === "Imagen") {
    mapaIframe.src = "about:blank";
    mapaImgViewport.classList.remove("hidden");
    mapaZoomControls.classList.remove("hidden");
    if (mapaImg.getAttribute("src") === urls.imagen && mapaImg.complete && mapaImg.naturalWidth) {
      ajustarZoomMapa();
    } else {
      mapaImg.style.visibility = "hidden";
      mapaImg.src = urls.imagen;
    }
  } else {
    mapaImg.removeAttribute("src");
    mapaIframe.classList.remove("hidden");
    if (mapaIframe.src !== urls.preview) mapaIframe.src = urls.preview;
  }
}

function cargarVistaMapaPendiente() {
  if (mapaVistaPendiente) {
    montarVistaMapa();
  } else if (mapaActivo && mapaActivo.formato === "Imagen") {
    requestAnimationFrame(ajustarZoomMapa);
  }
}

// Si Drive no entrega la imagen (archivo privado o no es imagen), se usa su visor.
mapaImg.addEventListener("load", () => {
  mapaImg.style.visibility = "visible";
  ajustarZoomMapa();
});

mapaImg.addEventListener("error", () => {
  if (!mapaActivo || !mapaImg.getAttribute("src")) return;
  const urls = construirUrlsDrive(mapaActivo.drive_id);
  mapaImgViewport.classList.add("hidden");
  mapaZoomControls.classList.add("hidden");
  mapaIframe.classList.remove("hidden");
  mapaIframe.src = urls.preview;
  mapaAviso.textContent = "No se pudo cargar como imagen; se muestra con el visor de Google Drive. Verifica que el archivo esté compartido con \"Cualquier persona con el enlace\".";
  mapaAviso.classList.remove("hidden");
});

// ---------- Zoom y arrastre para imágenes ----------
const zoomMapa = { escala: 1, minEscala: 0.1, x: 0, y: 0 };
const ZOOM_MAX = 8;

function aplicarTransformMapa() {
  mapaImg.style.transform = `translate(${zoomMapa.x}px, ${zoomMapa.y}px) scale(${zoomMapa.escala})`;
  document.getElementById("mapa-zoom-nivel").textContent = `${Math.round(zoomMapa.escala * 100)}%`;
}

function ajustarZoomMapa() {
  const ancho = mapaImgViewport.clientWidth;
  const alto = mapaImgViewport.clientHeight;
  const iw = mapaImg.naturalWidth;
  const ih = mapaImg.naturalHeight;
  if (!ancho || !alto || !iw || !ih) return;

  const escala = Math.min(ancho / iw, alto / ih);
  zoomMapa.escala = escala;
  zoomMapa.minEscala = escala * 0.5;
  zoomMapa.x = (ancho - iw * escala) / 2;
  zoomMapa.y = (alto - ih * escala) / 2;
  aplicarTransformMapa();
}

function zoomMapaEn(factor, cx, cy) {
  const nueva = Math.min(ZOOM_MAX, Math.max(zoomMapa.minEscala, zoomMapa.escala * factor));
  const ratio = nueva / zoomMapa.escala;
  zoomMapa.x = cx - (cx - zoomMapa.x) * ratio;
  zoomMapa.y = cy - (cy - zoomMapa.y) * ratio;
  zoomMapa.escala = nueva;
  aplicarTransformMapa();
}

function zoomMapaCentro(factor) {
  zoomMapaEn(factor, mapaImgViewport.clientWidth / 2, mapaImgViewport.clientHeight / 2);
}

mapaImgViewport.addEventListener("wheel", (e) => {
  e.preventDefault();
  const rect = mapaImgViewport.getBoundingClientRect();
  zoomMapaEn(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - rect.left, e.clientY - rect.top);
}, { passive: false });

mapaImgViewport.addEventListener("dblclick", (e) => {
  const rect = mapaImgViewport.getBoundingClientRect();
  zoomMapaEn(2, e.clientX - rect.left, e.clientY - rect.top);
});

let arrastreMapa = null;
mapaImgViewport.addEventListener("pointerdown", (e) => {
  arrastreMapa = { px: e.clientX, py: e.clientY, x: zoomMapa.x, y: zoomMapa.y };
  mapaImgViewport.setPointerCapture(e.pointerId);
  mapaImgViewport.classList.add("arrastrando");
});

mapaImgViewport.addEventListener("pointermove", (e) => {
  if (!arrastreMapa) return;
  zoomMapa.x = arrastreMapa.x + (e.clientX - arrastreMapa.px);
  zoomMapa.y = arrastreMapa.y + (e.clientY - arrastreMapa.py);
  aplicarTransformMapa();
});

["pointerup", "pointercancel"].forEach(tipo =>
  mapaImgViewport.addEventListener(tipo, () => {
    arrastreMapa = null;
    mapaImgViewport.classList.remove("arrastrando");
  })
);

document.getElementById("btn-zoom-mas").addEventListener("click", () => zoomMapaCentro(1.3));
document.getElementById("btn-zoom-menos").addEventListener("click", () => zoomMapaCentro(1 / 1.3));
document.getElementById("btn-zoom-ajustar").addEventListener("click", ajustarZoomMapa);

// Pantalla completa del área del visor
btnMapaPantalla.addEventListener("click", () => {
  if (document.fullscreenElement) {
    document.exitFullscreen();
  } else if (mapaStage.requestFullscreen) {
    mapaStage.requestFullscreen().catch(() => window.open(btnMapaAbrir.href, "_blank", "noopener"));
  } else {
    window.open(btnMapaAbrir.href, "_blank", "noopener");
  }
});

document.addEventListener("fullscreenchange", () => {
  btnMapaPantalla.textContent = document.fullscreenElement === mapaStage ? "Salir de pantalla completa" : "Pantalla completa";
  if (mapaActivo && mapaActivo.formato === "Imagen") requestAnimationFrame(ajustarZoomMapa);
});

window.addEventListener("resize", () => {
  if (pestanaMapasVisible() && mapaActivo && mapaActivo.formato === "Imagen") ajustarZoomMapa();
});

// ---------- Modal Agregar / Editar ----------
function cerrarModalMapa() {
  modalMapa.classList.add("hidden");
  clearTimeout(mapaPreviewMiniTimer);
  mapaPreviewMiniIframe.src = "about:blank";
  mapaPreviewMini.classList.add("hidden");
}
document.getElementById("btn-cerrar-mapa").addEventListener("click", cerrarModalMapa);
document.getElementById("btn-cancelar-mapa").addEventListener("click", cerrarModalMapa);
modalMapa.addEventListener("click", (e) => {
  if (e.target === modalMapa) cerrarModalMapa();
});

// Valida el enlace mientras se escribe y muestra una vista previa rápida.
function actualizarAyudaEnlaceMapa() {
  const valor = mapaEnlaceInput.value.trim();
  const id = extraerIdDrive(valor);
  mapaEnlaceAyuda.classList.remove("ok", "error");
  clearTimeout(mapaPreviewMiniTimer);

  if (!valor) {
    mapaEnlaceAyuda.textContent = AYUDA_ENLACE_MAPA;
    mapaPreviewMini.classList.add("hidden");
    mapaPreviewMiniIframe.src = "about:blank";
    return;
  }
  if (!id) {
    mapaEnlaceAyuda.textContent = "No se reconoce un enlace de Google Drive válido.";
    mapaEnlaceAyuda.classList.add("error");
    mapaPreviewMini.classList.add("hidden");
    mapaPreviewMiniIframe.src = "about:blank";
    return;
  }

  mapaEnlaceAyuda.textContent = `Enlace de Drive reconocido (ID: ${id.slice(0, 8)}…). Vista previa:`;
  mapaEnlaceAyuda.classList.add("ok");
  mapaPreviewMini.classList.remove("hidden");
  const preview = construirUrlsDrive(id).preview;
  mapaPreviewMiniTimer = setTimeout(() => {
    if (mapaPreviewMiniIframe.src !== preview) mapaPreviewMiniIframe.src = preview;
  }, 400);
}
mapaEnlaceInput.addEventListener("input", actualizarAyudaEnlaceMapa);

btnNuevoMapa.addEventListener("click", () => {
  if (!esAdmin) return;
  formMapa.reset();
  document.getElementById("mapa-id").value = "";
  document.getElementById("modal-mapa-titulo").textContent = "Agregar Nuevo Mapa";
  document.getElementById("btn-submit-mapa").textContent = "Guardar mapa";
  document.getElementById("mapa-fecha").value = formatearISO(new Date());
  document.getElementById("mapa-sector").value = filtroMapaSector.value || "Toda la Reserva";
  document.getElementById("mapa-categoria").value = filtroMapaCategoria.value || "";
  actualizarAyudaEnlaceMapa();
  modalMapa.classList.remove("hidden");
  mapaEnlaceInput.focus();
});

btnEditarMapa.addEventListener("click", () => {
  if (!esAdmin || !mapaActivo) return;
  document.getElementById("mapa-id").value = mapaActivo.id;
  document.getElementById("modal-mapa-titulo").textContent = "Editar Mapa";
  document.getElementById("btn-submit-mapa").textContent = "Actualizar mapa";
  mapaEnlaceInput.value = mapaActivo.enlace_original || construirUrlsDrive(mapaActivo.drive_id).ver;
  document.getElementById("mapa-titulo").value = mapaActivo.titulo || "";
  document.getElementById("mapa-descripcion").value = mapaActivo.descripcion || "";
  document.getElementById("mapa-categoria").value = mapaActivo.categoria || "";
  document.getElementById("mapa-sector").value = mapaActivo.sector || "Toda la Reserva";
  document.getElementById("mapa-fecha").value = mapaActivo.fecha_mapa || "";
  document.getElementById("mapa-formato").value = mapaActivo.formato || "PDF";
  document.getElementById("mapa-autor").value = mapaActivo.autor || "";
  document.getElementById("mapa-fuente").value = mapaActivo.fuente || "";
  actualizarAyudaEnlaceMapa();
  modalMapa.classList.remove("hidden");
});

formMapa.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!esAdmin) return;

  const driveId = extraerIdDrive(mapaEnlaceInput.value);
  if (!driveId) {
    alert("Pega un enlace compartido válido de Google Drive (ej. https://drive.google.com/file/d/.../view).");
    mapaEnlaceInput.focus();
    return;
  }

  const enlaceLimpio = extraerUrlEmbed(mapaEnlaceInput.value);
  const datos = {
    titulo: document.getElementById("mapa-titulo").value.trim(),
    descripcion: document.getElementById("mapa-descripcion").value.trim(),
    categoria: document.getElementById("mapa-categoria").value.trim() || "Cartografía base",
    sector: document.getElementById("mapa-sector").value,
    fecha_mapa: document.getElementById("mapa-fecha").value,
    formato: document.getElementById("mapa-formato").value,
    autor: document.getElementById("mapa-autor").value.trim(),
    fuente: document.getElementById("mapa-fuente").value.trim(),
    drive_id: driveId,
    enlace_original: enlaceLimpio.startsWith("https://") ? enlaceLimpio : construirUrlsDrive(driveId).ver
  };

  const btnSubmit = document.getElementById("btn-submit-mapa");
  const idTexto = document.getElementById("mapa-id").value;
  btnSubmit.disabled = true;
  const consulta = idTexto === ""
    ? db.from("mapas").insert([datos])
    : db.from("mapas").update(datos).eq("id", Number(idTexto));
  const { data, error } = await consulta.select().single();
  btnSubmit.disabled = false;

  if (error) {
    alert("Error al guardar el mapa: " + error.message);
    return;
  }

  mapaActivo = data;
  cerrarModalMapa();
  await cargarMapas(); // vuelve a montar la vista con el enlace actualizado
});

btnEliminarMapa.addEventListener("click", async () => {
  if (!esAdmin || !mapaActivo) return;
  if (!confirm(`¿Seguro que deseas eliminar "${mapaActivo.titulo}" del catálogo?\n(El archivo seguirá en Google Drive; solo se quita del portal.)`)) return;

  const { error } = await db.from("mapas").delete().eq("id", mapaActivo.id);
  if (error) {
    alert("No se pudo eliminar: " + error.message);
  } else {
    mapaActivo = null;
    await cargarMapas();
  }
});

// =========================================================================
// 9. MÓDULO CONTROL DE FONDOS Y PRESUPUESTO
//    Fuentes (bolsones) con monto asignado; cada gasto se descuenta de una fuente.
// =========================================================================
const btnNuevaFuente = document.getElementById("btn-nueva-fuente");
const btnNuevoGasto = document.getElementById("btn-nuevo-gasto");
const modalFuente = document.getElementById("modal-fuente");
const modalGasto = document.getElementById("modal-gasto");
const formFuente = document.getElementById("form-fuente");
const formGasto = document.getElementById("form-gasto");
const filtroFondoFuente = document.getElementById("filtro-fondo-fuente");
const filtroFondoCategoria = document.getElementById("filtro-fondo-categoria");
const filtroFondoEstado = document.getElementById("filtro-fondo-estado");
const filtroFondoDesde = document.getElementById("filtro-fondo-desde");
const filtroFondoHasta = document.getElementById("filtro-fondo-hasta");
const buscadorFondos = document.getElementById("buscador-fondos");
const gastoFuenteSelect = document.getElementById("gasto-fuente");
const gastoMontoInput = document.getElementById("gasto-monto");
const gastoSaldoAyuda = document.getElementById("gasto-saldo-ayuda");

const CATEGORIAS_GASTO = [
  { nombre: "Combustible", color: "#d97706" },
  { nombre: "Viáticos/Alimentación", color: "#2d6a4f" },
  { nombre: "Equipos/Insumos", color: "#4f46e5" },
  { nombre: "Servicios/Locadores", color: "#0369a1" },
  { nombre: "Mantenimiento", color: "#9d174d" },
  { nombre: "Logística", color: "#65a30d" },
  { nombre: "Otros", color: "#64748b" }
];

const formatoSoles = new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" });
const soles = (n) => formatoSoles.format(Number(n) || 0);
const redondear2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

let fuentesCache = [];
let movimientosCache = [];
let chartFondosCategoria = null;
let chartFondosFuente = null;

// Llena los selects de categoría (filtro y formulario)
filtroFondoCategoria.innerHTML = `<option value="">Todas las categorías</option>` +
  CATEGORIAS_GASTO.map(c => `<option value="${c.nombre}">${c.nombre}</option>`).join("");
document.getElementById("gasto-categoria").innerHTML =
  CATEGORIAS_GASTO.map(c => `<option value="${c.nombre}">${c.nombre}</option>`).join("");

async function cargarFondos() {
  const [resFuentes, resMov] = await Promise.all([
    db.from("fondos_fuentes").select("*").order("fecha_asignacion", { ascending: false }).order("id", { ascending: false }),
    db.from("fondos_movimientos").select("*").order("fecha", { ascending: false }).order("id", { ascending: false })
  ]);

  if (resFuentes.error) console.warn("Tabla fondos_fuentes no disponible:", resFuentes.error.message);
  if (resMov.error) console.warn("Tabla fondos_movimientos no disponible:", resMov.error.message);

  fuentesCache = resFuentes.data || [];
  movimientosCache = resMov.data || [];
  renderizarFondos();
}

// ---------- Cálculos ----------
function obtenerFuente(id) {
  return fuentesCache.find(f => f.id === Number(id));
}

function gastadoDeFuente(fuenteId, excluirMovId = null) {
  return redondear2(movimientosCache
    .filter(m => m.fuente_id === Number(fuenteId) && m.id !== excluirMovId)
    .reduce((acc, m) => acc + Number(m.monto), 0));
}

function resumenFuente(f) {
  const asignado = Number(f.monto_inicial) || 0;
  const movs = movimientosCache.filter(m => m.fuente_id === f.id);
  const gastado = redondear2(movs.reduce((acc, m) => acc + Number(m.monto), 0));
  const pendiente = redondear2(movs.filter(esPendiente).reduce((acc, m) => acc + Number(m.monto), 0));
  const rendido = redondear2(gastado - pendiente);
  const saldo = redondear2(asignado - gastado);
  const pct = asignado > 0 ? (gastado / asignado) * 100 : (gastado > 0 ? 100 : 0);
  return { asignado, gastado, rendido, pendiente, saldo, pct };
}

function nivelEjecucion(pct) {
  if (pct > 90) return "rojo";
  if (pct >= 70) return "ambar";
  return "verde";
}

function esPendiente(m) {
  return m.estado_rendicion === "Pendiente de sustento" || m.tipo_comprobante === "Sin sustento";
}

// ---------- Normalización compartida (tabla, CSV, PDF y Word usan SOLO estas funciones) ----------
const ETIQUETA_ESTADO_FUENTE = { Activo: "Activa", Agotado: "Agotada", Cerrado: "Cerrada" };
const SIN_PROVEEDOR = "Sin proveedor registrado";
const etiquetaEstadoFuente = (estado) => ETIQUETA_ESTADO_FUENTE[estado] || estado || "—";
const limpiarTexto = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
const pct1 = (n) => `${(Math.round((Number(n) || 0) * 10) / 10).toFixed(1)}%`;

function normalizarMovimiento(m) {
  const fuente = obtenerFuente(m.fuente_id);
  const beneficiario = limpiarTexto(m.beneficiario);
  const tipo = limpiarTexto(m.tipo_comprobante) || "Sin sustento";
  const numero = limpiarTexto(m.numero_comprobante).replace(/\s*-\s*/g, "-");
  const pendiente = esPendiente(m);
  const monto = redondear2(m.monto);
  return {
    id: m.id,
    fecha: m.fecha || "",
    fechaTexto: formatearFechaPeru(m.fecha),
    fuenteId: m.fuente_id,
    fuente: fuente ? limpiarTexto(fuente.nombre) : "Fuente eliminada",
    codigo: fuente ? limpiarTexto(fuente.codigo_presupuestal) : "",
    concepto: limpiarTexto(m.concepto),
    categoria: limpiarTexto(m.categoria_gasto) || "Otros",
    beneficiario: beneficiario || SIN_PROVEEDOR,
    sinProveedor: !beneficiario,
    tipoComprobante: tipo,
    numeroComprobante: numero,
    comprobante: numero ? `${tipo} ${numero}` : tipo,
    monto,
    montoTexto: soles(monto),
    pendiente,
    estadoRendicion: pendiente ? "Pendiente de sustento" : "Rendido",
    observaciones: limpiarTexto(m.observaciones)
  };
}

// Indicadores globales: solo fuentes vigentes (Activa y Agotada); las cerradas no suman.
function calcularKpisFondos() {
  const vigentes = fuentesCache.filter(f => f.estado !== "Cerrado");
  const idsVigentes = new Set(vigentes.map(f => f.id));
  let asignado = 0, ejecutado = 0, rendido = 0, pendiente = 0;
  vigentes.forEach(f => {
    const r = resumenFuente(f);
    asignado += r.asignado;
    ejecutado += r.gastado;
    rendido += r.rendido;
    pendiente += r.pendiente;
  });
  const pendientes = movimientosCache.filter(m => esPendiente(m) && idsVigentes.has(m.fuente_id));
  return {
    nVigentes: vigentes.length,
    asignado: redondear2(asignado),
    ejecutado: redondear2(ejecutado),
    saldo: redondear2(asignado - ejecutado),
    pct: asignado > 0 ? (ejecutado / asignado) * 100 : 0,
    rendido: redondear2(rendido),
    pendiente: redondear2(pendiente),
    nPendientes: pendientes.length
  };
}

// Porcentajes a 1 decimal; si la suma redondeada no es 100.0 % se devuelve la nota explicativa.
function calcularCategorias(movsNorm) {
  const total = redondear2(movsNorm.reduce((acc, m) => acc + m.monto, 0));
  const filas = CATEGORIAS_GASTO
    .map(c => ({
      nombre: c.nombre,
      color: c.color,
      monto: redondear2(movsNorm.filter(m => m.categoria === c.nombre).reduce((acc, m) => acc + m.monto, 0))
    }))
    .filter(c => c.monto > 0)
    .sort((a, b) => b.monto - a.monto);
  filas.forEach(c => { c.pct = total > 0 ? Math.round((c.monto / total) * 1000) / 10 : 0; });
  const sumaPct = Math.round(filas.reduce((acc, c) => acc + c.pct, 0) * 10) / 10;
  const nota = filas.length > 0 && sumaPct !== 100
    ? `Los porcentajes se redondean a 1 decimal, por eso suman ${sumaPct.toFixed(1)}% y no exactamente 100.0%.`
    : "";
  return { filas, total, sumaPct, nota };
}

// Un solo objeto con todo lo que necesitan el PDF y el Word.
function construirReporteFondos() {
  const movimientos = movimientosFiltrados().map(normalizarMovimiento);
  const fuentes = fuentesCache.map(f => ({
    nombre: limpiarTexto(f.nombre),
    codigo: limpiarTexto(f.codigo_presupuestal),
    estado: etiquetaEstadoFuente(f.estado),
    vigente: f.estado !== "Cerrado",
    ...resumenFuente(f)
  }));
  const kpis = calcularKpisFondos();
  const categorias = calcularCategorias(movimientos);
  const ahora = new Date();
  return {
    emitido: ahora.toLocaleString("es-PE", { dateStyle: "long", timeStyle: "short" }),
    fechaCorta: formatearFechaPeru(formatearISO(ahora)),
    filtros: describirFiltrosFondos(),
    kpis,
    fuentes,
    categorias,
    movimientos,
    totalMovimientos: redondear2(movimientos.reduce((acc, m) => acc + m.monto, 0)),
    lectura: redactarLecturaEjecutiva(kpis, fuentes, movimientos)
  };
}

function redactarLecturaEjecutiva(k, fuentes, movimientos) {
  const frases = [];
  frases.push(`Se ha ejecutado el ${pct1(k.pct)} del presupuesto vigente (${soles(k.ejecutado)} de ${soles(k.asignado)}), ` +
    `con un saldo disponible de ${soles(k.saldo)} en ${k.nVigentes} ${k.nVigentes === 1 ? "fuente" : "fuentes"}.`);

  const conGasto = fuentes.filter(f => f.vigente && f.gastado > 0).sort((a, b) => b.pct - a.pct);
  if (conGasto.length > 0) {
    frases.push(`La mayor ejecución corresponde a ${conGasto[0].nombre} (${pct1(conGasto[0].pct)}).`);
  }
  const criticas = fuentes.filter(f => f.vigente && f.pct > 90);
  if (criticas.length > 0) {
    frases.push(`Atención: ${criticas.map(f => f.nombre).join(", ")} ${criticas.length === 1 ? "supera" : "superan"} el 90% de ejecución.`);
  }
  frases.push(k.nPendientes > 0
    ? `Quedan ${k.nPendientes} ${k.nPendientes === 1 ? "gasto pendiente" : "gastos pendientes"} de sustento por ${soles(k.pendiente)}; lo rendido suma ${soles(k.rendido)}.`
    : "Todos los gastos registrados están rendidos.");
  const sinProv = movimientos.filter(m => m.sinProveedor).length;
  if (sinProv > 0) {
    frases.push(`${sinProv} ${sinProv === 1 ? "gasto no tiene" : "gastos no tienen"} beneficiario o proveedor registrado.`);
  }
  return frases;
}

function movimientosFiltrados() {
  const fuente = filtroFondoFuente.value;
  const categoria = filtroFondoCategoria.value;
  const estado = filtroFondoEstado.value;
  const desde = filtroFondoDesde.value;
  const hasta = filtroFondoHasta.value;
  const texto = buscadorFondos.value.toLowerCase().trim();

  return movimientosCache.filter(m => {
    if (fuente && m.fuente_id !== Number(fuente)) return false;
    if (categoria && m.categoria_gasto !== categoria) return false;
    if (estado === "Pendiente de sustento" && !esPendiente(m)) return false;
    if (estado === "Rendido" && esPendiente(m)) return false;
    if (desde && m.fecha < desde) return false;
    if (hasta && m.fecha > hasta) return false;
    if (texto && ![m.concepto, m.beneficiario, m.numero_comprobante, m.observaciones]
      .some(v => limpiarTexto(v).toLowerCase().includes(texto))) return false;
    return true;
  });
}

// ---------- Render general ----------
function renderizarFondos() {
  actualizarSelectFuentesFiltro();
  renderizarKpisFondos();
  renderizarTarjetasFuentes();
  renderizarTablaFondos();
  if (document.getElementById("fondos").classList.contains("active")) {
    renderizarGraficosFondos();
  }
}

function actualizarSelectFuentesFiltro() {
  const previo = filtroFondoFuente.value;
  filtroFondoFuente.innerHTML = `<option value="">Todas las fuentes</option>` +
    fuentesCache.map(f => `<option value="${f.id}">${escaparHTML(f.nombre)}${f.estado !== "Activo" ? ` (${etiquetaEstadoFuente(f.estado).toLowerCase()})` : ""}</option>`).join("");
  if (fuentesCache.some(f => String(f.id) === previo)) filtroFondoFuente.value = previo;
}

function renderizarKpisFondos() {
  const k = calcularKpisFondos();
  document.getElementById("kpi-fondos-asignado").textContent = soles(k.asignado);
  document.getElementById("kpi-fondos-nfuentes").textContent =
    `${k.nVigentes} ${k.nVigentes === 1 ? "fuente vigente" : "fuentes vigentes"}`;
  document.getElementById("kpi-fondos-ejecutado").textContent = soles(k.ejecutado);
  document.getElementById("kpi-fondos-pct").textContent = `${pct1(k.pct)} de ejecución`;
  document.getElementById("kpi-fondos-saldo").textContent = soles(k.saldo);
  document.getElementById("kpi-fondos-pendientes").textContent = k.nPendientes;
  document.getElementById("kpi-fondos-pendientes-monto").textContent = `${soles(k.pendiente)} sin rendir · ${soles(k.rendido)} rendido`;
  document.getElementById("kpi-fondos-alerta-box").classList.toggle("hay-pendientes", k.nPendientes > 0);
}

function renderizarTarjetasFuentes() {
  const contenedor = document.getElementById("fondos-fuentes-lista");
  const seleccion = filtroFondoFuente.value;

  if (fuentesCache.length === 0) {
    contenedor.innerHTML = `<p class="empty-roster">Aún no hay fuentes de fondo registradas.${
      esAdmin ? " Usa \"+ Nueva Fuente de Fondo\" para empezar." : ""
    }</p>`;
    return;
  }

  contenedor.innerHTML = "";
  fuentesCache.forEach(f => {
    const r = resumenFuente(f);
    const nivel = nivelEjecucion(r.pct);
    const nMov = movimientosCache.filter(m => m.fuente_id === f.id).length;
    const card = document.createElement("div");
    card.className = "fuente-card"
      + (String(f.id) === seleccion ? " selected" : "")
      + (f.estado === "Cerrado" ? " cerrada" : "");
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.title = "Clic para filtrar los gastos de esta fuente";

    card.innerHTML = `
      <div class="fuente-card-top">
        <div>
          <div class="fuente-card-nombre">${escaparHTML(f.nombre)}</div>
          ${f.codigo_presupuestal ? `<div class="fuente-card-codigo">${escaparHTML(f.codigo_presupuestal)}</div>` : ""}
        </div>
        <span class="cat-badge badge-${f.estado.toLowerCase()}">${escaparHTML(etiquetaEstadoFuente(f.estado))}</span>
      </div>
      <div class="fuente-progress" title="${r.pct.toFixed(1)}% ejecutado">
        <div class="fuente-progress-bar nivel-${nivel}" style="width: ${Math.min(100, r.pct).toFixed(1)}%"></div>
      </div>
      <div class="fuente-montos">
        <span>Asignado<b>${soles(r.asignado)}</b></span>
        <span>Gastado<b>${soles(r.gastado)}</b></span>
        <span>Saldo<b class="${r.saldo < 0 ? "saldo-negativo" : ""}">${soles(r.saldo)}</b></span>
      </div>
      <div class="fuente-rendicion" title="Del monto gastado: rendido vs. pendiente de sustento">
        <span class="ok"><i></i>Rendido <b>${soles(r.rendido)}</b></span>
        <span class="pend"><i></i>Pendiente <b>${soles(r.pendiente)}</b></span>
      </div>
      <div class="fuente-card-pie">
        <span>${pct1(r.pct)} ejecutado · ${nMov} ${nMov === 1 ? "gasto" : "gastos"}</span>
        ${esAdmin ? `<button type="button" class="btn-link-mini" data-editar-fuente="${f.id}">Editar</button>` : ""}
      </div>
    `;

    const alternar = () => {
      filtroFondoFuente.value = String(f.id) === filtroFondoFuente.value ? "" : String(f.id);
      renderizarTarjetasFuentes();
      renderizarTablaFondos();
      renderizarGraficosFondos();
    };
    card.addEventListener("click", (e) => {
      if (e.target.dataset.editarFuente) {
        abrirModalFuente(f);
        return;
      }
      alternar();
    });
    card.addEventListener("keydown", (e) => {
      if (e.target === card && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        alternar();
      }
    });
    contenedor.appendChild(card);
  });

  const sub = document.getElementById("fondos-fuentes-sub");
  const fSel = obtenerFuente(seleccion);
  sub.textContent = fSel ? `Filtrando: ${fSel.nombre} (clic de nuevo para quitar)` : "Clic en una fuente para filtrar sus gastos";
}

function renderizarTablaFondos() {
  const cuerpo = document.getElementById("fondos-tabla-body");
  const lista = movimientosFiltrados().map(normalizarMovimiento);
  const total = redondear2(lista.reduce((acc, m) => acc + m.monto, 0));

  document.getElementById("fondos-tabla-total").textContent = soles(total);
  document.getElementById("fondos-tabla-resumen").textContent =
    `${lista.length} ${lista.length === 1 ? "movimiento" : "movimientos"} · ${soles(total)}`;

  if (lista.length === 0) {
    cuerpo.innerHTML = `<tr><td colspan="9" class="fondos-vacio">${
      movimientosCache.length === 0 ? "Aún no hay gastos registrados." : "No hay gastos con estos filtros."
    }</td></tr>`;
    return;
  }

  const e = escaparHTML;
  cuerpo.innerHTML = lista.map(m => {
    const acciones = esAdmin
      ? `<button class="btn-edit" data-editar-gasto="${m.id}">Editar</button>
         <button class="btn-delete" data-eliminar-gasto="${m.id}">Eliminar</button>`
      : "";
    return `
      <tr class="${m.pendiente ? "fila-pendiente" : ""}">
        <td class="nw">${e(m.fechaTexto)}</td>
        <td>${e(m.fuente)}</td>
        <td>${e(m.concepto)}${m.observaciones ? `<span class="sub">${e(m.observaciones)}</span>` : ""}</td>
        <td>${e(m.categoria)}</td>
        <td>${m.sinProveedor ? `<span class="sin-proveedor">${e(m.beneficiario)}</span>` : e(m.beneficiario)}</td>
        <td>${e(m.tipoComprobante)}${m.numeroComprobante ? `<span class="sub nw">${e(m.numeroComprobante)}</span>` : ""}</td>
        <td class="num">${e(m.montoTexto)}</td>
        <td><span class="cat-badge ${m.pendiente ? "badge-pendiente" : "badge-rendido"}">${m.pendiente ? "Pendiente" : "Rendido"}</span></td>
        <td class="acciones-col">${acciones}</td>
      </tr>
    `;
  }).join("");
}

function renderizarGraficosFondos() {
  if (typeof Chart === "undefined") return;

  // 1. Desglose por categoría (según los filtros actuales)
  const { filas: conDatos, nota: notaRedondeo } = calcularCategorias(movimientosFiltrados().map(normalizarMovimiento));

  document.getElementById("fondos-desglose-categoria").innerHTML = conDatos.length === 0
    ? `<li class="empty-roster" style="display:block">Sin gastos en este filtro.</li>`
    : conDatos.map(c => `
        <li>
          <span class="dot-cat" style="background:${c.color}"></span>
          <span>${escaparHTML(c.nombre)}</span>
          <span class="nw">${soles(c.monto)}</span>
          <span class="pct">${pct1(c.pct)}</span>
        </li>`).join("");
  const notaEl = document.getElementById("fondos-nota-redondeo");
  notaEl.textContent = notaRedondeo;
  notaEl.classList.toggle("hidden", !notaRedondeo);

  const datosCat = {
    labels: conDatos.length ? conDatos.map(c => c.nombre) : ["Sin datos"],
    datasets: [{
      data: conDatos.length ? conDatos.map(c => c.monto) : [1],
      backgroundColor: conDatos.length ? conDatos.map(c => c.color) : [colorTema("--track")],
      borderWidth: 2,
      borderColor: colorTema("--surface")
    }]
  };

  if (!chartFondosCategoria) {
    chartFondosCategoria = new Chart(document.getElementById("chart-fondos-categoria"), {
      type: "doughnut",
      data: datosCat,
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "62%",
        plugins: {
          legend: { display: false },
          tooltip: {
            filter: () => conDatosGlobal(),
            callbacks: { label: (ctx) => ` ${ctx.label}: ${soles(ctx.raw)}` }
          }
        }
      }
    });
  } else {
    chartFondosCategoria.data = datosCat;
    chartFondosCategoria.update();
  }
  chartFondosCategoria._hayDatos = conDatos.length > 0;

  // 2. Ejecución por fuente vigente (gastado + saldo = asignado)
  const vigentes = fuentesCache.filter(f => f.estado !== "Cerrado");
  const resumenes = vigentes.map(f => ({ f, r: resumenFuente(f) }));
  const datosFuente = {
    labels: resumenes.map(x => x.f.nombre),
    datasets: [
      {
        label: "Gastado",
        data: resumenes.map(x => redondear2(x.r.gastado)),
        backgroundColor: resumenes.map(x => ({ verde: colorTema("--c-green"), ambar: colorTema("--c-amber"), rojo: colorTema("--c-red") })[nivelEjecucion(x.r.pct)])
      },
      {
        label: "Saldo",
        data: resumenes.map(x => Math.max(0, redondear2(x.r.saldo))),
        backgroundColor: colorTema("--accent-soft-2")
      }
    ]
  };

  if (!chartFondosFuente) {
    chartFondosFuente = new Chart(document.getElementById("chart-fondos-fuente"), {
      type: "bar",
      data: datosFuente,
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: "bottom", labels: { boxWidth: 10, font: { size: 11 } } },
          tooltip: { callbacks: { label: (ctx) => ` ${ctx.dataset.label}: ${soles(ctx.raw)}` } }
        },
        scales: {
          x: { stacked: true, ticks: { callback: (v) => soles(v), font: { size: 10 } } },
          y: { stacked: true, ticks: { font: { size: 11 } } }
        }
      }
    });
  } else {
    chartFondosFuente.data = datosFuente;
    chartFondosFuente.update();
  }
}

function conDatosGlobal() {
  return Boolean(chartFondosCategoria && chartFondosCategoria._hayDatos);
}

// ---------- Filtros ----------
[filtroFondoFuente, filtroFondoCategoria, filtroFondoEstado, filtroFondoDesde, filtroFondoHasta].forEach(el =>
  el.addEventListener("change", () => {
    renderizarTarjetasFuentes();
    renderizarTablaFondos();
    renderizarGraficosFondos();
  })
);

buscadorFondos.addEventListener("input", () => {
  renderizarTablaFondos();
  renderizarGraficosFondos();
});

document.getElementById("btn-limpiar-filtros-fondos").addEventListener("click", () => {
  [filtroFondoFuente, filtroFondoCategoria, filtroFondoEstado, filtroFondoDesde, filtroFondoHasta, buscadorFondos]
    .forEach(el => { el.value = ""; });
  renderizarTarjetasFuentes();
  renderizarTablaFondos();
  renderizarGraficosFondos();
});

document.getElementById("kpi-fondos-alerta-box").addEventListener("click", () => {
  filtroFondoEstado.value = "Pendiente de sustento";
  renderizarTablaFondos();
  renderizarGraficosFondos();
});

// ---------- Modal Fuente ----------
function cerrarModalFuente() {
  modalFuente.classList.add("hidden");
}
document.getElementById("btn-cerrar-fuente").addEventListener("click", cerrarModalFuente);
document.getElementById("btn-cancelar-fuente").addEventListener("click", cerrarModalFuente);
modalFuente.addEventListener("click", (e) => {
  if (e.target === modalFuente) cerrarModalFuente();
});

function abrirModalFuente(fuente = null) {
  if (!esAdmin) return;
  formFuente.reset();
  document.getElementById("fuente-id").value = fuente ? fuente.id : "";
  document.getElementById("modal-fuente-titulo").textContent = fuente ? "Editar Fuente de Fondo" : "Nueva Fuente de Fondo";
  document.getElementById("btn-submit-fuente").textContent = fuente ? "Actualizar fuente" : "Guardar fuente";
  document.getElementById("btn-eliminar-fuente").classList.toggle("hidden", !fuente);
  document.getElementById("fuente-nombre").value = fuente?.nombre || "";
  document.getElementById("fuente-monto").value = fuente ? Number(fuente.monto_inicial).toFixed(2) : "";
  document.getElementById("fuente-fecha").value = fuente?.fecha_asignacion || formatearISO(new Date());
  document.getElementById("fuente-codigo").value = fuente?.codigo_presupuestal || "";
  document.getElementById("fuente-estado").value = fuente?.estado || "Activo";
  document.getElementById("fuente-descripcion").value = fuente?.descripcion || "";
  modalFuente.classList.remove("hidden");
  document.getElementById("fuente-nombre").focus();
}

btnNuevaFuente.addEventListener("click", () => abrirModalFuente());

formFuente.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!esAdmin) return;

  const idTexto = document.getElementById("fuente-id").value;
  const monto = redondear2(document.getElementById("fuente-monto").value);
  const datos = {
    nombre: document.getElementById("fuente-nombre").value.trim(),
    monto_inicial: monto,
    fecha_asignacion: document.getElementById("fuente-fecha").value,
    codigo_presupuestal: document.getElementById("fuente-codigo").value.trim(),
    estado: document.getElementById("fuente-estado").value,
    descripcion: document.getElementById("fuente-descripcion").value.trim()
  };

  if (idTexto !== "") {
    const gastado = gastadoDeFuente(Number(idTexto));
    if (monto < gastado && !confirm(`El monto asignado (${soles(monto)}) es menor a lo ya gastado en esta fuente (${soles(gastado)}). El saldo quedará negativo. ¿Continuar?`)) {
      return;
    }
  }

  const btn = document.getElementById("btn-submit-fuente");
  btn.disabled = true;
  const { error } = idTexto === ""
    ? await db.from("fondos_fuentes").insert([datos])
    : await db.from("fondos_fuentes").update(datos).eq("id", Number(idTexto));
  btn.disabled = false;

  if (error) {
    alert("Error al guardar la fuente: " + error.message);
    return;
  }
  cerrarModalFuente();
  await cargarFondos();
});

document.getElementById("btn-eliminar-fuente").addEventListener("click", async () => {
  if (!esAdmin) return;
  const id = Number(document.getElementById("fuente-id").value);
  const fuente = obtenerFuente(id);
  if (!fuente) return;

  const nMov = movimientosCache.filter(m => m.fuente_id === id).length;
  if (nMov > 0) {
    alert(`No se puede eliminar "${fuente.nombre}" porque tiene ${nMov} ${nMov === 1 ? "gasto registrado" : "gastos registrados"}.\nElimina o reasigna esos gastos primero, o cambia su estado a "Cerrado".`);
    return;
  }
  if (!confirm(`¿Seguro que deseas eliminar la fuente "${fuente.nombre}"? Esta acción no se puede deshacer.`)) return;

  const { error } = await db.from("fondos_fuentes").delete().eq("id", id);
  if (error) {
    alert("No se pudo eliminar: " + error.message);
    return;
  }
  if (filtroFondoFuente.value === String(id)) filtroFondoFuente.value = "";
  cerrarModalFuente();
  await cargarFondos();
});

// ---------- Modal Gasto ----------
function cerrarModalGasto() {
  modalGasto.classList.add("hidden");
}
document.getElementById("btn-cerrar-gasto").addEventListener("click", cerrarModalGasto);
document.getElementById("btn-cancelar-gasto").addEventListener("click", cerrarModalGasto);
modalGasto.addEventListener("click", (e) => {
  if (e.target === modalGasto) cerrarModalGasto();
});

function saldoParaGasto() {
  const fuente = obtenerFuente(gastoFuenteSelect.value);
  if (!fuente) return null;
  const idGasto = Number(document.getElementById("gasto-id").value) || null;
  return redondear2(Number(fuente.monto_inicial) - gastadoDeFuente(fuente.id, idGasto));
}

// Devuelve el problema que impide guardar el gasto (o null si se puede).
// Cerrada: no admite gastos nuevos ni cambios de monto/fuente. Agotada: no admite aumentos.
// Activa: el monto no puede superar el saldo disponible.
function validarGastoContraFuente(fuente, monto) {
  if (!fuente) return "Selecciona una fuente.";
  const idGasto = Number(document.getElementById("gasto-id").value) || null;
  const original = idGasto ? movimientosCache.find(m => m.id === idGasto) : null;
  const mismaFuente = original && original.fuente_id === fuente.id;
  const montoOriginal = mismaFuente ? redondear2(original.monto) : 0;
  const aumenta = !mismaFuente || monto > montoOriginal;
  const cambiaImporte = !mismaFuente || monto !== montoOriginal;
  const saldo = saldoParaGasto();
  const nombre = limpiarTexto(fuente.nombre);

  if (fuente.estado === "Cerrado" && cambiaImporte) {
    return `"${nombre}" está cerrada: no admite gastos nuevos ni cambios de monto. Para usarla, edita la fuente y cámbiala a "Activa".`;
  }
  if (fuente.estado === "Agotado" && aumenta) {
    return `"${nombre}" está agotada: no admite gastos nuevos ni aumentos. Si recibió más presupuesto, actualiza su monto asignado y cámbiala a "Activa".`;
  }
  if (aumenta && saldo !== null && monto > saldo) {
    return `El monto (${soles(monto)}) supera el saldo disponible de "${nombre}" (${soles(saldo)}) en ${soles(monto - saldo)}. ` +
      "Registra un monto menor o, si la fuente recibió más presupuesto, actualiza primero su monto asignado.";
  }
  return null;
}

function actualizarAyudaSaldoGasto() {
  const fuente = obtenerFuente(gastoFuenteSelect.value);
  const saldo = saldoParaGasto();
  const monto = redondear2(gastoMontoInput.value);
  gastoSaldoAyuda.classList.remove("ok", "error");

  if (!fuente || saldo === null) {
    gastoSaldoAyuda.textContent = "Selecciona una fuente.";
    return;
  }
  const problema = validarGastoContraFuente(fuente, monto);
  if (problema) {
    gastoSaldoAyuda.textContent = `Saldo disponible: ${soles(saldo)} · ${problema}`;
    gastoSaldoAyuda.classList.add("error");
  } else {
    gastoSaldoAyuda.textContent = `Saldo disponible: ${soles(saldo)}${monto > 0 ? ` · Quedará: ${soles(saldo - monto)}` : ""}`;
    gastoSaldoAyuda.classList.add("ok");
  }
}

gastoFuenteSelect.addEventListener("change", actualizarAyudaSaldoGasto);
gastoMontoInput.addEventListener("input", actualizarAyudaSaldoGasto);

// Si no hay comprobante, el gasto queda automáticamente pendiente de sustento
document.getElementById("gasto-comprobante").addEventListener("change", (e) => {
  if (e.target.value === "Sin sustento") {
    document.getElementById("gasto-estado").value = "Pendiente de sustento";
  }
});

function abrirModalGasto(mov = null) {
  if (!esAdmin) return;

  // Gasto nuevo: solo fuentes activas. Al editar se conserva además la fuente original.
  const opciones = fuentesCache.filter(f => f.estado === "Activo" || (mov && f.id === mov.fuente_id));
  if (opciones.length === 0) {
    alert("No hay fuentes activas. Registra una Fuente de Fondo o cambia una existente a \"Activa\" para cargar gastos.");
    return;
  }

  formGasto.reset();
  gastoFuenteSelect.innerHTML = opciones
    .map(f => `<option value="${f.id}">${escaparHTML(f.nombre)}${f.estado !== "Activo" ? ` (${etiquetaEstadoFuente(f.estado).toLowerCase()})` : ""}</option>`)
    .join("");

  document.getElementById("gasto-id").value = mov ? mov.id : "";
  document.getElementById("modal-gasto-titulo").textContent = mov ? "Editar Gasto" : "Registrar Gasto";
  document.getElementById("btn-submit-gasto").textContent = mov ? "Actualizar gasto" : "Guardar gasto";

  const fuentePorDefecto = mov ? mov.fuente_id
    : (opciones.some(f => String(f.id) === filtroFondoFuente.value) ? filtroFondoFuente.value : opciones[0].id);
  gastoFuenteSelect.value = String(fuentePorDefecto);

  gastoMontoInput.value = mov ? Number(mov.monto).toFixed(2) : "";
  document.getElementById("gasto-concepto").value = mov?.concepto || "";
  document.getElementById("gasto-fecha").value = mov?.fecha || formatearISO(new Date());
  document.getElementById("gasto-categoria").value = mov?.categoria_gasto || "Combustible";
  document.getElementById("gasto-beneficiario").value = mov?.beneficiario || "";
  document.getElementById("gasto-comprobante").value = mov?.tipo_comprobante || "Boleta";
  document.getElementById("gasto-numero").value = mov?.numero_comprobante || "";
  document.getElementById("gasto-estado").value = mov?.estado_rendicion || "Rendido";
  document.getElementById("gasto-observaciones").value = mov?.observaciones || "";

  actualizarAyudaSaldoGasto();
  modalGasto.classList.remove("hidden");
}

btnNuevoGasto.addEventListener("click", () => abrirModalGasto());

formGasto.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!esAdmin) return;

  const idTexto = document.getElementById("gasto-id").value;
  const fuente = obtenerFuente(gastoFuenteSelect.value);
  const monto = redondear2(gastoMontoInput.value);

  if (!fuente || monto <= 0) {
    alert("Selecciona una fuente e ingresa un monto mayor a 0.");
    return;
  }
  const problema = validarGastoContraFuente(fuente, monto);
  if (problema) {
    alert(problema);
    return;
  }
  const beneficiario = limpiarTexto(document.getElementById("gasto-beneficiario").value);
  const tipoComprobante = document.getElementById("gasto-comprobante").value;
  if (!beneficiario && tipoComprobante !== "Sin sustento") {
    alert("Indica el beneficiario o proveedor. Solo puede quedar vacío cuando el comprobante es \"Sin sustento\".");
    document.getElementById("gasto-beneficiario").focus();
    return;
  }

  const datos = {
    fuente_id: fuente.id,
    monto,
    concepto: limpiarTexto(document.getElementById("gasto-concepto").value),
    fecha: document.getElementById("gasto-fecha").value,
    categoria_gasto: document.getElementById("gasto-categoria").value,
    beneficiario,
    tipo_comprobante: tipoComprobante,
    numero_comprobante: limpiarTexto(document.getElementById("gasto-numero").value).replace(/\s*-\s*/g, "-"),
    estado_rendicion: document.getElementById("gasto-estado").value,
    observaciones: document.getElementById("gasto-observaciones").value.trim()
  };

  const btn = document.getElementById("btn-submit-gasto");
  btn.disabled = true;
  const { error } = idTexto === ""
    ? await db.from("fondos_movimientos").insert([datos])
    : await db.from("fondos_movimientos").update(datos).eq("id", Number(idTexto));
  btn.disabled = false;

  if (error) {
    alert("Error al guardar el gasto: " + error.message);
    return;
  }
  cerrarModalGasto();
  await cargarFondos();

  const fuenteActual = obtenerFuente(fuente.id);
  if (fuenteActual && fuenteActual.estado === "Activo" && resumenFuente(fuenteActual).saldo === 0 &&
      confirm(`"${limpiarTexto(fuenteActual.nombre)}" quedó con saldo S/ 0.00. ¿Marcarla como "Agotada"?`)) {
    const { error: errEstado } = await db.from("fondos_fuentes").update({ estado: "Agotado" }).eq("id", fuenteActual.id);
    if (errEstado) alert("No se pudo cambiar el estado: " + errEstado.message);
    await cargarFondos();
  }
});

// Editar / eliminar desde la tabla
document.getElementById("fondos-tabla-body").addEventListener("click", async (e) => {
  if (!esAdmin) return;
  const idEditar = e.target.dataset.editarGasto;
  const idEliminar = e.target.dataset.eliminarGasto;

  if (idEditar) {
    const mov = movimientosCache.find(m => m.id === Number(idEditar));
    if (mov) abrirModalGasto(mov);
    return;
  }

  if (idEliminar) {
    const mov = movimientosCache.find(m => m.id === Number(idEliminar));
    if (!mov) return;
    if (!confirm(`¿Eliminar el gasto "${mov.concepto}" por ${soles(mov.monto)}?\nEl monto volverá al saldo de su fuente. Esta acción no se puede deshacer.`)) return;

    const { error } = await db.from("fondos_movimientos").delete().eq("id", mov.id);
    if (error) {
      alert("No se pudo eliminar: " + error.message);
    } else {
      await cargarFondos();
    }
  }
});

// ---------- Exportaciones (solo administrador): CSV, PDF editorial y Word ----------
// Las tres salen de construirReporteFondos() / normalizarMovimiento(), igual que la tabla.
function celdaCSV(valor) {
  let texto = String(valor ?? "");
  if (/^[=+\-@\t\r]/.test(texto)) texto = "'" + texto; // evita fórmulas en Excel
  return `"${texto.replace(/"/g, '""')}"`;
}

function descargarArchivo(contenido, nombre, tipo) {
  const blob = new Blob(["\uFEFF" + contenido], { type: tipo });
  const enlace = document.createElement("a");
  enlace.href = URL.createObjectURL(blob);
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
}

function puedeExportarFondos() {
  if (!esAdmin) return false;
  if (movimientosFiltrados().length === 0 && fuentesCache.length === 0) {
    alert("No hay datos de fondos para exportar.");
    return false;
  }
  return true;
}

// CSV: solo movimientos (sin fila TOTAL) para no duplicar sumas en Excel o tablas dinámicas.
document.getElementById("btn-exportar-csv").addEventListener("click", () => {
  if (!esAdmin) return;
  const lista = movimientosFiltrados().map(normalizarMovimiento);
  if (lista.length === 0) {
    alert("No hay gastos para exportar con los filtros actuales.");
    return;
  }
  const encabezado = ["Fecha", "Fuente", "Código presupuestal", "Concepto", "Categoría", "Beneficiario / Proveedor",
    "Tipo de comprobante", "N° comprobante", "Monto (S/)", "Estado de rendición", "Observaciones"];
  const filas = lista.map(m => [
    celdaCSV(m.fecha), celdaCSV(m.fuente), celdaCSV(m.codigo), celdaCSV(m.concepto), celdaCSV(m.categoria),
    celdaCSV(m.beneficiario), celdaCSV(m.tipoComprobante), celdaCSV(m.numeroComprobante), m.monto.toFixed(2),
    celdaCSV(m.estadoRendicion), celdaCSV(m.observaciones)
  ].join(","));
  descargarArchivo([encabezado.map(celdaCSV).join(","), ...filas].join("\r\n"),
    `gastos_rntam_${formatearISO(new Date())}.csv`, "text/csv;charset=utf-8");
});

function describirFiltrosFondos() {
  const partes = [];
  const f = obtenerFuente(filtroFondoFuente.value);
  if (f) partes.push(`Fuente: ${limpiarTexto(f.nombre)}`);
  if (filtroFondoCategoria.value) partes.push(`Categoría: ${filtroFondoCategoria.value}`);
  if (filtroFondoEstado.value) partes.push(`Estado: ${filtroFondoEstado.value}`);
  if (filtroFondoDesde.value) partes.push(`Desde: ${formatearFechaPeru(filtroFondoDesde.value)}`);
  if (filtroFondoHasta.value) partes.push(`Hasta: ${formatearFechaPeru(filtroFondoHasta.value)}`);
  if (buscadorFondos.value.trim()) partes.push(`Búsqueda: "${buscadorFondos.value.trim()}"`);
  return partes.length ? partes.join(" · ") : "Sin filtros (todos los gastos)";
}

const NOTA_REDONDEO_FONDOS = "Montos en soles (S/) redondeados a 2 decimales; porcentajes redondeados a 1 decimal.";

// ----- PDF editorial (ventana de impresión con diseño propio, independiente del tema del portal) -----
function htmlReporteFondosPDF(r) {
  const e = escaparHTML;
  const k = r.kpis;
  const badge = (pend) => `<span class="badge ${pend ? "pend" : "ok"}">${pend ? "Pendiente" : "Rendido"}</span>`;

  const filasFuentes = r.fuentes.map(f => `
    <tr class="${f.vigente ? "" : "apagada"}">
      <td><b>${e(f.nombre)}</b>${f.codigo ? `<span class="cod nw">${e(f.codigo)}</span>` : ""}</td>
      <td class="nw">${e(f.estado)}</td>
      <td class="n">${soles(f.asignado)}</td>
      <td class="n">${soles(f.gastado)}</td>
      <td class="n">${soles(f.rendido)}</td>
      <td class="n">${soles(f.pendiente)}</td>
      <td class="n">${soles(f.saldo)}</td>
      <td class="n">${pct1(f.pct)}</td>
    </tr>`).join("") || `<tr><td colspan="8">Sin fuentes registradas</td></tr>`;

  const filasCat = r.categorias.filas.map(c => `
    <tr><td><i class="sw" style="background:${c.color}"></i>${e(c.nombre)}</td>
      <td class="n">${soles(c.monto)}</td><td class="n">${pct1(c.pct)}</td></tr>`).join("")
    || `<tr><td colspan="3">Sin gastos en este filtro</td></tr>`;

  const filasDetalle = r.movimientos.map(m => `
    <tr>
      <td class="nw">${e(m.fechaTexto)}</td>
      <td>${e(m.fuente)}</td>
      <td>${e(m.concepto)}${m.observaciones ? `<span class="obs">${e(m.observaciones)}</span>` : ""}</td>
      <td>${e(m.categoria)}</td>
      <td class="${m.sinProveedor ? "falta" : ""}">${e(m.beneficiario)}</td>
      <td>${e(m.tipoComprobante)}${m.numeroComprobante ? `<span class="cod nw">${e(m.numeroComprobante)}</span>` : ""}</td>
      <td class="n">${e(m.montoTexto)}</td>
      <td class="nw">${badge(m.pendiente)}</td>
    </tr>`).join("") || `<tr><td colspan="8">Sin gastos con estos filtros</td></tr>`;

  return `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8">
<title>Resumen de Fondos RNTAM — ${e(r.fechaCorta)}</title>
<style>
  @page { size: A4; margin: 12mm 12mm 10mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html, body { margin: 0; background: #fff; color: #1d2a24; }
  body { font: 10.5px/1.45 "Segoe UI", Inter, Arial, sans-serif; }
  .n, .kpi b, .nw { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .n { text-align: right; }
  .hoja { width: 100%; border-collapse: collapse; }
  .hoja > thead td, .hoja > tfoot td, .hoja > tbody > tr > td { padding: 0; border: 0; }
  .pie { margin-top: 10px; padding-top: 6px; border-top: 1px solid #c9d6cf; display: flex; justify-content: space-between; gap: 12px; color: #5b6b63; font-size: 8.5px; }
  .pie .rubricas { white-space: nowrap; }
  .brief { background: #184434; color: #fff; border-radius: 6px; padding: 14px 16px 12px; display: flex; justify-content: space-between; gap: 16px; }
  .brief small { display: block; text-transform: uppercase; letter-spacing: .08em; font-size: 8.5px; color: #a7d3bd; }
  .brief h1 { margin: 2px 0 4px; font-size: 18px; font-weight: 600; letter-spacing: .01em; }
  .brief .meta { color: #d4e9de; font-size: 9.5px; }
  .brief .sello { text-align: right; font-size: 9px; color: #d4e9de; white-space: nowrap; }
  .brief .sello b { display: block; font-size: 11px; color: #fff; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 12px 0 10px; }
  .kpi { border: 1px solid #d5e2db; border-top: 3px solid #1b4332; border-radius: 5px; padding: 7px 9px; }
  .kpi span { display: block; color: #5b6b63; font-size: 9px; text-transform: uppercase; letter-spacing: .05em; }
  .kpi b { display: block; font-size: 15px; color: #1b4332; margin: 2px 0 1px; }
  .kpi em { font-style: normal; color: #5b6b63; font-size: 9px; }
  .kpi.alerta { border-top-color: #b7791f; }
  .kpi.alerta b { color: #8a5a12; }
  .lectura { background: #f1f7f3; border-left: 3px solid #1b4332; padding: 8px 11px; margin-bottom: 4px; }
  .lectura h2 { margin: 0 0 3px; border: 0; padding: 0; }
  .lectura p { margin: 0; }
  h2 { font-size: 11.5px; color: #1b4332; text-transform: uppercase; letter-spacing: .06em; margin: 14px 0 6px; padding-bottom: 3px; border-bottom: 1.5px solid #1b4332; }
  table.t { width: 100%; border-collapse: collapse; }
  table.t th { text-align: left; font-size: 8.5px; text-transform: uppercase; letter-spacing: .05em; color: #41524a; background: #e7f0eb; padding: 5px 6px; border-bottom: 1px solid #b9ccc2; }
  table.t th.n { text-align: right; }
  table.t td { padding: 5px 6px; border-bottom: 1px solid #e3ebe6; vertical-align: top; }
  table.t tr { break-inside: avoid; }
  table.t tfoot td { font-weight: 700; border-top: 1.5px solid #1b4332; border-bottom: 0; background: #f6faf8; }
  tr.apagada td { color: #8a978f; }
  .cod { display: block; color: #6b7b73; font-size: 9px; }
  .obs { display: block; color: #6b7b73; font-size: 9px; font-style: italic; }
  .falta { color: #9b2c2c; font-style: italic; }
  .badge { display: inline-block; padding: 1px 7px; border-radius: 9px; font-size: 8.5px; font-weight: 600; }
  .badge.ok { background: #dcf1e4; color: #1d6b40; }
  .badge.pend { background: #fcefd6; color: #8a5a12; }
  .sw { display: inline-block; width: 8px; height: 8px; border-radius: 2px; margin-right: 6px; vertical-align: middle; }
  .dos { display: grid; grid-template-columns: 1fr 1.2fr; gap: 14px; align-items: start; }
  .nota { color: #5b6b63; font-size: 9px; margin: 5px 0 0; }
  .firmas { display: grid; grid-template-columns: repeat(3, 1fr); gap: 28px; margin-top: 46px; break-inside: avoid; }
  .firmas div { border-top: 1px solid #1d2a24; text-align: center; padding-top: 4px; font-size: 9.5px; }
  .firmas small { display: block; color: #5b6b63; }
  @media screen { body { max-width: 210mm; margin: 0 auto; padding: 12mm; } }
</style></head><body>
<table class="hoja">
  <thead><tr><td></td></tr></thead>
  <tfoot><tr><td>
    <div class="pie">
      <span>Portal RNTAM · Control de Fondos y Presupuesto · ${e(r.emitido)} · ${e(NOTA_REDONDEO_FONDOS)}</span>
      <span class="rubricas">Elaboró: ________ &nbsp; V°B°: ________</span>
    </div>
  </td></tr></tfoot>
  <tbody><tr><td>
    <header class="brief">
      <div>
        <small>Reserva Nacional Tambopata · Vigilancia y Control</small>
        <h1>Resumen de Fondos y Presupuesto</h1>
        <div class="meta">${e(r.filtros)}</div>
      </div>
      <div class="sello">Emitido<b>${e(r.fechaCorta)}</b>${r.movimientos.length} ${r.movimientos.length === 1 ? "movimiento" : "movimientos"}</div>
    </header>

    <section class="kpis">
      <div class="kpi"><span>Presupuesto vigente</span><b>${soles(k.asignado)}</b><em>${k.nVigentes} ${k.nVigentes === 1 ? "fuente" : "fuentes"}</em></div>
      <div class="kpi"><span>Ejecutado</span><b>${soles(k.ejecutado)}</b><em>${pct1(k.pct)} del presupuesto</em></div>
      <div class="kpi"><span>Saldo disponible</span><b>${soles(k.saldo)}</b><em>Rendido ${soles(k.rendido)}</em></div>
      <div class="kpi ${k.nPendientes ? "alerta" : ""}"><span>Pendiente de sustento</span><b>${soles(k.pendiente)}</b><em>${k.nPendientes} ${k.nPendientes === 1 ? "gasto" : "gastos"}</em></div>
    </section>

    <section class="lectura"><h2>Lectura ejecutiva</h2><p>${r.lectura.map(e).join(" ")}</p></section>

    <h2>Situación por fuente</h2>
    <table class="t">
      <thead><tr><th>Fuente</th><th>Estado</th><th class="n">Asignado</th><th class="n">Ejecutado</th><th class="n">Rendido</th><th class="n">Pendiente</th><th class="n">Saldo</th><th class="n">% Ejec.</th></tr></thead>
      <tbody>${filasFuentes}</tbody>
      <tfoot><tr><td colspan="2">Total vigente</td><td class="n">${soles(k.asignado)}</td><td class="n">${soles(k.ejecutado)}</td><td class="n">${soles(k.rendido)}</td><td class="n">${soles(k.pendiente)}</td><td class="n">${soles(k.saldo)}</td><td class="n">${pct1(k.pct)}</td></tr></tfoot>
    </table>
    <p class="nota">Las fuentes cerradas se muestran en gris y no suman en el total vigente.</p>

    <div class="dos">
      <div>
        <h2>Gasto por categoría</h2>
        <table class="t">
          <thead><tr><th>Categoría</th><th class="n">Monto</th><th class="n">%</th></tr></thead>
          <tbody>${filasCat}</tbody>
          <tfoot><tr><td>Total</td><td class="n">${soles(r.categorias.total)}</td><td class="n">${r.categorias.filas.length ? pct1(r.categorias.sumaPct) : "—"}</td></tr></tfoot>
        </table>
        ${r.categorias.nota ? `<p class="nota">${e(r.categorias.nota)}</p>` : ""}
      </div>
      <div>
        <h2>Criterios del reporte</h2>
        <p class="nota" style="margin-top:0">${e(r.filtros)}.<br>El detalle y el desglose por categoría siguen estos filtros; la situación por fuente y los indicadores muestran el total vigente.</p>
      </div>
    </div>

    <h2>Detalle de gastos</h2>
    <table class="t">
      <thead><tr><th>Fecha</th><th>Fuente</th><th>Concepto</th><th>Categoría</th><th>Beneficiario / Proveedor</th><th>Comprobante</th><th class="n">Monto</th><th>Rendición</th></tr></thead>
      <tbody>${filasDetalle}</tbody>
      <tfoot><tr><td colspan="6">Total del detalle</td><td class="n">${soles(r.totalMovimientos)}</td><td></td></tr></tfoot>
    </table>

    <section class="firmas">
      <div>Elaborado por<small>Especialista / Administración</small></div>
      <div>Revisado por<small>Responsable de Vigilancia y Control</small></div>
      <div>Visto bueno<small>Jefatura RNTAM</small></div>
    </section>
  </td></tr></tbody>
</table>
</body></html>`;
}

document.getElementById("btn-imprimir-fondos").addEventListener("click", () => {
  if (!puedeExportarFondos()) return;
  const html = htmlReporteFondosPDF(construirReporteFondos());
  const ventana = window.open("", "_blank");
  if (!ventana) {
    alert("El navegador bloqueó la ventana emergente. Permite ventanas emergentes para este sitio e inténtalo de nuevo.");
    return;
  }
  ventana.document.open();
  ventana.document.write(html);
  ventana.document.close();
  ventana.focus();
  setTimeout(() => ventana.print(), 400);
});

// ----- Word (.doc en HTML de Office: se abre y edita en Word sin librerías externas) -----
function htmlReporteFondosWord(r) {
  const e = escaparHTML;
  const k = r.kpis;
  const verde = "#184434";
  const th = (t, der = false) => `<th style="background:#E7F0EB;color:#41524A;font-size:8pt;text-transform:uppercase;padding:4pt 5pt;border-bottom:1pt solid #B9CCC2;text-align:${der ? "right" : "left"}">${t}</th>`;
  const td = (t, der = false, extra = "") => `<td style="padding:4pt 5pt;border-bottom:.5pt solid #E3EBE6;vertical-align:top;${der ? "text-align:right;white-space:nowrap;" : ""}${extra}">${t}</td>`;
  const tdTotal = (t, der = false, span = 1) => `<td colspan="${span}" style="padding:4pt 5pt;border-top:1.5pt solid ${verde};font-weight:bold;background:#F6FAF8;${der ? "text-align:right;white-space:nowrap;" : ""}">${t}</td>`;
  const h2 = (t) => `<h2 style="font-size:11pt;color:#1B4332;text-transform:uppercase;letter-spacing:.5pt;border-bottom:1.5pt solid #1B4332;padding-bottom:2pt;margin:14pt 0 6pt">${t}</h2>`;
  const tabla = (cabecera, cuerpo, pie = "") =>
    `<table style="width:100%;border-collapse:collapse;font-size:9pt"><thead><tr>${cabecera}</tr></thead><tbody>${cuerpo}</tbody>${pie ? `<tfoot><tr>${pie}</tr></tfoot>` : ""}</table>`;

  const kpi = (titulo, valor, detalle) =>
    `<td style="width:25%;border:1pt solid #D5E2DB;border-top:3pt solid #1B4332;padding:6pt 8pt">
      <p style="margin:0;font-size:8pt;color:#5B6B63;text-transform:uppercase">${titulo}</p>
      <p style="margin:2pt 0;font-size:14pt;font-weight:bold;color:#1B4332;white-space:nowrap">${valor}</p>
      <p style="margin:0;font-size:8pt;color:#5B6B63">${detalle}</p></td>`;

  const fuentes = r.fuentes.map(f => `<tr>
      ${td(`<b>${e(f.nombre)}</b>${f.codigo ? `<br><span style="color:#6B7B73;font-size:8pt;white-space:nowrap">${e(f.codigo)}</span>` : ""}`, false, f.vigente ? "" : "color:#8A978F;")}
      ${td(e(f.estado))}${td(soles(f.asignado), true)}${td(soles(f.gastado), true)}${td(soles(f.rendido), true)}
      ${td(soles(f.pendiente), true)}${td(soles(f.saldo), true)}${td(pct1(f.pct), true)}</tr>`).join("");

  const cats = r.categorias.filas.map(c => `<tr>${td(e(c.nombre))}${td(soles(c.monto), true)}${td(pct1(c.pct), true)}</tr>`).join("")
    || `<tr>${td("Sin gastos en este filtro")}${td("")}${td("")}</tr>`;

  const detalle = r.movimientos.map(m => `<tr>
      ${td(`<span style="white-space:nowrap">${e(m.fechaTexto)}</span>`)}${td(e(m.fuente))}
      ${td(e(m.concepto) + (m.observaciones ? `<br><i style="color:#6B7B73;font-size:8pt">${e(m.observaciones)}</i>` : ""))}
      ${td(e(m.categoria))}${td(e(m.beneficiario), false, m.sinProveedor ? "color:#9B2C2C;font-style:italic;" : "")}
      ${td(e(m.tipoComprobante) + (m.numeroComprobante ? `<br><span style="white-space:nowrap">${e(m.numeroComprobante)}</span>` : ""))}
      ${td(e(m.montoTexto), true)}
      ${td(`<span style="white-space:nowrap;font-weight:bold;color:${m.pendiente ? "#8A5A12" : "#1D6B40"}">${m.pendiente ? "Pendiente" : "Rendido"}</span>`)}</tr>`).join("")
    || `<tr>${td("Sin gastos con estos filtros")}</tr>`;

  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="UTF-8"><title>Resumen de Fondos RNTAM</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->
<style>
  @page Seccion1 { size: 595.3pt 841.9pt; margin: 42pt 40pt 42pt 40pt; }
  div.Seccion1 { page: Seccion1; }
  body { font-family: "Segoe UI", Calibri, Arial, sans-serif; font-size: 10pt; color: #1D2A24; }
</style></head>
<body><div class="Seccion1">
  <table style="width:100%;border-collapse:collapse"><tr>
    <td style="background:${verde};color:#FFFFFF;padding:12pt 14pt">
      <p style="margin:0;font-size:8pt;color:#A7D3BD;text-transform:uppercase;letter-spacing:1pt">Reserva Nacional Tambopata · Vigilancia y Control</p>
      <p style="margin:2pt 0 3pt;font-size:17pt;font-weight:bold;color:#FFFFFF">Resumen de Fondos y Presupuesto</p>
      <p style="margin:0;font-size:9pt;color:#D4E9DE">${e(r.filtros)} · Emitido: ${e(r.emitido)}</p>
    </td></tr></table>

  <table style="width:100%;border-collapse:separate;border-spacing:5pt;margin:8pt 0"><tr>
    ${kpi("Presupuesto vigente", soles(k.asignado), `${k.nVigentes} ${k.nVigentes === 1 ? "fuente" : "fuentes"}`)}
    ${kpi("Ejecutado", soles(k.ejecutado), `${pct1(k.pct)} del presupuesto`)}
    ${kpi("Saldo disponible", soles(k.saldo), `Rendido ${soles(k.rendido)}`)}
    ${kpi("Pendiente de sustento", soles(k.pendiente), `${k.nPendientes} ${k.nPendientes === 1 ? "gasto" : "gastos"}`)}
  </tr></table>

  <table style="width:100%;border-collapse:collapse"><tr><td style="background:#F1F7F3;border-left:3pt solid #1B4332;padding:7pt 10pt">
    <p style="margin:0 0 3pt;font-weight:bold;color:#1B4332;text-transform:uppercase;font-size:9pt">Lectura ejecutiva</p>
    <p style="margin:0">${r.lectura.map(e).join(" ")}</p></td></tr></table>

  ${h2("Situación por fuente")}
  ${tabla(th("Fuente") + th("Estado") + th("Asignado", true) + th("Ejecutado", true) + th("Rendido", true) + th("Pendiente", true) + th("Saldo", true) + th("% Ejec.", true),
    fuentes || `<tr>${td("Sin fuentes registradas")}</tr>`,
    tdTotal("Total vigente", false, 2) + tdTotal(soles(k.asignado), true) + tdTotal(soles(k.ejecutado), true) + tdTotal(soles(k.rendido), true) + tdTotal(soles(k.pendiente), true) + tdTotal(soles(k.saldo), true) + tdTotal(pct1(k.pct), true))}
  <p style="font-size:8pt;color:#5B6B63;margin:4pt 0 0">Las fuentes cerradas no suman en el total vigente.</p>

  ${h2("Gasto por categoría")}
  ${tabla(th("Categoría") + th("Monto", true) + th("%", true), cats,
    tdTotal("Total") + tdTotal(soles(r.categorias.total), true) + tdTotal(r.categorias.filas.length ? pct1(r.categorias.sumaPct) : "—", true))}
  ${r.categorias.nota ? `<p style="font-size:8pt;color:#5B6B63;margin:4pt 0 0">${e(r.categorias.nota)}</p>` : ""}

  ${h2("Detalle de gastos")}
  ${tabla(th("Fecha") + th("Fuente") + th("Concepto") + th("Categoría") + th("Beneficiario / Proveedor") + th("Comprobante") + th("Monto", true) + th("Rendición"),
    detalle, tdTotal("Total del detalle", false, 6) + tdTotal(soles(r.totalMovimientos), true) + tdTotal(""))}

  <p style="font-size:8pt;color:#5B6B63;margin:8pt 0 0">${e(NOTA_REDONDEO_FONDOS)}</p>

  <table style="width:100%;margin-top:48pt;border-collapse:separate;border-spacing:18pt 0"><tr>
    <td style="border-top:1pt solid #1D2A24;text-align:center;padding-top:3pt;font-size:9pt">Elaborado por<br><span style="color:#5B6B63;font-size:8pt">Especialista / Administración</span></td>
    <td style="border-top:1pt solid #1D2A24;text-align:center;padding-top:3pt;font-size:9pt">Revisado por<br><span style="color:#5B6B63;font-size:8pt">Responsable de Vigilancia y Control</span></td>
    <td style="border-top:1pt solid #1D2A24;text-align:center;padding-top:3pt;font-size:9pt">Visto bueno<br><span style="color:#5B6B63;font-size:8pt">Jefatura RNTAM</span></td>
  </tr></table>

</div></body></html>`;
}

document.getElementById("btn-exportar-word").addEventListener("click", () => {
  if (!puedeExportarFondos()) return;
  descargarArchivo(htmlReporteFondosWord(construirReporteFondos()),
    `resumen_fondos_rntam_${formatearISO(new Date())}.doc`, "application/msword");
});

// =========================================================================
// 10. INICIO (NOTAS INFORMATIVAS · GALERÍA · RESUMEN · ACCESOS · USUARIOS)
//     Las imágenes viven en Google Drive (o una URL https); Supabase guarda el enlace.
// =========================================================================
const ETIQUETAS_ROL = { admin: "Administrador", lector: "Lector" };
let usuarioActualId = null;
let noticiasCache = [];
let galeriaCache = [];
let accesosCache = [];
let perfilesCache = [];
let galeriaIndice = 0;
let galeriaPausada = false;
const prefiereMenosMovimiento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function pintarSaludoInicio(nombre, email) {
  const limpio = String(nombre || "").trim();
  document.getElementById("inicio-saludo").textContent = `Bienvenido, ${limpio || email}`;
  document.getElementById("inicio-fecha").textContent = new Date().toLocaleDateString("es-PE", {
    weekday: "long", day: "numeric", month: "long", year: "numeric"
  });
}

// Enlace de Drive → miniatura; URL https → tal cual; cualquier otra cosa → vacío.
function resolverImagen(valor, ancho = 1200) {
  const texto = String(valor || "").trim();
  if (!texto) return "";
  const idDrive = extraerIdDrive(texto);
  if (idDrive) return `https://drive.google.com/thumbnail?id=${encodeURIComponent(idDrive)}&sz=w${ancho}`;
  try {
    const url = new URL(texto);
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

function urlSegura(valor) {
  try {
    const url = new URL(String(valor || "").trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
}

function irAPestana(tab) {
  document.querySelector(`.nav-btn[data-tab="${tab}"]`)?.click();
}

async function cargarInicio() {
  const [noticias, galeria, accesos] = await Promise.all([
    db.from("inicio_noticias").select("*").order("fecha_evento", { ascending: false }).order("id", { ascending: false }),
    db.from("inicio_galeria").select("*").order("orden", { ascending: true }).order("id", { ascending: true }),
    db.from("inicio_accesos").select("*").order("orden", { ascending: true }).order("nombre", { ascending: true })
  ]);
  if (noticias.error) console.error("Error al cargar notas:", noticias.error.message);
  if (galeria.error) console.error("Error al cargar galería:", galeria.error.message);
  if (accesos.error) console.error("Error al cargar accesos:", accesos.error.message);
  noticiasCache = noticias.data || [];
  galeriaCache = galeria.data || [];
  accesosCache = accesos.data || [];
  renderizarNoticias();
  renderizarGaleria();
  renderizarAccesos();
}

function limpiarInicio() {
  noticiasCache = [];
  galeriaCache = [];
  accesosCache = [];
  perfilesCache = [];
  usuarioActualId = null;
  renderizarNoticias();
  renderizarGaleria();
  renderizarAccesos();
  document.getElementById("inicio-kpis").innerHTML = "";
  document.getElementById("inicio-alertas").innerHTML = "";
  ["btn-gestionar-usuarios", "btn-nueva-noticia", "btn-nuevo-acceso", "btn-gestionar-galeria"]
    .forEach(id => document.getElementById(id).classList.add("hidden"));
  [cerrarModalNoticia, cerrarModalAcceso, cerrarModalGaleria, cerrarModalUsuarios].forEach(f => f());
}

// Vista previa de imagen en los formularios (inputs con data-preview).
document.querySelectorAll("input[data-preview]").forEach(input => {
  const img = document.getElementById(input.dataset.preview);
  img.addEventListener("error", () => img.classList.add("hidden"));
  input.addEventListener("input", () => actualizarPreviewImagen(input));
});

function actualizarPreviewImagen(input) {
  const img = document.getElementById(input.dataset.preview);
  const src = resolverImagen(input.value, 600);
  if (src) {
    img.src = src;
    img.classList.remove("hidden");
  } else {
    img.removeAttribute("src");
    img.classList.add("hidden");
  }
}

// ---------- Notas informativas ----------
const modalNoticia = document.getElementById("modal-noticia");
const formNoticia = document.getElementById("form-noticia");

function renderizarNoticias() {
  const lista = document.getElementById("inicio-noticias-lista");
  if (noticiasCache.length === 0) {
    lista.innerHTML = `<p class="inicio-vacio">Aún no hay notas informativas.${esAdmin ? " Usa «+ Nota» para publicar la primera." : ""}</p>`;
    return;
  }
  lista.innerHTML = "";
  noticiasCache.forEach(n => {
    const art = document.createElement("article");
    art.className = "inicio-noticia";
    const img = resolverImagen(n.imagen, 800);
    const enlace = urlSegura(n.enlace);
    art.innerHTML = `
      ${img ? `<img src="${escaparHTML(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}
      <div class="inicio-noticia-body">
        <span class="inicio-noticia-fecha">${escaparHTML(formatearFechaPeru(n.fecha_evento))}</span>
        <h4>${escaparHTML(n.titulo)}</h4>
        ${n.resumen ? `<p>${escaparHTML(n.resumen)}</p>` : ""}
        ${enlace || esAdmin ? `<div class="inicio-noticia-acciones">
          ${enlace ? `<a class="doc-link" href="${escaparHTML(enlace)}" target="_blank" rel="noopener noreferrer">Leer más ↗</a>` : ""}
          ${esAdmin ? `<button type="button" class="btn-edit btn-sm" data-editar>Editar</button>` : ""}
        </div>` : ""}
      </div>`;
    art.querySelector("img")?.addEventListener("error", e => e.target.remove());
    art.querySelector("[data-editar]")?.addEventListener("click", () => abrirModalNoticia(n));
    lista.appendChild(art);
  });
}

function abrirModalNoticia(n = null) {
  if (!esAdmin) return;
  formNoticia.reset();
  document.getElementById("modal-noticia-titulo").textContent = n ? "Editar nota informativa" : "Nueva nota informativa";
  document.getElementById("noticia-id").value = n?.id || "";
  document.getElementById("noticia-titulo").value = n?.titulo || "";
  document.getElementById("noticia-fecha").value = n?.fecha_evento || formatearISO(new Date());
  document.getElementById("noticia-enlace").value = n?.enlace || "";
  document.getElementById("noticia-imagen").value = n?.imagen || "";
  document.getElementById("noticia-resumen").value = n?.resumen || "";
  document.getElementById("btn-eliminar-noticia").classList.toggle("hidden", !n);
  actualizarPreviewImagen(document.getElementById("noticia-imagen"));
  modalNoticia.classList.remove("hidden");
  document.getElementById("noticia-titulo").focus();
}

function cerrarModalNoticia() {
  modalNoticia.classList.add("hidden");
}

document.getElementById("btn-nueva-noticia").addEventListener("click", () => abrirModalNoticia());
document.getElementById("btn-cerrar-noticia").addEventListener("click", cerrarModalNoticia);
document.getElementById("btn-cancelar-noticia").addEventListener("click", cerrarModalNoticia);

formNoticia.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!esAdmin) return;
  const id = document.getElementById("noticia-id").value;
  const imagenTexto = document.getElementById("noticia-imagen").value.trim();
  if (imagenTexto && !resolverImagen(imagenTexto)) {
    alert("La imagen debe ser un enlace de Google Drive o una URL que empiece con https://");
    return;
  }
  const enlace = document.getElementById("noticia-enlace").value.trim();
  if (enlace && !urlSegura(enlace)) {
    alert("El enlace debe empezar con http:// o https://");
    return;
  }
  const registro = {
    titulo: document.getElementById("noticia-titulo").value.trim(),
    fecha_evento: document.getElementById("noticia-fecha").value,
    enlace,
    imagen: imagenTexto,
    resumen: document.getElementById("noticia-resumen").value.trim()
  };
  const boton = document.getElementById("btn-submit-noticia");
  boton.disabled = true;
  const { error } = id
    ? await db.from("inicio_noticias").update(registro).eq("id", id)
    : await db.from("inicio_noticias").insert([registro]);
  boton.disabled = false;
  if (error) {
    alert("No se pudo guardar la nota: " + error.message);
    return;
  }
  cerrarModalNoticia();
  await cargarInicio();
});

document.getElementById("btn-eliminar-noticia").addEventListener("click", async () => {
  const id = document.getElementById("noticia-id").value;
  if (!esAdmin || !id || !confirm("¿Eliminar esta nota informativa?")) return;
  const { error } = await db.from("inicio_noticias").delete().eq("id", id);
  if (error) {
    alert("No se pudo eliminar: " + error.message);
    return;
  }
  cerrarModalNoticia();
  await cargarInicio();
});

// ---------- Galería fotográfica (carrusel) ----------
const galeriaEl = document.getElementById("inicio-galeria");
const modalGaleria = document.getElementById("modal-galeria");

function fotosActivas() {
  return galeriaCache.filter(f => f.activo && resolverImagen(f.imagen));
}

function renderizarGaleria() {
  const fotos = fotosActivas();
  const slides = document.getElementById("inicio-galeria-slides");
  const dots = document.getElementById("inicio-galeria-dots");
  const hayVarias = fotos.length > 1;

  document.getElementById("inicio-galeria-vacia").classList.toggle("hidden", fotos.length > 0);
  document.getElementById("btn-galeria-prev").classList.toggle("hidden", !hayVarias);
  document.getElementById("btn-galeria-next").classList.toggle("hidden", !hayVarias);

  slides.innerHTML = "";
  dots.innerHTML = "";
  fotos.forEach((f, i) => {
    const slide = document.createElement("div");
    slide.className = "inicio-galeria-slide";
    const img = document.createElement("img");
    img.src = resolverImagen(f.imagen, 1600);
    img.alt = f.titulo || "Foto RNTAM";
    img.referrerPolicy = "no-referrer";
    if (i > 0) img.loading = "lazy";
    slide.appendChild(img);
    slides.appendChild(slide);

    if (hayVarias) {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.setAttribute("aria-label", `Ver foto ${i + 1}`);
      dot.addEventListener("click", () => mostrarFotoGaleria(i));
      dots.appendChild(dot);
    }
  });

  if (galeriaIndice >= fotos.length) galeriaIndice = 0;
  mostrarFotoGaleria(galeriaIndice);
}

function mostrarFotoGaleria(indice) {
  const fotos = fotosActivas();
  const pie = document.getElementById("inicio-galeria-pie");
  if (fotos.length === 0) {
    pie.classList.add("hidden");
    return;
  }
  galeriaIndice = (indice + fotos.length) % fotos.length;
  document.querySelectorAll(".inicio-galeria-slide").forEach((s, i) => s.classList.toggle("activa", i === galeriaIndice));
  document.querySelectorAll("#inicio-galeria-dots button").forEach((d, i) => d.classList.toggle("activo", i === galeriaIndice));
  const titulo = fotos[galeriaIndice].titulo || "";
  pie.textContent = titulo;
  pie.classList.toggle("hidden", !titulo);
}

document.getElementById("btn-galeria-prev").addEventListener("click", () => mostrarFotoGaleria(galeriaIndice - 1));
document.getElementById("btn-galeria-next").addEventListener("click", () => mostrarFotoGaleria(galeriaIndice + 1));
galeriaEl.addEventListener("mouseenter", () => { galeriaPausada = true; });
galeriaEl.addEventListener("mouseleave", () => { galeriaPausada = false; });

// Avanza cada 4,5 s solo si el Inicio está visible, el ratón no está encima y la pestaña del navegador está activa.
setInterval(() => {
  if (prefiereMenosMovimiento || galeriaPausada || document.hidden) return;
  if (!document.getElementById("inicio").classList.contains("active")) return;
  if (fotosActivas().length > 1) mostrarFotoGaleria(galeriaIndice + 1);
}, 4500);

function renderizarListaGaleria() {
  const lista = document.getElementById("galeria-lista");
  if (galeriaCache.length === 0) {
    lista.innerHTML = `<li class="inicio-vacio">Todavía no hay fotos en la galería.</li>`;
    return;
  }
  lista.innerHTML = "";
  galeriaCache.forEach((f, i) => {
    const li = document.createElement("li");
    li.className = f.activo ? "" : "inactiva";
    li.innerHTML = `
      <img src="${escaparHTML(resolverImagen(f.imagen, 200))}" alt="" referrerpolicy="no-referrer">
      <span class="titulo" title="${escaparHTML(f.titulo || "")}">${escaparHTML(f.titulo || "(sin pie de foto)")}</span>
      <div class="acciones">
        <button type="button" class="btn-secondary btn-sm" data-accion="subir" ${i === 0 ? "disabled" : ""} title="Subir">↑</button>
        <button type="button" class="btn-secondary btn-sm" data-accion="bajar" ${i === galeriaCache.length - 1 ? "disabled" : ""} title="Bajar">↓</button>
        <button type="button" class="btn-secondary btn-sm" data-accion="activo">${f.activo ? "Ocultar" : "Mostrar"}</button>
        <button type="button" class="btn-delete btn-sm" data-accion="eliminar">Eliminar</button>
      </div>`;
    li.querySelectorAll("button[data-accion]").forEach(b =>
      b.addEventListener("click", () => accionGaleria(b.dataset.accion, i)));
    lista.appendChild(li);
  });
}

async function accionGaleria(accion, i) {
  if (!esAdmin) return;
  const foto = galeriaCache[i];
  let error = null;
  if (accion === "subir" || accion === "bajar") {
    const otro = galeriaCache[accion === "subir" ? i - 1 : i + 1];
    if (!otro) return;
    // Reasigna órdenes consecutivos y luego intercambia los dos elementos.
    const ordenados = galeriaCache.map((f, k) => ({ id: f.id, orden: k }));
    const a = ordenados.find(o => o.id === foto.id);
    const b = ordenados.find(o => o.id === otro.id);
    [a.orden, b.orden] = [b.orden, a.orden];
    const resultados = await Promise.all(ordenados.map(o =>
      db.from("inicio_galeria").update({ orden: o.orden }).eq("id", o.id)));
    error = resultados.find(r => r.error)?.error || null;
  } else if (accion === "activo") {
    ({ error } = await db.from("inicio_galeria").update({ activo: !foto.activo }).eq("id", foto.id));
  } else if (accion === "eliminar") {
    if (!confirm("¿Quitar esta foto de la galería? (El archivo en Drive no se borra)")) return;
    ({ error } = await db.from("inicio_galeria").delete().eq("id", foto.id));
  }
  if (error) alert("No se pudo actualizar la galería: " + error.message);
  await cargarInicio();
  renderizarListaGaleria();
}

function abrirModalGaleria() {
  if (!esAdmin) return;
  document.getElementById("form-galeria").reset();
  actualizarPreviewImagen(document.getElementById("galeria-imagen"));
  renderizarListaGaleria();
  modalGaleria.classList.remove("hidden");
}

function cerrarModalGaleria() {
  modalGaleria.classList.add("hidden");
}

document.getElementById("btn-gestionar-galeria").addEventListener("click", abrirModalGaleria);
document.getElementById("btn-cerrar-galeria").addEventListener("click", cerrarModalGaleria);
document.getElementById("btn-ok-galeria").addEventListener("click", cerrarModalGaleria);

document.getElementById("form-galeria").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!esAdmin) return;
  const imagen = document.getElementById("galeria-imagen").value.trim();
  if (!resolverImagen(imagen)) {
    alert("Pega un enlace de Google Drive (compartido como «Cualquier persona con el enlace») o una URL https de la imagen.");
    return;
  }
  const orden = galeriaCache.reduce((max, f) => Math.max(max, Number(f.orden) || 0), -1) + 1;
  const { error } = await db.from("inicio_galeria").insert([{
    imagen,
    titulo: document.getElementById("galeria-titulo").value.trim(),
    orden,
    activo: true
  }]);
  if (error) {
    alert("No se pudo agregar la foto: " + error.message);
    return;
  }
  e.target.reset();
  actualizarPreviewImagen(document.getElementById("galeria-imagen"));
  await cargarInicio();
  renderizarListaGaleria();
});

// ---------- Accesos directos ----------
const modalAcceso = document.getElementById("modal-acceso");
const formAcceso = document.getElementById("form-acceso");

function inicialesDe(nombre) {
  return String(nombre || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0].toUpperCase()).join("") || "?";
}

function renderizarAccesos() {
  const grid = document.getElementById("inicio-accesos-grid");
  if (accesosCache.length === 0) {
    grid.innerHTML = `<p class="inicio-vacio">Sin accesos directos.${esAdmin ? " Usa «+ Acceso» para agregar sitios frecuentes." : ""}</p>`;
    return;
  }
  grid.innerHTML = "";
  accesosCache.forEach(a => {
    const url = urlSegura(a.url);
    if (!url) return;
    const enlace = document.createElement("a");
    enlace.className = "inicio-acceso";
    enlace.href = url;
    enlace.target = "_blank";
    enlace.rel = "noopener noreferrer";
    enlace.title = url;

    const icono = document.createElement("span");
    icono.className = "inicio-acceso-icono";
    const iniciales = inicialesDe(a.nombre);
    const propia = resolverImagen(a.imagen, 200);
    const favicon = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(new URL(url).hostname)}&sz=128`;
    const img = document.createElement("img");
    img.alt = "";
    img.referrerPolicy = "no-referrer";
    img.src = propia || favicon;
    img.addEventListener("error", () => {
      if (propia && img.src !== favicon) {
        img.src = favicon;
      } else {
        icono.textContent = iniciales;
      }
    });
    icono.appendChild(img);

    const nombre = document.createElement("span");
    nombre.className = "inicio-acceso-nombre";
    nombre.textContent = a.nombre;
    enlace.append(icono, nombre);

    if (esAdmin) {
      const editar = document.createElement("button");
      editar.type = "button";
      editar.className = "inicio-acceso-editar";
      editar.title = "Editar acceso";
      editar.textContent = "✎";
      editar.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        abrirModalAcceso(a);
      });
      enlace.appendChild(editar);
    }
    grid.appendChild(enlace);
  });
}

function abrirModalAcceso(a = null) {
  if (!esAdmin) return;
  formAcceso.reset();
  document.getElementById("modal-acceso-titulo").textContent = a ? "Editar acceso directo" : "Nuevo acceso directo";
  document.getElementById("acceso-id").value = a?.id || "";
  document.getElementById("acceso-nombre").value = a?.nombre || "";
  document.getElementById("acceso-orden").value = a?.orden ?? accesosCache.length;
  document.getElementById("acceso-url").value = a?.url || "";
  document.getElementById("acceso-imagen").value = a?.imagen || "";
  document.getElementById("btn-eliminar-acceso").classList.toggle("hidden", !a);
  actualizarPreviewImagen(document.getElementById("acceso-imagen"));
  modalAcceso.classList.remove("hidden");
  document.getElementById("acceso-nombre").focus();
}

function cerrarModalAcceso() {
  modalAcceso.classList.add("hidden");
}

document.getElementById("btn-nuevo-acceso").addEventListener("click", () => abrirModalAcceso());
document.getElementById("btn-cerrar-acceso").addEventListener("click", cerrarModalAcceso);
document.getElementById("btn-cancelar-acceso").addEventListener("click", cerrarModalAcceso);

formAcceso.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!esAdmin) return;
  const id = document.getElementById("acceso-id").value;
  const url = document.getElementById("acceso-url").value.trim();
  if (!urlSegura(url)) {
    alert("La dirección debe empezar con http:// o https://");
    return;
  }
  const imagen = document.getElementById("acceso-imagen").value.trim();
  if (imagen && !resolverImagen(imagen)) {
    alert("El ícono debe ser un enlace de Google Drive o una URL https (o déjalo vacío para usar el ícono del sitio).");
    return;
  }
  const registro = {
    nombre: document.getElementById("acceso-nombre").value.trim(),
    orden: Number(document.getElementById("acceso-orden").value) || 0,
    url,
    imagen
  };
  const boton = document.getElementById("btn-submit-acceso");
  boton.disabled = true;
  const { error } = id
    ? await db.from("inicio_accesos").update(registro).eq("id", id)
    : await db.from("inicio_accesos").insert([registro]);
  boton.disabled = false;
  if (error) {
    alert("No se pudo guardar el acceso: " + error.message);
    return;
  }
  cerrarModalAcceso();
  await cargarInicio();
});

document.getElementById("btn-eliminar-acceso").addEventListener("click", async () => {
  const id = document.getElementById("acceso-id").value;
  if (!esAdmin || !id || !confirm("¿Eliminar este acceso directo?")) return;
  const { error } = await db.from("inicio_accesos").delete().eq("id", id);
  if (error) {
    alert("No se pudo eliminar: " + error.message);
    return;
  }
  cerrarModalAcceso();
  await cargarInicio();
});

// ---------- Resumen del portal + Requiere atención ----------
function renderizarResumenInicio() {
  const proximos = obtenerProximosEventosOrdenados();
  const eventos7 = proximos.filter(ev => ev.diffDias <= 7);
  const totales = fuentesCache.reduce((acc, f) => {
    const r = resumenFuente(f);
    acc.asignado += r.asignado;
    acc.gastado += r.gastado;
    acc.saldo += r.saldo;
    return acc;
  }, { asignado: 0, gastado: 0, saldo: 0 });
  const pctGlobal = totales.asignado > 0 ? Math.round((totales.gastado / totales.asignado) * 100) : 0;

  const kpis = [
    { tab: "personal", etiqueta: "Personal", valor: personalCache.length, nota: "guardaparques y staff" },
    { tab: "documentos", etiqueta: "Documentos", valor: documentosCache.length, nota: "en el repositorio" },
    { tab: "calendario", etiqueta: "Próximos 7 días", valor: eventos7.length, nota: eventos7.length === 1 ? "evento" : "eventos" },
    { tab: "fondos", etiqueta: "Saldo de fondos", valor: soles(totales.saldo), nota: `${pctGlobal}% ejecutado` },
    { tab: "mapas", etiqueta: "Mapas", valor: mapasCache.length, nota: "publicados" },
    { tab: "dron360", etiqueta: "Vistas 360°", valor: dronCache.length, nota: "vuelos y panorámicas" }
  ];
  const kpisEl = document.getElementById("inicio-kpis");
  kpisEl.innerHTML = "";
  kpis.forEach(k => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "inicio-kpi";
    b.innerHTML = `<span>${escaparHTML(k.etiqueta)}</span><strong>${escaparHTML(String(k.valor))}</strong><small>${escaparHTML(k.nota)}</small>`;
    b.addEventListener("click", () => irAPestana(k.tab));
    kpisEl.appendChild(b);
  });

  const alertas = [];
  proximos.filter(ev => ev.categoria === "os" && ev.diffDias <= 5).forEach(ev => alertas.push({
    tipo: ev.diffDias <= 1 ? "danger" : "warn", tab: "calendario",
    html: `<b>OS por vencer:</b> ${escaparHTML(ev.titulo)} · ${escaparHTML(formatearEtiquetaRelativa(ev.diffDias, ev.fechaEfectiva))}`
  }));
  proximos.filter(ev => ev.categoria === "tarea" && ev.diffDias <= 3).forEach(ev => alertas.push({
    tipo: "info", tab: "calendario",
    html: `<b>Delegación:</b> ${escaparHTML(ev.titulo)} · ${escaparHTML(formatearEtiquetaRelativa(ev.diffDias, ev.fechaEfectiva))}`
  }));
  const pendientes = movimientosCache.filter(esPendiente);
  if (pendientes.length > 0) alertas.push({
    tipo: "warn", tab: "fondos",
    html: `<b>${pendientes.length} ${pendientes.length === 1 ? "gasto pendiente" : "gastos pendientes"} de sustento</b> por ${escaparHTML(soles(pendientes.reduce((a, m) => a + Number(m.monto), 0)))}`
  });
  fuentesCache.forEach(f => {
    const r = resumenFuente(f);
    if (r.pct > 90) alertas.push({
      tipo: "danger", tab: "fondos",
      html: `<b>Fondo casi agotado:</b> ${escaparHTML(f.nombre || "Fuente")} (${Math.round(r.pct)}% ejecutado, saldo ${escaparHTML(soles(r.saldo))})`
    });
  });
  proximos.filter(ev => ev.categoria === "cumpleanos" && ev.diffDias <= 7).forEach(ev => alertas.push({
    tipo: "violet", tab: "calendario",
    html: `<b>Cumpleaños:</b> ${escaparHTML(ev.titulo)} · ${escaparHTML(formatearEtiquetaRelativa(ev.diffDias, ev.fechaEfectiva))}`
  }));
  proximos.filter(ev => ev.categoria === "feriado" && ev.diffDias <= 7).forEach(ev => alertas.push({
    tipo: "info", tab: "calendario",
    html: `<b>Feriado:</b> ${escaparHTML(ev.titulo)} · ${escaparHTML(formatearEtiquetaRelativa(ev.diffDias, ev.fechaEfectiva))}`
  }));

  const ul = document.getElementById("inicio-alertas");
  ul.innerHTML = "";
  if (alertas.length === 0) {
    ul.innerHTML = `<li class="inicio-alerta ok"><span class="dot"></span><span><b>Todo al día.</b> No hay vencimientos ni pendientes cercanos.</span></li>`;
    return;
  }
  alertas.forEach(a => {
    const li = document.createElement("li");
    li.className = `inicio-alerta ${a.tipo}`;
    li.tabIndex = 0;
    li.innerHTML = `<span class="dot"></span><span>${a.html}</span>`;
    li.addEventListener("click", () => irAPestana(a.tab));
    li.addEventListener("keydown", (e) => { if (e.key === "Enter") irAPestana(a.tab); });
    ul.appendChild(li);
  });
}

// ---------- Usuarios y roles (solo admin) ----------
const modalUsuarios = document.getElementById("modal-usuarios");

async function abrirModalUsuarios() {
  if (!esAdmin) return;
  const tbody = document.getElementById("usuarios-tabla-body");
  tbody.innerHTML = `<tr><td colspan="5" class="inicio-vacio">Cargando usuarios...</td></tr>`;
  modalUsuarios.classList.remove("hidden");

  const { data, error } = await db.from("perfiles").select("id, email, nombre_completo, cargo, rol").order("email");
  if (error) {
    tbody.innerHTML = `<tr><td colspan="5" class="inicio-vacio">No se pudieron cargar los usuarios: ${escaparHTML(error.message)}</td></tr>`;
    return;
  }
  perfilesCache = data || [];
  tbody.innerHTML = "";
  perfilesCache.forEach(p => {
    const esYo = p.id === usuarioActualId;
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escaparHTML(p.email || "")}${esYo ? ` <small class="filter-label">(tú)</small>` : ""}</td>
      <td><input type="text" data-campo="nombre_completo" value="${escaparHTML(p.nombre_completo || "")}" placeholder="Nombres y apellidos"></td>
      <td><input type="text" data-campo="cargo" value="${escaparHTML(p.cargo || "")}" placeholder="Ej. Guardaparque"></td>
      <td>
        <select data-campo="rol" ${esYo ? `disabled title="No puedes cambiar tu propio rol"` : ""}>
          <option value="lector" ${p.rol === "lector" ? "selected" : ""}>${ETIQUETAS_ROL.lector}</option>
          <option value="admin" ${p.rol === "admin" ? "selected" : ""}>${ETIQUETAS_ROL.admin}</option>
        </select>
      </td>
      <td><button type="button" class="btn-primary btn-sm">Guardar</button></td>`;
    const boton = tr.querySelector("button");
    boton.addEventListener("click", async () => {
      const cambios = {
        nombre_completo: tr.querySelector('[data-campo="nombre_completo"]').value.trim(),
        cargo: tr.querySelector('[data-campo="cargo"]').value.trim()
      };
      if (!esYo) cambios.rol = tr.querySelector('[data-campo="rol"]').value;
      boton.disabled = true;
      const { error: errGuardar } = await db.from("perfiles").update(cambios).eq("id", p.id);
      boton.disabled = false;
      if (errGuardar) {
        alert("No se pudo guardar: " + errGuardar.message);
        return;
      }
      boton.textContent = "Guardado ✓";
      setTimeout(() => { boton.textContent = "Guardar"; }, 1500);
      if (esYo) pintarSaludoInicio(cambios.nombre_completo, p.email);
    });
    tbody.appendChild(tr);
  });
}

function cerrarModalUsuarios() {
  modalUsuarios.classList.add("hidden");
}

document.getElementById("btn-gestionar-usuarios").addEventListener("click", abrirModalUsuarios);
document.getElementById("btn-cerrar-usuarios").addEventListener("click", cerrarModalUsuarios);
document.getElementById("btn-ok-usuarios").addEventListener("click", cerrarModalUsuarios);


verificarSesion();