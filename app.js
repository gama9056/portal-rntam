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
const listaDocs = document.getElementById("lista-docs");
const buscador = document.getElementById("buscador");
const metricDocs = document.getElementById("metric-docs");

let documentosCache = [];

// 2. Verificar si ya hay sesión activa al abrir la página
async function verificarSesion() {
  const { data: { session } } = await db.auth.getSession();
  if (session) {
    mostrarPortal(session.user);
  } else {
    loginScreen.classList.remove("hidden");
    appScreen.classList.add("hidden");
  }
}

function mostrarPortal(user) {
  loginScreen.classList.add("hidden");
  appScreen.classList.remove("hidden");
  userEmailSpan.textContent = user.email;
  cargarDocumentos();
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
    mostrarPortal(data.user);
  }
});

// 4. Cerrar sesión
document.getElementById("btn-logout").addEventListener("click", async () => {
  await db.auth.signOut();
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

// 6. Cargar documentos reales desde Supabase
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

    li.innerHTML = `
      <div>
        <strong>${doc.titulo}</strong><br>
        <small>Sector: ${doc.sector} | Responsable: ${doc.responsable}</small>
      </div>
      ${botonEnlace}
    `;
    listaDocs.appendChild(li);
  });
}

buscador.addEventListener("input", e => renderizarDocs(e.target.value));

// 7. Guardar nuevo documento en Supabase
document.getElementById("form-doc").addEventListener("submit", async (e) => {
  e.preventDefault();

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
    alert("¡Documento guardado en la nube!");
  }
});

verificarSesion();