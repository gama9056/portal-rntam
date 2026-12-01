// 1. Conexión con Supabase
const SUPABASE_URL = "https://dkrinxkttflnxofqqqnb.supabase.co";
const SUPABASE_KEY = "sb_publishable_uVUEdJyu8K7pBFn7R_DNAA_WMhkFbnk";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// Elementos del DOM
const loginScreen = document.getElementById("login-screen");
const appScreen = document.getElementById("app-screen");
const loginForm = document.getElementById("login-form");
const loginError = document.getElementById("login-error");
const userEmailSpan = document.getElementById("user-email");
const userRoleSpan = document.getElementById("user-role");
const navRegistrar = document.getElementById("nav-registrar");
const listaDocs = document.getElementById("lista-docs");
const buscador = document.getElementById("buscador");
const metricDocs = document.getElementById("metric-docs");

let documentosCache = [];
let esAdmin = false;

// 2. Verificar sesión activa y rol del usuario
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

  // Consultar el rol en la tabla perfiles
  const { data: perfil } = await db
    .from("perfiles")
    .select("rol")
    .eq("id", user.id)
    .single();

  esAdmin = perfil?.rol === "admin";

  if (esAdmin) {
    navRegistrar.classList.remove("hidden");
    userRoleSpan.textContent = "Administrador";
  } else {
    navRegistrar.classList.add("hidden");
    userRoleSpan.textContent = "Consulta";
  }

  await cargarDocumentos();
}

// 3. Iniciar sesión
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

// 4. Cerrar sesión
document.getElementById("btn-logout").addEventListener("click", async () => {
  await db.auth.signOut();
  esAdmin = false;
  loginScreen.classList.remove("hidden");
  appScreen.classList.add("hidden");
});

// 5. Navegación por pestañas
const botones = document.querySelectorAll(".nav-btn[data-tab]");
const secciones = document.querySelectorAll(".tab-content");

botones.forEach(boton => {
  boton.addEventListener("click", () => {
    botones.forEach(b => b.classList.remove("active"));
    secciones.forEach(s => s.classList.remove("active"));
    boton.classList.add("active");
    document.getElementById(boton.dataset.tab).classList.add("active");
  });
});

// 6. Cargar y mostrar documentos
async function cargarDocumentos() {
  const { data, error } = await db
    .from("documentos")
    .select("*")
    .order("creado_en", { ascending: false });

  if (error) {
    console.error("Error al cargar:", error);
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

// 7. Eliminar documento (solo Administrador)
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

// 8. Guardar nuevo documento (solo Administrador)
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

verificarSesion();