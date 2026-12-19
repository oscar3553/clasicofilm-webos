const RAW_BASE = "https://raw.githubusercontent.com/oscar3553/clasicofilm-stremio/main/addon";
const CATALOG_URL = `${RAW_BASE}/catalog/movie/classicofilm-mp4.json`;
const ROW_SIZE = 7;
const PAGE_SIZE = 14; // 2 filas x 7 carátulas
const FAV_KEY = "clasicofilm_favs_v1";

const catalogView = document.getElementById("catalog-view");
const detailView = document.getElementById("detail-view");
const playerView = document.getElementById("player-view");

const navHome = document.getElementById("nav-home");
const navMovies = document.getElementById("nav-movies");
const navFavorites = document.getElementById("nav-favorites");
const navClassics = document.getElementById("nav-classics");

const heroBackdrop = document.getElementById("hero-backdrop");
const heroTitle = document.getElementById("hero-title");
const heroSubtitle = document.getElementById("hero-subtitle");
const heroYear = document.getElementById("hero-year");
const heroSynopsis = document.getElementById("hero-synopsis");
const btnHeroPlay = document.getElementById("btn-hero-play");
const btnHeroFav = document.getElementById("btn-hero-fav");

const rowTop = document.getElementById("row-top");
const rowBottom = document.getElementById("row-bottom");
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
const btnDetailFav = document.getElementById("btn-detail-fav");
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
let activeSection = "home"; // "home" | "movies" | "favorites" | "classics"
let activeHeroMovie = null;
let currentDetailMovie = null;
let currentPage = 0;
let currentView = "catalog"; // "catalog" | "detail" | "player"
let focusIndex = 0;
let savedCatalogFocusIndex = 6;
let hudTimer = null;
let toastTimer = null;
let isScrubbing = false;

function getFavorites() {
  try {
    const raw = localStorage.getItem(FAV_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function toggleFavorite(movie) {
  if (!movie || !movie.id) return;
  const favs = getFavorites();
  const exists = favs.includes(movie.id);
  const next = exists ? favs.filter((id) => id !== movie.id) : [...favs, movie.id];
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify(next));
  } catch (e) {}
  syncFavButtons(movie);
  showToast(exists ? "Eliminada de Mi lista" : "Añadida a Mi lista");
  if (activeSection === "favorites" && currentView === "catalog") {
    applySectionFilter("favorites", 6);
  }
}

function syncFavButtons(movie) {
  const isFav = movie && getFavorites().includes(movie.id);
  const label = isFav ? "✓ En mi lista" : "+ Añadir a mi lista";
  btnHeroFav.textContent = label;
  btnDetailFav.textContent = isFav ? "✓ En mi lista" : "+ Mi lista";
}

function showToast(msg) {
  toastMsg.textContent = msg;
  toastMsg.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastMsg.classList.add("hidden"), 2500);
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
  heroSubtitle.textContent = movie.year ? `Edición clásica (${movie.year})` : "Edición clásica";
  heroYear.textContent = movie.year ? String(movie.year) : "----";
  heroSynopsis.textContent = cleanDescription(movie.description);
  syncFavButtons(movie);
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
  showToast("Mantén Atrás o cierra desde el menú de webOS.");
}

function setActiveNavTab(section) {
  activeSection = section;
  [
    [navHome, "home"],
    [navMovies, "movies"],
    [navFavorites, "favorites"],
    [navClassics, "classics"],
  ].forEach(([el, key]) => el.classList.toggle("active", key === section));
}

function applySectionFilter(section, preferredFocusIndex) {
  setActiveNavTab(section);
  const q = searchInput.value.trim().toLowerCase();
  const favs = getFavorites();

  let base = allMovies;
  if (section === "favorites") {
    base = allMovies.filter((m) => favs.includes(m.id));
  } else if (section === "classics") {
    base = allMovies.filter((m) => Number(m.year) > 0 && Number(m.year) <= 1975);
  }

  filteredMovies = !q
    ? base
    : base.filter(
        (m) => (m.name || "").toLowerCase().includes(q) || String(m.year || "").includes(q)
      );

  statusMsg.textContent = `${filteredMovies.length} películas`;
  currentPage = 0;
  renderCatalogPage(preferredFocusIndex);
}

function getFocusableInCurrentView() {
  if (currentView === "catalog") {
    const cards = Array.from(document.querySelectorAll("#catalog-view .movie-card"));
    const pageBtns = [btnPrevPage, btnNextPage].filter((b) => !b.disabled);
    return [navHome, navMovies, navFavorites, navClassics, searchInput, btnExitApp, ...cards, ...pageBtns];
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

function buildMovieCard(movie, idx) {
  const card = document.createElement("div");
  card.className = "movie-card";
  card.dataset.cardIndex = String(idx);
  const imgSrc = movie.poster || movie.background || "";
  card.innerHTML = `
    <img src="${imgSrc}" alt="${movie.name || "Película"}" loading="lazy" />
    <div class="movie-meta-line">
      <span class="movie-title">${movie.name || "Sin título"}</span>
      <span class="movie-year">${movie.year || ""}</span>
    </div>
  `;
  card.addEventListener("click", () => {
    savedCatalogFocusIndex = focusIndex;
    openDetail(movie);
  });
  return card;
}

function renderCatalogPage(preferredFocusIndex) {
  const totalPages = getTotalPages();
  currentPage = Math.max(0, Math.min(currentPage, totalPages - 1));
  const start = currentPage * PAGE_SIZE;
  currentPageMovies = filteredMovies.slice(start, start + PAGE_SIZE);

  rowTop.innerHTML = "";
  rowBottom.innerHTML = "";

  currentPageMovies.forEach((movie, idx) => {
    const card = buildMovieCard(movie, idx);
    if (idx < ROW_SIZE) rowTop.appendChild(card);
    else rowBottom.appendChild(card);
  });

  if (currentPageMovies[0]) updateHero(currentPageMovies[0]);
  else {
    heroTitle.textContent = "Sin resultados";
    heroSynopsis.textContent = "No hay películas en esta sección o búsqueda.";
  }

  pageIndicator.textContent = `Página ${currentPage + 1} de ${totalPages}`;
  btnPrevPage.disabled = currentPage === 0;
  btnNextPage.disabled = currentPage >= totalPages - 1;

  currentView = "catalog";
  const items = getFocusableInCurrentView();
  const firstCardIdx = 6;
  const fallbackIdx = currentPageMovies.length > 0 ? firstCardIdx : 0;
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
    applySectionFilter("home", 6);
  } catch (err) {
    statusMsg.textContent = "Error";
    showToast(`No se pudo cargar el catálogo: ${err.message}`);
  }
}

navHome.addEventListener("click", () => applySectionFilter("home", 0));
navMovies.addEventListener("click", () => applySectionFilter("movies", 1));
navFavorites.addEventListener("click", () => applySectionFilter("favorites", 2));
navClassics.addEventListener("click", () => applySectionFilter("classics", 3));

searchInput.addEventListener("input", () => applySectionFilter(activeSection, 4));
btnExitApp.addEventListener("click", exitWebOSApp);
btnHeroPlay.addEventListener("click", () => {
  if (activeHeroMovie) {
    savedCatalogFocusIndex = focusIndex;
    openDetail(activeHeroMovie);
  }
});
btnHeroFav.addEventListener("click", () => {
  if (activeHeroMovie) toggleFavorite(activeHeroMovie);
});

btnPrevPage.addEventListener("click", () => {
  if (currentPage > 0) {
    currentPage--;
    renderCatalogPage(6);
  }
});

btnNextPage.addEventListener("click", () => {
  if (currentPage < getTotalPages() - 1) {
    currentPage++;
    renderCatalogPage(6);
  }
});

async function openDetail(movie) {
  if (!movie) return;
  currentDetailMovie = movie;
  currentView = "detail";
  pushNavState("detail");
  catalogView.classList.add("hidden");
  playerView.classList.add("hidden");
  document.body.classList.remove("in-player");
  detailView.classList.remove("hidden");

  const art = movie.background || movie.poster || "";
  detailBackdrop.style.backgroundImage = art ? `url("${art}")` : "none";
  detailPoster.src = movie.poster || movie.background || "";
  detailTitle.textContent = movie.name || "Sin título";
  detailMeta.textContent = movie.year ? `Año: ${movie.year}` : "";
  detailSynopsis.textContent = cleanDescription(movie.description);
  syncFavButtons(movie);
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
  }, 3500);
}

function playVideo(title, url) {
  currentView = "player";
  pushNavState("player");
  document.body.classList.add("in-player");
  detailView.classList.add("hidden");
  catalogView.classList.add("hidden");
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
  playerHud.classList.add("hud-hidden");
  videoPlayer.pause();
  videoPlayer.removeAttribute("src");
  videoPlayer.load();
  document.body.classList.remove("in-player");
  currentView = "detail";
  playerView.classList.add("hidden");
  detailView.classList.remove("hidden");
  setFocus(getFocusableInCurrentView(), 0);
}

function backToCatalog() {
  document.body.classList.remove("in-player");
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
btnDetailFav.addEventListener("click", () => {
  if (currentDetailMovie) toggleFavorite(currentDetailMovie);
});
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
      const cardCount = document.querySelectorAll("#catalog-view .movie-card").length;
      const firstCardIdx = 6;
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
        else if (focusIndex <= lastCardIdx) {
          const next = focusIndex + ROW_SIZE;
          setFocus(items, next <= lastCardIdx ? next : items.length - 1);
        }
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (focusIndex > lastCardIdx) setFocus(items, lastCardIdx);
        else if (focusIndex >= firstCardIdx + ROW_SIZE) setFocus(items, focusIndex - ROW_SIZE);
        else if (focusIndex >= firstCardIdx) setFocus(items, 0);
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
