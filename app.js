const RAW_BASE = "https://raw.githubusercontent.com/oscar3553/clasicofilm-stremio/main/addon";
const CATALOG_URL = `${RAW_BASE}/catalog/movie/classicofilm-mp4.json`;

const catalogView = document.getElementById("catalog-view");
const detailView = document.getElementById("detail-view");
const playerView = document.getElementById("player-view");
const moviesGrid = document.getElementById("movies-grid");
const statusMsg = document.getElementById("status-msg");

const detailPoster = document.getElementById("detail-poster");
const detailTitle = document.getElementById("detail-title");
const detailMeta = document.getElementById("detail-meta");
const detailSynopsis = document.getElementById("detail-synopsis");
const streamsList = document.getElementById("streams-list");
const btnBack = document.getElementById("btn-back");

const videoPlayer = document.getElementById("video-player");
const playerTitle = document.getElementById("player-title");
const btnClosePlayer = document.getElementById("btn-close-player");

let movies = [];
let currentView = "catalog"; // "catalog" | "detail" | "player"
let focusIndex = 0;

function setFocus(elements, index) {
  if (!elements || elements.length === 0) return;
  const safeIndex = Math.max(0, Math.min(index, elements.length - 1));
  focusIndex = safeIndex;

  document.querySelectorAll(".focused").forEach((el) => el.classList.remove("focused"));
  const target = elements[safeIndex];
  target.classList.add("focused");
  target.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function getFocusableInCurrentView() {
  if (currentView === "catalog") {
    return Array.from(document.querySelectorAll("#movies-grid .movie-card"));
  }
  if (currentView === "detail") {
    return Array.from(document.querySelectorAll("#detail-view .focusable"));
  }
  if (currentView === "player") {
    return [btnClosePlayer];
  }
  return [];
}

async function loadCatalog() {
  try {
    statusMsg.textContent = "Actualizando desde GitHub...";
    const res = await fetch(`${CATALOG_URL}?t=${Date.now()}`);
    if (!res.ok) throw new Error("No se pudo cargar el catálogo");
    const data = await res.json();
    movies = Array.isArray(data.metas) ? data.metas : [];
    statusMsg.textContent = `${movies.length} películas disponibles`;
    renderCatalog();
  } catch (err) {
    statusMsg.textContent = "Error al cargar el catálogo";
    moviesGrid.innerHTML = `<p style="padding:20px;">No se pudo conectar con GitHub: ${err.message}</p>`;
  }
}

function renderCatalog() {
  moviesGrid.innerHTML = "";
  movies.forEach((movie, idx) => {
    const card = document.createElement("div");
    card.className = "movie-card";
    card.dataset.index = idx;

    const imgSrc = movie.poster || movie.background || "";
    card.innerHTML = `
      <img src="${imgSrc}" alt="${movie.name || "Película"}" />
      <div class="movie-title">${movie.name || "Sin título"}</div>
      <div class="movie-year">${movie.year || ""}</div>
    `;

    card.addEventListener("click", () => openDetail(movie));
    moviesGrid.appendChild(card);
  });

  currentView = "catalog";
  setFocus(getFocusableInCurrentView(), 0);
}

async function openDetail(movie) {
  currentView = "detail";
  catalogView.classList.add("hidden");
  playerView.classList.add("hidden");
  detailView.classList.remove("hidden");

  detailPoster.src = movie.poster || movie.background || "";
  detailTitle.textContent = movie.name || "Sin título";
  detailMeta.textContent = movie.year ? `Año: ${movie.year}` : "";
  detailSynopsis.textContent = movie.description || "Sin sinopsis disponible.";
  streamsList.innerHTML = `<span>Buscando enlaces MP4...</span>`;

  try {
    const streamUrl = `${RAW_BASE}/stream/movie/${movie.id}.json?t=${Date.now()}`;
    const res = await fetch(streamUrl);
    if (!res.ok) throw new Error("Sin enlaces");
    const data = await res.json();
    const streams = Array.isArray(data.streams) ? data.streams : [];

    streamsList.innerHTML = "";
    if (streams.length === 0) {
      streamsList.innerHTML = `<span>No hay enlaces MP4 disponibles para esta película.</span>`;
    } else {
      streams.forEach((s) => {
        if (!s.url) return;
        const btn = document.createElement("button");
        btn.className = "focusable action-btn";
        btn.textContent = `▶ ${s.title || s.name || "Ver en MP4"}`;
        btn.addEventListener("click", () => playVideo(movie.name, s.url));
        streamsList.appendChild(btn);
      });
    }
  } catch (err) {
    streamsList.innerHTML = `<span>No se pudieron cargar los enlaces MP4.</span>`;
  }

  setFocus(getFocusableInCurrentView(), 0);
}

function playVideo(title, url) {
  currentView = "player";
  detailView.classList.add("hidden");
  playerView.classList.remove("hidden");
  playerTitle.textContent = title || "Reproduciendo";

  videoPlayer.src = url;
  videoPlayer.load();
  videoPlayer.play().catch(() => {});

  setFocus(getFocusableInCurrentView(), 0);
}

function closePlayer() {
  videoPlayer.pause();
  videoPlayer.removeAttribute("src");
  videoPlayer.load();

  currentView = "detail";
  playerView.classList.add("hidden");
  detailView.classList.remove("hidden");
  setFocus(getFocusableInCurrentView(), 0);
}

function backToCatalog() {
  currentView = "catalog";
  detailView.classList.add("hidden");
  playerView.classList.add("hidden");
  catalogView.classList.remove("hidden");
  setFocus(getFocusableInCurrentView(), focusIndex);
}

btnBack.addEventListener("click", backToCatalog);
btnClosePlayer.addEventListener("click", closePlayer);

document.addEventListener("keydown", (e) => {
  const items = getFocusableInCurrentView();

  if (e.keyCode === 461 || e.key === "Backspace" || e.key === "Escape") {
    e.preventDefault();
    if (currentView === "player") {
      closePlayer();
    } else if (currentView === "detail") {
      backToCatalog();
    }
    return;
  }

  if (currentView === "catalog") {
    const cols = 5;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setFocus(items, focusIndex + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setFocus(items, focusIndex - 1);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setFocus(items, focusIndex + cols);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setFocus(items, focusIndex - cols);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (items[focusIndex]) items[focusIndex].click();
    }
  } else {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      setFocus(items, focusIndex + 1);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      setFocus(items, focusIndex - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (items[focusIndex]) items[focusIndex].click();
    }
  }
});

loadCatalog();
