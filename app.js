const RAW_BASE = "https://raw.githubusercontent.com/oscar3553/clasicofilm-stremio/main/addon";
const CATALOG_URL = `${RAW_BASE}/catalog/movie/classicofilm-mp4.json`;
const GRID_COLS = 6;
const GRID_ROWS = 4;
const PAGE_SIZE = GRID_COLS * GRID_ROWS; // 24 películas por página

const catalogView = document.getElementById("catalog-view");
const detailView = document.getElementById("detail-view");
const playerView = document.getElementById("player-view");

const moviesGrid = document.getElementById("movies-grid");
const statusMsg = document.getElementById("status-msg");
const searchInput = document.getElementById("search-input");
const btnPrevPage = document.getElementById("btn-prev-page");
const btnNextPage = document.getElementById("btn-next-page");
const pageIndicator = document.getElementById("page-indicator");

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
const progressFill = document.getElementById("progress-fill");
const playerTime = document.getElementById("player-time");
const btnRew10 = document.getElementById("btn-rew-10");
const btnPlayPause = document.getElementById("btn-play-pause");
const btnFwd10 = document.getElementById("btn-fwd-10");
const btnStopPlayer = document.getElementById("btn-stop-player");

let allMovies = [];
let filteredMovies = [];
let currentPage = 0;
let currentView = "catalog"; // "catalog" | "detail" | "player"
let focusIndex = 0;
let savedCatalogFocusIndex = 1;
let hudTimer = null;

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

function formatClockTime(totalSeconds) {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return "00:00";
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.floor(totalSeconds % 60);
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function updatePlayerProgress() {
  const cur = videoPlayer.currentTime || 0;
  const dur = Number.isFinite(videoPlayer.duration) && videoPlayer.duration > 0 ? videoPlayer.duration : 0;
  const pct = dur > 0 ? Math.min(100, Math.max(0, (cur / dur) * 100)) : 0;
  progressFill.style.width = `${pct}%`;
  playerTime.textContent = `${formatClockTime(cur)} / ${formatClockTime(dur)}`;
  playerState.textContent = videoPlayer.paused ? "EN PAUSA" : "REPRODUCIENDO";
  btnPlayPause.textContent = videoPlayer.paused ? "▶ Play" : "❚❚ Pausa";
}

function getFocusableInCurrentView() {
  if (currentView === "catalog") {
    const cards = Array.from(document.querySelectorAll("#movies-grid .movie-card"));
    const pageBtns = [btnPrevPage, btnNextPage].filter((b) => !b.disabled);
    return [searchInput, ...cards, ...pageBtns];
  }
  if (currentView === "detail") {
    return Array.from(document.querySelectorAll("#detail-view .focusable"));
  }
  if (currentView === "player") {
    return [btnRew10, btnPlayPause, btnFwd10, btnStopPlayer];
  }
  return [];
}

function setFocus(elements, index) {
  if (!elements || elements.length === 0) return;
  const safeIndex = Math.max(0, Math.min(index, elements.length - 1));
  focusIndex = safeIndex;

  document.querySelectorAll(".focused").forEach((el) => el.classList.remove("focused"));
  const target = elements[safeIndex];
  target.classList.add("focused");

  if (target.tagName === "INPUT") {
    target.focus();
  } else if (document.activeElement && document.activeElement.tagName === "INPUT") {
    document.activeElement.blur();
  }
}

function showPlayerHudTemporarily() {
  playerHud.classList.remove("hud-hidden");
  updatePlayerProgress();
  clearTimeout(hudTimer);
  hudTimer = setTimeout(() => {
    if (currentView === "player" && !videoPlayer.paused) {
      playerHud.classList.add("hud-hidden");
    }
  }, 4000);
}

function getTotalPages() {
  return Math.max(1, Math.ceil(filteredMovies.length / PAGE_SIZE));
}

function renderCatalogPage(preferredFocusIndex) {
  const totalPages = getTotalPages();
  currentPage = Math.max(0, Math.min(currentPage, totalPages - 1));

  const start = currentPage * PAGE_SIZE;
  const pageItems = filteredMovies.slice(start, start + PAGE_SIZE);

  moviesGrid.innerHTML = "";
  if (pageItems.length === 0) {
    moviesGrid.innerHTML = `<p style="padding:20px;">No hay películas que coincidan con la búsqueda.</p>`;
  } else {
    pageItems.forEach((movie) => {
      const card = document.createElement("div");
      card.className = "movie-card";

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
  }

  pageIndicator.textContent = `Página ${currentPage + 1} de ${totalPages}`;
  btnPrevPage.disabled = currentPage === 0;
  btnNextPage.disabled = currentPage >= totalPages - 1;

  currentView = "catalog";
  const items = getFocusableInCurrentView();
  const defaultIdx = pageItems.length > 0 ? 1 : 0;
  setFocus(items, typeof preferredFocusIndex === "number" ? preferredFocusIndex : defaultIdx);
}

async function loadCatalog() {
  pushNavState("catalog");
  try {
    statusMsg.textContent = "Actualizando desde GitHub...";
    const res = await fetch(`${CATALOG_URL}?t=${Date.now()}`);
    if (!res.ok) throw new Error("No se pudo cargar el catálogo");
    const data = await res.json();
    allMovies = Array.isArray(data.metas) ? data.metas : [];
    filteredMovies = allMovies;
    currentPage = 0;
    statusMsg.textContent = `${allMovies.length} películas`;
    renderCatalogPage(1);
  } catch (err) {
    statusMsg.textContent = "Error al cargar";
    moviesGrid.innerHTML = `<p style="padding:20px;">No se pudo conectar con GitHub: ${err.message}</p>`;
  }
}

searchInput.addEventListener("input", () => {
  const q = searchInput.value.trim().toLowerCase();
  if (!q) {
    filteredMovies = allMovies;
    statusMsg.textContent = `${allMovies.length} películas`;
  } else {
    filteredMovies = allMovies.filter((m) => {
      const name = (m.name || "").toLowerCase();
      const year = String(m.year || "");
      return name.includes(q) || year.includes(q);
    });
    statusMsg.textContent = `${filteredMovies.length} resultados`;
  }
  currentPage = 0;
  renderCatalogPage(0);
});

btnPrevPage.addEventListener("click", () => {
  if (currentPage > 0) {
    currentPage--;
    renderCatalogPage(1);
  }
});

btnNextPage.addEventListener("click", () => {
  if (currentPage < getTotalPages() - 1) {
    currentPage++;
    renderCatalogPage(1);
  }
});

async function openDetail(movie) {
  if (!movie) return;
  currentView = "detail";
  pushNavState("detail");
  catalogView.classList.add("hidden");
  playerView.classList.add("hidden");
  detailView.classList.remove("hidden");

  detailPoster.src = movie.poster || movie.background || "";
  detailTitle.textContent = movie.name || "Sin título";
  detailMeta.textContent = movie.year ? `Año: ${movie.year}` : "";
  detailSynopsis.textContent = cleanDescription(movie.description);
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
      streams.forEach((s, i) => {
        if (!s.url) return;
        const btn = document.createElement("button");
        btn.className = "focusable action-btn play-btn";
        const label = streams.length === 1 ? "▶ Play" : `▶ Play (${s.title || s.name || `Opción ${i + 1}`})`;
        btn.textContent = label;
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
  pushNavState("player");
  detailView.classList.add("hidden");
  playerView.classList.remove("hidden");
  playerTitle.textContent = title || "Reproduciendo";
  playerState.textContent = "CARGANDO...";

  videoPlayer.pause();
  videoPlayer.src = url;
  videoPlayer.load();
  videoPlayer.play().catch(() => {});

  setFocus(getFocusableInCurrentView(), 1);
  showPlayerHudTemporarily();
}

function togglePlayPause() {
  if (videoPlayer.paused) {
    videoPlayer.play().catch(() => {});
  } else {
    videoPlayer.pause();
  }
  showPlayerHudTemporarily();
}

function seekBy(seconds) {
  const dur = videoPlayer.duration;
  if (!Number.isFinite(dur) || dur <= 0) {
    videoPlayer.currentTime = Math.max(0, (videoPlayer.currentTime || 0) + seconds);
  } else {
    videoPlayer.currentTime = Math.max(0, Math.min(dur, (videoPlayer.currentTime || 0) + seconds));
  }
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

window.addEventListener("popstate", () => {
  handleAppBack();
});

btnRew10.addEventListener("click", () => seekBy(-10));
btnPlayPause.addEventListener("click", togglePlayPause);
btnFwd10.addEventListener("click", () => seekBy(10));
btnStopPlayer.addEventListener("click", stopAndClosePlayer);
btnBack.addEventListener("click", backToCatalog);

videoPlayer.addEventListener("timeupdate", updatePlayerProgress);
videoPlayer.addEventListener("loadedmetadata", updatePlayerProgress);
videoPlayer.addEventListener("play", showPlayerHudTemporarily);
videoPlayer.addEventListener("pause", () => {
  playerHud.classList.remove("hud-hidden");
  updatePlayerProgress();
});

playerView.addEventListener("mousemove", () => {
  if (currentView === "player") showPlayerHudTemporarily();
});
playerView.addEventListener("click", (e) => {
  if (currentView === "player" && e.target === videoPlayer) {
    showPlayerHudTemporarily();
  }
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
      if (document.activeElement === searchInput && e.key === "Backspace") {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      handleAppBack();
      return;
    }

    if (currentView === "player") {
      showPlayerHudTemporarily();

      if (e.key === "MediaPlayPause" || e.keyCode === 179) {
        e.preventDefault();
        e.stopPropagation();
        togglePlayPause();
        return;
      }
      if (e.key === "MediaPlay" || e.keyCode === 415) {
        e.preventDefault();
        e.stopPropagation();
        videoPlayer.play().catch(() => {});
        return;
      }
      if (e.key === "MediaPause" || e.keyCode === 19) {
        e.preventDefault();
        e.stopPropagation();
        videoPlayer.pause();
        return;
      }
      if (e.key === "MediaStop" || e.keyCode === 413) {
        e.preventDefault();
        e.stopPropagation();
        stopAndClosePlayer();
        return;
      }
      if (e.key === "MediaFastForward" || e.keyCode === 417) {
        e.preventDefault();
        e.stopPropagation();
        seekBy(10);
        return;
      }
      if (e.key === "MediaRewind" || e.keyCode === 412) {
        e.preventDefault();
        e.stopPropagation();
        seekBy(-10);
        return;
      }

      if (e.key === "ArrowRight") {
        e.preventDefault();
        e.stopPropagation();
        setFocus(items, focusIndex + 1);
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        e.stopPropagation();
        setFocus(items, focusIndex - 1);
        return;
      }
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        if (items[focusIndex]) {
          items[focusIndex].click();
        } else {
          togglePlayPause();
        }
        return;
      }
      return;
    }

    if (currentView === "catalog") {
      const cardCount = document.querySelectorAll("#movies-grid .movie-card").length;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        setFocus(items, focusIndex + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setFocus(items, focusIndex - 1);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        if (focusIndex === 0) {
          setFocus(items, 1);
        } else if (focusIndex <= cardCount) {
          const nextIdx = focusIndex + GRID_COLS;
          setFocus(items, nextIdx <= cardCount ? nextIdx : items.length - 1);
        }
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (focusIndex > cardCount) {
          setFocus(items, cardCount);
        } else if (focusIndex > GRID_COLS) {
          setFocus(items, focusIndex - GRID_COLS);
        } else if (focusIndex >= 1) {
          setFocus(items, 0);
        }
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
