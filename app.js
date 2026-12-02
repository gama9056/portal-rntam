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
const navRegistrar = document.getElementById("nav-registrar");
const mainContainer = document.getElementById("main-container");

// Elementos de Documentos
const listaDocs = document.getElementById("lista-docs");
const buscador = document.getElementById("buscador");
const metricDocs = document.getElementById("metric-docs");

// Elementos de Personal
const btnNuevoPersonal = document.getElementById("btn-nuevo-personal");
const filtroPvcSelect = document.getElementById("filtro-pvc");
const filtroModalidadSelect = document.getElementById("filtro-modalidad");
const buscadorPersonal = document.getElementById("buscador-personal");

// Modales de Personal
const modalPerfil = document.getElementById("modal-perfil-personal");
const modalEditar = document.getElementById("modal-editar-personal");
const btnAbrirModal = document.getElementById("btn-abrir-modal");
const btnEliminarPersonal = document.getElementById("btn-eliminar-personal");

let documentosCache = [];
let personalCache = [];
let esAdmin = false;
let personaActiva = null;
let radarChart = null;
let mapaRntam = null;
let marcadoresMapa = [];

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
    navRegistrar.classList.remove("hidden");
    btnNuevoPersonal.classList.remove("hidden");
    btnAbrirModal.classList.remove("hidden");
    btnEliminarPersonal.classList.remove("hidden");
    userRoleSpan.textContent = "Administrador";
  } else {
    navRegistrar.classList.add("hidden");
    btnNuevoPersonal.classList.add("hidden");
    btnAbrirModal.classList.add("hidden");
    btnEliminarPersonal.classList.add("hidden");
    userRoleSpan.textContent = "Consulta";
  }

  await Promise.all([cargarDocumentos(), cargarPersonal()]);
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

    if (tabId === "personal") {
      mainContainer.classList.add("wide-mode");
      inicializarMapaSiNoExiste();
      setTimeout(() => {
        if (mapaRntam) {
          mapaRntam.invalidateSize();
          ajustarEncuadreMapa();
        }
      }, 80);
    } else {
      mainContainer.classList.remove("wide-mode");
    }
  });
});

// =========================================================================
// 4. MÓDULO DOCUMENTOS
// =========================================================================
async function cargarDocumentos() {
  const { data, error } = await db
    .from("documentos")
    .select("*")
    .order("creado_en", { ascending: false });

  if (error) {
    console.error("Error al cargar documentos:", error);
    return;
  }

  documentosCache = data;
  metricDocs.textContent = data.length;
  renderizarDocs(buscador.value);
}

function escaparAtributo(texto) {
  return String(texto).replace(/"/g, "&quot;");
}

function renderizarDocs(filtro = "") {
  listaDocs.innerHTML = "";
  const texto = filtro.toLowerCase();

  const filtrados = documentosCache.filter(doc =>
    doc.titulo.toLowerCase().includes(texto) ||
    doc.sector.toLowerCase().includes(texto) ||
    doc.responsable.toLowerCase().includes(texto)
  );

  if (filtrados.length === 0) {
    listaDocs.innerHTML = `<li class="doc-item"><small>No hay documentos registrados aún.</small></li>`;
    return;
  }

  filtrados.forEach(doc => {
    const li = document.createElement("li");
    li.className = "doc-item";

    const botonEnlace = doc.enlace
      ? `<a href="${doc.enlace}" target="_blank" class="doc-link">Abrir enlace</a>`
      : "";

    const botonEliminar = esAdmin
      ? `<button class="btn-delete" data-id="${doc.id}" data-titulo="${escaparAtributo(doc.titulo)}">Eliminar</button>`
      : "";

    li.innerHTML = `
      <div>
        <strong>${doc.titulo}</strong><br>
        <small>Sector: ${doc.sector} | Responsable: ${doc.responsable}</small>
      </div>
      <div class="doc-actions">
        ${botonEnlace}
        ${botonEliminar}
      </div>
    `;
    listaDocs.appendChild(li);
  });
}

buscador.addEventListener("input", e => renderizarDocs(e.target.value));

listaDocs.addEventListener("click", async (e) => {
  if (!e.target.classList.contains("btn-delete") || !esAdmin) return;

  const id = e.target.dataset.id;
  const titulo = e.target.dataset.titulo;

  if (!confirm(`¿Seguro que deseas eliminar "${titulo}"?`)) return;

  const { error } = await db.from("documentos").delete().eq("id", id);
  if (error) {
    alert("No se pudo eliminar: " + error.message);
  } else {
    await cargarDocumentos();
  }
});

document.getElementById("form-doc").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!esAdmin) return;

  const nuevoDoc = {
    titulo: document.getElementById("titulo").value,
    sector: document.getElementById("sector").value,
    responsable: document.getElementById("responsable").value,
    enlace: document.getElementById("enlace").value || null
  };

  const { error } = await db.from("documentos").insert([nuevoDoc]);
  if (error) {
    alert("Error al guardar: " + error.message);
  } else {
    e.target.reset();
    await cargarDocumentos();
    alert("¡Documento guardado en el portal!");
  }
});

// =========================================================================
// 5. MÓDULO PERSONAL RNTAM (ROSTER, MAPA 11 PUNTOS, ESTADÍSTICAS Y MODALES)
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
        plugins: {
          legend: { display: false }
        },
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
  renderizarRosterYStats();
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

  // Actualizar etiqueta de estado del filtro
  const etiquetaPvc = pvcFiltro ? formatearNombreUbicacion(pvcFiltro) : "Todos los sectores";
  document.getElementById("filtro-activo-texto").textContent =
    `Mostrando: ${etiquetaPvc} (${filtrados.length} ${filtrados.length === 1 ? "persona" : "personas"})`;

  // 1. Pintar cuadrícula de avatares (solo personajes)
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

  // 2. Actualizar estadísticas generales (se recalculan según el filtro activo)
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

  // 3. Actualizar desglose de habilidades (Avanzado, Intermedio, Básico, Nulo)
  actualizarConteoHabilidad(filtrados, "skill_carro", "carro");
  actualizarConteoHabilidad(filtrados, "skill_moto", "moto");
  actualizarConteoHabilidad(filtrados, "skill_carguero", "carguero");
  actualizarConteoHabilidad(filtrados, "skill_peque_peque", "peque");
  actualizarConteoHabilidad(filtrados, "skill_fuera_borda", "fuera");
}

// Eventos de filtros y sincronización con mapa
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

// Cerrar ventana emergente de perfil
document.getElementById("btn-cerrar-perfil").addEventListener("click", cerrarVentanaPerfil);
modalPerfil.addEventListener("click", (e) => {
  if (e.target === modalPerfil) cerrarVentanaPerfil();
});

// =========================================================================
// 6. AGREGAR, EDITAR Y QUITAR PERSONAL (SOLO ADMIN)
// =========================================================================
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

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    cerrarVentanaPerfil();
    cerrarModalEditar();
  }
});

// Guardar (Agregar nuevo o Actualizar existente)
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

// Quitar personal (solo Administrador)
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

verificarSesion();