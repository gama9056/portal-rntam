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

  const { data: perfil } = await db
    .from("perfiles")
    .select("rol")
    .eq("id", user.id)
    .single();

  esAdmin = perfil?.rol === "admin";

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
    btnOrgProcesos.classList.remove("hidden");
    btnOrgNuevoRaiz.classList.remove("hidden");
    userRoleSpan.textContent = "Administrador";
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
    btnOrgProcesos.classList.add("hidden");
    btnOrgNuevoRaiz.classList.add("hidden");
    userRoleSpan.textContent = "Consulta";
  }

  await Promise.all([cargarDocumentos(), cargarPersonal(), cargarCalendario(), cargarDron360(), cargarMapas(), cargarFondos(), cargarOrganigrama()]);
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

    if (tabId === "personal" || tabId === "calendario" || tabId === "dron360" || tabId === "mapas" || tabId === "fondos" || tabId === "organigrama") {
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

    if (tabId === "organigrama") {
      renderizarOrganigrama();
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
    listaDocs.innerHTML = `<li class="doc-item"><small>No hay documentos que coincidan con los filtros seleccionados.</small></li>`;
    return;
  }

  filtrados.forEach(doc => {
    const li = document.createElement("li");
    li.className = "doc-item";

    const tipoDoc = normalizarTipoDoc(doc.tipo_documento);
    const fechaPub = obtenerFechaPublicacionDoc(doc);
    const fechaElab = doc.fecha_elaboracion || "";

    const metaItems = [
      `<span><strong>Publicado:</strong> ${formatearFechaPeru(fechaPub)}</span>`
    ];
    if (fechaElab) {
      metaItems.push(`<span><strong>Elaborado:</strong> ${formatearFechaPeru(fechaElab)}</span>`);
    }
    if (doc.sector) {
      metaItems.push(`<span><strong>Sector:</strong> ${doc.sector}</span>`);
    }
    if (doc.responsable) {
      metaItems.push(`<span><strong>Responsable:</strong> ${doc.responsable}</span>`);
    }

    const botonEnlace = doc.enlace
      ? `<a href="${doc.enlace}" target="_blank" class="doc-link">Abrir documento</a>`
      : "";

    const botonEditar = esAdmin
      ? `<button class="btn-edit" data-id="${doc.id}">Editar</button>`
      : "";

    const botonEliminar = esAdmin
      ? `<button class="btn-delete" data-id="${doc.id}" data-titulo="${escaparAtributo(doc.titulo)}">Eliminar</button>`
      : "";

    li.innerHTML = `
      <div>
        <div class="doc-title-row">
          <span class="doc-type-badge">${tipoDoc}</span>
          <strong>${doc.titulo}</strong>
        </div>
        <div class="doc-meta">${metaItems.join("")}</div>
      </div>
      <div class="doc-actions">
        ${botonEnlace}
        ${botonEditar}
        ${botonEliminar}
      </div>
    `;
    listaDocs.appendChild(li);
  });
}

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

// Acciones de Editar y Eliminar en cada tarjeta
listaDocs.addEventListener("click", async (e) => {
  if (!esAdmin) return;

  if (e.target.classList.contains("btn-edit")) {
    const id = Number(e.target.dataset.id);
    const doc = documentosCache.find(d => d.id === id);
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
    return;
  }

  if (e.target.classList.contains("btn-delete")) {
    const id = e.target.dataset.id;
    const titulo = e.target.dataset.titulo;

    if (!confirm(`¿Seguro que deseas eliminar "${titulo}"?`)) return;

    const { error } = await db.from("documentos").delete().eq("id", id);
    if (error) {
      alert("No se pudo eliminar: " + error.message);
    } else {
      await cargarDocumentos();
    }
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

  L.control.layers(
    { "Satélite": capaSatelite, "Calles": capaCalles },
    null,
    { position: "topright" }
  ).addTo(mapaRntam);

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
    cerrarModalOrgNodo();
    cerrarModalOrgProcesos();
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
  const gastado = gastadoDeFuente(f.id);
  const saldo = redondear2(asignado - gastado);
  const pct = asignado > 0 ? (gastado / asignado) * 100 : (gastado > 0 ? 100 : 0);
  return { asignado, gastado, saldo, pct };
}

function nivelEjecucion(pct) {
  if (pct > 90) return "rojo";
  if (pct >= 70) return "ambar";
  return "verde";
}

function esPendiente(m) {
  return m.estado_rendicion === "Pendiente de sustento" || m.tipo_comprobante === "Sin sustento";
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
      .some(v => (v || "").toLowerCase().includes(texto))) return false;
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
    fuentesCache.map(f => `<option value="${f.id}">${escaparHTML(f.nombre)}${f.estado === "Cerrado" ? " (cerrada)" : ""}</option>`).join("");
  if (fuentesCache.some(f => String(f.id) === previo)) filtroFondoFuente.value = previo;
}

function renderizarKpisFondos() {
  const vigentes = fuentesCache.filter(f => f.estado !== "Cerrado");
  let asignado = 0, ejecutado = 0;
  vigentes.forEach(f => {
    const r = resumenFuente(f);
    asignado += r.asignado;
    ejecutado += r.gastado;
  });
  const saldo = redondear2(asignado - ejecutado);
  const pct = asignado > 0 ? (ejecutado / asignado) * 100 : 0;

  const pendientes = movimientosCache.filter(esPendiente);
  const montoPend = pendientes.reduce((acc, m) => acc + Number(m.monto), 0);

  document.getElementById("kpi-fondos-asignado").textContent = soles(asignado);
  document.getElementById("kpi-fondos-nfuentes").textContent =
    `${vigentes.length} ${vigentes.length === 1 ? "fuente vigente" : "fuentes vigentes"}`;
  document.getElementById("kpi-fondos-ejecutado").textContent = soles(ejecutado);
  document.getElementById("kpi-fondos-pct").textContent = `${pct.toFixed(1)}% de ejecución`;
  document.getElementById("kpi-fondos-saldo").textContent = soles(saldo);
  document.getElementById("kpi-fondos-pendientes").textContent = pendientes.length;
  document.getElementById("kpi-fondos-pendientes-monto").textContent = `${soles(montoPend)} sin rendir`;
  document.getElementById("kpi-fondos-alerta-box").classList.toggle("hay-pendientes", pendientes.length > 0);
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
        <span class="cat-badge badge-${f.estado.toLowerCase()}">${escaparHTML(f.estado)}</span>
      </div>
      <div class="fuente-progress" title="${r.pct.toFixed(1)}% ejecutado">
        <div class="fuente-progress-bar nivel-${nivel}" style="width: ${Math.min(100, r.pct).toFixed(1)}%"></div>
      </div>
      <div class="fuente-montos">
        <span>Asignado<b>${soles(r.asignado)}</b></span>
        <span>Gastado<b>${soles(r.gastado)}</b></span>
        <span>Saldo<b class="${r.saldo < 0 ? "saldo-negativo" : ""}">${soles(r.saldo)}</b></span>
      </div>
      <div class="fuente-card-pie">
        <span>${r.pct.toFixed(1)}% ejecutado · ${nMov} ${nMov === 1 ? "gasto" : "gastos"}</span>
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
  const lista = movimientosFiltrados();
  const total = lista.reduce((acc, m) => acc + Number(m.monto), 0);

  document.getElementById("fondos-tabla-total").textContent = soles(total);
  document.getElementById("fondos-tabla-resumen").textContent =
    `${lista.length} ${lista.length === 1 ? "movimiento" : "movimientos"} · ${soles(total)}`;

  if (lista.length === 0) {
    cuerpo.innerHTML = `<tr><td colspan="9" class="fondos-vacio">${
      movimientosCache.length === 0 ? "Aún no hay gastos registrados." : "No hay gastos con estos filtros."
    }</td></tr>`;
    return;
  }

  cuerpo.innerHTML = lista.map(m => {
    const fuente = obtenerFuente(m.fuente_id);
    const pendiente = esPendiente(m);
    const comprobante = m.tipo_comprobante + (m.numero_comprobante ? ` ${m.numero_comprobante}` : "");
    const acciones = esAdmin
      ? `<button class="btn-edit" data-editar-gasto="${m.id}">Editar</button>
         <button class="btn-delete" data-eliminar-gasto="${m.id}">Eliminar</button>`
      : "";
    return `
      <tr class="${pendiente ? "fila-pendiente" : ""}">
        <td>${formatearFechaPeru(m.fecha)}</td>
        <td>${escaparHTML(fuente ? fuente.nombre : "—")}</td>
        <td>${escaparHTML(m.concepto)}${m.observaciones ? `<span class="sub">${escaparHTML(m.observaciones)}</span>` : ""}</td>
        <td>${escaparHTML(m.categoria_gasto)}</td>
        <td>${escaparHTML(m.beneficiario || "—")}</td>
        <td>${escaparHTML(comprobante)}</td>
        <td class="num">${soles(m.monto)}</td>
        <td><span class="cat-badge ${pendiente ? "badge-pendiente" : "badge-rendido"}">${pendiente ? "Pendiente" : "Rendido"}</span></td>
        <td class="acciones-col">${acciones}</td>
      </tr>
    `;
  }).join("");
}

function renderizarGraficosFondos() {
  if (typeof Chart === "undefined") return;

  // 1. Desglose por categoría (según los filtros actuales)
  const lista = movimientosFiltrados();
  const totalesCat = CATEGORIAS_GASTO.map(c => ({
    ...c,
    total: lista.filter(m => m.categoria_gasto === c.nombre).reduce((acc, m) => acc + Number(m.monto), 0)
  }));
  const totalGeneral = totalesCat.reduce((acc, c) => acc + c.total, 0);
  const conDatos = totalesCat.filter(c => c.total > 0);

  document.getElementById("fondos-desglose-categoria").innerHTML = conDatos.length === 0
    ? `<li class="empty-roster" style="display:block">Sin gastos en este filtro.</li>`
    : conDatos
      .sort((a, b) => b.total - a.total)
      .map(c => `
        <li>
          <span class="dot-cat" style="background:${c.color}"></span>
          <span>${c.nombre}</span>
          <span>${soles(c.total)}</span>
          <span class="pct">${((c.total / totalGeneral) * 100).toFixed(1)}%</span>
        </li>`).join("");

  const datosCat = {
    labels: conDatos.length ? conDatos.map(c => c.nombre) : ["Sin datos"],
    datasets: [{
      data: conDatos.length ? conDatos.map(c => redondear2(c.total)) : [1],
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

function actualizarAyudaSaldoGasto() {
  const saldo = saldoParaGasto();
  const monto = redondear2(gastoMontoInput.value);
  gastoSaldoAyuda.classList.remove("ok", "error");

  if (saldo === null) {
    gastoSaldoAyuda.textContent = "Selecciona una fuente.";
    return;
  }
  if (monto > saldo) {
    gastoSaldoAyuda.textContent = `Saldo disponible: ${soles(saldo)} · ¡El monto lo supera en ${soles(monto - saldo)}!`;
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

  const opciones = fuentesCache.filter(f => f.estado !== "Cerrado" || (mov && f.id === mov.fuente_id));
  if (opciones.length === 0) {
    alert("Primero registra una Fuente de Fondo activa para poder cargar gastos.");
    return;
  }

  formGasto.reset();
  gastoFuenteSelect.innerHTML = opciones
    .map(f => `<option value="${f.id}">${escaparHTML(f.nombre)}${f.estado !== "Activo" ? ` (${f.estado.toLowerCase()})` : ""}</option>`)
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
  const saldo = saldoParaGasto();

  if (!fuente || monto <= 0) {
    alert("Selecciona una fuente e ingresa un monto mayor a 0.");
    return;
  }
  if (saldo !== null && monto > saldo &&
      !confirm(`Atención: este gasto (${soles(monto)}) supera el saldo disponible de "${fuente.nombre}" (${soles(saldo)}).\nLa fuente quedará con saldo negativo de ${soles(saldo - monto)}.\n\n¿Registrarlo de todas formas?`)) {
    return;
  }

  const datos = {
    fuente_id: fuente.id,
    monto,
    concepto: document.getElementById("gasto-concepto").value.trim(),
    fecha: document.getElementById("gasto-fecha").value,
    categoria_gasto: document.getElementById("gasto-categoria").value,
    beneficiario: document.getElementById("gasto-beneficiario").value.trim(),
    tipo_comprobante: document.getElementById("gasto-comprobante").value,
    numero_comprobante: document.getElementById("gasto-numero").value.trim(),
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

// ---------- Exportar CSV e imprimir resumen ----------
function celdaCSV(valor) {
  let texto = String(valor ?? "");
  if (/^[=+\-@\t\r]/.test(texto)) texto = "'" + texto; // evita fórmulas en Excel
  return `"${texto.replace(/"/g, '""')}"`;
}

document.getElementById("btn-exportar-csv").addEventListener("click", () => {
  const lista = movimientosFiltrados();
  if (lista.length === 0) {
    alert("No hay gastos para exportar con los filtros actuales.");
    return;
  }

  const encabezado = ["Fecha", "Fuente", "Código presupuestal", "Concepto", "Categoría", "Beneficiario / Proveedor",
    "Tipo de comprobante", "N° comprobante", "Monto (S/)", "Estado de rendición", "Observaciones"];
  const filas = lista.map(m => {
    const f = obtenerFuente(m.fuente_id);
    return [
      celdaCSV(m.fecha), celdaCSV(f?.nombre || ""), celdaCSV(f?.codigo_presupuestal || ""), celdaCSV(m.concepto),
      celdaCSV(m.categoria_gasto), celdaCSV(m.beneficiario), celdaCSV(m.tipo_comprobante),
      celdaCSV(m.numero_comprobante), Number(m.monto).toFixed(2),
      celdaCSV(esPendiente(m) ? "Pendiente de sustento" : "Rendido"), celdaCSV(m.observaciones)
    ].join(",");
  });
  const total = lista.reduce((acc, m) => acc + Number(m.monto), 0);
  filas.push(["", "", "", celdaCSV("TOTAL"), "", "", "", "", total.toFixed(2), "", ""].join(","));

  const blob = new Blob(["﻿" + [encabezado.map(celdaCSV).join(","), ...filas].join("\r\n")], { type: "text/csv;charset=utf-8" });
  const enlace = document.createElement("a");
  enlace.href = URL.createObjectURL(blob);
  enlace.download = `gastos_rntam_${formatearISO(new Date())}.csv`;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
});

function describirFiltrosFondos() {
  const partes = [];
  const f = obtenerFuente(filtroFondoFuente.value);
  if (f) partes.push(`Fuente: ${f.nombre}`);
  if (filtroFondoCategoria.value) partes.push(`Categoría: ${filtroFondoCategoria.value}`);
  if (filtroFondoEstado.value) partes.push(`Estado: ${filtroFondoEstado.value}`);
  if (filtroFondoDesde.value) partes.push(`Desde: ${formatearFechaPeru(filtroFondoDesde.value)}`);
  if (filtroFondoHasta.value) partes.push(`Hasta: ${formatearFechaPeru(filtroFondoHasta.value)}`);
  if (buscadorFondos.value.trim()) partes.push(`Búsqueda: "${buscadorFondos.value.trim()}"`);
  return partes.length ? partes.join(" · ") : "Sin filtros (todos los gastos)";
}

document.getElementById("btn-imprimir-fondos").addEventListener("click", () => {
  const lista = movimientosFiltrados();
  const totalFiltrado = lista.reduce((acc, m) => acc + Number(m.monto), 0);
  const e = escaparHTML;

  const filasFuentes = fuentesCache.map(f => {
    const r = resumenFuente(f);
    return `<tr><td>${e(f.nombre)}</td><td>${e(f.codigo_presupuestal || "—")}</td><td>${e(f.estado)}</td>
      <td class="n">${soles(r.asignado)}</td><td class="n">${soles(r.gastado)}</td><td class="n">${soles(r.saldo)}</td>
      <td class="n">${r.pct.toFixed(1)}%</td></tr>`;
  }).join("") || `<tr><td colspan="7">Sin fuentes registradas</td></tr>`;

  const filasCategorias = CATEGORIAS_GASTO.map(c => {
    const t = lista.filter(m => m.categoria_gasto === c.nombre).reduce((acc, m) => acc + Number(m.monto), 0);
    return t > 0 ? `<tr><td>${c.nombre}</td><td class="n">${soles(t)}</td><td class="n">${((t / totalFiltrado) * 100).toFixed(1)}%</td></tr>` : "";
  }).join("") || `<tr><td colspan="3">Sin gastos</td></tr>`;

  const filasDetalle = lista.map(m => {
    const f = obtenerFuente(m.fuente_id);
    return `<tr><td>${formatearFechaPeru(m.fecha)}</td><td>${e(f?.nombre || "—")}</td><td>${e(m.concepto)}</td>
      <td>${e(m.categoria_gasto)}</td><td>${e(m.beneficiario || "—")}</td>
      <td>${e(m.tipo_comprobante)} ${e(m.numero_comprobante || "")}</td><td class="n">${soles(m.monto)}</td>
      <td>${esPendiente(m) ? "Pendiente" : "Rendido"}</td></tr>`;
  }).join("") || `<tr><td colspan="8">Sin gastos</td></tr>`;

  const kpi = (id) => e(document.getElementById(id).textContent);
  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>Resumen de Fondos RNTAM</title>
    <style>
      body { font-family: Arial, sans-serif; color: #1f2933; margin: 24px; font-size: 12px; }
      h1 { color: #1b4332; font-size: 18px; margin: 0 0 4px; }
      h2 { color: #1b4332; font-size: 14px; margin: 18px 0 6px; border-bottom: 2px solid #b7e4c7; padding-bottom: 3px; }
      .meta { color: #52606d; margin-bottom: 12px; }
      .kpis { display: flex; gap: 10px; }
      .kpis div { flex: 1; border: 1px solid #d8e2dc; border-radius: 6px; padding: 8px; }
      .kpis b { display: block; font-size: 15px; color: #1b4332; }
      table { width: 100%; border-collapse: collapse; margin-top: 4px; }
      th, td { border: 1px solid #d8e2dc; padding: 4px 6px; text-align: left; }
      th { background: #e8f5e9; }
      .n { text-align: right; white-space: nowrap; }
      tfoot td { font-weight: bold; background: #f8faf9; }
      .firmas { display: flex; gap: 60px; margin-top: 50px; }
      .firmas div { flex: 1; border-top: 1px solid #1f2933; text-align: center; padding-top: 4px; }
      @media print { body { margin: 10mm; } }
    </style></head><body>
    <h1>Resumen de Fondos y Presupuesto — Portal RNTAM</h1>
    <div class="meta">Emitido: ${new Date().toLocaleString("es-PE")} · ${e(describirFiltrosFondos())}</div>
    <div class="kpis">
      <div>Presupuesto asignado<b>${kpi("kpi-fondos-asignado")}</b></div>
      <div>Total ejecutado<b>${kpi("kpi-fondos-ejecutado")}</b>${kpi("kpi-fondos-pct")}</div>
      <div>Saldo disponible<b>${kpi("kpi-fondos-saldo")}</b></div>
      <div>Pendientes de sustento<b>${kpi("kpi-fondos-pendientes")}</b>${kpi("kpi-fondos-pendientes-monto")}</div>
    </div>
    <h2>Situación por fuente de fondo</h2>
    <table><thead><tr><th>Fuente</th><th>Código</th><th>Estado</th><th class="n">Asignado</th><th class="n">Gastado</th><th class="n">Saldo</th><th class="n">% Ejec.</th></tr></thead>
    <tbody>${filasFuentes}</tbody></table>
    <h2>Gasto por categoría (según filtros)</h2>
    <table><thead><tr><th>Categoría</th><th class="n">Monto</th><th class="n">%</th></tr></thead>
    <tbody>${filasCategorias}</tbody></table>
    <h2>Detalle de gastos (${lista.length})</h2>
    <table><thead><tr><th>Fecha</th><th>Fuente</th><th>Concepto</th><th>Categoría</th><th>Beneficiario</th><th>Comprobante</th><th class="n">Monto</th><th>Rendición</th></tr></thead>
    <tbody>${filasDetalle}</tbody>
    <tfoot><tr><td colspan="6">Total</td><td class="n">${soles(totalFiltrado)}</td><td></td></tr></tfoot></table>
    <div class="firmas"><div>Elaborado por</div><div>Revisado / Visto bueno</div></div>
    </body></html>`;

  const ventana = window.open("", "_blank");
  if (!ventana) {
    alert("El navegador bloqueó la ventana emergente. Permite ventanas emergentes para este sitio e inténtalo de nuevo.");
    return;
  }
  ventana.document.open();
  ventana.document.write(html);
  ventana.document.close();
  ventana.focus();
  setTimeout(() => ventana.print(), 300);
});

// =========================================================================
// 10. MÓDULO ORGANIGRAMA Y MATRIZ DE ROLES (RACI SIMPLIFICADA: R / A / C)
// =========================================================================
const btnOrgProcesos = document.getElementById("btn-org-procesos");
const btnOrgNuevoRaiz = document.getElementById("btn-org-nuevo-raiz");
const modalOrgNodo = document.getElementById("modal-org-nodo");
const modalOrgProcesos = document.getElementById("modal-org-procesos");
const formOrgNodo = document.getElementById("form-org-nodo");
const orgDrawer = document.getElementById("org-drawer");
const orgArbol = document.getElementById("org-arbol");
const buscadorOrg = document.getElementById("buscador-org");

const ETIQUETA_TIPO_ORG = { jefatura: "Jefatura", area: "Área / Unidad", puesto: "Puesto" };
const ORDEN_TIPO_ORG = { jefatura: 0, area: 1, puesto: 2 };
const ETIQUETA_ROL = { R: "Ejecuta", A: "Aprueba", C: "Apoyo" };

let orgNodos = [];
let orgProcesos = [];
let orgParticipacion = [];
let orgEntregables = [];
let orgTipos = [];          // v2: tipos de línea (leyenda editable)
let orgRelaciones = [];     // v2: relaciones adicionales entre casillas
let orgV2 = false;          // true cuando se ejecutó supabase/organigrama_v2.sql
let orgNodoActivoId = null;
let orgVista = "arbol";
const orgColapsados = new Set();

async function cargarOrganigrama() {
  const [n, p, pa, e, t, r] = await Promise.all([
    db.from("org_nodos").select("*").order("orden").order("id"),
    db.from("org_procesos").select("*").order("nombre"),
    db.from("org_participacion").select("*"),
    db.from("org_entregables").select("*").order("fecha_limite", { ascending: true, nullsFirst: false }).order("id"),
    db.from("org_tipos_vinculo").select("*").order("orden").order("id"),
    db.from("org_relaciones").select("*").order("id")
  ]);
  [n, p, pa, e].forEach(res => { if (res.error) console.warn("Organigrama:", res.error.message); });

  orgNodos = n.data || [];
  orgProcesos = p.data || [];
  orgParticipacion = pa.data || [];
  orgEntregables = e.data || [];

  // Las herramientas v2 se activan solo si existen las tablas y columnas nuevas
  orgV2 = !t.error && !r.error && (orgNodos.length === 0 || "posicion" in orgNodos[0]);
  orgTipos = orgV2 ? (t.data || []) : [];
  orgRelaciones = orgV2 ? (r.data || []) : [];
  if (!orgV2 && orgModo === "manual") orgModo = "auto";

  if (orgNodoActivoId && !obtenerNodoOrg(orgNodoActivoId)) orgNodoActivoId = null;
  renderizarOrganigrama();
}

// ---------- Utilidades del árbol ----------
function obtenerNodoOrg(id) {
  return orgNodos.find(x => x.id === Number(id));
}

function hijosOrg(id) {
  return orgNodos
    .filter(x => x.parent_id === id)
    .sort((a, b) => (ORDEN_TIPO_ORG[a.tipo] - ORDEN_TIPO_ORG[b.tipo]) || (a.orden - b.orden) || (a.id - b.id));
}

function raicesOrg() {
  return orgNodos
    .filter(x => x.parent_id === null || !obtenerNodoOrg(x.parent_id))
    .sort((a, b) => (ORDEN_TIPO_ORG[a.tipo] - ORDEN_TIPO_ORG[b.tipo]) || (a.orden - b.orden) || (a.id - b.id));
}

function descendientesOrg(id) {
  const res = [];
  const pila = [...hijosOrg(id)];
  while (pila.length) {
    const actual = pila.pop();
    res.push(actual);
    pila.push(...hijosOrg(actual.id));
  }
  return res;
}

function areaDeNodo(nodo) {
  let actual = nodo;
  while (actual) {
    if (actual.tipo === "area") return actual;
    actual = obtenerNodoOrg(actual.parent_id);
  }
  return null;
}

function textoPersona(nodo) {
  if (nodo.estado === "Vacante") return { texto: "Vacante", clase: "vacante" };
  return { texto: nodo.persona || "Sin persona asignada", clase: nodo.persona ? "" : "vacante" };
}

function coincideBusquedaOrg(nodo, texto) {
  return [nodo.nombre, nodo.persona, nodo.correo].some(v => (v || "").toLowerCase().includes(texto));
}

// ---------- Render general ----------
function renderizarOrganigrama() {
  const puestos = orgNodos.filter(x => x.tipo !== "area");
  const vacantes = puestos.filter(x => x.estado === "Vacante").length;
  const alertas = diagnosticoProcesos().filter(d => d.nivel !== "ok").length;
  document.getElementById("org-resumen").textContent =
    `${puestos.length} puestos · ${vacantes} vacantes · ${orgProcesos.length} procesos` +
    (alertas ? ` · ⚠️ ${alertas} ${alertas === 1 ? "proceso con alerta" : "procesos con alerta"}` : "");

  document.getElementById("org-vista-arbol").classList.toggle("hidden", orgVista !== "arbol");
  document.getElementById("org-vista-matriz").classList.toggle("hidden", orgVista !== "matriz");
  document.getElementById("org-herramientas-admin").classList.toggle("hidden", !(esAdmin && orgV2));
  document.getElementById("org-aviso-v2").classList.toggle("hidden", !(esAdmin && !orgV2));
  if (!esAdmin) {
    orgEditando = false;
    orgConectar = null;
    orgBorrador.clear();
  }
  actualizarSelectorModoOrg();
  actualizarBarraOrg();
  renderizarLeyendaOrg();

  if (orgVista === "arbol") renderizarArbolOrg();
  else renderizarMatrizOrg();
  renderizarDrawerOrg();
}

// ---------- Lienzo del organigrama (v2) ----------
// Las casillas se ubican con posición absoluta dentro de un "escenario" que se
// puede desplazar y acercar. Las líneas se dibujan en una capa SVG, así cada
// vínculo puede tener su propio trazo (continuo, rayas o puntos), color y flecha.
// Hay dos acomodos: "auto" (calculado) y "manual" (posiciones guardadas en BD).
const ORG_GAP_X = 28;
const ORG_GAP_Y = 60;
const ORG_PAD = 48;
const ORG_GRID = 8;
const ORG_DASH = { continua: "", rayas: "9 6", puntos: "0.5 6" };
const ORG_TIPO_DEFECTO = { id: null, nombre: "Jerárquica", estilo: "continua", color: "", grosor: 2, flecha: false };
const ORG_PALETA = [
  ["", "Neutro (según tema)"],
  ["#5266eb", "Cobalto"],
  ["#3b955c", "Verde"],
  ["#d48a26", "Ámbar"],
  ["#d14b4b", "Rojo"],
  ["#8762cf", "Violeta"],
  ["#2f8bbf", "Celeste"],
  ["#6b7280", "Gris"]
];
const ETIQUETA_POSICION_ORG = {
  normal: "Debajo del superior",
  lateral: "Ligada a la línea (lado automático)",
  lateral_izq: "Ligada a la línea, a la izquierda",
  lateral_der: "Ligada a la línea, a la derecha",
  sin_linea: "Sin línea visible"
};
const esPosicionLateralOrg = (posicion) => typeof posicion === "string" && posicion.startsWith("lateral");

let orgModo = (() => {
  try { return localStorage.getItem("rntam-org-modo") === "manual" ? "manual" : "auto"; } catch (e) { return "auto"; }
})();
let orgEditando = false;
const orgBorrador = new Map();          // id -> {x, y} cambios sin guardar
let orgConectar = null;                 // null | { origen: id | null }
let orgVerRelaciones = true;
const orgCam = { x: 0, y: 0, z: 1, ajustada: false };
let orgRender = null;                   // último render: visibles, tamaños, posiciones
let orgGesto = null;                    // arrastre en curso (pan o casilla)
let orgSuprimirClick = false;

const colorValidoOrg = (c) => /^#[0-9a-f]{6}$/i.test(c || "");
const limitarOrg = (v, min, max) => Math.min(max, Math.max(min, v));

function tipoVinculoOrg(id) {
  return orgTipos.find(t => t.id === id) || orgTipos[0] || ORG_TIPO_DEFECTO;
}

function trazoOrg(tipo, resolver) {
  return {
    color: colorValidoOrg(tipo.color) ? tipo.color : resolver("--line"),
    grosor: limitarOrg(Number(tipo.grosor) || 2, 1, 6),
    dash: ORG_DASH[tipo.estilo] || ""
  };
}

function estiloTrazoOrg(t) {
  return `stroke:${t.color};stroke-width:${t.grosor};${t.dash ? `stroke-dasharray:${t.dash};` : ""}`;
}

function muestraLineaOrg(tipo, ancho = 34) {
  const t = trazoOrg(tipo, v => `var(${v})`);
  return `<line x1="2" y1="5" x2="${ancho - 2}" y2="5" fill="none" stroke-linecap="round" style="${estiloTrazoOrg(t)}"/>`;
}

function opcionesPaletaOrg(valor) {
  return ORG_PALETA.map(([v, n]) => `<option value="${v}" ${v === (valor || "") ? "selected" : ""}>${n}</option>`).join("");
}

function opcionesTiposOrg(valor) {
  return orgTipos.map(t => `<option value="${t.id}" ${t.id === valor ? "selected" : ""}>${escaparHTML(t.nombre)}</option>`).join("");
}

// ---------- Visibilidad y acomodo automático ----------
function nodosVisiblesOrg(buscando) {
  const vis = [];
  const visitar = (n) => {
    vis.push(n);
    if (buscando || !orgColapsados.has(n.id)) hijosOrg(n.id).forEach(visitar);
  };
  raicesOrg().forEach(visitar);
  return vis;
}

function calcularLayoutAutoOrg(visibles, tam) {
  const set = new Set(visibles.map(n => n.id));
  const hijosVis = (id) => hijosOrg(id).filter(h => set.has(h.id));
  const esLateral = (n) => orgV2 && esPosicionLateralOrg(n.posicion) && n.parent_id && set.has(n.parent_id);
  const ext = new Map();

  // Ancho de cada sub-árbol, separado en extensión izquierda (L) y derecha (R) desde el centro de la casilla
  const medir = (n) => {
    const w = tam.get(n.id).w;
    const hijos = hijosVis(n.id);
    const norm = hijos.filter(h => !esLateral(h));
    const lat = hijos.filter(esLateral);
    const anchoDe = (lista) => lista.reduce((s, h) => s + medir(h), 0) + ORG_GAP_X * Math.max(0, lista.length - 1);
    const wNorm = anchoDe(norm);
    // Lado elegido por el usuario; las de "lado automático" se reparten empezando por la derecha
    const izq = lat.filter(h => h.posicion === "lateral_izq");
    const der = lat.filter(h => h.posicion === "lateral_der");
    lat.filter(h => h.posicion === "lateral").forEach(h => (der.length <= izq.length ? der : izq).push(h));
    const base = (lista) => (lista.some(h => hijosVis(h.id).length) ? Math.max(w / 2, wNorm / 2) : w / 2) + ORG_GAP_X;
    const L = Math.max(w / 2, wNorm / 2, izq.length ? base(izq) + anchoDe(izq) : 0);
    const R = Math.max(w / 2, wNorm / 2, der.length ? base(der) + anchoDe(der) : 0);
    ext.set(n.id, { L, R, norm, der, izq, wNorm, base });
    return L + R;
  };

  const pos = new Map();
  const ubicar = (n, cx, y) => {
    const { w, h } = tam.get(n.id);
    const e = ext.get(n.id);
    pos.set(n.id, { x: cx - w / 2, y });

    let yHijos = y + h + ORG_GAP_Y;
    const laterales = [...e.der, ...e.izq];
    if (laterales.length) {
      // Fila "staff": entre la casilla y sus subordinados directos, a los costados del tronco
      const yStaff = y + h + ORG_GAP_Y * 0.55;
      const altoStaff = Math.max(...laterales.map(l => tam.get(l.id).h));
      const colocar = (lista, signo) => {
        let cursor = e.base(lista);
        lista.forEach(l => {
          const el = ext.get(l.id);
          ubicar(l, signo > 0 ? cx + cursor + el.L : cx - cursor - el.R, yStaff);
          cursor += el.L + el.R + ORG_GAP_X;
        });
      };
      colocar(e.der, 1);
      colocar(e.izq, -1);
      yHijos = yStaff + altoStaff + ORG_GAP_Y * 0.55;
    }

    let x = cx - e.wNorm / 2;
    e.norm.forEach(c => {
      const ec = ext.get(c.id);
      ubicar(c, x + ec.L, yHijos);
      x += ec.L + ec.R + ORG_GAP_X;
    });
  };

  let x = 0;
  visibles.filter(n => !n.parent_id || !set.has(n.parent_id)).forEach(r => {
    medir(r);
    const e = ext.get(r.id);
    ubicar(r, x + e.L, 0);
    x += e.L + e.R + ORG_GAP_X * 2;
  });
  return pos;
}

// Acomodo personalizado: borrador > posición guardada > relativo a su superior > automático
function posicionesManualOrg(visibles, auto) {
  const set = new Set(visibles.map(n => n.id));
  const pos = new Map();
  const calc = (n) => {
    if (pos.has(n.id)) return pos.get(n.id);
    let p;
    if (orgBorrador.has(n.id)) p = { ...orgBorrador.get(n.id) };
    else if (n.pos_x !== null && n.pos_x !== undefined && n.pos_y !== null && n.pos_y !== undefined) p = { x: Number(n.pos_x), y: Number(n.pos_y) };
    else if (n.parent_id && set.has(n.parent_id)) {
      const pp = calc(obtenerNodoOrg(n.parent_id));
      const a = auto.get(n.id);
      const ap = auto.get(n.parent_id);
      p = { x: pp.x + a.x - ap.x, y: pp.y + a.y - ap.y };
    } else p = { ...auto.get(n.id) };
    pos.set(n.id, p);
    return p;
  };
  visibles.forEach(calc);
  return pos;
}

// ---------- Render del lienzo ----------
function htmlNodoOrg(nodo, texto, buscando) {
  const hijos = hijosOrg(nodo.id);
  const colapsado = !buscando && orgColapsados.has(nodo.id);
  const persona = textoPersona(nodo);
  const clases = ["org-nodo", `tipo-${nodo.tipo}`];
  if (nodo.id === orgNodoActivoId) clases.push("selected");
  if (buscando) clases.push(coincideBusquedaOrg(nodo, texto) ? "coincide" : "atenuado");
  if (orgEditando) clases.push("editable");
  if (orgConectar && orgConectar.origen === nodo.id) clases.push("conectar-origen");

  let pie = "";
  if (nodo.tipo === "area") {
    const integrantes = descendientesOrg(nodo.id).filter(x => x.tipo === "puesto").length;
    pie = `<span class="cat-badge badge-otro">${integrantes} ${integrantes === 1 ? "puesto" : "puestos"}</span>`;
  } else {
    pie = `<span class="cat-badge badge-${nodo.estado.toLowerCase()}">${escaparHTML(nodo.estado)}</span>`;
    if (nodo.modalidad) pie += `<span class="cat-badge badge-otro">${escaparHTML(nodo.modalidad)}</span>`;
  }

  const controles = [];
  if (esAdmin && !orgEditando && !orgConectar) controles.push(`<button type="button" class="org-btn-circulo agregar" data-agregar="${nodo.id}" title="Agregar subordinado">+</button>`);
  if (hijos.length && !buscando) controles.push(`<button type="button" class="org-btn-circulo" data-colapsar="${nodo.id}" title="${colapsado ? "Expandir" : "Contraer"}">${colapsado ? hijos.length : "−"}</button>`);

  const personaHtml = nodo.tipo === "area" && !nodo.persona
    ? ""
    : `<div class="org-nodo-persona ${persona.clase}">${escaparHTML(persona.texto)}</div>`;
  const estilo = orgV2 && colorValidoOrg(nodo.color) ? ` style="--nodo-acento:${nodo.color}"` : "";

  return `
    <div class="${clases.join(" ")}${estilo ? " con-acento" : ""}" data-nodo="${nodo.id}" tabindex="0" role="button"${estilo}>
      <div class="org-nodo-cargo">${escaparHTML(nodo.nombre)}</div>
      ${personaHtml}
      <div class="org-nodo-pie">${pie}</div>
      ${controles.length ? `<div class="org-nodo-controles">${controles.join("")}</div>` : ""}
    </div>`;
}

function renderizarArbolOrg() {
  if (orgNodos.length === 0) {
    orgRender = null;
    orgArbol.innerHTML = `
      <div class="org-vacio">
        <strong>Aún no hay organigrama registrado.</strong>
        <p>${esAdmin
          ? "Crea el nodo principal (Jefatura) o carga una estructura base editable para empezar."
          : "El administrador aún no ha cargado la estructura de la oficina."}</p>
        ${esAdmin ? `<button type="button" id="btn-org-plantilla" class="btn-primary btn-sm">Cargar estructura base</button>` : ""}
      </div>`;
    const btnPlantilla = document.getElementById("btn-org-plantilla");
    if (btnPlantilla) btnPlantilla.addEventListener("click", cargarPlantillaOrganigrama);
    return;
  }

  // Si la pestaña no está visible no se puede medir: se dibuja al abrirla
  if (!orgArbol.offsetParent) return;

  const texto = buscadorOrg.value.toLowerCase().trim();
  const buscando = texto.length > 0;
  const visibles = nodosVisiblesOrg(buscando);

  let stage = orgArbol.querySelector(".org-stage");
  if (!stage) {
    orgArbol.innerHTML = `
      <div class="org-stage">
        <svg class="org-lineas" xmlns="http://www.w3.org/2000/svg"></svg>
        <div class="org-capa-nodos"></div>
        <svg class="org-lineas org-lineas-rel" xmlns="http://www.w3.org/2000/svg"></svg>
      </div>`;
    stage = orgArbol.querySelector(".org-stage");
  }
  const capa = stage.querySelector(".org-capa-nodos");
  capa.innerHTML = visibles.map(n => htmlNodoOrg(n, texto, buscando)).join("");

  const tam = new Map();
  capa.querySelectorAll("[data-nodo]").forEach(el => {
    const nodo = obtenerNodoOrg(el.dataset.nodo);
    tam.set(nodo.id, { w: el.offsetWidth || (nodo.tipo === "jefatura" ? 200 : 178), h: el.offsetHeight || 70 });
  });

  const auto = calcularLayoutAutoOrg(visibles, tam);
  const pos = orgModo === "manual" ? posicionesManualOrg(visibles, auto) : auto;
  orgRender = { visibles, tam, auto, pos, offset: { x: 0, y: 0 }, tamStage: { ancho: 0, alto: 0 } };

  aplicarPosicionesOrg(false);
  dibujarLineasOrg();
  if (!orgCam.ajustada) ajustarVistaOrg();
  else aplicarCamaraOrg();
}

function aplicarPosicionesOrg(mantenerOffset) {
  const { visibles, pos, tam } = orgRender;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  visibles.forEach(n => {
    const p = pos.get(n.id), t = tam.get(n.id);
    minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x + t.w); maxY = Math.max(maxY, p.y + t.h);
  });
  if (!mantenerOffset) orgRender.offset = { x: ORG_PAD - minX, y: ORG_PAD - minY };
  const o = orgRender.offset;
  orgRender.tamStage = { ancho: maxX + o.x + ORG_PAD, alto: maxY + o.y + ORG_PAD };
  orgRender.limites = { x: minX + o.x - ORG_PAD, y: minY + o.y - ORG_PAD, ancho: maxX - minX + ORG_PAD * 2, alto: maxY - minY + ORG_PAD * 2 };

  const stage = orgArbol.querySelector(".org-stage");
  stage.style.width = `${orgRender.tamStage.ancho}px`;
  stage.style.height = `${orgRender.tamStage.alto}px`;
  stage.querySelectorAll("[data-nodo]").forEach(el => {
    const p = pos.get(Number(el.dataset.nodo));
    el.style.left = `${p.x + o.x}px`;
    el.style.top = `${p.y + o.y}px`;
  });
}

function rectOrg(id) {
  const p = orgRender.pos.get(id), t = orgRender.tam.get(id), o = orgRender.offset;
  return { x: p.x + o.x, y: p.y + o.y, w: t.w, h: t.h };
}

function caminoJerarquicoOrg(a, b, lateral) {
  const ax = a.x + a.w / 2, ay = a.y + a.h;
  const bcx = b.x + b.w / 2, bcy = b.y + b.h / 2;
  if (lateral) {
    // Casilla staff: cuelga del tronco (la línea vertical del superior), no de un cuadro
    const bx = bcx < ax ? b.x + b.w : b.x;
    if (bcy > ay + 6) return `M${ax},${ay} V${bcy} H${bx}`;
    // Si está a la altura del superior o más arriba, se une al tronco justo debajo de él
    const ya = ay + 14;
    return `M${ax},${ay} V${ya} H${bcx} V${b.y + b.h}`;
  }
  if (b.y > ay + 12) {
    const my = b.y - Math.min(ORG_GAP_Y / 2, (b.y - ay) / 2);
    return `M${ax},${ay} V${my} H${bcx} V${b.y}`;
  }
  // La subordinada no está debajo (diseño personalizado): se conecta por los costados
  const derecha = bcx >= ax;
  const sx = derecha ? a.x + a.w : a.x, sy = a.y + a.h / 2;
  const ex = derecha ? b.x : b.x + b.w;
  const mx = (sx + ex) / 2;
  return `M${sx},${sy} H${mx} V${bcy} H${ex}`;
}

function caminoRelacionOrg(a, b) {
  const acx = a.x + a.w / 2, acy = a.y + a.h / 2;
  const bcx = b.x + b.w / 2, bcy = b.y + b.h / 2;
  const dx = bcx - acx, dy = bcy - acy;
  let p1, p2, c1, c2;
  if (Math.abs(dy) < Math.min(a.h, b.h) * 0.75) {
    // Misma fila: arco por debajo para no cruzar las casillas intermedias
    p1 = { x: acx, y: a.y + a.h };
    p2 = { x: bcx, y: b.y + b.h };
    const k = 34 + Math.abs(dx) * 0.12;
    const yBase = Math.max(p1.y, p2.y) + k;
    c1 = { x: p1.x, y: yBase };
    c2 = { x: p2.x, y: yBase };
  } else if (Math.abs(dy) > Math.abs(dx) * 0.6) {
    const s = Math.sign(dy) || 1;
    p1 = { x: acx, y: s > 0 ? a.y + a.h : a.y };
    p2 = { x: bcx, y: s > 0 ? b.y : b.y + b.h };
    const k = Math.max(36, Math.abs(p2.y - p1.y) / 2);
    c1 = { x: p1.x, y: p1.y + s * k };
    c2 = { x: p2.x, y: p2.y - s * k };
  } else {
    const s = Math.sign(dx) || 1;
    p1 = { x: s > 0 ? a.x + a.w : a.x, y: acy };
    p2 = { x: s > 0 ? b.x : b.x + b.w, y: bcy };
    const k = Math.max(36, Math.abs(p2.x - p1.x) / 2);
    c1 = { x: p1.x + s * k, y: p1.y };
    c2 = { x: p2.x - s * k, y: p2.y };
  }
  const mid = {
    x: (p1.x + 3 * c1.x + 3 * c2.x + p2.x) / 8,
    y: (p1.y + 3 * c1.y + 3 * c2.y + p2.y) / 8
  };
  return { d: `M${p1.x},${p1.y} C${c1.x},${c1.y} ${c2.x},${c2.y} ${p2.x},${p2.y}`, mid };
}

// Genera el SVG de líneas. resolver() convierte un token (--line) en color:
// en pantalla usa var(--token) para seguir el tema; al exportar, el color real.
function svgLineasOrg(resolver) {
  const set = new Set(orgRender.visibles.map(n => n.id));
  const marcadores = new Map();
  const marcador = (color) => {
    const key = color.replace(/[^a-z0-9]/gi, "");
    marcadores.set(key, color);
    return `org-flecha-${key}`;
  };
  const lineas = [];

  orgRender.visibles.forEach(n => {
    if (!n.parent_id || !set.has(n.parent_id)) return;
    if (orgV2 && n.posicion === "sin_linea") return;
    const tipo = tipoVinculoOrg(n.vinculo_tipo_id);
    const t = trazoOrg(tipo, resolver);
    const d = caminoJerarquicoOrg(rectOrg(n.parent_id), rectOrg(n.id), orgV2 && esPosicionLateralOrg(n.posicion));
    lineas.push({
      capa: tipo.estilo === "continua" ? 1 : 0,
      html: `<path d="${d}" fill="none" stroke-linecap="round" stroke-linejoin="round" style="${estiloTrazoOrg(t)}"${tipo.flecha ? ` marker-end="url(#${marcador(t.color)})"` : ""}/>`
    });
  });

  const relaciones = [];
  if (orgV2 && orgVerRelaciones) {
    orgRelaciones.forEach(r => {
      if (!set.has(r.origen_id) || !set.has(r.destino_id)) return;
      const tipo = tipoVinculoOrg(r.tipo_id);
      const t = trazoOrg(tipo, resolver);
      const { d, mid } = caminoRelacionOrg(rectOrg(r.origen_id), rectOrg(r.destino_id));
      const etiqueta = r.etiqueta
        ? `<text x="${mid.x}" y="${mid.y}" text-anchor="middle" dominant-baseline="middle" font-size="11" font-family="Inter, 'Segoe UI', Arial, sans-serif" paint-order="stroke" style="fill:${resolver("--text-muted")};stroke:${resolver("--surface")};stroke-width:4px;stroke-linejoin:round">${escaparHTML(r.etiqueta)}</text>`
        : "";
      relaciones.push(`
        <g class="org-relacion" data-relacion="${r.id}">
          <path class="org-relacion-hit" d="${d}" fill="none"/>
          <path d="${d}" fill="none" stroke-linecap="round" style="${estiloTrazoOrg(t)}"${tipo.flecha ? ` marker-end="url(#${marcador(t.color)})"` : ""}/>
          ${etiqueta}
        </g>`);
    });
  }

  const defs = [...marcadores].map(([key, color]) => `
    <marker id="org-flecha-${key}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
      <path d="M0,0 L10,5 L0,10 z" style="fill:${color}"/>
    </marker>`).join("");

  return {
    jerarquia: `<defs>${defs}</defs>${lineas.sort((a, b) => a.capa - b.capa).map(l => l.html).join("")}`,
    relaciones: `<defs>${defs}</defs>${relaciones.join("")}`
  };
}

function dibujarLineasOrg() {
  const svg = orgArbol.querySelector(".org-lineas");
  const svgRel = orgArbol.querySelector(".org-lineas-rel");
  if (!svg || !orgRender) return;
  const capas = svgLineasOrg(v => `var(${v})`);
  [svg, svgRel].forEach(s => {
    s.setAttribute("width", orgRender.tamStage.ancho);
    s.setAttribute("height", orgRender.tamStage.alto);
  });
  svg.innerHTML = capas.jerarquia;
  svgRel.innerHTML = capas.relaciones;
}

// ---------- Cámara: desplazar y acercar ----------
function aplicarCamaraOrg() {
  const stage = orgArbol.querySelector(".org-stage");
  if (stage) stage.style.transform = `translate(${orgCam.x}px, ${orgCam.y}px) scale(${orgCam.z})`;
  document.getElementById("org-zoom-nivel").textContent = `${Math.round(orgCam.z * 100)}%`;
}

function ajustarVistaOrg() {
  if (!orgRender) return;
  const vw = orgArbol.clientWidth, vh = orgArbol.clientHeight;
  if (!vw || !vh) return;
  const l = orgRender.limites;
  const z = limitarOrg(Math.min((vw - 16) / l.ancho, (vh - 16) / l.alto, 1), 0.2, 1);
  orgCam.z = z;
  orgCam.x = (vw - l.ancho * z) / 2 - l.x * z;
  orgCam.y = Math.max(8, (vh - l.alto * z) / 2) - l.y * z;
  orgCam.ajustada = true;
  aplicarCamaraOrg();
}

function zoomOrg(factor, cx, cy) {
  const z = limitarOrg(orgCam.z * factor, 0.2, 2);
  if (cx === undefined) { cx = orgArbol.clientWidth / 2; cy = orgArbol.clientHeight / 2; }
  orgCam.x = cx - (cx - orgCam.x) * (z / orgCam.z);
  orgCam.y = cy - (cy - orgCam.y) * (z / orgCam.z);
  orgCam.z = z;
  aplicarCamaraOrg();
}

document.getElementById("btn-org-zoom-mas").addEventListener("click", () => zoomOrg(1.2));
document.getElementById("btn-org-zoom-menos").addEventListener("click", () => zoomOrg(1 / 1.2));
document.getElementById("btn-org-ajustar").addEventListener("click", ajustarVistaOrg);

orgArbol.addEventListener("wheel", (e) => {
  if (!orgRender) return;
  e.preventDefault();
  if (e.ctrlKey || e.metaKey) {
    const r = orgArbol.getBoundingClientRect();
    zoomOrg(Math.exp(-e.deltaY * 0.0018), e.clientX - r.left, e.clientY - r.top);
  } else {
    orgCam.x -= e.deltaX;
    orgCam.y -= e.deltaY;
    aplicarCamaraOrg();
  }
}, { passive: false });

orgArbol.addEventListener("pointerdown", (e) => {
  if (!orgRender || e.button !== 0) return;
  orgSuprimirClick = false;
  if (e.target.closest("button, a, input, select, textarea")) return;
  const nodoEl = e.target.closest("[data-nodo]");

  if (orgEditando && nodoEl) {
    // Mover una casilla (con sus subordinadas visibles, salvo que se mantenga Alt)
    const id = Number(nodoEl.dataset.nodo);
    const visibles = new Set(orgRender.visibles.map(n => n.id));
    const ids = e.altKey ? [id] : [id, ...descendientesOrg(id).map(d => d.id).filter(x => visibles.has(x))];
    orgGesto = {
      tipo: "nodo", sx: e.clientX, sy: e.clientY, movido: false, pointerId: e.pointerId,
      inicio: new Map(ids.map(x => [x, { ...orgRender.pos.get(x) }]))
    };
  } else if (!e.target.closest(".org-relacion")) {
    orgGesto = { tipo: "pan", sx: e.clientX, sy: e.clientY, cx: orgCam.x, cy: orgCam.y, movido: false, pointerId: e.pointerId };
  }
});

orgArbol.addEventListener("pointermove", (e) => {
  if (!orgGesto || e.pointerId !== orgGesto.pointerId) return;
  const dx = e.clientX - orgGesto.sx, dy = e.clientY - orgGesto.sy;
  if (!orgGesto.movido) {
    if (Math.hypot(dx, dy) < 4) return;
    orgGesto.movido = true;
    orgArbol.setPointerCapture(e.pointerId);
    orgArbol.classList.add(orgGesto.tipo === "pan" ? "desplazando" : "moviendo");
  }

  if (orgGesto.tipo === "pan") {
    orgCam.x = orgGesto.cx + dx;
    orgCam.y = orgGesto.cy + dy;
    aplicarCamaraOrg();
    return;
  }

  const ddx = dx / orgCam.z, ddy = dy / orgCam.z;
  const ajustar = (v) => Math.round(v / ORG_GRID) * ORG_GRID;
  const o = orgRender.offset;
  orgGesto.inicio.forEach((p0, id) => {
    const p = { x: ajustar(p0.x + ddx), y: ajustar(p0.y + ddy) };
    orgRender.pos.set(id, p);
    orgBorrador.set(id, p);
    const el = orgArbol.querySelector(`[data-nodo="${id}"]`);
    if (el) {
      el.style.left = `${p.x + o.x}px`;
      el.style.top = `${p.y + o.y}px`;
    }
  });
  dibujarLineasOrg();
  actualizarBarraOrg();
});

function terminarGestoOrg(e) {
  if (!orgGesto || e.pointerId !== orgGesto.pointerId) return;
  if (orgGesto.movido) {
    orgSuprimirClick = true;
    if (orgGesto.tipo === "nodo") {
      // Recalcula los límites del escenario sin mover la vista
      aplicarPosicionesOrg(true);
      dibujarLineasOrg();
    }
  }
  orgArbol.classList.remove("desplazando", "moviendo");
  orgGesto = null;
}
orgArbol.addEventListener("pointerup", terminarGestoOrg);
orgArbol.addEventListener("pointercancel", terminarGestoOrg);

orgArbol.addEventListener("click", (e) => {
  if (orgSuprimirClick) {
    orgSuprimirClick = false;
    return;
  }
  const agregar = e.target.closest("[data-agregar]");
  if (agregar) {
    e.stopPropagation();
    abrirModalOrgNodo(null, Number(agregar.dataset.agregar));
    return;
  }
  const colapsar = e.target.closest("[data-colapsar]");
  if (colapsar) {
    e.stopPropagation();
    const id = Number(colapsar.dataset.colapsar);
    if (orgColapsados.has(id)) orgColapsados.delete(id);
    else orgColapsados.add(id);
    renderizarArbolOrg();
    return;
  }
  const relacion = e.target.closest("[data-relacion]");
  if (relacion && esAdmin && !orgEditando) {
    const rel = orgRelaciones.find(r => r.id === Number(relacion.dataset.relacion));
    if (rel) abrirModalRelacionOrg(rel);
    return;
  }
  const nodoEl = e.target.closest("[data-nodo]");
  if (!nodoEl) return;
  const id = Number(nodoEl.dataset.nodo);

  if (orgConectar) {
    if (!orgConectar.origen) {
      orgConectar.origen = id;
      actualizarBarraOrg();
      renderizarArbolOrg();
    } else if (orgConectar.origen !== id) {
      const origen = orgConectar.origen;
      orgConectar = null;
      actualizarBarraOrg();
      renderizarArbolOrg();
      abrirModalRelacionOrg(null, origen, id);
    }
    return;
  }
  seleccionarNodoOrg(id);
});

orgArbol.addEventListener("keydown", (e) => {
  const nodoEl = e.target.closest("[data-nodo]");
  if (nodoEl && e.target === nodoEl && (e.key === "Enter" || e.key === " ")) {
    e.preventDefault();
    nodoEl.click();
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && orgConectar) {
    orgConectar = null;
    actualizarBarraOrg();
    renderizarArbolOrg();
  }
});

// ---------- Modo automático / personalizado y edición de diseño ----------
function actualizarSelectorModoOrg() {
  document.querySelectorAll("#org-selector-modo .chip-filter").forEach(b => {
    b.classList.toggle("active", b.dataset.modo === orgModo);
    if (b.dataset.modo === "manual") b.disabled = !orgV2;
  });
}

function hayCambiosDisenoOrg() {
  return orgEditando && orgBorrador.size > 0;
}

function cambiarModoOrg(modo) {
  if (modo === orgModo) return true;
  if (modo === "manual" && !orgV2) return false;
  if (hayCambiosDisenoOrg() && !confirm("Tienes cambios de diseño sin guardar. ¿Descartarlos?")) return false;
  orgEditando = false;
  orgBorrador.clear();
  orgModo = modo;
  try { localStorage.setItem("rntam-org-modo", modo); } catch (e) {}
  orgCam.ajustada = false;
  actualizarSelectorModoOrg();
  actualizarBarraOrg();
  renderizarArbolOrg();
  return true;
}

document.getElementById("org-selector-modo").addEventListener("click", (e) => {
  const modo = e.target.dataset.modo;
  if (modo) cambiarModoOrg(modo);
});

function actualizarBarraOrg() {
  const barra = document.getElementById("org-barra-contexto");
  barra.classList.toggle("hidden", !orgEditando && !orgConectar);
  ["btn-org-desde-auto", "btn-org-descartar", "btn-org-guardar-diseno"].forEach(id =>
    document.getElementById(id).classList.toggle("hidden", !orgEditando));
  document.getElementById("btn-org-cancelar-conectar").classList.toggle("hidden", !orgConectar);
  document.getElementById("btn-org-guardar-diseno").disabled = orgBorrador.size === 0;
  document.getElementById("btn-org-editar-diseno").classList.toggle("activo", orgEditando);
  document.getElementById("btn-org-conectar").classList.toggle("activo", Boolean(orgConectar));
  orgArbol.classList.toggle("editando", orgEditando);
  orgArbol.classList.toggle("conectando", Boolean(orgConectar));

  let texto = "";
  if (orgConectar) {
    const origen = obtenerNodoOrg(orgConectar.origen);
    texto = origen
      ? `Origen: «${origen.nombre}». Ahora haz clic en la casilla de destino.`
      : "Conectar: haz clic en la casilla de origen de la relación (Esc para cancelar).";
  } else if (orgEditando) {
    const n = orgBorrador.size;
    texto = "Editando el diseño personalizado: arrastra las casillas (se mueven con sus subordinadas; mantén Alt para mover solo una). "
      + (n ? `${n} ${n === 1 ? "casilla movida" : "casillas movidas"} sin guardar.` : "Aún no hay cambios.");
  }
  document.getElementById("org-barra-texto").textContent = texto;
}

document.getElementById("btn-org-editar-diseno").addEventListener("click", () => {
  if (!esAdmin || !orgV2) return;
  if (orgEditando) {
    if (hayCambiosDisenoOrg() && !confirm("¿Salir de la edición y descartar los cambios sin guardar?")) return;
    orgEditando = false;
    orgBorrador.clear();
  } else {
    if (orgModo !== "manual" && !cambiarModoOrg("manual")) return;
    orgConectar = null;
    orgEditando = true;
  }
  actualizarBarraOrg();
  renderizarArbolOrg();
});

document.getElementById("btn-org-desde-auto").addEventListener("click", () => {
  if (!orgRender) return;
  if (!confirm("Se reemplazará la ubicación de todas las casillas visibles por el acomodo automático (sin guardar todavía). ¿Continuar?")) return;
  orgRender.visibles.forEach(n => orgBorrador.set(n.id, { ...orgRender.auto.get(n.id) }));
  orgCam.ajustada = false;
  actualizarBarraOrg();
  renderizarArbolOrg();
});

document.getElementById("btn-org-descartar").addEventListener("click", () => {
  if (hayCambiosDisenoOrg() && !confirm("¿Descartar los cambios de diseño sin guardar?")) return;
  orgEditando = false;
  orgBorrador.clear();
  actualizarBarraOrg();
  renderizarArbolOrg();
});

document.getElementById("btn-org-guardar-diseno").addEventListener("click", async () => {
  if (!esAdmin || !orgV2 || !orgRender) return;
  const btn = document.getElementById("btn-org-guardar-diseno");
  // Se guardan todas las casillas visibles cuya posición cambió o nunca se había guardado
  const cambios = orgRender.visibles
    .map(n => ({ n, p: orgRender.pos.get(n.id) }))
    .map(({ n, p }) => ({ n, x: Math.round(p.x), y: Math.round(p.y) }))
    .filter(({ n, x, y }) => Number(n.pos_x) !== x || Number(n.pos_y) !== y || n.pos_x === null);

  btn.disabled = true;
  btn.textContent = "Guardando…";
  const resultados = await Promise.all(cambios.map(({ n, x, y }) =>
    db.from("org_nodos").update({ pos_x: x, pos_y: y }).eq("id", n.id)));
  btn.textContent = "Guardar diseño";
  const error = resultados.find(r => r.error)?.error;
  if (error) {
    btn.disabled = false;
    alert("No se pudo guardar el diseño completo: " + error.message);
    return;
  }
  orgEditando = false;
  orgBorrador.clear();
  actualizarBarraOrg();
  await cargarOrganigrama();
});

// ---------- Conectar casillas (relaciones adicionales) ----------
document.getElementById("btn-org-conectar").addEventListener("click", () => {
  if (!esAdmin || !orgV2) return;
  if (hayCambiosDisenoOrg()) {
    alert("Guarda o descarta primero los cambios de diseño.");
    return;
  }
  orgEditando = false;
  orgBorrador.clear();
  orgConectar = orgConectar ? null : { origen: null };
  actualizarBarraOrg();
  renderizarArbolOrg();
});

document.getElementById("btn-org-cancelar-conectar").addEventListener("click", () => {
  orgConectar = null;
  actualizarBarraOrg();
  renderizarArbolOrg();
});

document.getElementById("org-ver-relaciones").addEventListener("change", (e) => {
  orgVerRelaciones = e.target.checked;
  if (orgRender) dibujarLineasOrg();
});

// ---------- Leyenda ----------
function renderizarLeyendaOrg() {
  const lineas = orgV2
    ? orgTipos.map(t => `<span class="org-leyenda-linea"><svg width="34" height="10" viewBox="0 0 34 10" aria-hidden="true">${muestraLineaOrg(t)}</svg>${escaparHTML(t.nombre)}</span>`).join("")
    : "";
  document.getElementById("org-leyenda").innerHTML = `
    <span><i class="dot org-dot-jefatura"></i>Jefatura</span>
    <span><i class="dot org-dot-area"></i>Área / Unidad</span>
    <span><i class="dot org-dot-puesto"></i>Puesto</span>
    <span class="org-leyenda-sep">|</span>
    <span><i class="dot org-dot-ocupado"></i>Ocupado</span>
    <span><i class="dot org-dot-encargado"></i>Encargado</span>
    <span><i class="dot org-dot-vacante"></i>Vacante</span>
    ${lineas ? `<span class="org-leyenda-sep">|</span>${lineas}` : ""}`;
}

// ---------- Exportar a PNG ----------
async function exportarOrganigramaPNG() {
  if (!orgRender) {
    alert("Abre la vista de organigrama para exportarlo.");
    return;
  }
  const resolver = (v) => colorTema(v) || "#888888";
  const { ancho, alto } = orgRender.tamStage;
  const medidor = document.createElement("canvas").getContext("2d");
  const fuente = "Inter, 'Segoe UI', Arial, sans-serif";

  const envolver = (texto, maxW, font) => {
    medidor.font = font;
    const lineas = [];
    let actual = "";
    String(texto).split(/\s+/).forEach(p => {
      const prueba = actual ? `${actual} ${p}` : p;
      if (medidor.measureText(prueba).width > maxW && actual) {
        lineas.push(actual);
        actual = p;
      } else actual = prueba;
    });
    if (actual) lineas.push(actual);
    return lineas;
  };

  const acentoTipo = { jefatura: resolver("--accent"), area: resolver("--c-sky"), puesto: resolver("--line") };
  const nodos = orgRender.visibles.map(n => {
    const r = rectOrg(n.id);
    const acento = orgV2 && colorValidoOrg(n.color) ? n.color : acentoTipo[n.tipo];
    const fondo = n.tipo === "jefatura" ? resolver("--accent-soft") : n.tipo === "area" ? resolver("--info-bg") : resolver("--surface");
    const cx = r.x + r.w / 2;
    let y = r.y + 20;
    const textos = [];
    envolver(n.nombre, r.w - 18, `550 12.5px ${fuente}`).forEach(l => {
      textos.push(`<text x="${cx}" y="${y}" text-anchor="middle" font-family="${fuente}" font-size="12.5" font-weight="550" fill="${resolver("--heading")}">${escaparHTML(l)}</text>`);
      y += 15;
    });
    if (n.tipo !== "area" || n.persona) {
      const p = textoPersona(n);
      textos.push(`<text x="${cx}" y="${y + 2}" text-anchor="middle" font-family="${fuente}" font-size="11.5" ${p.clase ? 'font-style="italic"' : ""} fill="${p.clase ? resolver("--danger-fg") : resolver("--text-muted")}">${escaparHTML(p.texto)}</text>`);
      y += 16;
    }
    if (n.tipo !== "area") {
      textos.push(`<text x="${cx}" y="${y + 4}" text-anchor="middle" font-family="${fuente}" font-size="10" fill="${resolver("--text-faint")}">${escaparHTML(n.estado + (n.modalidad ? " · " + n.modalidad : ""))}</text>`);
    }
    return `
      <g>
        <rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="10" fill="${fondo}" stroke="${resolver("--border")}"/>
        <rect x="${r.x + 6}" y="${r.y}" width="${r.w - 12}" height="3.5" rx="1.75" fill="${acento}"/>
        ${textos.join("")}
      </g>`;
  }).join("");

  const capasExport = svgLineasOrg(resolver);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}" viewBox="0 0 ${ancho} ${alto}">
    <rect width="${ancho}" height="${alto}" fill="${resolver("--surface")}"/>
    ${capasExport.jerarquia}
    ${nodos}
    ${capasExport.relaciones}
  </svg>`;

  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = new Image();
    await new Promise((ok, falla) => { img.onload = ok; img.onerror = falla; img.src = url; });
    const escala = 2;
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(ancho * escala);
    canvas.height = Math.ceil(alto * escala);
    const ctx = canvas.getContext("2d");
    ctx.scale(escala, escala);
    ctx.drawImage(img, 0, 0);
    const blob = await new Promise(ok => canvas.toBlob(ok, "image/png"));
    const enlace = document.createElement("a");
    enlace.href = URL.createObjectURL(blob);
    enlace.download = `organigrama-rntam-${orgModo === "manual" ? "personalizado" : "automatico"}-${formatearISO(new Date())}.png`;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(enlace.href), 2000);
  } catch (err) {
    alert("No se pudo generar la imagen: " + (err?.message || "error desconocido"));
  } finally {
    URL.revokeObjectURL(url);
  }
}

document.getElementById("btn-org-exportar").addEventListener("click", exportarOrganigramaPNG);

// ---------- Tipos de línea (leyenda editable) ----------
const modalOrgTipos = document.getElementById("modal-org-tipos");

function renderizarListaTiposOrg() {
  const lista = document.getElementById("org-tipos-lista");
  if (orgTipos.length === 0) {
    lista.innerHTML = `<li class="org-sin-datos">Aún no hay tipos de línea. Agrega el primero abajo.</li>`;
    return;
  }
  lista.innerHTML = orgTipos.map(t => {
    const usos = orgNodos.filter(n => n.vinculo_tipo_id === t.id).length + orgRelaciones.filter(r => r.tipo_id === t.id).length;
    return `
      <li data-tipo="${t.id}">
        <svg class="org-tipo-muestra" width="48" height="10" viewBox="0 0 48 10" aria-hidden="true">${muestraLineaOrg(t, 48)}</svg>
        <input type="text" data-campo="nombre" value="${escaparHTML(t.nombre)}" title="Nombre que aparece en la leyenda">
        <select data-campo="estilo" title="Trazo">
          ${[["continua", "Continua"], ["rayas", "Rayas"], ["puntos", "Puntos"]].map(([v, n]) => `<option value="${v}" ${v === t.estilo ? "selected" : ""}>${n}</option>`).join("")}
        </select>
        <select data-campo="color" title="Color">${opcionesPaletaOrg(t.color)}</select>
        <select data-campo="grosor" title="Grosor">
          ${[1, 1.5, 2, 3, 4].map(g => `<option value="${g}" ${Number(t.grosor) === g ? "selected" : ""}>${g}</option>`).join("")}
        </select>
        <input type="checkbox" data-campo="flecha" ${t.flecha ? "checked" : ""} title="Mostrar flecha al final">
        <button type="button" class="btn-delete" data-tipo-eliminar="${t.id}" title="${usos} ${usos === 1 ? "uso" : "usos"}">Eliminar</button>
      </li>`;
  }).join("");
}

document.getElementById("btn-org-tipos").addEventListener("click", () => {
  if (!esAdmin || !orgV2) return;
  renderizarListaTiposOrg();
  modalOrgTipos.classList.remove("hidden");
});

function cerrarModalOrgTipos() { modalOrgTipos.classList.add("hidden"); }
document.getElementById("btn-cerrar-org-tipos").addEventListener("click", cerrarModalOrgTipos);
document.getElementById("btn-ok-org-tipos").addEventListener("click", cerrarModalOrgTipos);
modalOrgTipos.addEventListener("click", (e) => { if (e.target === modalOrgTipos) cerrarModalOrgTipos(); });

document.getElementById("org-tipos-lista").addEventListener("change", async (e) => {
  const li = e.target.closest("[data-tipo]");
  const campo = e.target.dataset.campo;
  if (!li || !campo || !esAdmin) return;
  let valor = e.target.type === "checkbox" ? e.target.checked : e.target.value;
  if (campo === "nombre") {
    valor = valor.trim();
    if (!valor) { renderizarListaTiposOrg(); return; }
  }
  if (campo === "grosor") valor = Number(valor);
  const { error } = await db.from("org_tipos_vinculo").update({ [campo]: valor }).eq("id", Number(li.dataset.tipo));
  if (error) alert("No se pudo actualizar el tipo de línea: " + error.message);
  await cargarOrganigrama();
  renderizarListaTiposOrg();
});

document.getElementById("org-tipos-lista").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.dataset.campo === "nombre") {
    e.preventDefault();
    e.target.blur();
  }
});

document.getElementById("org-tipos-lista").addEventListener("click", async (e) => {
  const id = Number(e.target.dataset.tipoEliminar);
  if (!id || !esAdmin) return;
  const tipo = orgTipos.find(t => t.id === id);
  if (!tipo) return;
  const usos = orgNodos.filter(n => n.vinculo_tipo_id === id).length + orgRelaciones.filter(r => r.tipo_id === id).length;
  if (!confirm(`¿Eliminar el tipo de línea "${tipo.nombre}"?${usos ? `\nLas ${usos} línea(s) que lo usan pasarán al primer tipo de la lista.` : ""}`)) return;
  const { error } = await db.from("org_tipos_vinculo").delete().eq("id", id);
  if (error) alert("No se pudo eliminar: " + error.message);
  await cargarOrganigrama();
  renderizarListaTiposOrg();
});

document.getElementById("form-org-tipo").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!esAdmin) return;
  const input = document.getElementById("org-tipo-nombre");
  const nombre = input.value.trim();
  if (!nombre) return;
  const orden = orgTipos.reduce((m, t) => Math.max(m, t.orden || 0), 0) + 1;
  const { error } = await db.from("org_tipos_vinculo").insert([{ nombre, estilo: "rayas", orden }]);
  if (error) {
    alert("No se pudo agregar: " + error.message);
    return;
  }
  input.value = "";
  await cargarOrganigrama();
  renderizarListaTiposOrg();
});

// ---------- Modal de relación entre casillas ----------
const modalOrgRelacion = document.getElementById("modal-org-relacion");

function opcionesNodosOrg() {
  const opciones = [];
  const recorrer = (lista, nivel) => lista.forEach(x => {
    opciones.push(`<option value="${x.id}">${"— ".repeat(nivel)}${escaparHTML(x.nombre)}${x.persona ? ` (${escaparHTML(x.persona)})` : ""}</option>`);
    recorrer(hijosOrg(x.id), nivel + 1);
  });
  recorrer(raicesOrg(), 0);
  return opciones.join("");
}

function abrirModalRelacionOrg(rel = null, origen = null, destino = null) {
  if (!esAdmin || !orgV2) return;
  const opciones = opcionesNodosOrg();
  document.getElementById("org-relacion-origen").innerHTML = opciones;
  document.getElementById("org-relacion-destino").innerHTML = opciones;
  document.getElementById("org-relacion-tipo").innerHTML = opcionesTiposOrg(rel?.tipo_id ?? (orgTipos[1] || orgTipos[0])?.id);
  document.getElementById("org-relacion-id").value = rel ? rel.id : "";
  document.getElementById("org-relacion-origen").value = String(rel?.origen_id ?? origen ?? orgNodoActivoId ?? "");
  document.getElementById("org-relacion-destino").value = String(rel?.destino_id ?? destino ?? "");
  document.getElementById("org-relacion-etiqueta").value = rel?.etiqueta || "";
  document.getElementById("modal-org-relacion-titulo").textContent = rel ? "Editar relación" : "Nueva relación";
  document.getElementById("btn-eliminar-org-relacion").classList.toggle("hidden", !rel);
  modalOrgRelacion.classList.remove("hidden");
  document.getElementById("org-relacion-etiqueta").focus();
}

function cerrarModalRelacionOrg() { modalOrgRelacion.classList.add("hidden"); }
document.getElementById("btn-cerrar-org-relacion").addEventListener("click", cerrarModalRelacionOrg);
document.getElementById("btn-cancelar-org-relacion").addEventListener("click", cerrarModalRelacionOrg);
modalOrgRelacion.addEventListener("click", (e) => { if (e.target === modalOrgRelacion) cerrarModalRelacionOrg(); });

document.getElementById("form-org-relacion").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!esAdmin) return;
  const id = document.getElementById("org-relacion-id").value;
  const datos = {
    origen_id: Number(document.getElementById("org-relacion-origen").value),
    destino_id: Number(document.getElementById("org-relacion-destino").value),
    tipo_id: Number(document.getElementById("org-relacion-tipo").value) || null,
    etiqueta: document.getElementById("org-relacion-etiqueta").value.trim()
  };
  if (!datos.origen_id || !datos.destino_id || datos.origen_id === datos.destino_id) {
    alert("Elige dos casillas distintas.");
    return;
  }
  const btn = document.getElementById("btn-submit-org-relacion");
  btn.disabled = true;
  const { error } = id
    ? await db.from("org_relaciones").update(datos).eq("id", Number(id))
    : await db.from("org_relaciones").insert([datos]);
  btn.disabled = false;
  if (error) {
    alert("No se pudo guardar la relación: " + error.message);
    return;
  }
  cerrarModalRelacionOrg();
  await cargarOrganigrama();
});

document.getElementById("btn-eliminar-org-relacion").addEventListener("click", async () => {
  const id = Number(document.getElementById("org-relacion-id").value);
  if (!id || !esAdmin || !confirm("¿Eliminar esta relación?")) return;
  const { error } = await db.from("org_relaciones").delete().eq("id", id);
  if (error) {
    alert("No se pudo eliminar: " + error.message);
    return;
  }
  cerrarModalRelacionOrg();
  await cargarOrganigrama();
});

// ---------- Reordenar casillas hermanas ----------
function hermanosOrg(nodo) {
  const lista = nodo.parent_id && obtenerNodoOrg(nodo.parent_id) ? hijosOrg(nodo.parent_id) : raicesOrg();
  return lista.filter(h => h.tipo === nodo.tipo);
}

async function moverHermanoOrg(nodo, dir) {
  const hermanos = hermanosOrg(nodo);
  const i = hermanos.findIndex(h => h.id === nodo.id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= hermanos.length) return;
  [hermanos[i], hermanos[j]] = [hermanos[j], hermanos[i]];
  const cambios = hermanos.map((h, k) => ({ h, orden: k + 1 })).filter(x => x.h.orden !== x.orden);
  const res = await Promise.all(cambios.map(x => db.from("org_nodos").update({ orden: x.orden }).eq("id", x.h.id)));
  const error = res.find(r => r.error)?.error;
  if (error) alert("No se pudo reordenar: " + error.message);
  await cargarOrganigrama();
}

window.addEventListener("resize", () => {
  if (orgRender && orgArbol.offsetParent && !orgCam.ajustada) ajustarVistaOrg();
});

buscadorOrg.addEventListener("input", () => {
  if (orgVista !== "arbol") {
    orgVista = "arbol";
    actualizarSelectorVistaOrg();
  }
  renderizarOrganigrama();
});

function seleccionarNodoOrg(id) {
  orgNodoActivoId = id;
  if (orgVista !== "arbol") {
    orgVista = "arbol";
    actualizarSelectorVistaOrg();
  }
  renderizarOrganigrama();
}

function actualizarSelectorVistaOrg() {
  document.querySelectorAll("#org-selector-vista .chip-filter").forEach(b =>
    b.classList.toggle("active", b.dataset.vista === orgVista)
  );
}

document.getElementById("org-selector-vista").addEventListener("click", (e) => {
  if (!e.target.dataset.vista) return;
  orgVista = e.target.dataset.vista;
  actualizarSelectorVistaOrg();
  renderizarOrganigrama();
});

// ---------- Drawer de detalle ----------
function estadoEntregableClase(estado) {
  return "est-" + estado.toLowerCase().replace(/\s+/g, "-");
}

function renderizarDrawerOrg() {
  const nodo = obtenerNodoOrg(orgNodoActivoId);
  if (!nodo) {
    orgDrawer.classList.add("hidden");
    return;
  }
  orgDrawer.classList.remove("hidden");

  const e = escaparHTML;
  const padre = obtenerNodoOrg(nodo.parent_id);
  const area = areaDeNodo(nodo);
  const persona = textoPersona(nodo);

  const subPartes = [ETIQUETA_TIPO_ORG[nodo.tipo]];
  if (area && area.id !== nodo.id) subPartes.push(area.nombre);
  if (padre && padre !== area) subPartes.push(`Depende de: ${padre.nombre}`);

  const datos = [];
  if (nodo.tipo !== "area" || nodo.persona) {
    datos.push(`<li><strong>Persona:</strong> <span class="${persona.clase === "vacante" ? "org-sin-datos" : ""}">${e(persona.texto)}</span></li>`);
  }
  if (nodo.correo) datos.push(`<li><strong>Correo:</strong> <a href="mailto:${e(nodo.correo)}">${e(nodo.correo)}</a></li>`);
  if (nodo.telefono) datos.push(`<li><strong>Teléfono:</strong> <a href="tel:${e(nodo.telefono.replace(/[^\d+]/g, ""))}">${e(nodo.telefono)}</a></li>`);
  if (nodo.modalidad) datos.push(`<li><strong>Modalidad:</strong> ${e(nodo.modalidad)}</li>`);
  if (nodo.tipo === "area") {
    const puestos = descendientesOrg(nodo.id).filter(x => x.tipo === "puesto");
    const vac = puestos.filter(x => x.estado === "Vacante").length;
    datos.push(`<li><strong>Puestos en el área:</strong> ${puestos.length}${vac ? ` (${vac} vacantes)` : ""}</li>`);
  }

  const funciones = (nodo.funciones_exclusivas || "").split("\n").map(f => f.trim()).filter(Boolean);

  const procesos = orgParticipacion
    .filter(p => p.nodo_id === nodo.id)
    .map(p => ({ ...p, proceso: orgProcesos.find(x => x.id === p.proceso_id) }))
    .filter(p => p.proceso)
    .sort((a, b) => "ARC".indexOf(a.rol) - "ARC".indexOf(b.rol));

  const hoyISO = formatearISO(new Date());
  const entregables = orgEntregables.filter(x => x.nodo_id === nodo.id);
  const entregadosN = entregables.filter(x => x.estado === "Entregado").length;

  const htmlEntregables = entregables.length === 0
    ? `<p class="org-sin-datos">Sin entregables registrados.</p>`
    : `<ul class="org-entregables">${entregables.map(en => {
        const vencido = en.fecha_limite && en.fecha_limite < hoyISO && en.estado !== "Entregado";
        const selector = esAdmin
          ? `<select data-entregable-estado="${en.id}">
               ${["Pendiente", "En curso", "Entregado"].map(s => `<option ${s === en.estado ? "selected" : ""}>${s}</option>`).join("")}
             </select>`
          : `<span class="cat-badge ${en.estado === "Entregado" ? "badge-rendido" : en.estado === "En curso" ? "badge-pendiente" : "badge-otro"}">${e(en.estado)}</span>`;
        return `
          <li class="org-entregable">
            <div class="org-entregable-top">
              <span>${e(en.titulo)}</span>
              ${esAdmin ? `<button type="button" class="btn-link-mini" data-entregable-eliminar="${en.id}" title="Eliminar entregable">✕</button>` : ""}
            </div>
            <div class="org-avance"><div class="${estadoEntregableClase(en.estado)}"></div></div>
            <div class="org-entregable-meta">
              <span class="${vencido ? "vencido" : ""}">${en.fecha_limite ? `${vencido ? "Vencido: " : "Límite: "}${formatearFechaPeru(en.fecha_limite)}` : "Sin fecha límite"}</span>
              ${selector}
            </div>
          </li>`;
      }).join("")}</ul>`;

  document.getElementById("org-drawer-contenido").innerHTML = `
    <h3>${e(nodo.nombre)}</h3>
    <div class="org-drawer-sub">${e(subPartes.join(" · "))}</div>
    <div class="org-nodo-pie" style="justify-content:flex-start">
      ${nodo.tipo !== "area" ? `<span class="cat-badge badge-${nodo.estado.toLowerCase()}">${e(nodo.estado)}</span>` : ""}
    </div>

    <div class="org-drawer-seccion">
      <h4>Datos del puesto</h4>
      ${datos.length ? `<ul class="org-datos">${datos.join("")}</ul>` : `<p class="org-sin-datos">Sin datos de contacto.</p>`}
    </div>

    ${htmlVinculosDrawerOrg(nodo)}

    <div class="org-drawer-seccion">
      <h4>Funciones exclusivas</h4>
      ${funciones.length
        ? `<ol class="org-funciones">${funciones.map(f => `<li>${e(f)}</li>`).join("")}</ol>`
        : `<p class="org-sin-datos">No se han definido funciones exclusivas.</p>`}
    </div>

    <div class="org-drawer-seccion">
      <h4>Procesos donde participa</h4>
      ${procesos.length
        ? `<div class="org-procesos-chips">${procesos.map(p => `
            <span class="org-chip-proceso" title="${ETIQUETA_ROL[p.rol]}">
              <span class="org-rol org-rol-${p.rol}">${p.rol}</span>${e(p.proceso.nombre)}
            </span>`).join("")}</div>`
        : `<p class="org-sin-datos">No participa en procesos registrados.</p>`}
    </div>

    <div class="org-drawer-seccion">
      <h4>Entregables / avances <span>${entregadosN}/${entregables.length} entregados</span></h4>
      ${htmlEntregables}
      ${esAdmin ? `
        <form id="form-org-entregable" class="org-entregable-nuevo">
          <input type="text" id="org-entregable-titulo" placeholder="Nuevo entregable o tarea" required>
          <input type="date" id="org-entregable-fecha" title="Fecha límite (opcional)">
          <button type="submit" class="btn-secondary">+</button>
        </form>` : ""}
    </div>

    ${esAdmin ? `
      <div class="org-drawer-acciones">
        <button type="button" class="btn-edit" id="btn-org-editar">Editar</button>
        <button type="button" class="btn-secondary" id="btn-org-subordinado">+ Subordinado</button>
        <button type="button" class="btn-delete" id="btn-org-eliminar">Eliminar</button>
        ${hermanosOrg(nodo).length > 1 ? `
          <span class="org-drawer-orden">
            <button type="button" class="btn-zoom org-btn-icono" data-org-mover="-1" title="Mover antes que su hermana">←</button>
            <button type="button" class="btn-zoom org-btn-icono" data-org-mover="1" title="Mover después que su hermana">→</button>
          </span>` : ""}
      </div>` : ""}
  `;

  if (esAdmin) {
    document.getElementById("btn-org-editar").addEventListener("click", () => abrirModalOrgNodo(nodo));
    document.getElementById("btn-org-subordinado").addEventListener("click", () => abrirModalOrgNodo(null, nodo.id));
    document.getElementById("btn-org-eliminar").addEventListener("click", () => eliminarNodoOrg(nodo));
    document.getElementById("form-org-entregable").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const titulo = document.getElementById("org-entregable-titulo").value.trim();
      if (!titulo) return;
      const { error } = await db.from("org_entregables").insert([{
        nodo_id: nodo.id,
        titulo,
        fecha_limite: document.getElementById("org-entregable-fecha").value || null
      }]);
      if (error) {
        alert("No se pudo agregar el entregable: " + error.message);
        return;
      }
      await cargarOrganigrama();
    });
  }
}

document.getElementById("btn-org-cerrar-drawer").addEventListener("click", () => {
  orgNodoActivoId = null;
  renderizarOrganigrama();
});

// Sección "Vínculos" del panel lateral (v2)
function htmlVinculosDrawerOrg(nodo) {
  if (!orgV2) return "";
  const e = escaparHTML;
  const padre = obtenerNodoOrg(nodo.parent_id);
  const tipo = tipoVinculoOrg(nodo.vinculo_tipo_id);
  const muestra = (t) => `<svg width="34" height="10" viewBox="0 0 34 10" aria-hidden="true">${muestraLineaOrg(t)}</svg>`;

  const superior = padre
    ? `<li>${nodo.posicion === "sin_linea" ? "<span class=\"org-sin-datos\">Sin línea visible</span>" : `${muestra(tipo)} ${e(tipo.nombre)}`}
         <span class="org-vinculo-sub">hacia ${e(padre.nombre)} · ${ETIQUETA_POSICION_ORG[nodo.posicion] || ""}</span></li>`
    : `<li class="org-sin-datos">Casilla principal (sin superior)</li>`;

  const relaciones = orgRelaciones
    .filter(r => r.origen_id === nodo.id || r.destino_id === nodo.id)
    .map(r => {
      const sale = r.origen_id === nodo.id;
      const otro = obtenerNodoOrg(sale ? r.destino_id : r.origen_id);
      if (!otro) return "";
      const t = tipoVinculoOrg(r.tipo_id);
      return `<li>${muestra(t)} ${sale ? "→" : "←"} <strong>${e(otro.nombre)}</strong>
        <span class="org-vinculo-sub">${e(t.nombre)}${r.etiqueta ? ` · ${e(r.etiqueta)}` : ""}</span>
        ${esAdmin ? `<button type="button" class="btn-link-mini" data-relacion-editar="${r.id}">Editar</button>` : ""}</li>`;
    }).join("");

  return `
    <div class="org-drawer-seccion">
      <h4>Vínculos ${esAdmin ? `<button type="button" class="btn-link-mini" id="btn-org-nueva-relacion">+ Relación</button>` : ""}</h4>
      <ul class="org-vinculos">${superior}${relaciones}</ul>
    </div>`;
}

document.getElementById("org-drawer-contenido").addEventListener("click", (e) => {
  const nodo = obtenerNodoOrg(orgNodoActivoId);
  if (!nodo || !esAdmin) return;
  if (e.target.id === "btn-org-nueva-relacion") {
    abrirModalRelacionOrg(null, nodo.id);
    return;
  }
  const relId = e.target.dataset.relacionEditar;
  if (relId) {
    const rel = orgRelaciones.find(r => r.id === Number(relId));
    if (rel) abrirModalRelacionOrg(rel);
    return;
  }
  const mover = e.target.dataset.orgMover;
  if (mover) moverHermanoOrg(nodo, Number(mover));
});

// Cambiar estado o eliminar entregables desde el drawer
document.getElementById("org-drawer-contenido").addEventListener("change", async (e) => {
  const id = e.target.dataset.entregableEstado;
  if (!id || !esAdmin) return;
  const { error } = await db.from("org_entregables").update({ estado: e.target.value }).eq("id", Number(id));
  if (error) alert("No se pudo actualizar el entregable: " + error.message);
  await cargarOrganigrama();
});

document.getElementById("org-drawer-contenido").addEventListener("click", async (e) => {
  const id = e.target.dataset.entregableEliminar;
  if (!id || !esAdmin) return;
  const en = orgEntregables.find(x => x.id === Number(id));
  if (!en || !confirm(`¿Eliminar el entregable "${en.titulo}"?`)) return;
  const { error } = await db.from("org_entregables").delete().eq("id", en.id);
  if (error) alert("No se pudo eliminar: " + error.message);
  await cargarOrganigrama();
});

// ---------- Matriz de procesos (detección de duplicidad) ----------
function diagnosticoProcesos() {
  return orgProcesos.map(proc => {
    const parts = orgParticipacion.filter(p => p.proceso_id === proc.id && obtenerNodoOrg(p.nodo_id));
    const R = parts.filter(p => p.rol === "R");
    const A = parts.filter(p => p.rol === "A");
    const C = parts.filter(p => p.rol === "C");
    const mensajes = [];
    let nivel = "ok";
    if (R.length === 0) { mensajes.push("Sin responsable de ejecutar"); nivel = "error"; }
    if (A.length === 0) { mensajes.push("Sin aprobador"); if (nivel === "ok") nivel = "alerta"; }
    if (A.length > 1) { mensajes.push(`${A.length} aprobadores: decisiones duplicadas`); if (nivel === "ok") nivel = "alerta"; }
    if (R.length > 1) { mensajes.push(`${R.length} ejecutan: riesgo de duplicar esfuerzo`); if (nivel === "ok") nivel = "alerta"; }
    return { proc, R, A, C, nivel, mensajes: mensajes.length ? mensajes : ["Roles claros"] };
  });
}

function renderizarMatrizOrg() {
  const cuerpo = document.getElementById("org-matriz-body");
  const diag = diagnosticoProcesos();

  if (diag.length === 0) {
    cuerpo.innerHTML = `<tr><td colspan="5" class="fondos-vacio">No hay procesos registrados.${
      esAdmin ? " Usa \"Gestionar procesos\" para crearlos." : ""}</td></tr>`;
    return;
  }

  const chips = (lista, rol) => lista.length
    ? lista.map(p => {
        const n = obtenerNodoOrg(p.nodo_id);
        const quien = n.persona ? `${n.nombre} (${n.persona})` : n.nombre;
        return `<span class="org-chip-proceso persona-link" data-ir-nodo="${n.id}" title="Ver detalle">
          <span class="org-rol org-rol-${rol}">${rol}</span>${escaparHTML(quien)}</span>`;
      }).join("")
    : `<span class="org-sin-datos">—</span>`;

  cuerpo.innerHTML = diag
    .sort((a, b) => ({ error: 0, alerta: 1, ok: 2 })[a.nivel] - ({ error: 0, alerta: 1, ok: 2 })[b.nivel])
    .map(d => `
      <tr class="${d.nivel !== "ok" ? "fila-alerta" : ""}">
        <td><strong>${escaparHTML(d.proc.nombre)}</strong></td>
        <td>${chips(d.R, "R")}</td>
        <td>${chips(d.A, "A")}</td>
        <td>${chips(d.C, "C")}</td>
        <td class="diag-${d.nivel}">${d.nivel === "ok" ? "✓ " : "⚠️ "}${escaparHTML(d.mensajes.join(" · "))}</td>
      </tr>`).join("");
}

document.getElementById("org-matriz-body").addEventListener("click", (e) => {
  const chip = e.target.closest("[data-ir-nodo]");
  if (chip) seleccionarNodoOrg(Number(chip.dataset.irNodo));
});

// ---------- Modal Agregar / Editar nodo ----------
function cerrarModalOrgNodo() {
  modalOrgNodo.classList.add("hidden");
}
document.getElementById("btn-cerrar-org-nodo").addEventListener("click", cerrarModalOrgNodo);
document.getElementById("btn-cancelar-org-nodo").addEventListener("click", cerrarModalOrgNodo);
modalOrgNodo.addEventListener("click", (e) => {
  if (e.target === modalOrgNodo) cerrarModalOrgNodo();
});

function actualizarEtiquetaNombreOrg() {
  const tipo = document.getElementById("org-nodo-tipo").value;
  document.getElementById("org-nodo-nombre-label").textContent =
    tipo === "area" ? "Nombre del área / unidad" : tipo === "jefatura" ? "Cargo de la jefatura" : "Cargo del puesto";
}
document.getElementById("org-nodo-tipo").addEventListener("change", actualizarEtiquetaNombreOrg);

// Coherencia persona ↔ estado
document.getElementById("org-nodo-persona").addEventListener("input", (e) => {
  const estado = document.getElementById("org-nodo-estado");
  if (!e.target.value.trim()) estado.value = "Vacante";
  else if (estado.value === "Vacante") estado.value = "Ocupado";
});

function abrirModalOrgNodo(nodo = null, parentId = null) {
  if (!esAdmin) return;
  formOrgNodo.reset();

  // Opciones de "Depende de": nunca el propio nodo ni sus descendientes (evita ciclos)
  const excluidos = new Set(nodo ? [nodo.id, ...descendientesOrg(nodo.id).map(x => x.id)] : []);
  const selectParent = document.getElementById("org-nodo-parent");
  const opciones = [];
  const recorrer = (lista, nivel) => lista.forEach(x => {
    if (!excluidos.has(x.id)) {
      opciones.push(`<option value="${x.id}">${"— ".repeat(nivel)}${escaparHTML(x.nombre)}</option>`);
      recorrer(hijosOrg(x.id), nivel + 1);
    }
  });
  recorrer(raicesOrg(), 0);
  selectParent.innerHTML = `<option value="">(Ninguno — nodo principal)</option>` + opciones.join("");

  const padreDefecto = nodo ? nodo.parent_id : parentId;
  selectParent.value = padreDefecto ? String(padreDefecto) : "";

  let tipoDefecto = "puesto";
  if (!nodo && !parentId) tipoDefecto = orgNodos.length === 0 ? "jefatura" : "area";
  else if (!nodo && parentId && obtenerNodoOrg(parentId)?.tipo === "jefatura") tipoDefecto = "area";

  document.getElementById("org-nodo-id").value = nodo ? nodo.id : "";
  document.getElementById("modal-org-nodo-titulo").textContent = nodo ? "Editar nodo del organigrama" : "Agregar al organigrama";
  document.getElementById("btn-submit-org-nodo").textContent = nodo ? "Actualizar" : "Guardar";
  document.getElementById("org-nodo-tipo").value = nodo?.tipo || tipoDefecto;
  document.getElementById("org-nodo-nombre").value = nodo?.nombre || "";
  document.getElementById("org-nodo-persona").value = nodo?.persona || "";
  document.getElementById("org-nodo-estado").value = nodo?.estado || "Vacante";
  document.getElementById("org-nodo-correo").value = nodo?.correo || "";
  document.getElementById("org-nodo-telefono").value = nodo?.telefono || "";
  document.getElementById("org-nodo-modalidad").value = nodo?.modalidad || "";
  document.getElementById("org-nodo-funciones").value = nodo?.funciones_exclusivas || "";
  document.getElementById("org-nodo-campos-v2").classList.toggle("hidden", !orgV2);
  if (orgV2) {
    document.getElementById("org-nodo-vinculo").innerHTML = opcionesTiposOrg(nodo?.vinculo_tipo_id ?? orgTipos[0]?.id);
    document.getElementById("org-nodo-posicion").value = nodo?.posicion || "normal";
    document.getElementById("org-nodo-color").innerHTML = opcionesPaletaOrg(nodo?.color || "");
  }
  actualizarEtiquetaNombreOrg();

  const contenedor = document.getElementById("org-nodo-procesos");
  if (orgProcesos.length === 0) {
    contenedor.innerHTML = `<p class="org-sin-datos">Aún no hay procesos. Créalos con "Gestionar procesos".</p>`;
  } else {
    contenedor.innerHTML = orgProcesos.map(p => {
      const actual = nodo ? orgParticipacion.find(x => x.nodo_id === nodo.id && x.proceso_id === p.id)?.rol || "" : "";
      return `<label><span>${escaparHTML(p.nombre)}</span>
        <select data-proceso-rol="${p.id}">
          <option value="" ${actual === "" ? "selected" : ""}>—</option>
          <option value="R" ${actual === "R" ? "selected" : ""}>R</option>
          <option value="A" ${actual === "A" ? "selected" : ""}>A</option>
          <option value="C" ${actual === "C" ? "selected" : ""}>C</option>
        </select></label>`;
    }).join("");
  }

  modalOrgNodo.classList.remove("hidden");
  document.getElementById("org-nodo-nombre").focus();
}

btnOrgNuevoRaiz.addEventListener("click", () => abrirModalOrgNodo());

formOrgNodo.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!esAdmin) return;

  const idTexto = document.getElementById("org-nodo-id").value;
  const parentValor = document.getElementById("org-nodo-parent").value;
  const datos = {
    tipo: document.getElementById("org-nodo-tipo").value,
    parent_id: parentValor ? Number(parentValor) : null,
    nombre: document.getElementById("org-nodo-nombre").value.trim(),
    persona: document.getElementById("org-nodo-persona").value.trim(),
    estado: document.getElementById("org-nodo-estado").value,
    correo: document.getElementById("org-nodo-correo").value.trim(),
    telefono: document.getElementById("org-nodo-telefono").value.trim(),
    modalidad: document.getElementById("org-nodo-modalidad").value,
    funciones_exclusivas: document.getElementById("org-nodo-funciones").value
      .split("\n").map(f => f.trim()).filter(Boolean).join("\n")
  };
  if (orgV2) {
    datos.vinculo_tipo_id = Number(document.getElementById("org-nodo-vinculo").value) || null;
    datos.posicion = document.getElementById("org-nodo-posicion").value;
    datos.color = document.getElementById("org-nodo-color").value;
  }

  const btn = document.getElementById("btn-submit-org-nodo");
  btn.disabled = true;

  const consulta = idTexto === ""
    ? db.from("org_nodos").insert([datos])
    : db.from("org_nodos").update(datos).eq("id", Number(idTexto));
  const { data: guardado, error } = await consulta.select().single();

  if (error) {
    btn.disabled = false;
    alert("Error al guardar: " + error.message);
    return;
  }

  // Sincroniza la participación en procesos (R / A / C)
  const deseados = [...document.querySelectorAll("#org-nodo-procesos [data-proceso-rol]")]
    .filter(sel => sel.value)
    .map(sel => ({ nodo_id: guardado.id, proceso_id: Number(sel.dataset.procesoRol), rol: sel.value }));

  let borrar = db.from("org_participacion").delete().eq("nodo_id", guardado.id);
  if (deseados.length) borrar = borrar.not("proceso_id", "in", `(${deseados.map(d => d.proceso_id).join(",")})`);
  const resBorrar = await borrar;
  const resUpsert = deseados.length
    ? await db.from("org_participacion").upsert(deseados, { onConflict: "nodo_id,proceso_id" })
    : { error: null };
  btn.disabled = false;

  if (resBorrar.error || resUpsert.error) {
    alert("El puesto se guardó, pero hubo un problema con los procesos: " + (resBorrar.error || resUpsert.error).message);
  }

  orgNodoActivoId = guardado.id;
  if (guardado.parent_id) orgColapsados.delete(guardado.parent_id);
  cerrarModalOrgNodo();
  await cargarOrganigrama();
});

async function eliminarNodoOrg(nodo) {
  if (!esAdmin) return;
  const hijos = hijosOrg(nodo.id);
  const padre = obtenerNodoOrg(nodo.parent_id);

  if (hijos.length > 0 && !padre) {
    alert(`"${nodo.nombre}" es un nodo principal con ${hijos.length} subordinado(s). Reasigna primero sus subordinados a otro superior.`);
    return;
  }

  const nEntregables = orgEntregables.filter(x => x.nodo_id === nodo.id).length;
  let mensaje = `¿Eliminar "${nodo.nombre}" del organigrama?`;
  if (hijos.length) mensaje += `\n\nSus ${hijos.length} subordinado(s) pasarán a depender de "${padre.nombre}".`;
  if (nEntregables) mensaje += `\nTambién se eliminarán sus ${nEntregables} entregable(s) y su participación en procesos.`;
  mensaje += "\n\nEsta acción no se puede deshacer.";
  if (!confirm(mensaje)) return;

  if (hijos.length) {
    const { error } = await db.from("org_nodos").update({ parent_id: padre.id }).eq("parent_id", nodo.id);
    if (error) {
      alert("No se pudieron reasignar los subordinados: " + error.message);
      return;
    }
  }

  const { error } = await db.from("org_nodos").delete().eq("id", nodo.id);
  if (error) {
    alert("No se pudo eliminar: " + error.message);
  } else {
    orgNodoActivoId = null;
  }
  await cargarOrganigrama();
}

// ---------- Modal Gestionar procesos ----------
function cerrarModalOrgProcesos() {
  modalOrgProcesos.classList.add("hidden");
}
document.getElementById("btn-cerrar-org-procesos").addEventListener("click", cerrarModalOrgProcesos);
document.getElementById("btn-ok-org-procesos").addEventListener("click", cerrarModalOrgProcesos);
modalOrgProcesos.addEventListener("click", (e) => {
  if (e.target === modalOrgProcesos) cerrarModalOrgProcesos();
});

function renderizarListaProcesosOrg() {
  const lista = document.getElementById("org-procesos-lista");
  if (orgProcesos.length === 0) {
    lista.innerHTML = `<li class="org-sin-datos">Aún no hay procesos registrados.</li>`;
    return;
  }
  lista.innerHTML = orgProcesos.map(p => {
    const uso = orgParticipacion.filter(x => x.proceso_id === p.id).length;
    return `<li>
      <input type="text" value="${escaparHTML(p.nombre)}" data-proceso-renombrar="${p.id}" title="Edita y presiona Enter o sal del campo para guardar">
      <span class="uso">${uso} ${uso === 1 ? "puesto" : "puestos"}</span>
      <button type="button" class="btn-delete" data-proceso-eliminar="${p.id}">Eliminar</button>
    </li>`;
  }).join("");
}

btnOrgProcesos.addEventListener("click", () => {
  if (!esAdmin) return;
  renderizarListaProcesosOrg();
  modalOrgProcesos.classList.remove("hidden");
  document.getElementById("org-proceso-nombre").focus();
});

document.getElementById("form-org-proceso").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!esAdmin) return;
  const input = document.getElementById("org-proceso-nombre");
  const nombre = input.value.trim();
  if (!nombre) return;
  const { error } = await db.from("org_procesos").insert([{ nombre }]);
  if (error) {
    alert(error.code === "23505" ? "Ya existe un proceso con ese nombre." : "No se pudo agregar: " + error.message);
    return;
  }
  input.value = "";
  await cargarOrganigrama();
  renderizarListaProcesosOrg();
});

document.getElementById("org-procesos-lista").addEventListener("change", async (e) => {
  const id = e.target.dataset.procesoRenombrar;
  if (!id || !esAdmin) return;
  const nombre = e.target.value.trim();
  const proceso = orgProcesos.find(p => p.id === Number(id));
  if (!nombre || !proceso || nombre === proceso.nombre) {
    if (proceso) e.target.value = proceso.nombre;
    return;
  }
  const { error } = await db.from("org_procesos").update({ nombre }).eq("id", proceso.id);
  if (error) {
    alert(error.code === "23505" ? "Ya existe un proceso con ese nombre." : "No se pudo renombrar: " + error.message);
    e.target.value = proceso.nombre;
    return;
  }
  await cargarOrganigrama();
  renderizarListaProcesosOrg();
});

document.getElementById("org-procesos-lista").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.dataset.procesoRenombrar) {
    e.preventDefault();
    e.target.blur();
  }
});

document.getElementById("org-procesos-lista").addEventListener("click", async (e) => {
  const id = e.target.dataset.procesoEliminar;
  if (!id || !esAdmin) return;
  const proceso = orgProcesos.find(p => p.id === Number(id));
  if (!proceso) return;
  const uso = orgParticipacion.filter(x => x.proceso_id === proceso.id).length;
  if (!confirm(`¿Eliminar el proceso "${proceso.nombre}"?${uso ? `\nSe quitará de los ${uso} puesto(s) que participan en él.` : ""}`)) return;
  const { error } = await db.from("org_procesos").delete().eq("id", proceso.id);
  if (error) {
    alert("No se pudo eliminar: " + error.message);
    return;
  }
  await cargarOrganigrama();
  renderizarListaProcesosOrg();
});

// ---------- Estructura base editable (solo si el organigrama está vacío) ----------
async function cargarPlantillaOrganigrama() {
  if (!esAdmin || orgNodos.length > 0) return;
  if (!confirm("Se creará una estructura base de ejemplo (jefatura, 3 áreas, 6 puestos vacantes y 6 procesos) que luego podrás editar o eliminar. ¿Continuar?")) return;

  const insertar = async (tabla, filas) => {
    const { data, error } = await db.from(tabla).insert(filas).select();
    if (error) throw error;
    return data;
  };

  try {
    const [jefatura] = await insertar("org_nodos", [{
      tipo: "jefatura", nombre: "Jefatura de la RNTAM", estado: "Vacante", modalidad: "Planta",
      funciones_exclusivas: "Aprobar el plan operativo y la programación mensual\nAprobar requerimientos y rendiciones de fondos\nRepresentar a la reserva ante instituciones"
    }]);

    const areas = await insertar("org_nodos", [
      { parent_id: jefatura.id, tipo: "area", nombre: "Monitoreo y SIG", orden: 1 },
      { parent_id: jefatura.id, tipo: "area", nombre: "Administración y Logística", orden: 2 },
      { parent_id: jefatura.id, tipo: "area", nombre: "Operaciones de Campo", orden: 3 }
    ]);
    const area = (nombre) => areas.find(a => a.nombre === nombre).id;

    const puestos = await insertar("org_nodos", [
      { parent_id: area("Monitoreo y SIG"), tipo: "puesto", nombre: "Especialista en Monitoreo y SIG", estado: "Vacante", modalidad: "Planta",
        funciones_exclusivas: "Elaborar y actualizar la cartografía oficial de la reserva\nConsolidar y validar los reportes de patrullaje" },
      { parent_id: area("Monitoreo y SIG"), tipo: "puesto", nombre: "Asistente de SIG", estado: "Vacante", modalidad: "Locador",
        funciones_exclusivas: "Digitalizar puntos y rutas de patrullaje\nMantener el catálogo de mapas del portal" },
      { parent_id: area("Administración y Logística"), tipo: "puesto", nombre: "Especialista Administrativo", estado: "Vacante", modalidad: "Planta",
        funciones_exclusivas: "Registrar y rendir los fondos asignados\nTramitar requerimientos de bienes y servicios" },
      { parent_id: area("Administración y Logística"), tipo: "puesto", nombre: "Asistente de Logística", estado: "Vacante", modalidad: "Apoyo",
        funciones_exclusivas: "Controlar combustible, equipos e insumos\nCoordinar el abastecimiento de los PVC" },
      { parent_id: area("Operaciones de Campo"), tipo: "puesto", nombre: "Coordinador de Guardaparques", estado: "Vacante", modalidad: "Planta",
        funciones_exclusivas: "Programar los patrullajes y turnos de los PVC\nAtender primero las denuncias y emergencias en campo" },
      { parent_id: area("Operaciones de Campo"), tipo: "puesto", nombre: "Guardaparques de PVC", estado: "Vacante", modalidad: "Planta",
        funciones_exclusivas: "Ejecutar los patrullajes programados\nRegistrar ocurrencias en el reporte de patrullaje" }
    ]);
    const puesto = (nombre) => puestos.find(p => p.nombre === nombre).id;

    const procesos = await insertar("org_procesos", [
      { nombre: "Programación de patrullajes" },
      { nombre: "Reporte mensual de patrullaje" },
      { nombre: "Actualización cartográfica" },
      { nombre: "Requerimiento de bienes y servicios" },
      { nombre: "Rendición de fondos" },
      { nombre: "Atención de denuncias y emergencias" }
    ]);
    const proceso = (nombre) => procesos.find(p => p.nombre === nombre).id;

    const rac = (p, n, rol) => ({ proceso_id: proceso(p), nodo_id: n, rol });
    await insertar("org_participacion", [
      rac("Programación de patrullajes", puesto("Coordinador de Guardaparques"), "R"),
      rac("Programación de patrullajes", jefatura.id, "A"),
      rac("Programación de patrullajes", puesto("Guardaparques de PVC"), "C"),
      rac("Reporte mensual de patrullaje", puesto("Especialista en Monitoreo y SIG"), "R"),
      rac("Reporte mensual de patrullaje", jefatura.id, "A"),
      rac("Reporte mensual de patrullaje", puesto("Guardaparques de PVC"), "C"),
      rac("Actualización cartográfica", puesto("Especialista en Monitoreo y SIG"), "A"),
      rac("Actualización cartográfica", puesto("Asistente de SIG"), "R"),
      rac("Requerimiento de bienes y servicios", puesto("Especialista Administrativo"), "R"),
      rac("Requerimiento de bienes y servicios", jefatura.id, "A"),
      rac("Requerimiento de bienes y servicios", puesto("Asistente de Logística"), "C"),
      rac("Rendición de fondos", puesto("Especialista Administrativo"), "R"),
      rac("Rendición de fondos", jefatura.id, "A"),
      rac("Atención de denuncias y emergencias", puesto("Coordinador de Guardaparques"), "R"),
      rac("Atención de denuncias y emergencias", jefatura.id, "A"),
      rac("Atención de denuncias y emergencias", puesto("Guardaparques de PVC"), "C")
    ]);
  } catch (error) {
    alert("No se pudo crear la estructura base completa: " + error.message);
  }

  await cargarOrganigrama();
}

verificarSesion();