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
    userRoleSpan.textContent = "Administrador";
  } else {
    btnNuevoDoc.classList.add("hidden");
    btnNuevoPersonal.classList.add("hidden");
    btnAbrirModal.classList.add("hidden");
    btnEliminarPersonal.classList.add("hidden");
    btnNuevoEvento.classList.add("hidden");
    btnEliminarEvento.classList.add("hidden");
    btnNuevoDron.classList.add("hidden");
    userRoleSpan.textContent = "Consulta";
  }

  await Promise.all([cargarDocumentos(), cargarPersonal(), cargarCalendario(), cargarDron360()]);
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

    if (tabId === "personal" || tabId === "calendario" || tabId === "dron360") {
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
    <rect width="120" height="120" fill="#2d6a4f"/>
    <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle"
          fill="#ffffff" font-family="sans-serif" font-size="42" font-weight="bold">${iniciales}</text>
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

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap | RNTAM"
  }).addTo(mapaRntam);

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
          backgroundColor: "rgba(45, 106, 79, 0.35)",
          borderColor: "#1b4332",
          borderWidth: 2.5,
          pointBackgroundColor: "#d97706",
          pointBorderColor: "#ffffff",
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
              color: "#52606d",
              font: { size: 11, weight: "bold" }
            },
            grid: { color: "rgba(27, 67, 50, 0.18)" },
            angleLines: { color: "rgba(27, 67, 50, 0.25)" },
            pointLabels: {
              color: "#1f2933",
              font: { size: 12, weight: "600" }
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

verificarSesion();