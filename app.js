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
const btnImportarCsv = document.getElementById("btn-importar-csv");
const inputCsvPersonal = document.getElementById("input-csv-personal");
const btnAbrirModal = document.getElementById("btn-abrir-modal");
const modalEditar = document.getElementById("modal-editar-personal");

let documentosCache = [];
let personalCache = [];
let esAdmin = false;
let pvcSeleccionado = null;
let personaActiva = null;
let radarChart = null;
let mapaRntam = null;

const PVCS_VALIDOS = [
  "Huisene", "Briolo", "Sandoval", "Jorge Chávez", "La Torre",
  "Malinowski", "Yarinal", "Azul", "Otorongo", "Sede Central"
];

// Coordenadas referenciales WGS84 de los 9 PVC en la RNTAM
const PVCS_MAPA = [
  { nombre: "Sandoval", coords: [-12.605, -69.043] },
  { nombre: "Jorge Chávez", coords: [-12.715, -69.225] },
  { nombre: "La Torre", coords: [-12.836, -69.293] },
  { nombre: "Malinowski", coords: [-12.943, -69.431] },
  { nombre: "Azul", coords: [-13.025, -69.515] },
  { nombre: "Yarinal", coords: [-13.085, -69.620] },
  { nombre: "Otorongo", coords: [-12.980, -69.360] },
  { nombre: "Briolo", coords: [-12.780, -68.820] },
  { nombre: "Huisene", coords: [-12.950, -68.880] }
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
    btnImportarCsv.classList.remove("hidden");
    btnAbrirModal.classList.remove("hidden");
    userRoleSpan.textContent = "Administrador";
  } else {
    navRegistrar.classList.add("hidden");
    btnImportarCsv.classList.add("hidden");
    btnAbrirModal.classList.add("hidden");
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

    // Ampliar contenedor en la vista de Personal y recalcular tamaño del mapa
    if (tabId === "personal") {
      mainContainer.classList.add("wide-mode");
      inicializarMapaSiNoExiste();
      inicializarRadarSiNoExiste();
      setTimeout(() => {
        if (mapaRntam) mapaRntam.invalidateSize();
      }, 60);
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
// 5. MÓDULO PERSONAL RNTAM (ROSTER, RADAR, MAPA Y CSV)
// =========================================================================
function obtenerAvatar(persona) {
  if (persona.foto_url && persona.foto_url.trim() !== "") {
    return persona.foto_url;
  }
  const n = (persona.nombres || "?").trim()[0] || "";
  const a = (persona.apellidos || "?").trim()[0] || "";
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

function inicializarMapaSiNoExiste() {
  if (mapaRntam) return;
  mapaRntam = L.map("mapa-rntam").setView([-12.88, -69.25], 9);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap | RNTAM"
  }).addTo(mapaRntam);

  PVCS_MAPA.forEach(pvc => {
    const marker = L.marker(pvc.coords).addTo(mapaRntam);
    marker.bindPopup(`<strong>PVC ${pvc.nombre}</strong><br><small>Clic para filtrar personal</small>`);
    marker.on("click", () => {
      pvcSeleccionado = pvc.nombre;
      document.getElementById("filtro-activo-texto").textContent = `Filtrando por: PVC ${pvc.nombre}`;
      renderizarRosterYStats();
    });
  });
}

function inicializarRadarSiNoExiste() {
  if (radarChart) return;
  const ctx = document.getElementById("radar-skills").getContext("2d");
  radarChart = new Chart(ctx, {
    type: "radar",
    data: {
      labels: ["Moto", "Carro", "Carguero", "Peque-peque", "Fuera de borda"],
      datasets: [{
        label: "Nivel de Habilidad",
        data: [0, 0, 0, 0, 0],
        backgroundColor: "rgba(45, 106, 79, 0.35)",
        borderColor: "#1b4332",
        borderWidth: 2.5,
        pointBackgroundColor: "#d97706",
        pointBorderColor: "#ffffff",
        pointRadius: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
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
            font: { size: 10, weight: "bold" }
          },
          grid: { color: "rgba(27, 67, 50, 0.18)" },
          angleLines: { color: "rgba(27, 67, 50, 0.25)" },
          pointLabels: {
            color: "#1f2933",
            font: { size: 11, weight: "600" }
          }
        }
      }
    }
  });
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

  if (personalCache.length > 0) {
    const actual = personaActiva
      ? personalCache.find(p => p.id === personaActiva.id) || personalCache[0]
      : personalCache[0];
    seleccionarPersona(actual);
  }
}

function seleccionarPersona(persona) {
  personaActiva = persona;
  const edad = calcularEdad(persona.fecha_nacimiento);

  document.getElementById("det-foto").src = obtenerAvatar(persona);
  document.getElementById("det-nombre").textContent = `${persona.nombres} ${persona.apellidos}`;
  document.getElementById("det-cargo").textContent = persona.cargo;
  document.getElementById("det-edad").textContent = edad !== null ? `${edad} años` : "No registrada";
  document.getElementById("det-modalidad").textContent = persona.modalidad;
  document.getElementById("det-pvc").textContent = persona.pvc_asignado;
  btnAbrirModal.disabled = false;

  document.querySelectorAll(".avatar-card").forEach(card => {
    card.classList.toggle("selected", Number(card.dataset.id) === persona.id);
  });

  inicializarRadarSiNoExiste();
  radarChart.data.datasets[0].data = [
    persona.skill_moto || 0,
    persona.skill_carro || 0,
    persona.skill_carguero || 0,
    persona.skill_peque_peque || 0,
    persona.skill_fuera_borda || 0
  ];
  radarChart.update();
}

function renderizarRosterYStats() {
  const grid = document.getElementById("roster-grid");
  const textoBuscador = document.getElementById("buscador-personal").value.toLowerCase().trim();

  const filtrados = personalCache.filter(p => {
    const coincidePvc = !pvcSeleccionado || p.pvc_asignado.toLowerCase() === pvcSeleccionado.toLowerCase();
    const coincideTexto =
      p.nombres.toLowerCase().includes(textoBuscador) ||
      p.apellidos.toLowerCase().includes(textoBuscador) ||
      (p.dni || "").includes(textoBuscador);
    return coincidePvc && coincideTexto;
  });

  grid.innerHTML = "";
  if (filtrados.length === 0) {
    grid.innerHTML = `<p class="empty-roster">No hay personal registrado en este filtro.</p>`;
  } else {
    filtrados.forEach(p => {
      const primerNombre = p.nombres.trim().split(" ")[0];
      const avatarFallback = obtenerAvatar({ ...p, foto_url: "" });
      const card = document.createElement("div");
      card.className = "avatar-card" + (personaActiva && personaActiva.id === p.id ? " selected" : "");
      card.dataset.id = p.id;
      card.title = `${p.nombres} ${p.apellidos} (${p.pvc_asignado})`;
      card.innerHTML = `
        <img src="${obtenerAvatar(p)}" alt="${primerNombre}" onerror="this.src='${avatarFallback}'">
        <span>${primerNombre}</span>
      `;
      card.addEventListener("click", () => seleccionarPersona(p));
      grid.appendChild(card);
    });
  }

  // Actualizar las 3 tarjetas de estadísticas dinámicas
  document.getElementById("stat-total").textContent = filtrados.length;

  const edades = filtrados.map(p => calcularEdad(p.fecha_nacimiento)).filter(e => e !== null);
  document.getElementById("stat-edad").textContent = edades.length > 0
    ? `${Math.round(edades.reduce((a, b) => a + b, 0) / edades.length)} años`
    : "--";

  const operadores = filtrados.filter(p =>
    (p.skill_moto || 0) >= 2 ||
    (p.skill_carro || 0) >= 2 ||
    (p.skill_carguero || 0) >= 2 ||
    (p.skill_peque_peque || 0) >= 2 ||
    (p.skill_fuera_borda || 0) >= 2
  ).length;
  document.getElementById("stat-operadores").textContent = operadores;
}

document.getElementById("buscador-personal").addEventListener("input", renderizarRosterYStats);

document.getElementById("btn-ver-todos").addEventListener("click", () => {
  pvcSeleccionado = null;
  document.getElementById("buscador-personal").value = "";
  document.getElementById("filtro-activo-texto").textContent = "Mostrando: Todos los sectores";
  renderizarRosterYStats();
});

// =========================================================================
// 6. MODAL DE EDICIÓN DE PERFIL / SKILLS (SOLO ADMIN)
// =========================================================================
btnAbrirModal.addEventListener("click", () => {
  if (!esAdmin || !personaActiva) return;
  document.getElementById("edit-id").value = personaActiva.id;
  document.getElementById("modal-titulo").textContent = `Editar: ${personaActiva.nombres} ${personaActiva.apellidos}`;
  document.getElementById("edit-pvc").value = personaActiva.pvc_asignado;
  document.getElementById("edit-nacimiento").value = personaActiva.fecha_nacimiento || "";
  document.getElementById("edit-moto").value = personaActiva.skill_moto || 0;
  document.getElementById("edit-carro").value = personaActiva.skill_carro || 0;
  document.getElementById("edit-carguero").value = personaActiva.skill_carguero || 0;
  document.getElementById("edit-peque").value = personaActiva.skill_peque_peque || 0;
  document.getElementById("edit-fuera").value = personaActiva.skill_fuera_borda || 0;
  modalEditar.classList.remove("hidden");
});

const cerrarModal = () => modalEditar.classList.add("hidden");
document.getElementById("btn-cerrar-modal").addEventListener("click", cerrarModal);
document.getElementById("btn-cancelar-modal").addEventListener("click", cerrarModal);

document.getElementById("form-editar-personal").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!esAdmin) return;

  const id = Number(document.getElementById("edit-id").value);
  const cambios = {
    pvc_asignado: document.getElementById("edit-pvc").value,
    fecha_nacimiento: document.getElementById("edit-nacimiento").value,
    skill_moto: Number(document.getElementById("edit-moto").value),
    skill_carro: Number(document.getElementById("edit-carro").value),
    skill_carguero: Number(document.getElementById("edit-carguero").value),
    skill_peque_peque: Number(document.getElementById("edit-peque").value),
    skill_fuera_borda: Number(document.getElementById("edit-fuera").value)
  };

  const { error } = await db.from("personal").update(cambios).eq("id", id);

  if (error) {
    alert("Error al actualizar perfil: " + error.message);
  } else {
    cerrarModal();
    await cargarPersonal();
  }
});

// =========================================================================
// 7. IMPORTACIÓN MASIVA DESDE CSV (SOLO ADMIN)
// =========================================================================
btnImportarCsv.addEventListener("click", () => {
  if (esAdmin) inputCsvPersonal.click();
});

function normalizarFechaCsv(valor) {
  if (!valor) return "";
  const limpio = valor.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(limpio)) return limpio;
  const partes = limpio.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (partes) {
    return `${partes[3]}-${partes[2].padStart(2, "0")}-${partes[1].padStart(2, "0")}`;
  }
  return "";
}

function normalizarPvcCsv(valor) {
  if (!valor) return "Sede Central";
  const limpio = valor.trim().toLowerCase();
  const encontrado = PVCS_VALIDOS.find(p => p.toLowerCase() === limpio);
  return encontrado || "Sede Central";
}

function limitarSkill(valor) {
  const num = parseInt(valor, 10);
  if (isNaN(num)) return 0;
  return Math.max(0, Math.min(3, num));
}

function dividirFilaCsv(linea, delimitador) {
  const resultado = [];
  let actual = "";
  let entreComillas = false;

  for (let i = 0; i < linea.length; i++) {
    const char = linea[i];
    if (char === '"') {
      entreComillas = !entreComillas;
    } else if (char === delimitador && !entreComillas) {
      resultado.push(actual.trim());
      actual = "";
    } else {
      actual += char;
    }
  }
  resultado.push(actual.trim());
  return resultado;
}

inputCsvPersonal.addEventListener("change", async (e) => {
  const archivo = e.target.files[0];
  if (!archivo || !esAdmin) return;

  const texto = (await archivo.text()).replace(/^\uFEFF/, "");
  const lineas = texto.split(/\r?\n/).filter(l => l.trim() !== "");

  if (lineas.length < 2) {
    alert("El archivo CSV está vacío o no tiene registros.");
    inputCsvPersonal.value = "";
    return;
  }

  const delimitador = lineas[0].includes(";") ? ";" : ",";
  const encabezados = dividirFilaCsv(lineas[0], delimitador).map(h => h.toLowerCase());

  const mapaRegistros = new Map();

  for (let i = 1; i < lineas.length; i++) {
    const celdas = dividirFilaCsv(lineas[i], delimitador);
    const fila = {};
    encabezados.forEach((col, idx) => {
      fila[col] = celdas[idx] || "";
    });

    const dni = (fila.dni || "").trim();
    const nombres = (fila.nombres || "").trim();
    const apellidos = (fila.apellidos || "").trim();

    if (!dni || !nombres) continue;

    mapaRegistros.set(dni, {
      dni,
      nombres,
      apellidos,
      fecha_nacimiento: normalizarFechaCsv(fila.fecha_nacimiento),
      cargo: (fila.cargo || "Guardaparque").trim(),
      modalidad: (fila.modalidad || "Ley N° 31991").trim(),
      pvc_asignado: normalizarPvcCsv(fila.pvc_asignado),
      foto_url: (fila.foto_url || "").trim(),
      skill_moto: limitarSkill(fila.skill_moto),
      skill_carro: limitarSkill(fila.skill_carro),
      skill_carguero: limitarSkill(fila.skill_carguero),
      skill_peque_peque: limitarSkill(fila.skill_peque_peque),
      skill_fuera_borda: limitarSkill(fila.skill_fuera_borda)
    });
  }

  const lote = Array.from(mapaRegistros.values());

  if (lote.length === 0) {
    alert("No se encontraron filas válidas. Verifica que el CSV tenga las columnas: dni, nombres, apellidos.");
    inputCsvPersonal.value = "";
    return;
  }

  const { error } = await db.from("personal").upsert(lote, { onConflict: "dni" });

  if (error) {
    alert("Error al importar CSV: " + error.message);
  } else {
    alert(`¡Importación exitosa! Se procesaron ${lote.length} registros de personal.`);
    await cargarPersonal();
  }

  inputCsvPersonal.value = "";
});

verificarSesion();