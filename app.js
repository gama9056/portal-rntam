// Datos de ejemplo iniciales
const documentos = [
  { titulo: "Informe de Patrullaje Noviembre", sector: "PVC Azul", responsable: "Equipo Campo" },
  { titulo: "Acta de Operativo Conjunto", sector: "PVC Yarinal", responsable: "Vigilancia y Control" },
  { titulo: "Formato de Reporte de Incidencias", sector: "Oficina Central", responsable: "Administración" }
];

// Cambio de pestañas
const botones = document.querySelectorAll(".nav-btn");
const secciones = document.querySelectorAll(".tab-content");

botones.forEach(boton => {
  boton.addEventListener("click", () => {
    botones.forEach(b => b.classList.remove("active"));
    secciones.forEach(s => s.classList.remove("active"));

    boton.classList.add("active");
    document.getElementById(boton.dataset.tab).classList.add("active");
  });
});

// Mostrar documentos y buscador
const listaDocs = document.getElementById("lista-docs");
const buscador = document.getElementById("buscador");

function renderizarDocs(filtro = "") {
  listaDocs.innerHTML = "";
  const texto = filtro.toLowerCase();

  documentos
    .filter(doc =>
      doc.titulo.toLowerCase().includes(texto) ||
      doc.sector.toLowerCase().includes(texto) ||
      doc.responsable.toLowerCase().includes(texto)
    )
    .forEach(doc => {
      const li = document.createElement("li");
      li.className = "doc-item";
      li.innerHTML = `<strong>${doc.titulo}</strong><br><small>Sector: ${doc.sector} | Responsable: ${doc.responsable}</small>`;
      listaDocs.appendChild(li);
    });
}

buscador.addEventListener("input", e => renderizarDocs(e.target.value));

// Agregar documento de prueba
document.getElementById("form-doc").addEventListener("submit", e => {
  e.preventDefault();
  documentos.unshift({
    titulo: document.getElementById("titulo").value,
    sector: document.getElementById("sector").value,
    responsable: document.getElementById("responsable").value
  });
  e.target.reset();
  renderizarDocs();
  alert("Documento agregado (modo prueba). Revisa la pestaña Documentos.");
});

renderizarDocs();