(function () {
  'use strict';

  var STORAGE_KEY = 'li-dashboard:v1';
  var services = ['spotify', 'youtube'];
  var names = { spotify: 'Spotify', youtube: 'YouTube' };
  var samples = {
    spotify: { url: 'https://open.spotify.com/playlist/37i9dQZF1DX4WYpdgoIcn6' },
    youtube: { url: 'https://www.youtube.com/playlist?list=PL1B627337ED6F55F0' }
  };
  var settings = { theme: 'dark', spotify: null, youtube: null };
  var library = window.LiPlaylistLibrary;
  var stopped = { spotify: false, youtube: false };
  var editing = null;
  var editingMode = 'add';
  var removingUrl = null;
  var returnFocus = null;
  var modal = document.getElementById('playlist-modal');
  var urlInput = document.getElementById('playlist-url');
  var titleRequests = { spotify: 0, youtube: 0 };
  var errorMessage = document.getElementById('playlist-error');
  var main = document.getElementById('main');
  var topbar = document.querySelector('.topbar');

  function parse(service, value) {
    return service === 'spotify' ? window.LiPlaylistLinks.parseSpotifyPlaylist(value) : window.LiPlaylistLinks.parseYouTubePlaylist(value);
  }

  function announce(message) {
    document.getElementById('announcement').textContent = message;
  }

  function saveSettings() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      document.getElementById('storage-message').hidden = true;
    } catch (error) {
      document.getElementById('storage-message').hidden = false;
    }
  }

  function readSettings() {
    var saved = null;
    try {
      saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY));
    } catch (error) {
      // Invalid or unavailable storage must never prevent the clock or links from working.
      document.getElementById('storage-message').hidden = false;
    }
    if (!saved || typeof saved !== 'object') saved = {};
    settings.theme = saved.theme === 'light' ? 'light' : 'dark';
    services.forEach(function (service) {
      var defaults = window.LiDefaultPlaylists && window.LiDefaultPlaylists[service];
      settings[service] = library.create(service, saved[service], defaults);
    });
    // Persist the migration even when metadata is unavailable or a library is empty.
    saveSettings();
  }

  function activePlaylist(service) {
    return library.getActive(settings[service]);
  }

  function playlistTitle(service, record, index) {
    return record.title || 'Playlista ' + names[service] + ' ' + (index + 1);
  }

  function refreshPlaylistTitles(service) {
    var buttons = document.getElementById(service + '-playlists').querySelectorAll('button');
    settings[service].playlists.forEach(function (record, index) {
      var button = buttons[index];
      if (!button) return;
      var title = playlistTitle(service, record, index);
      button.textContent = title;
      button.title = title;
    });
  }

  function focusPlaylist(service, url) {
    var buttons = document.getElementById(service + '-playlists').querySelectorAll('button');
    Array.prototype.forEach.call(buttons, function (button) {
      if (button.getAttribute('data-playlist-url') === url) button.focus();
    });
  }

  function renderPlaylistChoices(service) {
    var group = document.getElementById(service + '-playlists');
    group.textContent = '';
    group.hidden = !settings[service].playlists.length;
    settings[service].playlists.forEach(function (record, index) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'playlist-choice';
      button.textContent = playlistTitle(service, record, index);
      button.title = button.textContent;
      button.setAttribute('data-playlist-url', record.url);
      button.setAttribute('aria-pressed', String(record.url === settings[service].activeUrl));
      button.addEventListener('click', function () {
        if (settings[service].activeUrl === record.url) return;
        library.select(settings[service], record.url);
        stopped[service] = false;
        saveSettings();
        renderPlayer(service);
        loadPlaylistTitle(service);
        focusPlaylist(service, record.url);
        announce('Wybrano: ' + playlistTitle(service, record, index) + '.');
      });
      group.appendChild(button);
    });
  }

  function updatePlaylistLabel(service, title) {
    var label = document.getElementById(service + '-label');
    label.textContent = title;
    label.title = title;
  }

  function loadPlaylistTitle(service) {
    var record = activePlaylist(service);
    var requestNumber = ++titleRequests[service];
    if (!record) return;
    var url = record.url;
    var fallback = record.title || 'Playlista ' + names[service];
    if (!window.fetch) { updatePlaylistLabel(service, fallback); return; }
    updatePlaylistLabel(service, record.title || 'Pobieranie nazwy…');
    var endpoint = service === 'spotify' ? 'https://open.spotify.com/oembed?url=' : 'https://www.youtube.com/oembed?format=json&url=';
    var controller = window.AbortController ? new window.AbortController() : null;
    var options = { credentials: 'omit' };
    if (controller) options.signal = controller.signal;
    var expired = false;
    function isCurrent() {
      var current = activePlaylist(service);
      return !expired && titleRequests[service] === requestNumber && current && current.url === url;
    }
    var timeout = window.setTimeout(function () {
      if (isCurrent()) updatePlaylistLabel(service, fallback);
      expired = true;
      if (controller) controller.abort();
    }, 8000);
    // Only the provider's plain-text title is used, never oEmbed HTML or thumbnail URLs.
    window.fetch(endpoint + encodeURIComponent(url), options)
      .then(function (response) {
        if (!response.ok) throw new Error('Playlist metadata unavailable');
        return response.json();
      })
      .then(function (data) {
        window.clearTimeout(timeout);
        if (!isCurrent()) return;
        var title = data && typeof data.title === 'string' ? data.title.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
        if (!title) { updatePlaylistLabel(service, fallback); return; }
        record.title = title;
        updatePlaylistLabel(service, title);
        refreshPlaylistTitles(service);
        saveSettings();
      }, function () {
        window.clearTimeout(timeout);
        if (isCurrent()) updatePlaylistLabel(service, fallback);
      });
  }

  function renderPlayer(service, reload) {
    var record = activePlaylist(service);
    renderPlaylistChoices(service);
    var playlist = record && parse(service, record.url);
    var frame = document.getElementById(service + '-player');
    var placeholder = document.getElementById(service + '-placeholder');
    var actionButton = placeholder.querySelector('[data-edit]');
    var sampleButton = placeholder.querySelector('[data-sample]');
    var stopButton = document.querySelector('[data-stop="' + service + '"]');
    updatePlaylistLabel(service, record ? (record.title || 'Playlista ' + names[service]) : 'Twoja playlista');
    document.getElementById(service + '-player-tools').hidden = !playlist;
    stopButton.textContent = stopped[service] ? 'Otwórz ponownie' : 'Zatrzymaj';
    if (playlist && !stopped[service]) {
      document.getElementById(service + '-player-area').classList.add('is-loaded');
      placeholder.hidden = true;
      frame.hidden = false;
      if (reload || frame.getAttribute('src') !== playlist.embedUrl) frame.src = playlist.embedUrl;
      return;
    }
    // Unloading the cross-origin frame reliably stops playback without requiring an API token.
    frame.removeAttribute('src');
    document.getElementById(service + '-player-area').classList.remove('is-loaded');
    frame.hidden = true;
    placeholder.hidden = false;
    sampleButton.hidden = Boolean(playlist);
    if (playlist) {
      placeholder.querySelector('h4').textContent = 'Chwila ciszy.';
      placeholder.querySelector('p').textContent = 'Twoja playlista czeka. Otwórz odtwarzacz ponownie, kiedy chcesz.';
      actionButton.textContent = 'Otwórz odtwarzacz';
    } else {
      placeholder.querySelector('h4').textContent = service === 'spotify' ? 'Włącz swój rytm.' : 'Co dziś oglądamy?';
      placeholder.querySelector('p').textContent = service === 'spotify' ? 'Dodaj publiczną playlistę Spotify i słuchaj bezpośrednio tutaj.' : 'Koncerty, teledyski, ulubione serie. Jedna playlista, wiele możliwości.';
      actionButton.textContent = 'Dodaj playlistę';
    }
  }

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', settings.theme);
    var label = settings.theme === 'dark' ? 'Jasny wygląd' : 'Ciemny wygląd';
    document.getElementById('theme-label').textContent = label;
    document.getElementById('theme-toggle').setAttribute('aria-label', 'Włącz ' + label.toLowerCase());
    document.querySelector('meta[name="theme-color"]').setAttribute('content', settings.theme === 'dark' ? '#111617' : '#eef2ef');
  }

  function updateClock() {
    var now = new Date();
    var hours = now.getHours();
    var time = String(hours).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    var clock = document.getElementById('clock');
    // Only announce a time when focused; no live region that interrupts playback every minute.
    clock.textContent = time;
    clock.setAttribute('datetime', time);
    clock.setAttribute('aria-label', 'Bieżąca godzina: ' + time);
    document.getElementById('date').textContent = now.toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    document.getElementById('greeting').textContent = hours >= 5 && hours < 18 ? 'Dzień dobry.' : 'Dobry wieczór.';
  }

  function clearError() {
    errorMessage.hidden = true;
    errorMessage.textContent = '';
    urlInput.removeAttribute('aria-invalid');
  }

  function openEditor(service, trigger, mode) {
    editing = service;
    editingMode = mode === 'remove' ? 'remove' : 'add';
    returnFocus = trigger || document.activeElement;
    var record = activePlaylist(service);
    var removing = editingMode === 'remove';
    removingUrl = removing && record ? record.url : null;
    document.getElementById('modal-service').textContent = names[service].toUpperCase();
    document.getElementById('modal-title').textContent = removing ? 'Usunąć wybraną playlistę?' : 'Dodaj playlistę ' + names[service];
    var description = document.getElementById('modal-description');
    description.hidden = !removing;
    description.textContent = removing && record ? (record.title || 'Playlista ' + names[service]) : '';
    document.getElementById('playlist-url-label').hidden = removing;
    urlInput.hidden = removing;
    urlInput.disabled = removing;
    urlInput.placeholder = service === 'spotify' ? '22 znaki ID lub pełny link' : 'ID po list= lub pełny link';
    urlInput.value = '';
    document.getElementById('playlist-submit').textContent = removing ? 'Usuń playlistę' : 'Dodaj';
    document.getElementById('playlist-hint').textContent = removing ? 'Usuniemy ją tylko z tej przeglądarki. Playlista w serwisie pozostanie bez zmian.' : service === 'spotify' ? 'Spotify: wpisz 22 znaki po /playlist/ lub wklej link do publicznej playlisty. Zachowaj wielkość liter.' : 'YouTube: wpisz ID po list= lub wklej link. Playlista musi być publiczna lub niepubliczna dostępna przez link. Zachowaj wielkość liter.';
    clearError();
    modal.hidden = false;
    document.body.classList.add('modal-open');
    // inert is a progressive enhancement; the keyboard trap below supports older browsers.
    main.setAttribute('inert', '');
    topbar.setAttribute('inert', '');
    main.setAttribute('aria-hidden', 'true');
    topbar.setAttribute('aria-hidden', 'true');
    // Focus the dialog so the car's keyboard stays closed until a tap on the input.
    modal.querySelector('.modal').scrollTop = 0;
    modal.scrollTop = 0;
    modal.querySelector('.modal').focus();
  }

  function closeEditor() {
    modal.hidden = true;
    document.body.classList.remove('modal-open');
    main.removeAttribute('inert');
    topbar.removeAttribute('inert');
    main.removeAttribute('aria-hidden');
    topbar.removeAttribute('aria-hidden');
    editing = null;
    removingUrl = null;
    if (returnFocus && document.contains(returnFocus) && !returnFocus.closest('[hidden]')) returnFocus.focus();
  }

  document.querySelectorAll('[data-edit]').forEach(function (button) {
    button.addEventListener('click', function () {
      var service = button.getAttribute('data-edit');
      if (button.closest('.player-placeholder') && activePlaylist(service) && stopped[service]) {
        stopped[service] = false;
        renderPlayer(service);
        document.querySelector('[data-stop="' + service + '"]').focus();
      } else openEditor(service, button);
    });
  });

  document.getElementById('playlist-form').addEventListener('submit', function (event) {
    event.preventDefault();
    if (!editing) return;
    var service = editing;
    if (editingMode === 'remove') {
      library.remove(settings[service], removingUrl);
      titleRequests[service] += 1;
      stopped[service] = false;
      saveSettings();
      renderPlayer(service);
      loadPlaylistTitle(service);
      closeEditor();
      document.querySelector('.card-heading [data-edit="' + service + '"]').focus();
      announce('Usunięto playlistę ' + names[service] + ' z tej przeglądarki.');
      return;
    }
    var playlist = parse(editing, urlInput.value);
    if (!playlist) {
      errorMessage.textContent = editing === 'spotify' ? 'Wpisz 22-znakowe ID lub pełny link do playlisty Spotify. Link do utworu lub profilu nie jest playlistą.' : 'Wpisz ID lub link do playlisty YouTube z list=… . Automatyczne miksy, „Do obejrzenia” i „Polubione” nie są obsługiwane.';
      errorMessage.hidden = false;
      urlInput.setAttribute('aria-invalid', 'true');
      urlInput.focus();
      return;
    }
    var duplicate = settings[service].playlists.some(function (record) { return record.url === playlist.url; });
    library.add(service, settings[service], playlist.url);
    stopped[service] = false;
    saveSettings();
    renderPlayer(service);
    loadPlaylistTitle(service);
    closeEditor();
    focusPlaylist(service, playlist.url);
    announce(duplicate ? 'Ta playlista jest już zapisana. Wybrano ją do odtwarzania.' : 'Dodano playlistę ' + names[service] + '.');
  });

  urlInput.addEventListener('input', clearError);
  document.getElementById('modal-close').addEventListener('click', closeEditor);
  document.getElementById('modal-cancel').addEventListener('click', closeEditor);
  modal.addEventListener('click', function (event) { if (event.target === modal) closeEditor(); });
  document.querySelectorAll('[data-remove]').forEach(function (button) {
    button.addEventListener('click', function () {
      openEditor(button.getAttribute('data-remove'), button, 'remove');
    });
  });

  document.addEventListener('keydown', function (event) {
    if (modal.hidden) return;
    if (event.key === 'Escape') { event.preventDefault(); closeEditor(); }
    if (event.key === 'Tab') {
      var focusable = Array.prototype.filter.call(modal.querySelectorAll('button, input, [tabindex="0"]'), function (element) { return !element.hidden && !element.disabled; });
      var first = focusable[0];
      var last = focusable[focusable.length - 1];
      var outsideControls = focusable.indexOf(document.activeElement) < 0;
      if (event.shiftKey && (document.activeElement === first || outsideControls)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    }
  });

  document.querySelectorAll('[data-sample]').forEach(function (button) {
    button.addEventListener('click', function () {
      var service = button.getAttribute('data-sample');
      library.add(service, settings[service], samples[service]);
      stopped[service] = false;
      saveSettings();
      renderPlayer(service);
      loadPlaylistTitle(service);
      document.querySelector('.card-heading [data-edit="' + service + '"]').focus();
      announce('Włączono przykładową playlistę ' + names[service] + '.');
    });
  });

  document.querySelectorAll('[data-reload]').forEach(function (button) {
    button.addEventListener('click', function () {
      var service = button.getAttribute('data-reload');
      stopped[service] = false;
      renderPlayer(service, true);
      announce('Ponownie wczytano odtwarzacz ' + names[service] + '.');
    });
  });

  document.querySelectorAll('[data-stop]').forEach(function (button) {
    button.addEventListener('click', function () {
      var service = button.getAttribute('data-stop');
      stopped[service] = !stopped[service];
      renderPlayer(service);
      announce((stopped[service] ? 'Zatrzymano ' : 'Wczytano ponownie ') + 'odtwarzacz ' + names[service] + '.');
    });
  });

  document.getElementById('theme-toggle').addEventListener('click', function () {
    settings.theme = settings.theme === 'dark' ? 'light' : 'dark';
    applyTheme();
    saveSettings();
  });

  var fullscreenButton = document.getElementById('fullscreen-toggle');
  if (document.fullscreenEnabled && document.documentElement.requestFullscreen) {
    fullscreenButton.hidden = false;
    fullscreenButton.addEventListener('click', function () {
      var operation;
      try { operation = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); }
      catch (error) { announce('Ta przeglądarka nie pozwala włączyć pełnego ekranu.'); }
      if (operation && operation.catch) operation.catch(function () { announce('Ta przeglądarka nie pozwala włączyć pełnego ekranu.'); });
    });
    document.addEventListener('fullscreenchange', function () {
      var active = Boolean(document.fullscreenElement);
      document.getElementById('fullscreen-label').textContent = active ? 'Zamknij pełny ekran' : 'Pełny ekran';
      fullscreenButton.setAttribute('aria-label', active ? 'Zamknij pełny ekran' : 'Włącz pełny ekran');
    });
  }

  function updateConnection() { document.getElementById('offline-message').hidden = navigator.onLine !== false; }
  window.addEventListener('online', updateConnection);
  window.addEventListener('offline', updateConnection);
  window.addEventListener('pageshow', function () { updateClock(); updateConnection(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) updateClock(); });

  readSettings();
  applyTheme();
  services.forEach(function (service) { renderPlayer(service); loadPlaylistTitle(service); });
  updateClock();
  updateConnection();
  window.setInterval(updateClock, 1000);
}());
