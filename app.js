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
      mostrarOrganigramaRntam();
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
// 10. ORGANIGRAMA RNTAM — editor de diagramas en SVG nativo
//     · Lector: solo zoom y desplazamiento.
//     · Administrador: cuadros, conectores con imán, guías de alineación,
//       deshacer/rehacer y guardado (un único documento JSON en org_diagrama).
// =========================================================================
const ORGD_RELLENOS = [
  ["", "Automático"], ["transparent", "Sin relleno"],
  ["rgba(82,102,235,0.16)", "Cobalto suave"], ["#5266eb", "Cobalto"],
  ["rgba(59,149,92,0.16)", "Verde suave"], ["#3b955c", "Verde"],
  ["rgba(212,138,38,0.18)", "Ámbar suave"], ["#d48a26", "Ámbar"],
  ["rgba(209,75,75,0.15)", "Rojo suave"], ["#d14b4b", "Rojo"],
  ["rgba(135,98,207,0.16)", "Violeta suave"], ["rgba(140,140,154,0.16)", "Gris suave"],
  ["#272735", "Grafito"], ["#ffffff", "Blanco"]
];
const ORGD_COLORES = [
  ["", "Automático"], ["#5266eb", "Cobalto"], ["#3b955c", "Verde"], ["#d48a26", "Ámbar"],
  ["#d14b4b", "Rojo"], ["#8762cf", "Violeta"], ["#2f8bbf", "Celeste"], ["#8c8c9a", "Gris"],
  ["#171721", "Ónix"], ["#ffffff", "Blanco"]
];
const ORGD_FUENTES = [["inter", "Inter"], ["serif", "Serif"], ["mono", "Mono"]];
const ORGD_FAMILIAS = {
  inter: "Inter, 'Segoe UI', system-ui, sans-serif",
  serif: "Georgia, 'Times New Roman', serif",
  mono: "Consolas, 'Courier New', monospace"
};
const ORGD_TAMANOS = [11, 12, 13, 14, 16, 18, 20, 24, 28];
const ORGD_TRAZOS = [["continua", "Continua"], ["rayas", "Rayas"], ["puntos", "Puntos"]];
const ORGD_DASH = { continua: "", rayas: "8 5", puntos: "0.5 5" };
const ORGD_GROSORES = [0, 1, 1.5, 2, 3, 4];
const ORGD_RUTAS = [["ortogonal", "En ángulo"], ["recta", "Recta"]];
const ORGD_FLECHAS = [["ninguna", "Ninguna"], ["fin", "Al final"], ["inicio", "Al inicio"], ["ambas", "Ambas"]];
const ORGD_LADOS = {
  top: { eje: "v", signo: -1 }, bottom: { eje: "v", signo: 1 },
  left: { eje: "h", signo: -1 }, right: { eje: "h", signo: 1 }
};
const ORGD_IMAN = 16;      // radio del imán, en píxeles de pantalla
const ORGD_GUIA = 7;       // distancia para alinear con guías, en píxeles de pantalla
const ORGD_MIN_W = 70;
const ORGD_MIN_H = 36;

const orgdDocVacio = () => ({ version: 1, nodos: [], lineas: [] });
const orgdClonar = (o) => JSON.parse(JSON.stringify(o));

let orgdDoc = orgdDocVacio();
let orgdGuardadoJSON = JSON.stringify(orgdDoc);
let orgdDisponible = true;
let orgdActualizadoEn = null;
const orgdHist = { atras: [], adelante: [] };
const orgdSel = { nodos: new Set(), linea: null };
let orgdHerramienta = "seleccionar";
const orgdCam = { x: 0, y: 0, z: 1, ajustada: false };
let orgdGesto = null;
let orgdHoverNodo = null;
let orgdEditandoTexto = null;
let orgdGeom = new Map();          // id de línea -> puntos de su recorrido (último render)
const orgdDefLinea = { ruta: "ortogonal", estilo: "continua", color: "", grosor: 2, flecha: "ninguna" };

const orgdLienzo = document.getElementById("orgd-lienzo");
const orgdSvg = document.getElementById("orgd-svg");
const orgdCamara = document.getElementById("orgd-camara");
const orgdCapaLineas = document.getElementById("orgd-capa-lineas");
const orgdCapaNodos = document.getElementById("orgd-capa-nodos");
const orgdCapaGuias = document.getElementById("orgd-capa-guias");
const orgdCapaUI = document.getElementById("orgd-capa-ui");
const orgdToolbar = document.getElementById("orgd-toolbar");

const orgdPuedeEditar = () => esAdmin && orgdDisponible;
const orgdNodo = (id) => orgdDoc.nodos.find(n => n.id === id);
const orgdLinea = (id) => orgdDoc.lineas.find(l => l.id === id);
const orgdId = (pref) => `${pref}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const orgdHayCambios = () => JSON.stringify(orgdDoc) !== orgdGuardadoJSON;
const orgdColorValido = (c) => /^(#[0-9a-f]{6}|rgba\(\d+,\d+,\d+,(0|1|0?\.\d+)\)|transparent)$/i.test(c || "");

// ---------- Normalización del documento ----------
function orgdNormalizar(datos) {
  const doc = orgdDocVacio();
  if (!datos || typeof datos !== "object") return doc;
  const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
  doc.nodos = (Array.isArray(datos.nodos) ? datos.nodos : []).filter(n => n && n.id).map(n => ({
    id: String(n.id),
    x: num(n.x, 0), y: num(n.y, 0),
    w: Math.max(ORGD_MIN_W, num(n.w, 180)), h: Math.max(ORGD_MIN_H, num(n.h, 64)),
    texto: String(n.texto ?? ""),
    relleno: orgdColorValido(n.relleno) ? n.relleno : "",
    borde: orgdColorValido(n.borde) ? n.borde : "",
    bordeEstilo: ORGD_DASH[n.bordeEstilo] !== undefined ? n.bordeEstilo : "continua",
    bordeGrosor: num(n.bordeGrosor, 1.5),
    fuente: ORGD_FAMILIAS[n.fuente] ? n.fuente : "inter",
    tam: num(n.tam, 14),
    negrita: Boolean(n.negrita),
    colorTexto: orgdColorValido(n.colorTexto) ? n.colorTexto : ""
  }));
  const extremo = (e) => {
    if (!e || typeof e !== "object") return { tipo: "libre", x: 0, y: 0 };
    if (e.tipo === "nodo" && ORGD_LADOS[e.lado]) return { tipo: "nodo", id: String(e.id), lado: e.lado };
    if (e.tipo === "linea") return { tipo: "linea", id: String(e.id), t: Math.min(1, Math.max(0, num(e.t, 0.5))) };
    return { tipo: "libre", x: num(e.x, 0), y: num(e.y, 0) };
  };
  doc.lineas = (Array.isArray(datos.lineas) ? datos.lineas : []).filter(l => l && l.id).map(l => ({
    id: String(l.id),
    desde: extremo(l.desde),
    hasta: extremo(l.hasta),
    ruta: l.ruta === "recta" ? "recta" : "ortogonal",
    estilo: ORGD_DASH[l.estilo] !== undefined ? l.estilo : "continua",
    color: orgdColorValido(l.color) ? l.color : "",
    grosor: num(l.grosor, 2),
    flecha: ["ninguna", "fin", "inicio", "ambas"].includes(l.flecha) ? l.flecha : "ninguna"
  }));
  return doc;
}

// ---------- Geometría ----------
function orgdPuntoLado(n, lado) {
  if (lado === "top") return { x: n.x + n.w / 2, y: n.y };
  if (lado === "bottom") return { x: n.x + n.w / 2, y: n.y + n.h };
  if (lado === "left") return { x: n.x, y: n.y + n.h / 2 };
  return { x: n.x + n.w, y: n.y + n.h / 2 };
}

function orgdLongitud(pts) {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return total;
}

function orgdPuntoEn(pts, t) {
  const total = orgdLongitud(pts);
  let objetivo = total * t;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const largo = Math.hypot(b.x - a.x, b.y - a.y);
    if (objetivo <= largo || i === pts.length - 1) {
      const f = largo ? Math.min(1, objetivo / largo) : 0;
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, i };
    }
    objetivo -= largo;
  }
  return { ...pts[0], i: 1 };
}

function orgdProyectarSegmento(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const f = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return { x: a.x + dx * f, y: a.y + dy * f, f };
}

// Punto más cercano de un recorrido: devuelve t (0..1 a lo largo de todo el recorrido) y distancia
function orgdProyectar(pts, p) {
  const total = orgdLongitud(pts) || 1;
  let mejor = null, acumulado = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const largo = Math.hypot(b.x - a.x, b.y - a.y);
    const q = orgdProyectarSegmento(p, a, b);
    const d = Math.hypot(p.x - q.x, p.y - q.y);
    if (!mejor || d < mejor.d) mejor = { x: q.x, y: q.y, d, t: (acumulado + largo * q.f) / total, i };
    acumulado += largo;
  }
  return mejor;
}

// Recorrido (lista de puntos) de una conexión, resolviendo sus extremos
function orgdRuta(l, a, b) {
  if (l.ruta === "recta") return [a, b];
  let ea = a.eje, eb = b.eje;
  if (!ea && !eb) ea = eb = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) ? "h" : "v";
  else if (!ea) ea = eb;
  else if (!eb) eb = ea;
  if (ea === "v" && eb === "v") {
    if (Math.abs(a.x - b.x) < 0.5) return [a, b];
    const my = (a.y + b.y) / 2;
    return [a, { x: a.x, y: my }, { x: b.x, y: my }, b];
  }
  if (ea === "h" && eb === "h") {
    if (Math.abs(a.y - b.y) < 0.5) return [a, b];
    const mx = (a.x + b.x) / 2;
    return [a, { x: mx, y: a.y }, { x: mx, y: b.y }, b];
  }
  if (ea === "v") return [a, { x: a.x, y: b.y }, b];
  return [a, { x: b.x, y: a.y }, b];
}

function orgdResolverSimple(ext, cache, pila) {
  if (ext.tipo === "nodo") {
    const n = orgdNodo(ext.id);
    if (!n) return null;
    return { ...orgdPuntoLado(n, ext.lado), eje: ORGD_LADOS[ext.lado].eje };
  }
  if (ext.tipo === "linea") {
    const pts = orgdPuntosLinea(ext.id, cache, pila);
    if (!pts) return null;
    const p = orgdPuntoEn(pts, ext.t);
    return { x: p.x, y: p.y, eje: null, sobre: { pts, i: p.i } };
  }
  return { x: ext.x, y: ext.y, eje: null };
}

// Un extremo unido a otra línea se alinea con el otro extremo (unión en "T" limpia)
function orgdAjustarSobreLinea(p, otro) {
  if (!p.sobre) return p;
  const a = p.sobre.pts[p.sobre.i - 1], b = p.sobre.pts[p.sobre.i];
  const vertical = Math.abs(a.x - b.x) < 0.5, horizontal = Math.abs(a.y - b.y) < 0.5;
  let q = { x: p.x, y: p.y };
  if (vertical) q = { x: a.x, y: Math.min(Math.max(otro.y, Math.min(a.y, b.y)), Math.max(a.y, b.y)) };
  else if (horizontal) q = { x: Math.min(Math.max(otro.x, Math.min(a.x, b.x)), Math.max(a.x, b.x)), y: a.y };
  const eje = vertical ? "h" : horizontal ? "v" : null;
  return { x: q.x, y: q.y, eje };
}

function orgdPuntosLinea(id, cache, pila = new Set()) {
  if (cache.has(id)) return cache.get(id);
  if (pila.has(id)) return null;
  const l = orgdLinea(id);
  if (!l) return null;
  pila.add(id);
  let a = orgdResolverSimple(l.desde, cache, pila);
  let b = orgdResolverSimple(l.hasta, cache, pila);
  pila.delete(id);
  if (!a || !b) {
    cache.set(id, null);
    return null;
  }
  if (a.sobre && !b.sobre) a = orgdAjustarSobreLinea(a, b);
  else if (b.sobre) {
    if (a.sobre) a = { x: a.x, y: a.y, eje: null };
    b = orgdAjustarSobreLinea(b, a);
  }
  const pts = orgdRuta(l, a, b);
  cache.set(id, pts);
  return pts;
}

// Líneas que dependen (directa o indirectamente) de una línea: no se puede unir a ellas sin crear un ciclo
function orgdDependientes(id) {
  const res = new Set([id]);
  let cambio = true;
  while (cambio) {
    cambio = false;
    orgdDoc.lineas.forEach(l => {
      if (res.has(l.id)) return;
      if ([l.desde, l.hasta].some(e => e.tipo === "linea" && res.has(e.id))) {
        res.add(l.id);
        cambio = true;
      }
    });
  }
  return res;
}

// ---------- Colores ----------
function orgdLuminancia(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || "");
  if (!m) return null;
  const v = parseInt(m[1], 16);
  const c = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map(x => {
    x /= 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

function orgdColorTexto(n) {
  if (n.colorTexto) return n.colorTexto;
  const lum = orgdLuminancia(n.relleno);
  if (lum === null) return "var(--heading)";
  return lum < 0.4 ? "#ffffff" : "#171721";
}

// ---------- Render ----------
function orgdHtmlNodo(n) {
  const sel = orgdSel.nodos.has(n.id);
  const estiloCaja = [
    `fill:${n.relleno || "var(--surface)"}`,
    `stroke:${n.bordeGrosor > 0 ? (n.borde || "var(--border-strong)") : "transparent"}`,
    `stroke-width:${n.bordeGrosor}`,
    ORGD_DASH[n.bordeEstilo] ? `stroke-dasharray:${ORGD_DASH[n.bordeEstilo]}` : ""
  ].join(";");
  const estiloTexto = `font-family:${ORGD_FAMILIAS[n.fuente]};font-size:${n.tam}px;font-weight:${n.negrita ? 650 : 450};color:${orgdColorTexto(n)}`;
  return `
    <g class="orgd-nodo${sel ? " seleccionado" : ""}" data-nodo="${n.id}" transform="translate(${n.x} ${n.y})">
      <rect class="orgd-caja" width="${n.w}" height="${n.h}" rx="10" style="${estiloCaja}"/>
      <foreignObject width="${n.w}" height="${n.h}">
        <div xmlns="http://www.w3.org/1999/xhtml" class="orgd-texto" style="${estiloTexto}">${escaparHTML(n.texto)}</div>
      </foreignObject>
    </g>`;
}

function orgdD(pts) {
  return pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
}

function orgdRender() {
  if (orgdEditandoTexto) return;      // no reconstruir mientras se escribe
  const cache = new Map();
  const marcadores = new Map();
  const marcador = (color) => {
    const key = color ? color.replace(/[^a-z0-9]/gi, "") : "auto";
    marcadores.set(key, color || "var(--line)");
    return `url(#orgd-flecha-${key})`;
  };

  orgdCapaLineas.innerHTML = orgdDoc.lineas.map(l => {
    const pts = orgdPuntosLinea(l.id, cache);
    if (!pts) return "";
    const d = orgdD(pts);
    const estilo = `stroke:${l.color || "var(--line)"};stroke-width:${l.grosor};${ORGD_DASH[l.estilo] ? `stroke-dasharray:${ORGD_DASH[l.estilo]}` : ""}`;
    const fin = l.flecha === "fin" || l.flecha === "ambas" ? ` marker-end="${marcador(l.color)}"` : "";
    const ini = l.flecha === "inicio" || l.flecha === "ambas" ? ` marker-start="${marcador(l.color)}"` : "";
    return `
      <g class="orgd-linea${orgdSel.linea === l.id ? " seleccionada" : ""}" data-linea="${l.id}">
        <path class="orgd-hit" d="${d}"/>
        <path class="orgd-trazo" d="${d}" style="${estilo}"${ini}${fin}/>
      </g>`;
  }).join("");
  orgdGeom = cache;

  document.getElementById("orgd-defs").innerHTML = [...marcadores].map(([key, color]) => `
    <marker id="orgd-flecha-${key}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="10" markerHeight="10"
            markerUnits="userSpaceOnUse" orient="auto-start-reverse">
      <path d="M0,0 L10,5 L0,10 z" style="fill:${color}"/>
    </marker>`).join("");

  orgdCapaNodos.innerHTML = orgdDoc.nodos.map(orgdHtmlNodo).join("");
  orgdRenderUI();
  orgdActualizarBarra();
  orgdActualizarMeta();
}

// Capa de interfaz: selección, manijas, anclas del conector e imán
function orgdRenderUI(extra = "") {
  const z = orgdCam.z;
  const r = 5 / z;
  let html = "";

  orgdSel.nodos.forEach(id => {
    const n = orgdNodo(id);
    if (!n) return;
    html += `<rect class="orgd-sel-caja" x="${n.x - 4}" y="${n.y - 4}" width="${n.w + 8}" height="${n.h + 8}" rx="12"/>`;
    if (orgdPuedeEditar() && orgdSel.nodos.size === 1 && orgdHerramienta === "seleccionar") {
      html += `<rect class="orgd-manija redim" data-redim="${n.id}" x="${n.x + n.w - r}" y="${n.y + n.h - r}" width="${r * 2}" height="${r * 2}" rx="${r / 2}"/>`;
    }
  });

  if (orgdSel.linea && orgdPuedeEditar()) {
    const pts = orgdGeom.get(orgdSel.linea);
    if (pts) {
      const a = pts[0], b = pts[pts.length - 1];
      html += `<circle class="orgd-manija extremo" data-extremo="desde" cx="${a.x}" cy="${a.y}" r="${r * 1.1}"/>`;
      html += `<circle class="orgd-manija extremo" data-extremo="hasta" cx="${b.x}" cy="${b.y}" r="${r * 1.1}"/>`;
    }
  }

  if (orgdPuedeEditar() && (orgdHerramienta === "conector" || (orgdGesto && ["conectar", "extremo"].includes(orgdGesto.tipo)))) {
    orgdDoc.nodos.forEach(n => {
      if (orgdHoverNodo !== n.id && !(orgdGesto && orgdGesto.tipo !== "pan")) return;
      Object.keys(ORGD_LADOS).forEach(lado => {
        const p = orgdPuntoLado(n, lado);
        html += `<circle class="orgd-ancla" cx="${p.x}" cy="${p.y}" r="${r * 0.8}"/>`;
      });
    });
  }

  orgdCapaUI.innerHTML = html + extra;
}

function orgdActualizarMeta() {
  const n = orgdDoc.nodos.length, l = orgdDoc.lineas.length;
  let texto = `${n} ${n === 1 ? "cuadro" : "cuadros"} · ${l} ${l === 1 ? "conexión" : "conexiones"}`;
  if (orgdActualizadoEn) texto += ` · Actualizado: ${new Date(orgdActualizadoEn).toLocaleString("es-PE", { dateStyle: "medium", timeStyle: "short" })}`;
  document.getElementById("orgd-meta").textContent = texto;

  const vacio = document.getElementById("orgd-vacio");
  vacio.classList.toggle("hidden", n > 0);
  if (n === 0) {
    vacio.innerHTML = orgdPuedeEditar()
      ? `<strong>El lienzo está vacío</strong><span>Usa “+ Cuadro” para crear el primer cargo y el conector para unirlos.</span>`
      : `<strong>Aún no se ha publicado el organigrama</strong><span>Cuando el administrador lo guarde, aparecerá aquí.</span>`;
  }
}

// ---------- Cámara ----------
function orgdAplicarCamara() {
  orgdCamara.setAttribute("transform", `translate(${orgdCam.x} ${orgdCam.y}) scale(${orgdCam.z})`);
  document.getElementById("orgd-zoom").textContent = `${Math.round(orgdCam.z * 100)}%`;
}

function orgdPantallaAMundo(e) {
  const r = orgdLienzo.getBoundingClientRect();
  return { x: (e.clientX - r.left - orgdCam.x) / orgdCam.z, y: (e.clientY - r.top - orgdCam.y) / orgdCam.z };
}

function orgdLimites() {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const incluir = (x, y) => { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y); };
  orgdDoc.nodos.forEach(n => { incluir(n.x, n.y); incluir(n.x + n.w, n.y + n.h); });
  orgdGeom.forEach(pts => (pts || []).forEach(p => incluir(p.x, p.y)));
  return minX === Infinity ? null : { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

function orgdAjustar() {
  const vw = orgdLienzo.clientWidth, vh = orgdLienzo.clientHeight;
  if (!vw || !vh) return;
  const l = orgdLimites();
  if (!l) {
    orgdCam.z = 1;
    orgdCam.x = vw / 2;
    orgdCam.y = vh / 3;
  } else {
    const pad = 48;
    const z = Math.min(Math.max(Math.min((vw - pad * 2) / Math.max(l.w, 1), (vh - pad * 2) / Math.max(l.h, 1), 1.25), 0.15), 3);
    orgdCam.z = z;
    orgdCam.x = (vw - l.w * z) / 2 - l.x * z;
    orgdCam.y = (vh - l.h * z) / 2 - l.y * z;
  }
  orgdCam.ajustada = true;
  orgdAplicarCamara();
  orgdRenderUI();
}

function orgdZoom(factor, cx, cy) {
  const z = Math.min(Math.max(orgdCam.z * factor, 0.15), 3);
  if (cx === undefined) { cx = orgdLienzo.clientWidth / 2; cy = orgdLienzo.clientHeight / 2; }
  orgdCam.x = cx - (cx - orgdCam.x) * (z / orgdCam.z);
  orgdCam.y = cy - (cy - orgdCam.y) * (z / orgdCam.z);
  orgdCam.z = z;
  orgdAplicarCamara();
  orgdRenderUI();
}

document.getElementById("orgd-zoom-mas").addEventListener("click", () => orgdZoom(1.2));
document.getElementById("orgd-zoom-menos").addEventListener("click", () => orgdZoom(1 / 1.2));
document.getElementById("orgd-ajustar").addEventListener("click", orgdAjustar);

orgdLienzo.addEventListener("wheel", (e) => {
  e.preventDefault();
  if (e.ctrlKey || e.metaKey) {
    const r = orgdLienzo.getBoundingClientRect();
    orgdZoom(Math.exp(-e.deltaY * 0.0018), e.clientX - r.left, e.clientY - r.top);
  } else {
    orgdCam.x -= e.deltaX;
    orgdCam.y -= e.deltaY;
    orgdAplicarCamara();
  }
}, { passive: false });

// ---------- Historial (deshacer / rehacer) ----------
function orgdRegistrar(antes) {
  if (antes === JSON.stringify(orgdDoc)) return;
  orgdHist.atras.push(antes);
  if (orgdHist.atras.length > 100) orgdHist.atras.shift();
  orgdHist.adelante.length = 0;
}

function orgdCambiar(fn) {
  orgdCerrarEdicion();
  const antes = JSON.stringify(orgdDoc);
  fn();
  orgdRegistrar(antes);
  orgdRender();
}

function orgdLimpiarSeleccionInvalida() {
  orgdSel.nodos.forEach(id => { if (!orgdNodo(id)) orgdSel.nodos.delete(id); });
  if (orgdSel.linea && !orgdLinea(orgdSel.linea)) orgdSel.linea = null;
}

function orgdDeshacer() {
  orgdCerrarEdicion();
  if (!orgdHist.atras.length) return;
  orgdHist.adelante.push(JSON.stringify(orgdDoc));
  orgdDoc = JSON.parse(orgdHist.atras.pop());
  orgdLimpiarSeleccionInvalida();
  orgdRender();
}

function orgdRehacer() {
  orgdCerrarEdicion();
  if (!orgdHist.adelante.length) return;
  orgdHist.atras.push(JSON.stringify(orgdDoc));
  orgdDoc = JSON.parse(orgdHist.adelante.pop());
  orgdLimpiarSeleccionInvalida();
  orgdRender();
}

// ---------- Barra de herramientas ----------
function orgdLlenarSelect(sel, opciones) {
  sel.innerHTML = opciones.map(([v, t]) => `<option value="${v}">${t}</option>`).join("");
}

(function orgdPrepararBarra() {
  const q = (prop) => orgdToolbar.querySelector(`[data-prop="${prop}"]`);
  orgdLlenarSelect(q("relleno"), ORGD_RELLENOS);
  orgdLlenarSelect(q("borde"), ORGD_COLORES);
  orgdLlenarSelect(q("bordeEstilo"), ORGD_TRAZOS);
  orgdLlenarSelect(q("bordeGrosor"), ORGD_GROSORES.map(g => [g, g === 0 ? "Sin borde" : `${g} px`]));
  orgdLlenarSelect(q("fuente"), ORGD_FUENTES);
  orgdLlenarSelect(q("tam"), ORGD_TAMANOS.map(t => [t, `${t} px`]));
  orgdLlenarSelect(q("colorTexto"), ORGD_COLORES);
  orgdLlenarSelect(q("ruta"), ORGD_RUTAS);
  orgdLlenarSelect(q("estilo"), ORGD_TRAZOS);
  orgdLlenarSelect(q("color"), ORGD_COLORES);
  orgdLlenarSelect(q("grosor"), ORGD_GROSORES.filter(g => g > 0).map(g => [g, `${g} px`]));
  orgdLlenarSelect(q("flecha"), ORGD_FLECHAS);
})();

function orgdActualizarBarra() {
  const editable = orgdPuedeEditar();
  orgdToolbar.classList.toggle("hidden", !editable);
  orgdLienzo.classList.toggle("editable", editable && orgdHerramienta === "seleccionar");
  orgdLienzo.classList.toggle("modo-conector", editable && orgdHerramienta === "conector");

  const aviso = document.getElementById("orgd-aviso");
  aviso.classList.toggle("hidden", !(esAdmin && !orgdDisponible));
  aviso.innerHTML = `Para editar y guardar el organigrama, ejecuta <code>supabase/organigrama_rntam.sql</code> en el SQL Editor de Supabase.`;
  if (!editable) return;

  orgdToolbar.querySelectorAll("[data-herramienta]").forEach(b =>
    b.classList.toggle("activo", b.dataset.herramienta === orgdHerramienta));

  const nodos = [...orgdSel.nodos].map(orgdNodo).filter(Boolean);
  const linea = orgdSel.linea ? orgdLinea(orgdSel.linea) : null;
  const verNodo = nodos.length > 0;
  const verLinea = Boolean(linea) || (!verNodo && orgdHerramienta === "conector");
  document.getElementById("orgd-props-nodo").classList.toggle("hidden", !verNodo);
  document.getElementById("orgd-props-linea").classList.toggle("hidden", !verLinea);
  document.getElementById("orgd-pista").classList.toggle("hidden", verNodo || verLinea);

  const fijar = (grupo, obj) => grupo.querySelectorAll("[data-prop]").forEach(sel => {
    sel.value = String(obj[sel.dataset.prop] ?? "");
  });
  if (verNodo) {
    fijar(document.getElementById("orgd-props-nodo"), nodos[0]);
    orgdToolbar.querySelector("[data-prop-toggle='negrita']").classList.toggle("activo", nodos.every(n => n.negrita));
  }
  if (verLinea) fijar(document.getElementById("orgd-props-linea"), linea || orgdDefLinea);

  document.getElementById("orgd-deshacer").disabled = orgdHist.atras.length === 0;
  document.getElementById("orgd-rehacer").disabled = orgdHist.adelante.length === 0;
  document.getElementById("orgd-eliminar").disabled = !verNodo && !linea;
  const cambios = orgdHayCambios();
  const estado = document.getElementById("orgd-estado");
  estado.textContent = cambios ? "Cambios sin guardar" : "Guardado";
  estado.classList.toggle("pendiente", cambios);
  document.getElementById("orgd-guardar").disabled = !cambios;
}

function orgdUsarHerramienta(h) {
  orgdCerrarEdicion();
  orgdHerramienta = h;
  orgdHoverNodo = null;
  orgdRender();
}

orgdToolbar.addEventListener("click", (e) => {
  const herramienta = e.target.closest("[data-herramienta]");
  if (herramienta) {
    orgdUsarHerramienta(herramienta.dataset.herramienta);
    return;
  }
  const toggle = e.target.closest("[data-prop-toggle]");
  if (toggle && orgdSel.nodos.size) {
    const prop = toggle.dataset.propToggle;
    const valor = ![...orgdSel.nodos].map(orgdNodo).every(n => n && n[prop]);
    orgdCambiar(() => orgdSel.nodos.forEach(id => { const n = orgdNodo(id); if (n) n[prop] = valor; }));
  }
});

orgdToolbar.addEventListener("change", (e) => {
  const prop = e.target.dataset.prop;
  if (!prop || !orgdPuedeEditar()) return;
  const numericas = ["bordeGrosor", "tam", "grosor"];
  const valor = numericas.includes(prop) ? Number(e.target.value) : e.target.value;

  if (e.target.closest("#orgd-props-nodo")) {
    orgdCambiar(() => orgdSel.nodos.forEach(id => { const n = orgdNodo(id); if (n) n[prop] = valor; }));
  } else if (orgdSel.linea) {
    orgdCambiar(() => { const l = orgdLinea(orgdSel.linea); if (l) l[prop] = valor; });
    orgdDefLinea[prop] = valor;     // la próxima conexión hereda el último estilo usado
  } else {
    orgdDefLinea[prop] = valor;
  }
});

// ---------- Operaciones ----------
function orgdAgregarCuadro() {
  if (!orgdPuedeEditar()) return;
  orgdCerrarEdicion();
  const vw = orgdLienzo.clientWidth, vh = orgdLienzo.clientHeight;
  const c = { x: (vw / 2 - orgdCam.x) / orgdCam.z, y: (vh / 2 - orgdCam.y) / orgdCam.z };
  const base = orgdSel.nodos.size ? orgdNodo([...orgdSel.nodos][0]) : null;
  const n = {
    id: orgdId("n"),
    x: Math.round(c.x - 90), y: Math.round(c.y - 32), w: base?.w || 180, h: base?.h || 64,
    texto: "Nuevo cargo",
    relleno: base?.relleno ?? "", borde: base?.borde ?? "", bordeEstilo: base?.bordeEstilo || "continua",
    bordeGrosor: base?.bordeGrosor ?? 1.5, fuente: base?.fuente || "inter", tam: base?.tam || 14,
    negrita: base?.negrita || false, colorTexto: base?.colorTexto ?? ""
  };
  // Evita apilar cuadros exactamente encima de otros
  while (orgdDoc.nodos.some(o => Math.abs(o.x - n.x) < 8 && Math.abs(o.y - n.y) < 8)) { n.x += 24; n.y += 24; }
  orgdHerramienta = "seleccionar";
  orgdCambiar(() => orgdDoc.nodos.push(n));
  orgdSel.nodos = new Set([n.id]);
  orgdSel.linea = null;
  if (orgdDoc.nodos.length === 1) orgdAjustar();
  orgdRender();
  orgdEditarTexto(n.id);
}

function orgdEliminarSeleccion() {
  orgdCerrarEdicion();
  if (!orgdPuedeEditar() || (!orgdSel.nodos.size && !orgdSel.linea)) return;
  orgdCambiar(() => {
    const nodos = new Set(orgdSel.nodos);
    const lineas = new Set(orgdSel.linea ? [orgdSel.linea] : []);
    // Las conexiones de un cuadro eliminado también se eliminan
    orgdDoc.lineas.forEach(l => {
      if ([l.desde, l.hasta].some(e => e.tipo === "nodo" && nodos.has(e.id))) lineas.add(l.id);
    });
    // Las líneas unidas a una línea eliminada conservan su posición como extremo libre
    const geom = orgdGeom;
    orgdDoc.lineas.forEach(l => {
      if (lineas.has(l.id)) return;
      ["desde", "hasta"].forEach((k, idx) => {
        const e = l[k];
        if (e.tipo === "linea" && lineas.has(e.id)) {
          const pts = geom.get(l.id);
          const p = pts ? pts[idx === 0 ? 0 : pts.length - 1] : { x: 0, y: 0 };
          l[k] = { tipo: "libre", x: p.x, y: p.y };
        }
      });
    });
    orgdDoc.nodos = orgdDoc.nodos.filter(n => !nodos.has(n.id));
    orgdDoc.lineas = orgdDoc.lineas.filter(l => !lineas.has(l.id));
  });
  orgdSel.nodos.clear();
  orgdSel.linea = null;
  orgdRender();
}

document.getElementById("orgd-agregar").addEventListener("click", orgdAgregarCuadro);
document.getElementById("orgd-deshacer").addEventListener("click", orgdDeshacer);
document.getElementById("orgd-rehacer").addEventListener("click", orgdRehacer);
document.getElementById("orgd-eliminar").addEventListener("click", orgdEliminarSeleccion);

document.getElementById("orgd-limpiar").addEventListener("click", () => {
  if (!orgdPuedeEditar() || (orgdDoc.nodos.length === 0 && orgdDoc.lineas.length === 0)) return;
  if (!confirm("¿Borrar todo el diagrama y empezar de cero?\n\nPodrás deshacerlo con Ctrl+Z mientras no salgas de la página. El cambio no se publica hasta que pulses Guardar.")) return;
  orgdCambiar(() => { orgdDoc.nodos = []; orgdDoc.lineas = []; });
  orgdSel.nodos.clear();
  orgdSel.linea = null;
  orgdRender();
});

document.getElementById("orgd-guardar").addEventListener("click", orgdGuardar);

async function orgdGuardar() {
  orgdCerrarEdicion();
  if (!orgdPuedeEditar() || !orgdHayCambios()) return;
  const btn = document.getElementById("orgd-guardar");
  btn.disabled = true;
  btn.textContent = "Guardando…";
  const ahora = new Date().toISOString();
  const { error } = await db.from("org_diagrama").upsert({ id: 1, datos: orgdDoc, actualizado_en: ahora });
  btn.textContent = "Guardar";
  if (error) {
    alert("No se pudo guardar el organigrama: " + error.message);
    orgdActualizarBarra();
    return;
  }
  orgdGuardadoJSON = JSON.stringify(orgdDoc);
  orgdActualizadoEn = ahora;
  orgdRender();
}

window.addEventListener("beforeunload", (e) => {
  if (orgdPuedeEditar() && orgdHayCambios()) {
    e.preventDefault();
    e.returnValue = "";
  }
});

// ---------- Edición de texto (doble clic) ----------
// Cierra (y guarda) la edición de texto en curso antes de cualquier otra acción
function orgdCerrarEdicion() {
  if (orgdEditandoTexto) orgdEditandoTexto.terminar(true);
}

function orgdEditarTexto(id) {
  if (!orgdPuedeEditar()) return;
  const div = orgdCapaNodos.querySelector(`[data-nodo="${id}"] .orgd-texto`);
  if (!div) return;
  orgdEditandoTexto = { id, antes: JSON.stringify(orgdDoc), terminar: (g) => terminar(g) };
  div.contentEditable = "true";
  div.focus();
  const rango = document.createRange();
  rango.selectNodeContents(div);
  const s = window.getSelection();
  s.removeAllRanges();
  s.addRange(rango);

  const terminar = (guardar) => {
    if (!orgdEditandoTexto) return;
    div.removeEventListener("blur", alSalir);
    div.removeEventListener("keydown", alTeclear);
    div.contentEditable = "false";
    const n = orgdNodo(id);
    const { antes } = orgdEditandoTexto;
    orgdEditandoTexto = null;
    if (n && guardar) {
      n.texto = div.innerText.replace(/\n{3,}/g, "\n\n").trim();
      orgdRegistrar(antes);
    }
    orgdRender();
  };
  const alSalir = () => terminar(true);
  const alTeclear = (ev) => {
    ev.stopPropagation();
    if (ev.key === "Escape") { ev.preventDefault(); div.removeEventListener("blur", alSalir); terminar(false); }
    if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); div.blur(); }
  };
  div.addEventListener("blur", alSalir);
  div.addEventListener("keydown", alTeclear);
}

orgdLienzo.addEventListener("dblclick", (e) => {
  const g = e.target.closest("[data-nodo]");
  if (g && orgdPuedeEditar()) {
    orgdSel.nodos = new Set([g.dataset.nodo]);
    orgdSel.linea = null;
    orgdHerramienta = "seleccionar";
    orgdRender();
    orgdEditarTexto(g.dataset.nodo);
  }
});

// ---------- Imán de conexiones ----------
// Busca el punto de anclaje más cercano: medio de un lado de cuadro, una línea o el interior de un cuadro
function orgdBuscarIman(p, opciones = {}) {
  const radio = ORGD_IMAN / orgdCam.z;
  let mejor = null;

  orgdDoc.nodos.forEach(n => {
    Object.keys(ORGD_LADOS).forEach(lado => {
      const q = orgdPuntoLado(n, lado);
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d <= radio * 1.4 && (!mejor || d < mejor.d)) mejor = { d, x: q.x, y: q.y, ext: { tipo: "nodo", id: n.id, lado } };
    });
  });
  if (mejor) return mejor;

  const excluidas = opciones.excluirLinea ? orgdDependientes(opciones.excluirLinea) : new Set();
  orgdGeom.forEach((pts, id) => {
    if (!pts || excluidas.has(id)) return;
    const q = orgdProyectar(pts, p);
    if (q && q.d <= radio && (!mejor || q.d < mejor.d)) mejor = { d: q.d, x: q.x, y: q.y, ext: { tipo: "linea", id, t: q.t } };
  });
  if (mejor) return mejor;

  // Dentro de un cuadro: el lado más cercano al puntero
  const dentro = [...orgdDoc.nodos].reverse().find(n => p.x >= n.x && p.x <= n.x + n.w && p.y >= n.y && p.y <= n.y + n.h);
  if (dentro) {
    let lado = null, dmin = Infinity;
    Object.keys(ORGD_LADOS).forEach(l => {
      const q = orgdPuntoLado(dentro, l);
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d < dmin) { dmin = d; lado = l; }
    });
    const q = orgdPuntoLado(dentro, lado);
    return { d: dmin, x: q.x, y: q.y, ext: { tipo: "nodo", id: dentro.id, lado } };
  }
  return null;
}

function orgdVistaPrevia(desde, hasta, iman) {
  const cache = new Map();
  const temp = { id: "__previa", desde, hasta, ruta: orgdGesto?.ruta || orgdDefLinea.ruta };
  orgdDoc.lineas.push(temp);
  const pts = orgdPuntosLinea("__previa", cache);
  orgdDoc.lineas.pop();
  let extra = pts ? `<path class="orgd-previa" d="${orgdD(pts)}"/>` : "";
  if (iman) extra += `<circle class="orgd-iman" cx="${iman.x}" cy="${iman.y}" r="${7 / orgdCam.z}"/>`;
  orgdRenderUI(extra);
}

// ---------- Guías de alineación ----------
function orgdGuias(caja, excluir) {
  const umbral = ORGD_GUIA / orgdCam.z;
  const xs = [caja.x, caja.x + caja.w / 2, caja.x + caja.w];
  const ys = [caja.y, caja.y + caja.h / 2, caja.y + caja.h];
  let mx = null, my = null;
  orgdDoc.nodos.forEach(o => {
    if (excluir.has(o.id)) return;
    const oxs = [o.x, o.x + o.w / 2, o.x + o.w];
    const oys = [o.y, o.y + o.h / 2, o.y + o.h];
    xs.forEach(x => oxs.forEach(ox => {
      const d = Math.abs(x - ox);
      if (d <= umbral && (!mx || d < mx.d)) mx = { d, delta: ox - x, x: ox, o };
    }));
    ys.forEach(y => oys.forEach(oy => {
      const d = Math.abs(y - oy);
      if (d <= umbral && (!my || d < my.d)) my = { d, delta: oy - y, y: oy, o };
    }));
  });
  return { mx, my };
}

function orgdDibujarGuias(caja, { mx, my }) {
  let html = "";
  if (mx) {
    const y1 = Math.min(caja.y, mx.o.y) - 12, y2 = Math.max(caja.y + caja.h, mx.o.y + mx.o.h) + 12;
    html += `<line class="orgd-guia" x1="${mx.x}" y1="${y1}" x2="${mx.x}" y2="${y2}"/>`;
  }
  if (my) {
    const x1 = Math.min(caja.x, my.o.x) - 12, x2 = Math.max(caja.x + caja.w, my.o.x + my.o.w) + 12;
    html += `<line class="orgd-guia" x1="${x1}" y1="${my.y}" x2="${x2}" y2="${my.y}"/>`;
  }
  orgdCapaGuias.innerHTML = html;
}

// ---------- Puntero: seleccionar, mover, redimensionar, conectar y desplazar ----------
orgdLienzo.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || e.target.closest("[contenteditable='true']")) return;
  orgdCerrarEdicion();
  orgdLienzo.focus({ preventScroll: true });
  const p = orgdPantallaAMundo(e);
  const editable = orgdPuedeEditar();
  const base = { sx: e.clientX, sy: e.clientY, p0: p, movido: false, pointerId: e.pointerId, antes: JSON.stringify(orgdDoc) };

  const redim = e.target.closest("[data-redim]");
  const extremo = e.target.closest("[data-extremo]");
  const nodoEl = e.target.closest("[data-nodo]");
  const lineaEl = e.target.closest("[data-linea]");

  if (editable && redim) {
    const n = orgdNodo(redim.dataset.redim);
    orgdGesto = { ...base, tipo: "redim", id: n.id, w0: n.w, h0: n.h };
  } else if (editable && extremo && orgdSel.linea) {
    orgdGesto = { ...base, tipo: "extremo", id: orgdSel.linea, cual: extremo.dataset.extremo };
  } else if (editable && orgdHerramienta === "conector" && (nodoEl || lineaEl)) {
    const iman = orgdBuscarIman(p);
    const desde = iman ? iman.ext : { tipo: "libre", x: p.x, y: p.y };
    orgdGesto = { ...base, tipo: "conectar", desde, ruta: orgdDefLinea.ruta };
  } else if (editable && orgdHerramienta === "conector") {
    orgdGesto = { ...base, tipo: "conectar", desde: { tipo: "libre", x: p.x, y: p.y }, ruta: orgdDefLinea.ruta };
  } else if (editable && nodoEl) {
    const id = nodoEl.dataset.nodo;
    if (e.shiftKey) {
      if (orgdSel.nodos.has(id)) orgdSel.nodos.delete(id); else orgdSel.nodos.add(id);
    } else if (!orgdSel.nodos.has(id)) {
      orgdSel.nodos = new Set([id]);
    }
    orgdSel.linea = null;
    const inicio = new Map([...orgdSel.nodos].map(x => { const n = orgdNodo(x); return [x, { x: n.x, y: n.y }]; }));
    orgdGesto = { ...base, tipo: "mover", principal: id, inicio };
    orgdRender();
  } else if (editable && lineaEl) {
    orgdSel.linea = lineaEl.dataset.linea;
    orgdSel.nodos.clear();
    orgdRender();
    orgdGesto = null;
  } else {
    if (editable && !e.shiftKey && (orgdSel.nodos.size || orgdSel.linea)) {
      orgdSel.nodos.clear();
      orgdSel.linea = null;
      orgdRender();
    }
    orgdGesto = { ...base, tipo: "pan", cx: orgdCam.x, cy: orgdCam.y };
  }
});

orgdLienzo.addEventListener("pointermove", (e) => {
  const p = orgdPantallaAMundo(e);

  if (!orgdGesto) {
    // Con el conector activo se muestran las anclas del cuadro bajo el puntero
    if (orgdPuedeEditar() && orgdHerramienta === "conector") {
      const g = e.target.closest("[data-nodo]");
      const id = g ? g.dataset.nodo : null;
      if (id !== orgdHoverNodo) { orgdHoverNodo = id; orgdRenderUI(); }
    }
    return;
  }
  if (e.pointerId !== orgdGesto.pointerId) return;
  const dxp = e.clientX - orgdGesto.sx, dyp = e.clientY - orgdGesto.sy;
  if (!orgdGesto.movido) {
    if (Math.hypot(dxp, dyp) < 3) return;
    orgdGesto.movido = true;
    orgdLienzo.setPointerCapture(e.pointerId);
    if (orgdGesto.tipo === "pan") orgdLienzo.classList.add("desplazando");
  }

  const g = orgdGesto;
  if (g.tipo === "pan") {
    orgdCam.x = g.cx + dxp;
    orgdCam.y = g.cy + dyp;
    orgdAplicarCamara();
    return;
  }

  if (g.tipo === "mover") {
    let dx = p.x - g.p0.x, dy = p.y - g.p0.y;
    const principal = orgdNodo(g.principal);
    const ini = g.inicio.get(g.principal);
    let guias = { mx: null, my: null };
    if (!e.altKey) {
      guias = orgdGuias({ x: ini.x + dx, y: ini.y + dy, w: principal.w, h: principal.h }, orgdSel.nodos);
      if (guias.mx) dx += guias.mx.delta;
      if (guias.my) dy += guias.my.delta;
    }
    g.inicio.forEach((pos, id) => {
      const n = orgdNodo(id);
      if (n) { n.x = Math.round(pos.x + dx); n.y = Math.round(pos.y + dy); }
    });
    orgdRender();
    orgdDibujarGuias({ x: principal.x, y: principal.y, w: principal.w, h: principal.h }, guias);
    return;
  }

  if (g.tipo === "redim") {
    const n = orgdNodo(g.id);
    n.w = Math.max(ORGD_MIN_W, Math.round(g.w0 + (p.x - g.p0.x)));
    n.h = Math.max(ORGD_MIN_H, Math.round(g.h0 + (p.y - g.p0.y)));
    orgdRender();
    return;
  }

  if (g.tipo === "conectar") {
    const iman = orgdBuscarIman(p);
    g.hasta = iman ? iman.ext : { tipo: "libre", x: p.x, y: p.y };
    orgdVistaPrevia(g.desde, g.hasta, iman);
    return;
  }

  if (g.tipo === "extremo") {
    const l = orgdLinea(g.id);
    const iman = orgdBuscarIman(p, { excluirLinea: g.id });
    l[g.cual] = iman ? iman.ext : { tipo: "libre", x: p.x, y: p.y };
    orgdRender();
    if (iman) orgdRenderUI(`<circle class="orgd-iman" cx="${iman.x}" cy="${iman.y}" r="${7 / orgdCam.z}"/>`);
  }
});

function orgdFinGesto(e) {
  const g = orgdGesto;
  if (!g || e.pointerId !== g.pointerId) return;
  orgdGesto = null;
  orgdLienzo.classList.remove("desplazando");
  orgdCapaGuias.innerHTML = "";

  if (g.tipo === "conectar") {
    if (g.movido) {
      const pf = orgdPantallaAMundo(e);
      const iman = orgdBuscarIman(pf);
      g.hasta = iman ? iman.ext : { tipo: "libre", x: pf.x, y: pf.y };
    }
    const fin = g.hasta;
    const mismo = fin && fin.tipo === "nodo" && g.desde.tipo === "nodo" && fin.id === g.desde.id;
    if (g.movido && fin && !mismo && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) > 8) {
      const l = { id: orgdId("l"), desde: g.desde, hasta: fin, ...orgdClonar(orgdDefLinea) };
      orgdDoc.lineas.push(l);
      orgdRegistrar(g.antes);
      orgdSel.linea = l.id;
      orgdSel.nodos.clear();
    }
    orgdRender();
    return;
  }
  if (g.tipo === "extremo" && g.movido) {
    const pf = orgdPantallaAMundo(e);
    const iman = orgdBuscarIman(pf, { excluirLinea: g.id });
    const l = orgdLinea(g.id);
    if (l) l[g.cual] = iman ? iman.ext : { tipo: "libre", x: pf.x, y: pf.y };
  }
  if (["mover", "redim", "extremo"].includes(g.tipo)) {
    if (g.movido) orgdRegistrar(g.antes);
    orgdRender();
  }
}
orgdLienzo.addEventListener("pointerup", orgdFinGesto);
orgdLienzo.addEventListener("pointercancel", orgdFinGesto);
orgdLienzo.addEventListener("pointerleave", () => {
  if (!orgdGesto && orgdHoverNodo) { orgdHoverNodo = null; orgdRenderUI(); }
});

// ---------- Teclado ----------
document.addEventListener("keydown", (e) => {
  if (!document.getElementById("organigrama").classList.contains("active") || !orgdPuedeEditar()) return;
  if (orgdEditandoTexto || e.target.closest("input, select, textarea, [contenteditable='true']")) return;
  if (!document.getElementById("app-screen") || document.querySelector(".modal-backdrop:not(.hidden)")) return;
  const ctrl = e.ctrlKey || e.metaKey;
  const tecla = e.key.toLowerCase();

  if (ctrl && tecla === "z" && !e.shiftKey) { e.preventDefault(); orgdDeshacer(); return; }
  if (ctrl && (tecla === "y" || (tecla === "z" && e.shiftKey))) { e.preventDefault(); orgdRehacer(); return; }
  if (ctrl && tecla === "s") { e.preventDefault(); orgdGuardar(); return; }
  if (ctrl) return;

  if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); orgdEliminarSeleccion(); return; }
  if (e.key === "Escape") {
    orgdSel.nodos.clear();
    orgdSel.linea = null;
    orgdUsarHerramienta("seleccionar");
    return;
  }
  if (tecla === "v") { orgdUsarHerramienta("seleccionar"); return; }
  if (tecla === "c") { orgdUsarHerramienta("conector"); return; }
  if (tecla === "n") { e.preventDefault(); orgdAgregarCuadro(); return; }
  if (e.key === "Enter" && orgdSel.nodos.size === 1) { e.preventDefault(); orgdEditarTexto([...orgdSel.nodos][0]); return; }

  const flechas = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (flechas[e.key] && orgdSel.nodos.size) {
    e.preventDefault();
    const paso = e.shiftKey ? 10 : 1;
    const [dx, dy] = flechas[e.key];
    orgdCambiar(() => orgdSel.nodos.forEach(id => { const n = orgdNodo(id); if (n) { n.x += dx * paso; n.y += dy * paso; } }));
  }
});

// ---------- Carga y visualización ----------
async function cargarOrganigrama() {
  const { data, error } = await db.from("org_diagrama").select("datos, actualizado_en").eq("id", 1).maybeSingle();
  orgdDisponible = !error;
  if (error) console.warn("Organigrama RNTAM:", error.message);
  orgdDoc = orgdNormalizar(data?.datos);
  orgdGuardadoJSON = JSON.stringify(orgdDoc);
  orgdActualizadoEn = data?.actualizado_en || null;
  orgdHist.atras.length = 0;
  orgdHist.adelante.length = 0;
  orgdSel.nodos.clear();
  orgdSel.linea = null;
  orgdHerramienta = "seleccionar";
  orgdEditandoTexto = null;
  orgdCam.ajustada = false;
  mostrarOrganigramaRntam();
}

function mostrarOrganigramaRntam() {
  if (!esAdmin) {
    orgdSel.nodos.clear();
    orgdSel.linea = null;
    orgdHerramienta = "seleccionar";
  }
  orgdRender();
  if (!orgdCam.ajustada && orgdLienzo.clientWidth) orgdAjustar();
  else orgdAplicarCamara();
}

verificarSesion();