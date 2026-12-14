const RAW_BASE = "https://raw.githubusercontent.com/oscar3553/clasicofilm-stremio/main/addon";
const CATALOG_URL = `${RAW_BASE}/catalog/movie/classicofilm-mp4.json`;
const GRID_COLS = 8;
const LAST_MOVIE_KEY = "clasicofilm_last_movie_id";

const catalogView = document.getElementById("catalog-view");
const detailView = document.getElementById("detail-view");
const playerView = document.getElementById("player-view");

const continueSection = document.getElementById("continue-section");
const continueGrid = document.getElementById("continue-grid");
const moviesGrid = document.getElementById("movies-grid");
const mainShelfTitle = document.getElementById("main-shelf-title");
const statusMsg = document.getElementById("status-msg");
const searchInput = document.getElementById("search-input");
const chipButtons = Array.from(document.querySelectorAll(".chip-btn"));

const detailPoster = document.getElementById("detail-poster");
const detailTitle = document.getElementById("detail-title");
const detailMeta = document.getElementById("detail-meta");
const detailSynopsis = document.getElementById("detail-synopsis");
const streamsList = document.getElementById("streams-list");
const btnBack = document.getElementById("btn-back");

const videoPlayer = document.getElementById("video-player");
const playerTitle = document.getElementById("player-title");
const playerBar = document.getElementById("player-bar");
const btnTogglePlay = document.getElementById("btn-toggle-play");
const btnClosePlayer = document.getElementById("btn-close-player");

let allMovies = [];
let filteredMovies = [];
let selectedDecade = "all";
let currentView = "catalog"; // "catalog" | "detail" | "player"
let focusIndex = 0;
let hudTimer = null;

function setFocus(elements, index) {
  if (!elements || elements.length === 0) return;
  const safeIndex = Math.max(0, Math.min(index, elements.length - 1));
  focusIndex = safeIndex;

  document.querySelectorAll(".focused").forEach((el) => el.classList.remove("focused"));
  const target = elements[safeIndex];
  target.classList.add("focused");
  if (target.tagName === "INPUT") {
    target.focus();
  }
  target.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function getFocusableInCurrentView() {
  if (currentView === "catalog") {
    const cards = Array.from(document.querySelectorAll("#catalog-view .movie-card"));
    return [...chipButtons, searchInput, ...cards];
  }
  if (currentView === "detail") {
    return Array.from(document.querySelectorAll("#detail-view .focusable"));
  }
  if (currentView === "player") {
    return [btnTogglePlay, btnClosePlayer];
  }
  return [];
}

function showPlayerHudTemporarily() {
  playerBar.classList.remove("hud-hidden");
  clearTimeout(hudTimer);
  hudTimer = setTimeout(() => {
    if (currentView === "player") {
      playerBar.classList.add("hud-hidden");
    }
  }, 3000);
}

function matchesDecade(movie, decade) {
  if (decade === "all") return true;
  const year = parseInt(movie.year, 10);
  if (Number.isNaN(year)) return false;
  if (decade === "pre50") return year < 1950;
  if (decade === "50s") return year >= 1950 && year <= 1959;
  if (decade === "60s") return year >= 1960 && year <= 1969;
  if (decade === "70s") return year >= 1970 && year <= 1979;
  if (decade === "80plus") return year >= 1980;
  return true;
}

function applyFilters() {
  const q = searchInput.value.trim().toLowerCase();
  filteredMovies = allMovies.filter((m) => {
    if (!matchesDecade(m, selectedDecade)) return false;
    if (!q) return true;
    const name = (m.name || "").toLowerCase();
    const year = String(m.year || "");
    return name.includes(q) || year.includes(q);
  });

  const labelMap = {
    all: "Catálogo completo",
    pre50: "Clásicos anteriores a 1950",
    "50s": "Años 50",
    "60s": "Años 60",
    "70s": "Años 70",
    "80plus": "Años 80 y posteriores"
  };
  mainShelfTitle.textContent = labelMap[selectedDecade] || "Catálogo";
  statusMsg.textContent = `${filteredMovies.length} películas`;
  renderCatalog();
}

function createMovieCard(movie, idx) {
  const card = document.createElement("div");
  card.className = "movie-card";
  card.dataset.index = idx;

  const imgSrc = movie.poster || movie.background || "";
  card.innerHTML = `
    <img src="${imgSrc}" alt="${movie.name || "Película"}" loading="lazy" />
    <div class="movie-title">${movie.name || "Sin título"}</div>
    <div class="movie-year">${movie.year || ""}</div>
  `;

  card.addEventListener("click", () => openDetail(movie));
  return card;
}

function renderContinueShelf() {
  continueGrid.innerHTML = "";
  let lastId = "";
  try {
    lastId = localStorage.getItem(LAST_MOVIE_KEY) || "";
  } catch (e) {}

  const lastMovie = allMovies.find((m) => m.id === lastId);
  if (!lastMovie) {
    continueSection.classList.add("hidden");
    return;
  }

  continueSection.classList.remove("hidden");
  continueGrid.appendChild(createMovieCard(lastMovie, 0));
}

function renderCatalog() {
  renderContinueShelf();
  moviesGrid.innerHTML = "";

  if (filteredMovies.length === 0) {
    moviesGrid.innerHTML = `<p style="padding:12px;grid-column:1/-1;">No hay películas que coincidan con el filtro.</p>`;
  } else {
    filteredMovies.forEach((movie, idx) => {
      moviesGrid.appendChild(createMovieCard(movie, idx));
    });
  }

  currentView = "catalog";
  const items = getFocusableInCurrentView();
  const startIndex = items.findIndex((el) => el.classList.contains("movie-card"));
  setFocus(items, startIndex >= 0 ? startIndex : 0);
}

async function loadCatalog() {
  try {
    statusMsg.textContent = "Actualizando desde GitHub...";
    const res = await fetch(`${CATALOG_URL}?t=${Date.now()}`);
    if (!res.ok) throw new Error("No se pudo cargar el catálogo");
    const data = await res.json();
    allMovies = Array.isArray(data.metas) ? data.metas : [];
    filteredMovies = allMovies;
    statusMsg.textContent = `${allMovies.length} películas`;
    renderCatalog();
  } catch (err) {
    statusMsg.textContent = "Error al cargar";
    moviesGrid.innerHTML = `<p style="padding:12px;grid-column:1/-1;">No se pudo conectar con GitHub: ${err.message}</p>`;
  }
}

chipButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    chipButtons.forEach((b) => b.classList.remove("active-chip"));
    btn.classList.add("active-chip");
    selectedDecade = btn.dataset.decade || "all";
    applyFilters();
  });
});

searchInput.addEventListener("input", applyFilters);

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
        btn.addEventListener("click", () => playVideo(movie, s.url));
        streamsList.appendChild(btn);
      });
    }
  } catch (err) {
    streamsList.innerHTML = `<span>No se pudieron cargar los enlaces MP4.</span>`;
  }

  setFocus(getFocusableInCurrentView(), 0);
}

function playVideo(movie, url) {
  try {
    if (movie && movie.id) {
      localStorage.setItem(LAST_MOVIE_KEY, movie.id);
    }
  } catch (e) {}

  currentView = "player";
  detailView.classList.add("hidden");
  playerView.classList.remove("hidden");
  playerTitle.textContent = (movie && movie.name) || "Reproduciendo";

  videoPlayer.pause();
  videoPlayer.src = url;
  videoPlayer.load();
  videoPlayer.play().catch(() => {});

  setFocus(getFocusableInCurrentView(), 0);
  showPlayerHudTemporarily();
}

function togglePlayPause() {
  if (videoPlayer.paused) {
    videoPlayer.play().catch(() => {});
  } else {
    videoPlayer.pause();
  }
}

function seekBy(seconds) {
  if (!Number.isFinite(videoPlayer.duration)) return;
  const nextTime = Math.max(0, Math.min(videoPlayer.duration, videoPlayer.currentTime + seconds));
  videoPlayer.currentTime = nextTime;
}

function closePlayer() {
  clearTimeout(hudTimer);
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
  renderContinueShelf();
  const items = getFocusableInCurrentView();
  const firstCardIndex = items.findIndex((el) => el.classList.contains("movie-card"));
  setFocus(items, firstCardIndex >= 0 ? firstCardIndex : 0);
}

btnBack.addEventListener("click", backToCatalog);
btnTogglePlay.addEventListener("click", togglePlayPause);
btnClosePlayer.addEventListener("click", closePlayer);
playerView.addEventListener("mousemove", () => {
  if (currentView === "player") showPlayerHudTemporarily();
});

document.addEventListener("keydown", (e) => {
  const items = getFocusableInCurrentView();

  if (e.keyCode === 461 || e.key === "Backspace" || e.key === "Escape") {
    if (document.activeElement === searchInput && e.key === "Backspace") {
      return;
    }
    e.preventDefault();
    if (currentView === "player") {
      closePlayer();
    } else if (currentView === "detail") {
      backToCatalog();
    }
    return;
  }

  if (currentView === "player") {
    showPlayerHudTemporarily();
    if (e.key === "ArrowRight") {
      e.preventDefault();
      seekBy(10);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      seekBy(-10);
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      setFocus(items, focusIndex === 0 ? 1 : 0);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (items[focusIndex]) {
        items[focusIndex].click();
      } else {
        togglePlayPause();
      }
    }
    return;
  }

  if (currentView === "catalog") {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setFocus(items, focusIndex + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setFocus(items, focusIndex - 1);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setFocus(items, focusIndex + GRID_COLS);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setFocus(items, focusIndex - GRID_COLS);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (items[focusIndex]) items[focusIndex].click();
    }
    return;
  }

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
});

loadCatalog();
