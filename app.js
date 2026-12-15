const RAW_BASE = "https://raw.githubusercontent.com/oscar3553/clasicofilm-stremio/main/addon";
const CATALOG_URL = `${RAW_BASE}/catalog/movie/classicofilm-mp4.json`;
const LAST_MOVIE_KEY = "clasicofilm_last_movie_id";

const catalogView = document.getElementById("catalog-view");
const detailView = document.getElementById("detail-view");
const playerView = document.getElementById("player-view");

const heroBanner = document.getElementById("hero-banner");
const heroTitle = document.getElementById("hero-title");
const heroMeta = document.getElementById("hero-meta");
const heroSynopsis = document.getElementById("hero-synopsis");
const heroPoster = document.getElementById("hero-poster");
const btnHeroOpen = document.getElementById("btn-hero-open");

const continueSection = document.getElementById("continue-section");
const continueRow = document.getElementById("continue-row");
const moviesRow = document.getElementById("movies-row");
const statusMsg = document.getElementById("status-msg");
const searchInput = document.getElementById("search-input");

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
const playerEndTime = document.getElementById("player-end-time");
const progressFill = document.getElementById("progress-fill");
const playerTime = document.getElementById("player-time");
const btnRew10 = document.getElementById("btn-rew-10");
const btnPlayPause = document.getElementById("btn-play-pause");
const btnFwd10 = document.getElementById("btn-fwd-10");
const btnClosePlayer = document.getElementById("btn-close-player");

let allMovies = [];
let filteredMovies = [];
let activeHeroMovie = null;
let currentView = "catalog"; // "catalog" | "detail" | "player"
let focusIndex = 0;
let hudTimer = null;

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

function updateEndTimeEstimate() {
  if (!Number.isFinite(videoPlayer.duration) || videoPlayer.duration <= 0) {
    playerEndTime.textContent = "";
    return;
  }
  const remainingMs = Math.max(0, (videoPlayer.duration - videoPlayer.currentTime) * 1000);
  const endDate = new Date(Date.now() + remainingMs);
  const hh = String(endDate.getHours()).padStart(2, "0");
  const mm = String(endDate.getMinutes()).padStart(2, "0");
  playerEndTime.textContent = `TERMINA A LAS ${hh}:${mm}`;
}

function updatePlayerProgress() {
  const cur = videoPlayer.currentTime || 0;
  const dur = Number.isFinite(videoPlayer.duration) && videoPlayer.duration > 0 ? videoPlayer.duration : 0;
  const pct = dur > 0 ? Math.min(100, Math.max(0, (cur / dur) * 100)) : 0;
  progressFill.style.width = `${pct}%`;
  playerTime.textContent = `${formatClockTime(cur)} / ${formatClockTime(dur)}`;
  playerState.textContent = videoPlayer.paused ? "EN PAUSA" : "REPRODUCIENDO";
  updateEndTimeEstimate();
}

function updateHero(movie) {
  if (!movie) {
    heroBanner.classList.add("hidden");
    return;
  }
  activeHeroMovie = movie;
  heroBanner.classList.remove("hidden");
  heroTitle.textContent = movie.name || "Sin título";
  heroMeta.textContent = movie.year ? `Año ${movie.year} · ClasicoFilm MP4` : "ClasicoFilm MP4";
  heroSynopsis.textContent = cleanDescription(movie.description);
  heroPoster.src = movie.poster || movie.background || "";
}

function getFocusableInCurrentView() {
  if (currentView === "catalog") {
    const topControls = [searchInput];
    if (!heroBanner.classList.contains("hidden")) topControls.push(btnHeroOpen);
    const contCards = Array.from(document.querySelectorAll("#continue-row .movie-card"));
    const mainCards = Array.from(document.querySelectorAll("#movies-row .movie-card"));
    return [...topControls, ...contCards, ...mainCards];
  }
  if (currentView === "detail") {
    return Array.from(document.querySelectorAll("#detail-view .focusable"));
  }
  if (currentView === "player") {
    return [btnRew10, btnPlayPause, btnFwd10, btnClosePlayer];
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

  target.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });

  if (target.dataset && target.dataset.movieIndex !== undefined) {
    const m = filteredMovies[Number(target.dataset.movieIndex)];
    if (m) updateHero(m);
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
  }, 3500);
}

function createMovieCard(movie, index) {
  const card = document.createElement("div");
  card.className = "movie-card";
  card.dataset.movieIndex = index;

  const imgSrc = movie.poster || movie.background || "";
  card.innerHTML = `
    <img src="${imgSrc}" alt="${movie.name || "Película"}" loading="lazy" />
    <div class="movie-title">${movie.name || "Sin título"}</div>
    <div class="movie-year">${movie.year || ""}</div>
  `;

  card.addEventListener("click", () => openDetail(movie));
  card.addEventListener("mouseenter", () => updateHero(movie));
  return card;
}

function renderContinueRow() {
  continueRow.innerHTML = "";
  let lastId = "";
  try {
    lastId = localStorage.getItem(LAST_MOVIE_KEY) || "";
  } catch (e) {}

  const idx = allMovies.findIndex((m) => m.id === lastId);
  if (idx < 0) {
    continueSection.classList.add("hidden");
    return;
  }

  continueSection.classList.remove("hidden");
  continueRow.appendChild(createMovieCard(allMovies[idx], idx));
}

function renderCatalog() {
  renderContinueRow();
  moviesRow.innerHTML = "";

  if (filteredMovies.length === 0) {
    updateHero(null);
    moviesRow.innerHTML = `<p style="padding:12px;">No hay películas que coincidan con la búsqueda.</p>`;
    return;
  }

  updateHero(filteredMovies[0]);

  filteredMovies.forEach((movie, idx) => {
    moviesRow.appendChild(createMovieCard(movie, idx));
  });

  currentView = "catalog";
  const items = getFocusableInCurrentView();
  const firstMovieIdx = items.findIndex((el) => el.classList.contains("movie-card"));
  setFocus(items, firstMovieIdx >= 0 ? firstMovieIdx : 0);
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
    moviesRow.innerHTML = `<p style="padding:12px;">No se pudo conectar con GitHub: ${err.message}</p>`;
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
  renderCatalog();
});

btnHeroOpen.addEventListener("click", () => {
  if (activeHeroMovie) openDetail(activeHeroMovie);
});

async function openDetail(movie) {
  if (!movie) return;
  currentView = "detail";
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
  renderContinueRow();
  const items = getFocusableInCurrentView();
  const firstMovieIdx = items.findIndex((el) => el.classList.contains("movie-card"));
  setFocus(items, firstMovieIdx >= 0 ? firstMovieIdx : 0);
}

btnRew10.addEventListener("click", () => seekBy(-10));
btnPlayPause.addEventListener("click", togglePlayPause);
btnFwd10.addEventListener("click", () => seekBy(10));
btnClosePlayer.addEventListener("click", closePlayer);
btnBack.addEventListener("click", backToCatalog);

videoPlayer.addEventListener("timeupdate", updatePlayerProgress);
videoPlayer.addEventListener("play", () => {
  showPlayerHudTemporarily();
});
videoPlayer.addEventListener("pause", () => {
  playerHud.classList.remove("hud-hidden");
  updatePlayerProgress();
});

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

    if (e.key === "MediaPlayPause") {
      e.preventDefault();
      togglePlayPause();
      return;
    }
    if (e.key === "MediaPlay") {
      e.preventDefault();
      videoPlayer.play().catch(() => {});
      return;
    }
    if (e.key === "MediaPause") {
      e.preventDefault();
      videoPlayer.pause();
      return;
    }
    if (e.key === "MediaFastForward") {
      e.preventDefault();
      seekBy(10);
      return;
    }
    if (e.key === "MediaRewind") {
      e.preventDefault();
      seekBy(-10);
      return;
    }

    if (e.key === "ArrowRight") {
      e.preventDefault();
      if (playerHud.classList.contains("hud-hidden")) {
        seekBy(10);
      } else {
        setFocus(items, focusIndex + 1);
      }
      return;
    }
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      if (playerHud.classList.contains("hud-hidden")) {
        seekBy(-10);
      } else {
        setFocus(items, focusIndex - 1);
      }
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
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
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setFocus(items, focusIndex + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setFocus(items, focusIndex - 1);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setFocus(items, focusIndex + 6);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setFocus(items, focusIndex - 6);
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
