const RAW_BASE = "https://raw.githubusercontent.com/oscar3553/clasicofilm-stremio/main/addon";
const CATALOG_URL = `${RAW_BASE}/catalog/movie/classicofilm-mp4.json`;
const PAGE_SIZE = 7; // 7 carátulas horizontales por pantalla

const catalogView = document.getElementById("catalog-view");
const detailView = document.getElementById("detail-view");
const playerView = document.getElementById("player-view");

const heroBackdrop = document.getElementById("hero-backdrop");
const heroTitle = document.getElementById("hero-title");
const heroYear = document.getElementById("hero-year");
const heroSynopsis = document.getElementById("hero-synopsis");
const btnHeroPlay = document.getElementById("btn-hero-play");

const moviesGrid = document.getElementById("movies-grid");
const statusMsg = document.getElementById("status-msg");
const searchInput = document.getElementById("search-input");
const btnExitApp = document.getElementById("btn-exit-app");
const btnPrevPage = document.getElementById("btn-prev-page");
const btnNextPage = document.getElementById("btn-next-page");
const pageIndicator = document.getElementById("page-indicator");

const detailBackdrop = document.getElementById("detail-backdrop");
const detailPoster = document.getElementById("detail-poster");
const detailTitle = document.getElementById("detail-title");
const detailMeta = document.getElementById("detail-meta");
const detailSynopsis = document.getElementById("detail-synopsis");
const streamsList = document.getElementById("streams-list");
const btnBack = document.getElementById("btn-back");

const videoPlayer = document.getElementById("video-player");
const playerHud = document.getElementById("player-hud");
const playerTitle = document.getElementById("player-title");
const playerState = document.getElementById("player-state");
const timelineRange = document.getElementById("timeline-range");
const playerTime = document.getElementById("player-time");
const btnRew10 = document.getElementById("btn-rew-10");
const btnPlayPause = document.getElementById("btn-play-pause");
const btnFwd10 = document.getElementById("btn-fwd-10");
const btnStopPlayer = document.getElementById("btn-stop-player");
const toastMsg = document.getElementById("toast-msg");

let allMovies = [];
let filteredMovies = [];
let currentPageMovies = [];
let activeHeroMovie = null;
let currentPage = 0;
let currentView = "catalog"; // "catalog" | "detail" | "player"
let focusIndex = 0;
let savedCatalogFocusIndex = 2;
let hudTimer = null;
let toastTimer = null;
let isScrubbing = false;

function showToast(msg) {
  toastMsg.textContent = msg;
  toastMsg.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastMsg.classList.add("hidden"), 2800);
}

function pushNavState(viewName) {
  try {
    window.history.pushState({ view: viewName }, "", `#${viewName}`);
  } catch (e) {}
}

function cleanDescription(text) {
  if (!text) return "Sin sinopsis disponible.";
  return (
    String(text)
      .replace(/<[^>]*>/g, "")
      .replace(/\b(height|width|frameborder|allow|allowfullscreen)=["'][^"']*["']\s*>?/gi, "")
      .trim() || "Sin sinopsis disponible."
  );
}

function formatClockTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return "00:00";
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const secs = Math.floor(sec % 60);
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function updateHero(movie) {
  if (!movie) return;
  activeHeroMovie = movie;
  const art = movie.background || movie.poster || "";
  heroBackdrop.style.backgroundImage = art ? `url("${art}")` : "none";
  heroTitle.textContent = movie.name || "Sin título";
  heroYear.textContent = movie.year ? String(movie.year) : "Año desconocido";
  heroSynopsis.textContent = cleanDescription(movie.description);
}

function exitWebOSApp() {
  try {
    if (window.palmSystem && typeof window.palmSystem.platformBack === "function") {
      window.palmSystem.platformBack();
    }
  } catch (e) {}
  try {
    window.close();
  } catch (e) {}
  showToast("Si no se cierra, pulsa Atrás o mantén pulsado en el mando.");
}

function getFocusableInCurrentView() {
  if (currentView === "catalog") {
    const cards = Array.from(document.querySelectorAll("#movies-grid .movie-card"));
    const pageBtns = [btnPrevPage, btnNextPage].filter((b) => !b.disabled);
    return [searchInput, btnExitApp, btnHeroPlay, ...cards, ...pageBtns];
  }
  if (currentView === "detail") {
    return Array.from(document.querySelectorAll("#detail-view .focusable"));
  }
  if (currentView === "player") {
    return [btnRew10, btnPlayPause, btnFwd10, timelineRange, btnStopPlayer];
  }
  return [];
}

function setFocus(elements, index) {
  if (!elements || elements.length === 0) return;
  const safeIdx = Math.max(0, Math.min(index, elements.length - 1));
  focusIndex = safeIdx;

  document.querySelectorAll(".focused").forEach((el) => el.classList.remove("focused"));
  const target = elements[safeIdx];
  target.classList.add("focused");

  if (currentView === "catalog" && target.classList.contains("movie-card")) {
    const cardIdx = Number(target.dataset.cardIndex);
    if (Number.isFinite(cardIdx) && currentPageMovies[cardIdx]) {
      updateHero(currentPageMovies[cardIdx]);
    }
  }

  if (target.tagName === "INPUT" && target.type === "text") {
    target.focus();
  } else if (document.activeElement && document.activeElement.tagName === "INPUT" && document.activeElement.type === "text") {
    document.activeElement.blur();
  }
}

function getTotalPages() {
  return Math.max(1, Math.ceil(filteredMovies.length / PAGE_SIZE));
}

function renderCatalogPage(preferredFocusIndex) {
  const totalPages = getTotalPages();
  currentPage = Math.max(0, Math.min(currentPage, totalPages - 1));
  const start = currentPage * PAGE_SIZE;
  currentPageMovies = filteredMovies.slice(start, start + PAGE_SIZE);

  moviesGrid.innerHTML = "";
  currentPageMovies.forEach((movie, idx) => {
    const card = document.createElement("div");
    card.className = "movie-card";
    card.dataset.cardIndex = String(idx);
    const imgSrc = movie.poster || movie.background || "";
    card.innerHTML = `
      <img src="${imgSrc}" alt="${movie.name || "Película"}" loading="lazy" />
      <div class="movie-info-bar">
        <div class="movie-title">${movie.name || "Sin título"}</div>
        <div class="movie-year">${movie.year || ""}</div>
      </div>
    `;
    card.addEventListener("click", () => {
      savedCatalogFocusIndex = focusIndex;
      openDetail(movie);
    });
    moviesGrid.appendChild(card);
  });

  if (currentPageMovies[0]) updateHero(currentPageMovies[0]);

  pageIndicator.textContent = `Página ${currentPage + 1} de ${totalPages}`;
  btnPrevPage.disabled = currentPage === 0;
  btnNextPage.disabled = currentPage >= totalPages - 1;

  currentView = "catalog";
  const items = getFocusableInCurrentView();
  const fallbackIdx = currentPageMovies.length > 0 ? 3 : 0;
  setFocus(items, typeof preferredFocusIndex === "number" ? preferredFocusIndex : fallbackIdx);
}

async function loadCatalog() {
  pushNavState("catalog");
  try {
    statusMsg.textContent = "Cargando...";
    const res = await fetch(`${CATALOG_URL}?t=${Date.now()}`);
    if (!res.ok) throw new Error("Error de red");
    const data = await res.json();
    allMovies = Array.isArray(data.metas) ? data.metas : [];
    filteredMovies = allMovies;
    currentPage = 0;
    statusMsg.textContent = `${allMovies.length} películas`;
    renderCatalogPage(3);
  } catch (err) {
    statusMsg.textContent = "Error";
    showToast(`Error al cargar catálogo: ${err.message}`);
  }
}

searchInput.addEventListener("input", () => {
  const q = searchInput.value.trim().toLowerCase();
  filteredMovies = !q
    ? allMovies
    : allMovies.filter((m) => (m.name || "").toLowerCase().includes(q) || String(m.year || "").includes(q));
  statusMsg.textContent = `${filteredMovies.length} películas`;
  currentPage = 0;
  renderCatalogPage(0);
});

btnExitApp.addEventListener("click", exitWebOSApp);
btnHeroPlay.addEventListener("click", () => {
  if (activeHeroMovie) {
    savedCatalogFocusIndex = focusIndex;
    openDetail(activeHeroMovie);
  }
});

btnPrevPage.addEventListener("click", () => {
  if (currentPage > 0) {
    currentPage--;
    renderCatalogPage(3);
  }
});

btnNextPage.addEventListener("click", () => {
  if (currentPage < getTotalPages() - 1) {
    currentPage++;
    renderCatalogPage(3);
  }
});

async function openDetail(movie) {
  if (!movie) return;
  currentView = "detail";
  pushNavState("detail");
  catalogView.classList.add("hidden");
  playerView.classList.add("hidden");
  detailView.classList.remove("hidden");

  const art = movie.background || movie.poster || "";
  detailBackdrop.style.backgroundImage = art ? `url("${art}")` : "none";
  detailPoster.src = movie.poster || movie.background || "";
  detailTitle.textContent = movie.name || "Sin título";
  detailMeta.textContent = movie.year ? `Año: ${movie.year}` : "";
  detailSynopsis.textContent = cleanDescription(movie.description);
  streamsList.innerHTML = `<span>Buscando enlaces MP4...</span>`;

  try {
    const res = await fetch(`${RAW_BASE}/stream/movie/${movie.id}.json?t=${Date.now()}`);
    const data = await res.json();
    const streams = Array.isArray(data.streams) ? data.streams : [];
    streamsList.innerHTML = "";
    if (!streams.length) {
      streamsList.innerHTML = `<span>No hay enlaces MP4 disponibles.</span>`;
    } else {
      streams.forEach((s, i) => {
        if (!s.url) return;
        const btn = document.createElement("button");
        btn.className = "focusable action-btn";
        btn.textContent = streams.length === 1 ? "▶ Play" : `▶ Play (${s.title || `Opción ${i + 1}`})`;
        btn.addEventListener("click", () => playVideo(movie.name, s.url));
        streamsList.appendChild(btn);
      });
    }
  } catch (e) {
    streamsList.innerHTML = `<span>Error al cargar enlaces.</span>`;
  }

  setFocus(getFocusableInCurrentView(), 0);
}

function updatePlayerProgress() {
  const cur = videoPlayer.currentTime || 0;
  const dur = Number.isFinite(videoPlayer.duration) && videoPlayer.duration > 0 ? videoPlayer.duration : 0;
  if (!isScrubbing) {
    timelineRange.value = dur > 0 ? String(Math.round((cur / dur) * 1000)) : "0";
  }
  playerTime.textContent = `${formatClockTime(cur)} / ${formatClockTime(dur)}`;
  playerState.textContent = videoPlayer.paused ? "EN PAUSA" : "REPRODUCIENDO";
  btnPlayPause.textContent = videoPlayer.paused ? "▶ Play" : "❚❚ Pausa";
}

function showPlayerHudTemporarily() {
  playerHud.classList.remove("hud-hidden");
  updatePlayerProgress();
  clearTimeout(hudTimer);
  hudTimer = setTimeout(() => {
    if (currentView === "player" && !videoPlayer.paused && !isScrubbing) {
      playerHud.classList.add("hud-hidden");
    }
  }, 4500);
}

function playVideo(title, url) {
  currentView = "player";
  pushNavState("player");
  detailView.classList.add("hidden");
  playerView.classList.remove("hidden");
  playerTitle.textContent = title || "Reproduciendo";
  playerState.textContent = "CARGANDO...";
  timelineRange.value = "0";

  videoPlayer.pause();
  videoPlayer.src = url;
  videoPlayer.load();
  videoPlayer.play().catch(() => {});

  setFocus(getFocusableInCurrentView(), 1);
  showPlayerHudTemporarily();
}

function seekBy(seconds) {
  const dur = videoPlayer.duration;
  const target = (videoPlayer.currentTime || 0) + seconds;
  videoPlayer.currentTime = Number.isFinite(dur) && dur > 0 ? Math.max(0, Math.min(dur, target)) : Math.max(0, target);
  showPlayerHudTemporarily();
}

function applyTimelineValue(val) {
  const dur = videoPlayer.duration;
  if (!Number.isFinite(dur) || dur <= 0) return;
  const ratio = Math.max(0, Math.min(1, Number(val) / 1000));
  videoPlayer.currentTime = ratio * dur;
  showPlayerHudTemporarily();
}

function stopAndClosePlayer() {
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
  setFocus(getFocusableInCurrentView(), savedCatalogFocusIndex);
}

function handleAppBack() {
  if (currentView === "player") {
    stopAndClosePlayer();
    pushNavState("detail");
    return true;
  }
  if (currentView === "detail") {
    backToCatalog();
    pushNavState("catalog");
    return true;
  }
  pushNavState("catalog");
  return false;
}

window.addEventListener("popstate", () => handleAppBack());

btnRew10.addEventListener("click", () => seekBy(-10));
btnFwd10.addEventListener("click", () => seekBy(10));
btnPlayPause.addEventListener("click", () => {
  if (videoPlayer.paused) videoPlayer.play().catch(() => {});
  else videoPlayer.pause();
  showPlayerHudTemporarily();
});
btnStopPlayer.addEventListener("click", stopAndClosePlayer);
btnBack.addEventListener("click", backToCatalog);

timelineRange.addEventListener("input", () => {
  isScrubbing = true;
  const dur = videoPlayer.duration;
  if (Number.isFinite(dur) && dur > 0) {
    playerTime.textContent = `${formatClockTime((Number(timelineRange.value) / 1000) * dur)} / ${formatClockTime(dur)}`;
  }
});
timelineRange.addEventListener("change", () => {
  applyTimelineValue(timelineRange.value);
  isScrubbing = false;
});

videoPlayer.addEventListener("timeupdate", updatePlayerProgress);
videoPlayer.addEventListener("loadedmetadata", updatePlayerProgress);
videoPlayer.addEventListener("play", showPlayerHudTemporarily);
videoPlayer.addEventListener("pause", () => {
  playerHud.classList.remove("hud-hidden");
  updatePlayerProgress();
});

// Listener para que cualquier interacción muestre los controles
document.addEventListener("mousemove", () => {
  if (currentView === "player") showPlayerHudTemporarily();
});
document.addEventListener("click", () => {
  if (currentView === "player") showPlayerHudTemporarily();
});

function isBackKey(e) {
  return (
    e.keyCode === 461 ||
    e.which === 461 ||
    e.key === "GoBack" ||
    e.key === "BrowserBack" ||
    e.key === "Escape" ||
    e.key === "Backspace"
  );
}

document.addEventListener(
  "keydown",
  (e) => {
    const items = getFocusableInCurrentView();

    if (isBackKey(e)) {
      if (document.activeElement === searchInput && e.key === "Backspace") return;
      e.preventDefault();
      e.stopPropagation();
      handleAppBack();
      return;
    }

    if (currentView === "player") {
      showPlayerHudTemporarily();
      const focusedEl = items[focusIndex];

      if (focusedEl === timelineRange && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        e.preventDefault();
        e.stopPropagation();
        const delta = e.key === "ArrowRight" ? 25 : -25;
        const nextVal = Math.max(0, Math.min(1000, Number(timelineRange.value) + delta));
        timelineRange.value = String(nextVal);
        applyTimelineValue(nextVal);
        return;
      }

      if (e.key === "MediaPlayPause" || e.keyCode === 179) {
        e.preventDefault();
        btnPlayPause.click();
        return;
      }
      if (e.key === "MediaFastForward" || e.keyCode === 417) {
        e.preventDefault();
        seekBy(10);
        return;
      }
      if (e.key === "MediaRewind" || e.keyCode === 412) {
        e.preventDefault();
        seekBy(-10);
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        setFocus(items, focusIndex + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setFocus(items, focusIndex - 1);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (focusedEl) focusedEl.click();
      }
      return;
    }

    if (currentView === "catalog") {
      const cardCount = document.querySelectorAll("#movies-grid .movie-card").length;
      const firstCardIdx = 3;
      const lastCardIdx = firstCardIdx + cardCount - 1;

      if (e.key === "ArrowRight") {
        e.preventDefault();
        setFocus(items, focusIndex + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setFocus(items, focusIndex - 1);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        if (focusIndex < firstCardIdx) setFocus(items, firstCardIdx);
        else if (focusIndex <= lastCardIdx) setFocus(items, items.length - 1); // Baja a paginación
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (focusIndex > lastCardIdx) setFocus(items, lastCardIdx);
        else if (focusIndex >= firstCardIdx) setFocus(items, 2); // Sube a botón Hero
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
  },
  true
);

loadCatalog();
