(function () {
  'use strict';

  var STORAGE_KEY = 'li-dashboard:v1';
  var services = ['spotify', 'youtube'];
  var names = { spotify: 'Spotify', youtube: 'YouTube' };
  var samples = {
    spotify: { url: 'https://open.spotify.com/playlist/37i9dQZF1DX4WYpdgoIcn6' },
    youtube: { url: 'https://www.youtube.com/playlist?list=PL1B627337ED6F55F0' }
  };
  var settings = { theme: 'dark', themeMode: 'auto', location: null, locationPromptDismissed: false, spotify: null, youtube: null };
  var library = window.LiPlaylistLibrary;
  var solarTheme = window.LiSolarTheme;
  var stopped = { spotify: false, youtube: false };
  var editing = null;
  var editingMode = 'add';
  var removingUrl = null;
  var returnFocus = null;
  var activeModal = null;
  var lastThemeCheckMinute = -1;
  var modal = document.getElementById('playlist-modal');
  var urlInput = document.getElementById('playlist-url');
  var titleRequests = { spotify: 0, youtube: 0 };
  var errorMessage = document.getElementById('playlist-error');
  var locationModal = document.getElementById('location-modal');
  var locationInput = document.getElementById('location-coords');
  var locationError = document.getElementById('location-error');
  var locationDetectButton = document.getElementById('location-detect');
  var locationClearButton = document.getElementById('location-clear');
  var locationCancelButton = document.getElementById('location-cancel');
  var locationSettingsButton = document.getElementById('location-settings-button');
  var sunTimesElement = document.getElementById('sun-times');
  var lastSunTimesDayKey = '';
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
    var fallbackTheme = saved.theme === 'light' ? 'light' : 'dark';
    settings.location = solarTheme ? solarTheme.normalizeLocation(saved.location) : null;
    settings.locationPromptDismissed = Boolean(saved.locationPromptDismissed);
    settings.themeMode = settings.location && solarTheme ? solarTheme.normalizeMode(saved.themeMode) : fallbackTheme;
    settings.theme = solarTheme ? solarTheme.resolveTheme(settings.themeMode, new Date(), settings.location, fallbackTheme) : fallbackTheme;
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

  function formatClockTime(date) {
    if (!(date instanceof Date) || isNaN(date.getTime())) return '--:--';
    return String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0');
  }

  function updateSunTimes(now, force) {
    if (!sunTimesElement) return;
    if (!settings.location || !solarTheme) {
      sunTimesElement.hidden = true;
      sunTimesElement.textContent = '';
      sunTimesElement.removeAttribute('title');
      lastSunTimesDayKey = '';
      return;
    }
    var date = now instanceof Date ? now : new Date();
    var dayKey = date.getFullYear() + '-' + date.getMonth() + '-' + date.getDate() + ':' + settings.location.lat + ',' + settings.location.lon;
    if (!force && dayKey === lastSunTimesDayKey) return;
    lastSunTimesDayKey = dayKey;
    var schedule = solarTheme.getSolarSchedule(date, settings.location);
    if (!schedule) {
      sunTimesElement.hidden = true;
      sunTimesElement.textContent = '';
      sunTimesElement.removeAttribute('title');
      return;
    }
    if (schedule.sunrise && schedule.sunset) {
      sunTimesElement.textContent = 'Wschód ' + formatClockTime(schedule.sunrise) + ' · Zachód ' + formatClockTime(schedule.sunset);
      sunTimesElement.title = 'Automatyczny wygląd: jasny od ' + formatClockTime(schedule.lightStart) + ', ciemny od ' + formatClockTime(schedule.darkStart);
    } else if (schedule.polarState === 'day') {
      sunTimesElement.textContent = 'Dzień polarny';
      sunTimesElement.removeAttribute('title');
    } else if (schedule.polarState === 'night') {
      sunTimesElement.textContent = 'Noc polarna';
      sunTimesElement.removeAttribute('title');
    } else {
      sunTimesElement.hidden = true;
      return;
    }
    sunTimesElement.hidden = false;
  }

  function updateLocationFooter() {
    if (!locationSettingsButton) return;
    if (settings.location && solarTheme) {
      locationSettingsButton.textContent = 'Lokalizacja: ' + solarTheme.formatCoordinates(settings.location) + ' (zmień)';
    } else {
      locationSettingsButton.textContent = 'Automatyczny wygląd: ustaw lokalizację';
    }
  }

  function applyTheme(now) {
    var date = now instanceof Date ? now : new Date();
    var hasLocation = Boolean(settings.location && solarTheme);
    var resolved = solarTheme
      ? solarTheme.resolveTheme(settings.themeMode, date, settings.location, settings.theme)
      : (settings.theme === 'light' ? 'light' : 'dark');
    settings.theme = resolved;
    document.documentElement.setAttribute('data-theme', resolved);
    document.querySelector('meta[name="theme-color"]').setAttribute('content', resolved === 'dark' ? '#111617' : '#eef2ef');
    var toggle = document.getElementById('theme-toggle');
    var labelEl = document.getElementById('theme-label');
    var iconUse = document.getElementById('theme-icon');
    var iconId;
    var label;
    var ariaLabel;
    var title;
    if (hasLocation && settings.themeMode === 'auto') {
      var schedule = solarTheme.getSolarSchedule(date, settings.location);
      var coordsLabel = solarTheme.formatCoordinates(settings.location);
      iconId = '#icon-sunset';
      label = resolved === 'light' ? 'Auto · jasny' : 'Auto · ciemny';
      ariaLabel = 'Wygląd: automatyczny (teraz ' + (resolved === 'light' ? 'jasny' : 'ciemny') + '). Zmień wygląd';
      if (schedule && schedule.lightStart && schedule.darkStart) {
        title = 'Tryb automatyczny (' + coordsLabel + '): jasny od ' + formatClockTime(schedule.lightStart) + ', ciemny od ' + formatClockTime(schedule.darkStart) + '. Kliknij, aby zmienić wygląd.';
      } else if (schedule && schedule.polarState) {
        title = 'Tryb automatyczny (' + coordsLabel + '): ' + (schedule.polarState === 'day' ? 'dzień polarny' : 'noc polarna') + '. Kliknij, aby zmienić wygląd.';
      } else {
        title = 'Tryb automatyczny (' + coordsLabel + '). Kliknij, aby zmienić wygląd.';
      }
    } else if (hasLocation) {
      iconId = settings.themeMode === 'light' ? '#icon-sun' : '#icon-moon';
      label = settings.themeMode === 'light' ? 'Jasny' : 'Ciemny';
      ariaLabel = 'Wygląd: ' + label.toLowerCase() + '. Zmień wygląd';
      title = (settings.themeMode === 'light' ? 'Stały jasny wygląd.' : 'Stały ciemny wygląd.') + ' Kliknij, aby zmienić wygląd.';
    } else {
      iconId = resolved === 'dark' ? '#icon-sun' : '#icon-moon';
      label = resolved === 'dark' ? 'Jasny wygląd' : 'Ciemny wygląd';
      ariaLabel = 'Włącz ' + label.toLowerCase();
      title = 'Zmień wygląd';
    }
    labelEl.textContent = label;
    toggle.setAttribute('aria-label', ariaLabel);
    toggle.setAttribute('title', title);
    if (iconUse) iconUse.setAttribute('href', iconId);
  }

  function updateClock(forceThemeCheck) {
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
    updateSunTimes(now, Boolean(forceThemeCheck));
    var minute = Math.floor(now.getTime() / 60000);
    if (settings.location && settings.themeMode === 'auto' && (forceThemeCheck || minute !== lastThemeCheckMinute)) {
      lastThemeCheckMinute = minute;
      applyTheme(now);
    }
  }

  function clearError() {
    errorMessage.hidden = true;
    errorMessage.textContent = '';
    urlInput.removeAttribute('aria-invalid');
  }

  function clearLocationError() {
    locationError.hidden = true;
    locationError.textContent = '';
    locationInput.removeAttribute('aria-invalid');
  }

  function openModal(backdrop, trigger) {
    if (activeModal && activeModal !== backdrop) activeModal.hidden = true;
    activeModal = backdrop;
    returnFocus = trigger || document.activeElement;
    backdrop.hidden = false;
    document.body.classList.add('modal-open');
    // inert is a progressive enhancement; the keyboard trap below supports older browsers.
    main.setAttribute('inert', '');
    topbar.setAttribute('inert', '');
    main.setAttribute('aria-hidden', 'true');
    topbar.setAttribute('aria-hidden', 'true');
    // Focus the dialog so the car's keyboard stays closed until a tap on the input.
    backdrop.querySelector('.modal').scrollTop = 0;
    backdrop.scrollTop = 0;
    backdrop.querySelector('.modal').focus();
  }

  function closeActiveModal() {
    if (!activeModal) return;
    activeModal.hidden = true;
    activeModal = null;
    document.body.classList.remove('modal-open');
    main.removeAttribute('inert');
    topbar.removeAttribute('inert');
    main.removeAttribute('aria-hidden');
    topbar.removeAttribute('aria-hidden');
    editing = null;
    removingUrl = null;
    if (returnFocus && document.contains(returnFocus) && !returnFocus.closest('[hidden]')) returnFocus.focus();
  }

  function openEditor(service, trigger, mode) {
    editing = service;
    editingMode = mode === 'remove' ? 'remove' : 'add';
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
    openModal(modal, trigger);
  }

  function closeEditor() {
    closeActiveModal();
  }

  function openLocationModal(trigger) {
    if (!locationModal || !solarTheme) return;
    var hasLocation = Boolean(settings.location);
    document.getElementById('location-modal-title').textContent = hasLocation ? 'Zmień lokalizację automatycznego wyglądu' : 'Podaj lokalizację dla trybu jasnego i ciemnego';
    locationInput.value = hasLocation ? solarTheme.formatCoordinatesInput(settings.location) : '';
    locationClearButton.hidden = !hasLocation;
    locationCancelButton.textContent = hasLocation ? 'Anuluj' : 'Pomiń (tryb ręczny)';
    if (locationDetectButton) {
      locationDetectButton.hidden = !(navigator.geolocation && typeof navigator.geolocation.getCurrentPosition === 'function');
      locationDetectButton.disabled = false;
      locationDetectButton.textContent = 'Pobierz z urządzenia';
    }
    clearLocationError();
    openModal(locationModal, trigger);
  }

  function dismissLocationModal() {
    if (!settings.location && !settings.locationPromptDismissed) {
      settings.locationPromptDismissed = true;
      saveSettings();
    }
    closeActiveModal();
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

  if (locationModal && solarTheme) {
    locationInput.addEventListener('input', clearLocationError);
    document.getElementById('location-modal-close').addEventListener('click', dismissLocationModal);
    locationCancelButton.addEventListener('click', dismissLocationModal);
    locationModal.addEventListener('click', function (event) { if (event.target === locationModal) dismissLocationModal(); });

    document.getElementById('location-form').addEventListener('submit', function (event) {
      event.preventDefault();
      var coords = solarTheme.parseCoordinates(locationInput.value);
      if (!coords) {
        locationError.textContent = 'Wpisz poprawne współrzędne, np. 52.2297, 21.0122 (szerokość od -90 do 90, długość od -180 do 180).';
        locationError.hidden = false;
        locationInput.setAttribute('aria-invalid', 'true');
        locationInput.focus();
        return;
      }
      settings.location = coords;
      settings.locationPromptDismissed = false;
      settings.themeMode = 'auto';
      lastThemeCheckMinute = -1;
      var now = new Date();
      applyTheme(now);
      updateSunTimes(now, true);
      updateLocationFooter();
      saveSettings();
      closeActiveModal();
      announce('Zapisano lokalizację i włączono automatyczny wygląd.');
    });

    locationClearButton.addEventListener('click', function () {
      settings.location = null;
      settings.locationPromptDismissed = true;
      settings.themeMode = settings.theme === 'light' ? 'light' : 'dark';
      var now = new Date();
      applyTheme(now);
      updateSunTimes(now, true);
      updateLocationFooter();
      saveSettings();
      closeActiveModal();
      announce('Usunięto lokalizację. Wygląd przełączany ręcznie.');
    });

    locationDetectButton.addEventListener('click', function () {
      if (!navigator.geolocation || typeof navigator.geolocation.getCurrentPosition !== 'function') return;
      clearLocationError();
      locationDetectButton.disabled = true;
      locationDetectButton.textContent = 'Pobieranie lokalizacji…';
      navigator.geolocation.getCurrentPosition(function (position) {
        locationDetectButton.disabled = false;
        locationDetectButton.textContent = 'Pobierz z urządzenia';
        var coords = solarTheme.normalizeLocation({
          lat: position && position.coords && position.coords.latitude,
          lon: position && position.coords && position.coords.longitude
        });
        if (!coords) {
          locationError.textContent = 'Nie udało się odczytać współrzędnych. Wpisz je ręcznie.';
          locationError.hidden = false;
          return;
        }
        locationInput.value = solarTheme.formatCoordinatesInput(coords);
        document.getElementById('location-submit').focus();
        announce('Pobrano współrzędne z urządzenia. Kliknij Zapisz, aby zatwierdzić.');
      }, function () {
        locationDetectButton.disabled = false;
        locationDetectButton.textContent = 'Pobierz z urządzenia';
        locationError.textContent = 'Nie udało się pobrać lokalizacji z urządzenia. Wpisz współrzędne ręcznie.';
        locationError.hidden = false;
      }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 });
    });

    locationSettingsButton.addEventListener('click', function () {
      openLocationModal(locationSettingsButton);
    });
  }

  document.querySelectorAll('[data-remove]').forEach(function (button) {
    button.addEventListener('click', function () {
      openEditor(button.getAttribute('data-remove'), button, 'remove');
    });
  });

  document.addEventListener('keydown', function (event) {
    if (!activeModal || activeModal.hidden) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      if (activeModal === locationModal) dismissLocationModal();
      else closeEditor();
    }
    if (event.key === 'Tab') {
      var focusable = Array.prototype.filter.call(activeModal.querySelectorAll('button, input, [tabindex="0"]'), function (element) { return !element.hidden && !element.disabled; });
      var first = focusable[0];
      var last = focusable[focusable.length - 1];
      var outsideControls = focusable.indexOf(document.activeElement) < 0;
      if (event.shiftKey && (document.activeElement === first || outsideControls)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !activeModal.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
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
    var now = new Date();
    if (solarTheme) {
      settings.themeMode = solarTheme.nextThemeMode(settings.themeMode, now, settings.location, settings.theme);
    } else {
      settings.theme = settings.theme === 'dark' ? 'light' : 'dark';
      settings.themeMode = settings.theme;
    }
    lastThemeCheckMinute = Math.floor(now.getTime() / 60000);
    applyTheme(now);
    saveSettings();
    if (settings.location && settings.themeMode === 'auto') {
      announce('Włączono automatyczny wygląd (teraz ' + (settings.theme === 'light' ? 'jasny' : 'ciemny') + ').');
    } else {
      announce('Włączono ' + (settings.theme === 'light' ? 'jasny' : 'ciemny') + ' wygląd.');
    }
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
  window.addEventListener('pageshow', function () { updateClock(true); updateConnection(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) updateClock(true); });

  readSettings();
  applyTheme(new Date());
  updateLocationFooter();
  services.forEach(function (service) { renderPlayer(service); loadPlaylistTitle(service); });
  updateClock(true);
  updateConnection();
  window.setInterval(updateClock, 1000);
  if (solarTheme && !settings.location && !settings.locationPromptDismissed) {
    openLocationModal();
  }
}());
