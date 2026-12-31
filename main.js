/* ==========================================================================
   OILA.TV — Core Application Engine (Senior Architecture)
   Features:
   - Monochrome Theme (Dark / Light) with localStorage persistence
   - Admin Studio (PIN: 1994) with Movies & News CRUD
   - YouTube URL Parser & Embed Player (Zero preloaded videos)
   - Catalog Filtering, Sorting, Grid/List View & Watchlist Drawer
   - Global Search Modal (Ctrl/Cmd + K)
   - Live TV Channel Switcher, Theater Mode & EPG Clock
   - AZIK AI Assistant Widget & Toast Notifications
   ========================================================================== */

(() => {
  'use strict';

  const ADMIN_PIN = '1994';

  const STORAGE_KEYS = {
    movies: 'oila_tv_movies_v2',
    news: 'oila_tv_news_v2',
    watchlist: 'oila_tv_watchlist_v2',
    theme: 'oila_tv_theme_v2',
    catalogView: 'oila_tv_catalog_view_v2',
    tickerHidden: 'oila_tv_ticker_hidden_v2'
  };

  const state = {
    movies: [],
    news: [],
    watchlist: [],
    theme: 'dark',
    catalogView: 'grid',
    adminAuthenticated: false,
    activeGenre: 'all',
    activeTvCategory: 'all',
    activePlayerMovieId: null,
    tvTheaterMode: false
  };

  /* ========================================================================
     Utilities & Security
     ======================================================================== */
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  function escapeHTML(value = '') {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeReadStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      const parsed = JSON.parse(raw);
      return parsed ?? fallback;
    } catch {
      return fallback;
    }
  }

  function safeWriteStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      console.error('localStorage yozishda xatolik:', err);
    }
  }

  function extractYouTubeId(url = '') {
    const trimmed = String(url).trim();
    if (!trimmed) return '';
    const patterns = [
      /(?:youtube\.com\/watch\?v=|youtube\.com\/embed\/|youtube\.com\/shorts\/|youtube\.com\/live\/)([A-Za-z0-9_-]{11})/,
      /youtu\.be\/([A-Za-z0-9_-]{11})/
    ];
    for (const pattern of patterns) {
      const match = trimmed.match(pattern);
      if (match && match[1]) return match[1];
    }
    return '';
  }

  function buildYouTubeEmbedUrl(url = '') {
    const id = extractYouTubeId(url);
    if (!id) return '';
    return `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1`;
  }

  function buildYouTubePoster(url = '', customPoster = '') {
    if (customPoster && customPoster.trim()) return customPoster.trim();
    const id = extractYouTubeId(url);
    if (id) return `https://img.youtube.com/vi/${id}/hqdefault.jpg`;
    return '';
  }

  function formatDateUZ(isoString) {
    try {
      const d = isoString ? new Date(isoString) : new Date();
      return d.toLocaleDateString('uz-UZ', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      });
    } catch {
      return '2026';
    }
  }

  function showToast(message, duration = 2800) {
    const container = $('#toastContainer');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      toast.style.transition = 'all 0.25s ease';
      setTimeout(() => toast.remove(), 260);
    }, duration);
  }

  /* ========================================================================
     State Initialization & Persistence
     ======================================================================== */
  function loadState() {
    state.movies = safeReadStorage(STORAGE_KEYS.movies, []);
    state.news = safeReadStorage(STORAGE_KEYS.news, []);
    state.watchlist = safeReadStorage(STORAGE_KEYS.watchlist, []);
    state.theme = localStorage.getItem(STORAGE_KEYS.theme) || 'dark';
    state.catalogView = localStorage.getItem(STORAGE_KEYS.catalogView) || 'grid';

    if (!Array.isArray(state.movies)) state.movies = [];
    if (!Array.isArray(state.news)) state.news = [];
    if (!Array.isArray(state.watchlist)) state.watchlist = [];
  }

  function persistMovies() {
    safeWriteStorage(STORAGE_KEYS.movies, state.movies);
  }

  function persistNews() {
    safeWriteStorage(STORAGE_KEYS.news, state.news);
  }

  function persistWatchlist() {
    safeWriteStorage(STORAGE_KEYS.watchlist, state.watchlist);
  }

  /* ========================================================================
     Theme & Scroll Progress
     ======================================================================== */
  function applyTheme(theme) {
    state.theme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', state.theme);
    localStorage.setItem(STORAGE_KEYS.theme, state.theme);

    const metaTheme = $('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', state.theme === 'dark' ? '#0a0a0a' : '#fafafa');
    }
  }

  function initScrollProgress() {
    const bar = $('#scrollProgress');
    if (!bar) return;

    const update = () => {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? (window.scrollY / docHeight) * 100 : 0;
      bar.style.width = `${Math.min(100, Math.max(0, pct))}%`;
    };

    window.addEventListener('scroll', update, { passive: true });
    update();
  }

  function initTicker() {
    const bar = $('#tickerBar');
    const closeBtn = $('#tickerClose');
    const textEl = $('#tickerText');
    if (!bar) return;

    if (localStorage.getItem(STORAGE_KEYS.tickerHidden) === '1') {
      bar.classList.add('hidden');
    }

    if (textEl && state.news.length > 0) {
      const latest = state.news[0];
      textEl.textContent = `${latest.category || 'YANGILIK'}: ${latest.title} — ${latest.body}`;
    }

    closeBtn?.addEventListener('click', () => {
      bar.classList.add('hidden');
      localStorage.setItem(STORAGE_KEYS.tickerHidden, '1');
    });
  }

  /* ========================================================================
     Navigation & Drawers
     ======================================================================== */
  function initMobileNav() {
    const btn = $('#mobileMenuBtn');
    const nav = $('#mobileNav');
    if (!btn || !nav) return;

    btn.addEventListener('click', () => {
      const isOpen = nav.classList.toggle('open');
      btn.setAttribute('aria-expanded', String(isOpen));
      nav.setAttribute('aria-hidden', String(!isOpen));
    });
  }

  function openWatchlist() {
    $('#watchlistOverlay')?.classList.add('open');
    $('#watchlistDrawer')?.classList.add('open');
    renderWatchlist();
  }

  function closeWatchlist() {
    $('#watchlistOverlay')?.classList.remove('open');
    $('#watchlistDrawer')?.classList.remove('open');
  }

  function toggleWatchlist(movieId) {
    const exists = state.watchlist.includes(movieId);
    if (exists) {
      state.watchlist = state.watchlist.filter((id) => id !== movieId);
      showToast('Saqlanganlardan olib tashlandi');
    } else {
      state.watchlist.unshift(movieId);
      showToast('Saqlanganlarga qo‘shildi');
    }
    persistWatchlist();
    updateCounters();
    renderWatchlist();
    refreshPlayerSaveButton();
  }

  function renderWatchlist() {
    const body = $('#watchlistBody');
    if (!body) return;

    const savedMovies = state.movies.filter((m) => state.watchlist.includes(m.id));
    if (savedMovies.length === 0) {
      body.innerHTML = `
        <div class="empty-state compact">
          <h3>Ro‘yxat bo‘sh</h3>
          <p>Keyinroq ko‘rish uchun kinolarni saqlang.</p>
        </div>
      `;
      return;
    }

    body.innerHTML = savedMovies
      .map(
        (movie) => `
        <div class="drawer-item">
          <div class="admin-row-info">
            <strong>${escapeHTML(movie.title)}</strong>
            <span>${escapeHTML(movie.genre)} • ${escapeHTML(String(movie.year || '2026'))}</span>
          </div>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-primary btn-sm" type="button" data-play-movie="${escapeHTML(movie.id)}">Ko‘rish</button>
            <button class="btn btn-danger btn-sm" type="button" data-remove-watchlist="${escapeHTML(movie.id)}">&times;</button>
          </div>
        </div>
      `
      )
      .join('');

    $$('[data-play-movie]', body).forEach((btn) => {
      btn.addEventListener('click', () => {
        closeWatchlist();
        openPlayerModal(btn.dataset.playMovie);
      });
    });

    $$('[data-remove-watchlist]', body).forEach((btn) => {
      btn.addEventListener('click', () => toggleWatchlist(btn.dataset.removeWatchlist));
    });
  }

  /* ========================================================================
     Movie Player Modal (YouTube Embed)
     ======================================================================== */
  function openPlayerModal(movieId) {
    const movie = state.movies.find((m) => m.id === movieId);
    const modal = $('#playerModal');
    if (!movie || !modal) return;

    state.activePlayerMovieId = movie.id;

    $('#playerTitle').textContent = movie.title;
    $('#playerMeta').textContent = `${movie.genre} • ${movie.year || '2026'} • ★ ${movie.rating || '—'}`;
    $('#playerDescription').textContent = movie.description || 'Tavsif kiritilmagan.';

    const frameWrap = $('#playerFrameWrap');
    const embedUrl = buildYouTubeEmbedUrl(movie.youtubeUrl);

    if (embedUrl) {
      frameWrap.innerHTML = `
        <iframe
          src="${escapeHTML(embedUrl)}"
          title="${escapeHTML(movie.title)}"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowfullscreen
        ></iframe>
      `;
    } else {
      frameWrap.innerHTML = `
        <div class="tv-screen-placeholder">
          <span class="placeholder-label">YOUTUBE HAVOLA KIRITILMAGAN</span>
          <p class="placeholder-sub">Admin paneldan ushbu kino uchun YouTube havolasini qo‘shing.</p>
        </div>
      `;
    }

    const extLink = $('#playerExternalLink');
    if (extLink) {
      if (movie.youtubeUrl) {
        extLink.href = movie.youtubeUrl;
        extLink.classList.remove('hidden');
      } else {
        extLink.classList.add('hidden');
      }
    }

    refreshPlayerSaveButton();
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
  }

  function closePlayerModal() {
    const modal = $('#playerModal');
    if (!modal) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    const frameWrap = $('#playerFrameWrap');
    if (frameWrap) frameWrap.innerHTML = '';
    state.activePlayerMovieId = null;
  }

  function refreshPlayerSaveButton() {
    const btn = $('#playerSaveBtn');
    if (!btn || !state.activePlayerMovieId) return;
    const isSaved = state.watchlist.includes(state.activePlayerMovieId);
    btn.textContent = isSaved ? 'Saqlangan ✓' : 'Saqlash';
  }

  /* ========================================================================
     Global Search Modal (Ctrl/Cmd + K)
     ======================================================================== */
  function openSearchModal() {
    const modal = $('#searchModal');
    if (!modal) return;
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    const input = $('#globalSearchInput');
    if (input) {
      input.value = '';
      renderSearchResults('');
      setTimeout(() => input.focus(), 40);
    }
  }

  function closeSearchModal() {
    const modal = $('#searchModal');
    if (!modal) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
  }

  function renderSearchResults(query = '') {
    const box = $('#globalSearchResults');
    if (!box) return;
    const q = query.trim().toLowerCase();

    const matchedMovies = state.movies.filter((m) =>
      `${m.title} ${m.genre} ${m.description || ''}`.toLowerCase().includes(q)
    );
    const matchedNews = state.news.filter((n) =>
      `${n.title} ${n.category || ''} ${n.body}`.toLowerCase().includes(q)
    );

    if (!q) {
      box.innerHTML = `<p class="modal-sub">Qidirish uchun kamida 1 ta harf kiriting.</p>`;
      return;
    }

    if (matchedMovies.length === 0 && matchedNews.length === 0) {
      box.innerHTML = `<p class="modal-sub">“${escapeHTML(query)}” bo‘yicha hech narsa topilmadi.</p>`;
      return;
    }

    const movieHtml = matchedMovies
      .slice(0, 6)
      .map(
        (m) => `
        <div class="admin-row">
          <div class="admin-row-info">
            <strong>[Kino] ${escapeHTML(m.title)}</strong>
            <span>${escapeHTML(m.genre)} • ${escapeHTML(String(m.year || '2026'))}</span>
          </div>
          <button class="btn btn-primary btn-sm" type="button" data-search-play="${escapeHTML(m.id)}">Ko‘rish</button>
        </div>
      `
      )
      .join('');

    const newsHtml = matchedNews
      .slice(0, 4)
      .map(
        (n) => `
        <div class="admin-row">
          <div class="admin-row-info">
            <strong>[Yangilik] ${escapeHTML(n.title)}</strong>
            <span>${escapeHTML(n.category || 'E’lon')} • ${formatDateUZ(n.createdAt)}</span>
          </div>
        </div>
      `
      )
      .join('');

    box.innerHTML = movieHtml + newsHtml;

    $$('[data-search-play]', box).forEach((btn) => {
      btn.addEventListener('click', () => {
        closeSearchModal();
        openPlayerModal(btn.dataset.searchPlay);
      });
    });
  }

  /* ========================================================================
     Admin Studio (PIN: 1994) — Movies & News CRUD
     ======================================================================== */
  function openAdminModal(defaultTab = 'movies') {
    const modal = $('#adminModal');
    if (!modal) return;
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    syncAdminAuthView();
    switchAdminTab(defaultTab);
  }

  function closeAdminModal() {
    const modal = $('#adminModal');
    if (!modal) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
  }

  function syncAdminAuthView() {
    const auth = $('#adminAuthScreen');
    const workspace = $('#adminWorkspace');
    if (!auth || !workspace) return;

    if (state.adminAuthenticated) {
      auth.classList.add('hidden');
      workspace.classList.remove('hidden');
      renderAdminLists();
    } else {
      auth.classList.remove('hidden');
      workspace.classList.add('hidden');
      const pinInput = $('#adminPinInput');
      const err = $('#adminPinError');
      if (pinInput) pinInput.value = '';
      if (err) err.textContent = '';
      setTimeout(() => pinInput?.focus(), 40);
    }
  }

  function switchAdminTab(tabName) {
    $$('.admin-tab[data-admin-tab]').forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.adminTab === tabName);
    });
    $('#adminPaneMovies')?.classList.toggle('active', tabName === 'movies');
    $('#adminPaneNews')?.classList.toggle('active', tabName === 'news');
  }

  function handleAdminPinSubmit(e) {
    e.preventDefault();
    const input = $('#adminPinInput');
    const err = $('#adminPinError');
    const code = (input?.value || '').trim();

    if (code === ADMIN_PIN) {
      state.adminAuthenticated = true;
      if (err) err.textContent = '';
      showToast('Admin panelga muvaffaqiyatli kirdingiz');
      syncAdminAuthView();
    } else {
      if (err) err.textContent = 'PIN kod noto‘g‘ri. Qayta urinib ko‘ring.';
      input?.select();
    }
  }

  function handleAddMovie(e) {
    e.preventDefault();
    if (!state.adminAuthenticated) return;

    const title = ($('#movieTitle')?.value || '').trim();
    const genre = ($('#movieGenre')?.value || 'Drama').trim();
    const year = parseInt($('#movieYear')?.value, 10) || new Date().getFullYear();
    const rating = parseFloat($('#movieRating')?.value) || 8.0;
    const youtubeUrl = ($('#movieYoutube')?.value || '').trim();
    const posterUrl = ($('#moviePoster')?.value || '').trim();
    const description = ($('#movieDesc')?.value || '').trim();

    if (!title) return;

    const newMovie = {
      id: `mov_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title,
      genre,
      year,
      rating: Math.min(10, Math.max(1, rating)),
      youtubeUrl,
      posterUrl: buildYouTubePoster(youtubeUrl, posterUrl),
      description,
      createdAt: new Date().toISOString()
    };

    state.movies.unshift(newMovie);
    persistMovies();

    e.target.reset();
    $('#movieYear').value = '2026';
    $('#movieRating').value = '8.5';

    showToast(`“${title}” bazaga qo‘shildi`);
    renderAllPageViews();
  }

  function deleteMovie(movieId) {
    if (!state.adminAuthenticated) return;
    const target = state.movies.find((m) => m.id === movieId);
    state.movies = state.movies.filter((m) => m.id !== movieId);
    state.watchlist = state.watchlist.filter((id) => id !== movieId);
    persistMovies();
    persistWatchlist();
    showToast(target ? `“${target.title}” o‘chirildi` : 'Kino o‘chirildi');
    renderAllPageViews();
  }

  function handleAddNews(e) {
    e.preventDefault();
    if (!state.adminAuthenticated) return;

    const title = ($('#newsTitle')?.value || '').trim();
    const category = ($('#newsCategory')?.value || 'E’lon').trim();
    const body = ($('#newsBody')?.value || '').trim();
    if (!title || !body) return;

    const item = {
      id: `news_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title,
      category,
      body,
      createdAt: new Date().toISOString()
    };

    state.news.unshift(item);
    persistNews();
    e.target.reset();
    showToast('Yangilik saytga joylandi');
    initTicker();
    renderAllPageViews();
  }

  function deleteNews(newsId) {
    if (!state.adminAuthenticated) return;
    state.news = state.news.filter((n) => n.id !== newsId);
    persistNews();
    showToast('Yangilik o‘chirildi');
    initTicker();
    renderAllPageViews();
  }

  function renderAdminLists() {
    const moviesList = $('#adminMoviesList');
    const newsList = $('#adminNewsList');
    const moviesCount = $('#adminMoviesCount');
    const newsCount = $('#adminNewsCount');

    if (moviesCount) moviesCount.textContent = String(state.movies.length);
    if (newsCount) newsCount.textContent = String(state.news.length);

    if (moviesList) {
      if (state.movies.length === 0) {
        moviesList.innerHTML = `<p class="modal-sub">Hozircha kinolar yo‘q.</p>`;
      } else {
        moviesList.innerHTML = state.movies
          .map(
            (m) => `
            <div class="admin-row">
              <div class="admin-row-info">
                <strong>${escapeHTML(m.title)}</strong>
                <span>${escapeHTML(m.genre)} • ${escapeHTML(String(m.year || '2026'))} • ★ ${escapeHTML(String(m.rating || '—'))}</span>
              </div>
              <div style="display:flex;gap:6px;">
                <button class="btn btn-outline btn-sm" type="button" data-admin-play="${escapeHTML(m.id)}">Ko‘rish</button>
                <button class="btn btn-danger btn-sm" type="button" data-admin-del-movie="${escapeHTML(m.id)}">O‘chirish</button>
              </div>
            </div>
          `
          )
          .join('');

        $$('[data-admin-play]', moviesList).forEach((btn) => {
          btn.addEventListener('click', () => {
            closeAdminModal();
            openPlayerModal(btn.dataset.adminPlay);
          });
        });

        $$('[data-admin-del-movie]', moviesList).forEach((btn) => {
          btn.addEventListener('click', () => deleteMovie(btn.dataset.adminDelMovie));
        });
      }
    }

    if (newsList) {
      if (state.news.length === 0) {
        newsList.innerHTML = `<p class="modal-sub">Hozircha yangiliklar yo‘q.</p>`;
      } else {
        newsList.innerHTML = state.news
          .map(
            (n) => `
            <div class="admin-row">
              <div class="admin-row-info">
                <strong>${escapeHTML(n.title)}</strong>
                <span>${escapeHTML(n.category || 'E’lon')} • ${formatDateUZ(n.createdAt)}</span>
              </div>
              <button class="btn btn-danger btn-sm" type="button" data-admin-del-news="${escapeHTML(n.id)}">O‘chirish</button>
            </div>
          `
          )
          .join('');

        $$('[data-admin-del-news]', newsList).forEach((btn) => {
          btn.addEventListener('click', () => deleteNews(btn.dataset.adminDelNews));
        });
      }
    }
  }

  /* ========================================================================
     Card Renderers (Home, Catalog, News, Hero Feature)
     ======================================================================== */
  function createMovieCardHTML(movie) {
    const isSaved = state.watchlist.includes(movie.id);
    const poster = movie.posterUrl || buildYouTubePoster(movie.youtubeUrl, '');

    return `
      <article class="movie-card">
        <div class="movie-poster">
          ${
            poster
              ? `<img src="${escapeHTML(poster)}" alt="${escapeHTML(movie.title)}" loading="lazy" />`
              : `<span>OILA.TV</span>`
          }
          <span class="movie-rating-pill">★ ${escapeHTML(String(movie.rating || '—'))}</span>
        </div>
        <div class="movie-body">
          <div class="movie-meta-top">
            <span>${escapeHTML(movie.genre)}</span>
            <span>${escapeHTML(String(movie.year || '2026'))}</span>
          </div>
          <h3 class="movie-title">${escapeHTML(movie.title)}</h3>
          <p class="movie-desc">${escapeHTML(movie.description || 'Tavsif kiritilmagan.')}</p>
          <div class="movie-actions">
            <button class="btn btn-primary btn-sm btn-play" type="button" data-card-play="${escapeHTML(movie.id)}">
              Ko‘rish
            </button>
            <button class="btn btn-outline btn-sm" type="button" data-card-save="${escapeHTML(movie.id)}">
              ${isSaved ? 'Saqlangan ✓' : 'Saqlash'}
            </button>
          </div>
        </div>
      </article>
    `;
  }

  function bindMovieCardEvents(container) {
    if (!container) return;
    $$('[data-card-play]', container).forEach((btn) => {
      btn.addEventListener('click', () => openPlayerModal(btn.dataset.cardPlay));
    });
    $$('[data-card-save]', container).forEach((btn) => {
      btn.addEventListener('click', () => {
        toggleWatchlist(btn.dataset.cardSave);
        renderAllPageViews();
      });
    });
  }

  function renderHeroFeature() {
    const media = $('#heroCardMedia');
    const genre = $('#heroCardGenre');
    const rating = $('#heroCardRating');
    const title = $('#heroCardTitle');
    const desc = $('#heroCardDesc');
    const year = $('#heroCardYear');
    const actionBtn = $('#heroCardActionBtn');
    if (!title || !media) return;

    const latest = state.movies[0];
    if (!latest) {
      media.innerHTML = `
        <div class="hero-card-placeholder">
          <div class="placeholder-icon">
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
              <rect x="2" y="4" width="20" height="16" rx="2" />
              <path d="M10 9L15 12L10 15V9Z" />
            </svg>
          </div>
          <span class="placeholder-label">SHAXSIY BAZA BO‘SH</span>
          <p class="placeholder-sub">Birinchi kinoni o‘zingiz Admin paneldan qo‘shing</p>
        </div>
      `;
      if (genre) genre.textContent = 'TAYYOR';
      if (rating) rating.textContent = '★ —';
      title.textContent = 'Sizning birinchi kinoingiz';
      if (desc) desc.textContent = 'Admin panelga kiring (PIN: 1994), YouTube havolasini kiriting va kino avtomatik ravishda saytda paydo bo‘ladi.';
      if (year) year.textContent = '2026';
      if (actionBtn) {
        actionBtn.textContent = 'Boshlash →';
        actionBtn.onclick = () => openAdminModal('movies');
      }
      return;
    }

    const poster = latest.posterUrl || buildYouTubePoster(latest.youtubeUrl, '');
    media.innerHTML = poster
      ? `<img src="${escapeHTML(poster)}" alt="${escapeHTML(latest.title)}" />`
      : `<div class="hero-card-placeholder"><span class="placeholder-label">OILA.TV</span></div>`;

    if (genre) genre.textContent = latest.genre.toUpperCase();
    if (rating) rating.textContent = `★ ${latest.rating || '—'}`;
    title.textContent = latest.title;
    if (desc) desc.textContent = latest.description || 'Yangi qo‘shilgan kino.';
    if (year) year.textContent = String(latest.year || '2026');
    if (actionBtn) {
      actionBtn.textContent = 'Ko‘rish →';
      actionBtn.onclick = () => openPlayerModal(latest.id);
    }
  }

  function renderHomePage() {
    const grid = $('#homeMoviesGrid');
    const empty = $('#homeMoviesEmpty');
    const newsGrid = $('#homeNewsGrid');
    const newsEmpty = $('#homeNewsEmpty');

    renderHeroFeature();

    if (grid && empty) {
      const q = ($('#homeSearchInput')?.value || '').trim().toLowerCase();
      const filtered = state.movies.filter((m) => {
        const matchGenre = state.activeGenre === 'all' || m.genre === state.activeGenre;
        const matchQuery = !q || `${m.title} ${m.genre} ${m.description || ''}`.toLowerCase().includes(q);
        return matchGenre && matchQuery;
      });

      if (filtered.length === 0) {
        grid.innerHTML = '';
        empty.classList.remove('hidden');
      } else {
        empty.classList.add('hidden');
        grid.innerHTML = filtered.slice(0, 8).map(createMovieCardHTML).join('');
        bindMovieCardEvents(grid);
      }
    }

    if (newsGrid && newsEmpty) {
      if (state.news.length === 0) {
        newsGrid.innerHTML = '';
        newsEmpty.classList.remove('hidden');
      } else {
        newsEmpty.classList.add('hidden');
        newsGrid.innerHTML = state.news
          .slice(0, 6)
          .map(
            (n) => `
            <article class="news-card">
              <div class="news-meta">
                <span class="chip">${escapeHTML(n.category || 'E’lon')}</span>
                <span>${formatDateUZ(n.createdAt)}</span>
              </div>
              <h3>${escapeHTML(n.title)}</h3>
              <p>${escapeHTML(n.body)}</p>
            </article>
          `
          )
          .join('');
      }
    }
  }

  function renderCatalogPage() {
    const grid = $('#catalogMoviesGrid');
    const empty = $('#catalogEmptyState');
    const countEl = $('#catalogResultCount');
    if (!grid || !empty) return;

    const q = ($('#catalogSearchInput')?.value || '').trim().toLowerCase();
    const genre = $('#catalogGenreSelect')?.value || 'all';
    const year = $('#catalogYearSelect')?.value || 'all';
    const minRating = parseFloat($('#catalogRatingSelect')?.value || '0') || 0;
    const sort = $('#catalogSortSelect')?.value || 'newest';

    let list = state.movies.filter((m) => {
      const mGenre = genre === 'all' || m.genre === genre;
      const mRating = (Number(m.rating) || 0) >= minRating;
      const mQuery = !q || `${m.title} ${m.genre} ${m.description || ''}`.toLowerCase().includes(q);

      let mYear = true;
      const y = Number(m.year) || 0;
      if (year === 'older') mYear = y <= 2022;
      else if (year !== 'all') mYear = y === Number(year);

      return mGenre && mRating && mQuery && mYear;
    });

    if (sort === 'rating-desc') list.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    else if (sort === 'year-desc') list.sort((a, b) => (b.year || 0) - (a.year || 0));
    else if (sort === 'title-asc') list.sort((a, b) => a.title.localeCompare(b.title, 'uz'));

    grid.classList.toggle('list-view', state.catalogView === 'list');
    $('#viewGridBtn')?.classList.toggle('active', state.catalogView === 'grid');
    $('#viewListBtn')?.classList.toggle('active', state.catalogView === 'list');

    if (countEl) countEl.textContent = `${list.length} ta kino topildi`;

    if (list.length === 0) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
    } else {
      empty.classList.add('hidden');
      grid.innerHTML = list.map(createMovieCardHTML).join('');
      bindMovieCardEvents(grid);
    }
  }

  /* ========================================================================
     Live TV & EPG Engine
     ======================================================================== */
  function initTvPage() {
    const channelList = $('#tvChannelList');
    const chips = $('#tvCategoryChips');
    const theaterBtn = $('#tvToggleTheaterBtn');
    const clockEl = $('#epgClock');
    if (!channelList) return;

    const updateClock = () => {
      if (!clockEl) return;
      const now = new Date();
      clockEl.textContent = now.toTimeString().slice(0, 5);
    };
    updateClock();
    setInterval(updateClock, 30000);

    $$('.channel-item', channelList).forEach((item) => {
      item.addEventListener('click', () => {
        $$('.channel-item', channelList).forEach((c) => c.classList.remove('active'));
        item.classList.add('active');

        const cat = item.dataset.channelCat || 'UMUMIY';
        const name = item.dataset.channelName || 'OILA.TV';
        const desc = item.dataset.channelDesc || '';

        const catEl = $('#tvCurrentCategory');
        const titleEl = $('#tvCurrentTitle');
        const descEl = $('#tvCurrentDesc');
        if (catEl) catEl.textContent = cat.toUpperCase();
        if (titleEl) titleEl.textContent = name;
        if (descEl) descEl.textContent = desc;

        showToast(`${name} tanlandi`);
      });
    });

    chips?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tv-cat]');
      if (!btn) return;
      state.activeTvCategory = btn.dataset.tvCat;
      $$('.filter-chip', chips).forEach((c) => c.classList.toggle('active', c === btn));

      let visibleCount = 0;
      $$('.channel-item', channelList).forEach((item) => {
        const match = state.activeTvCategory === 'all' || item.dataset.channelCat === state.activeTvCategory;
        item.classList.toggle('hidden', !match);
        if (match) visibleCount += 1;
      });
      const countBadge = $('#tvChannelsCount');
      if (countBadge) countBadge.textContent = `${visibleCount} ta`;
    });

    theaterBtn?.addEventListener('click', () => {
      state.tvTheaterMode = !state.tvTheaterMode;
      $('.tv-layout')?.classList.toggle('theater', state.tvTheaterMode);
      theaterBtn.textContent = state.tvTheaterMode ? 'Oddiy ekran' : 'Keng ekran';
    });
  }

  /* ========================================================================
     AZIK AI Assistant Widget
     ======================================================================== */
  function initAzikAI() {
    const fab = $('#aiFab');
    const widget = $('#aiWidget');
    const closeBtn = $('#aiCloseBtn');
    const form = $('#aiForm');
    const input = $('#aiInput');
    const messages = $('#aiMessages');
    if (!fab || !widget || !form || !messages) return;

    fab.addEventListener('click', () => {
      const open = widget.classList.toggle('open');
      widget.setAttribute('aria-hidden', String(!open));
      if (open) setTimeout(() => input?.focus(), 50);
    });

    closeBtn?.addEventListener('click', () => {
      widget.classList.remove('open');
      widget.setAttribute('aria-hidden', 'true');
    });

    const appendMsg = (text, sender = 'bot') => {
      const div = document.createElement('div');
      div.className = `ai-msg ai-msg-${sender}`;
      div.textContent = text;
      messages.appendChild(div);
      messages.scrollTop = messages.scrollHeight;
    };

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = (input?.value || '').trim();
      if (!text) return;

      appendMsg(text, 'user');
      input.value = '';

      const lower = text.toLowerCase();
      let reply = `Hozir bazada ${state.movies.length} ta kino va ${state.news.length} ta yangilik bor. Admin panelga (PIN: 1994) kirib yangi kino qo‘shishingiz mumkin.`;

      if (lower.includes('admin') || lower.includes('pin') || lower.includes('kod')) {
        reply = 'Admin panelga kirish kodi: 1994. U yerdan kino qo‘shish, o‘chirish va yangilik joylash mumkin.';
        openAdminModal('movies');
      } else if (lower.includes('tv') || lower.includes('efir')) {
        reply = 'Jonli TV va EPG jadvali tv.html sahifasida joylashgan.';
      } else if (lower.includes('katalog') || lower.includes('kino')) {
        const matched = state.movies.filter((m) => m.title.toLowerCase().includes(lower));
        if (matched.length > 0) {
          reply = `Topildi: ${matched.slice(0, 3).map((m) => m.title).join(', ')}.`;
        }
      }

      setTimeout(() => appendMsg(reply, 'bot'), 180);
    });
  }

  /* ========================================================================
     Counters & Global Bindings
     ======================================================================== */
  function updateCounters() {
    const moviesCount = String(state.movies.length);
    const newsCount = String(state.news.length);
    const watchCount = String(state.watchlist.length);

    if ($('#statMoviesCount')) $('#statMoviesCount').textContent = moviesCount;
    if ($('#statNewsCount')) $('#statNewsCount').textContent = newsCount;
    if ($('#statWatchlistCount')) $('#statWatchlistCount').textContent = watchCount;
    if ($('#watchlistCount')) $('#watchlistCount').textContent = watchCount;
    if ($('#currentYear')) $('#currentYear').textContent = String(new Date().getFullYear());
  }

  function renderAllPageViews() {
    updateCounters();
    renderHomePage();
    renderCatalogPage();
    renderWatchlist();
    if (state.adminAuthenticated) renderAdminLists();
  }

  function bindEvents() {
    $('#themeToggleBtn')?.addEventListener('click', () => {
      applyTheme(state.theme === 'dark' ? 'light' : 'dark');
    });

    // Admin triggers
    $('#openAdminBtn')?.addEventListener('click', () => openAdminModal('movies'));
    $('#mobileAdminBtn')?.addEventListener('click', () => {
      $('#mobileNav')?.classList.remove('open');
      openAdminModal('movies');
    });
    $('#heroAddMovieBtn')?.addEventListener('click', () => openAdminModal('movies'));
    $('#closeAdminBtn')?.addEventListener('click', closeAdminModal);
    $('#adminPinForm')?.addEventListener('submit', handleAdminPinSubmit);
    $('#adminLogoutBtn')?.addEventListener('click', () => {
      state.adminAuthenticated = false;
      syncAdminAuthView();
      showToast('Admin paneldan chiqildi');
    });

    $$('[data-open-admin]').forEach((btn) => {
      btn.addEventListener('click', () => openAdminModal(btn.dataset.openAdmin || 'movies'));
    });

    $$('.admin-tab[data-admin-tab]').forEach((tab) => {
      tab.addEventListener('click', () => switchAdminTab(tab.dataset.adminTab));
    });

    $('#addMovieForm')?.addEventListener('submit', handleAddMovie);
    $('#addNewsForm')?.addEventListener('submit', handleAddNews);

    // Player modal
    $('#closePlayerBtn')?.addEventListener('click', closePlayerModal);
    $('#playerSaveBtn')?.addEventListener('click', () => {
      if (state.activePlayerMovieId) {
        toggleWatchlist(state.activePlayerMovieId);
        renderAllPageViews();
      }
    });

    // Watchlist drawer
    $('#openWatchlistBtn')?.addEventListener('click', openWatchlist);
    $('#footerWatchlistBtn')?.addEventListener('click', openWatchlist);
    $('#closeWatchlistBtn')?.addEventListener('click', closeWatchlist);
    $('#watchlistOverlay')?.addEventListener('click', closeWatchlist);
    $('#clearWatchlistBtn')?.addEventListener('click', () => {
      state.watchlist = [];
      persistWatchlist();
      renderAllPageViews();
      showToast('Saqlanganlar tozalandi');
    });

    // Search modal
    $('#openSearchBtn')?.addEventListener('click', openSearchModal);
    $('#closeSearchModalBtn')?.addEventListener('click', closeSearchModal);
    $('#globalSearchInput')?.addEventListener('input', (e) => renderSearchResults(e.target.value));

    // Backdrop click close
    ['#adminModal', '#playerModal', '#searchModal'].forEach((sel) => {
      $(sel)?.addEventListener('click', (e) => {
        if (e.target === e.currentTarget) {
          if (sel === '#adminModal') closeAdminModal();
          if (sel === '#playerModal') closePlayerModal();
          if (sel === '#searchModal') closeSearchModal();
        }
      });
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openSearchModal();
      } else if (e.key === 'Escape') {
        closeAdminModal();
        closePlayerModal();
        closeSearchModal();
        closeWatchlist();
      }
    });

    // Home filters
    $('#homeGenreChips')?.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-genre]');
      if (!chip) return;
      state.activeGenre = chip.dataset.genre;
      $$('#homeGenreChips .filter-chip').forEach((c) => c.classList.toggle('active', c === chip));
      renderHomePage();
    });
    $('#homeSearchInput')?.addEventListener('input', renderHomePage);

    // Catalog filters
    ['#catalogSearchInput', '#catalogGenreSelect', '#catalogYearSelect', '#catalogRatingSelect', '#catalogSortSelect'].forEach(
      (sel) => {
        $(sel)?.addEventListener('input', renderCatalogPage);
        $(sel)?.addEventListener('change', renderCatalogPage);
      }
    );

    $('#viewGridBtn')?.addEventListener('click', () => {
      state.catalogView = 'grid';
      localStorage.setItem(STORAGE_KEYS.catalogView, 'grid');
      renderCatalogPage();
    });

    $('#viewListBtn')?.addEventListener('click', () => {
      state.catalogView = 'list';
      localStorage.setItem(STORAGE_KEYS.catalogView, 'list');
      renderCatalogPage();
    });

    const resetCatalog = () => {
      if ($('#catalogSearchInput')) $('#catalogSearchInput').value = '';
      if ($('#catalogGenreSelect')) $('#catalogGenreSelect').value = 'all';
      if ($('#catalogYearSelect')) $('#catalogYearSelect').value = 'all';
      if ($('#catalogRatingSelect')) $('#catalogRatingSelect').value = '0';
      if ($('#catalogSortSelect')) $('#catalogSortSelect').value = 'newest';
      renderCatalogPage();
    };
    $('#resetCatalogFiltersBtn')?.addEventListener('click', resetCatalog);
    $('#emptyResetBtn')?.addEventListener('click', resetCatalog);
  }

  /* ========================================================================
     Bootstrap
     ======================================================================== */
  document.addEventListener('DOMContentLoaded', () => {
    loadState();
    applyTheme(state.theme);
    initScrollProgress();
    initTicker();
    initMobileNav();
    initTvPage();
    initAzikAI();
    bindEvents();
    renderAllPageViews();
  });
})();