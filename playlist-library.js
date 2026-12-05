(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./playlist-links.js'));
  } else {
    root.LiPlaylistLibrary = factory(root.LiPlaylistLinks);
  }
}(typeof window !== 'undefined' ? window : this, function (links) {
  'use strict';

  function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function isLibrary(value) {
    return isRecord(value) && Array.isArray(value.playlists);
  }

  function normalizeRecord(service, raw) {
    if (typeof raw !== 'string' && !isRecord(raw)) return null;
    var value = typeof raw === 'string' ? raw : raw.url;
    var playlist = service === 'spotify' ? links.parseSpotifyPlaylist(value) :
      service === 'youtube' ? links.parseYouTubePlaylist(value) : null;
    if (!playlist) return null;
    var title = typeof raw.title === 'string' ? raw.title.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
    return { url: playlist.url, title: title };
  }

  function findIndex(library, url) {
    if (!isLibrary(library) || typeof url !== 'string') return -1;
    for (var index = 0; index < library.playlists.length; index += 1) {
      if (isRecord(library.playlists[index]) && library.playlists[index].url === url) return index;
    }
    return -1;
  }

  function append(service, library, raw) {
    var record = normalizeRecord(service, raw);
    if (!record) return null;
    var index = findIndex(library, record.url);
    if (index >= 0) return library.playlists[index];
    library.playlists.push(record);
    return record;
  }

  function create(service, saved, defaults) {
    var library = { playlists: [], activeUrl: null };
    var initialized = isLibrary(saved);
    if (initialized) {
      saved.playlists.forEach(function (record) {
        if (isRecord(record)) append(service, library, record);
      });
      if (findIndex(library, saved.activeUrl) >= 0) library.activeUrl = saved.activeUrl;
    } else {
      // Older versions saved just one record per provider. Keep that selection.
      var previous = isRecord(saved) && append(service, library, saved);
      if (previous) library.activeUrl = previous.url;
      if (Array.isArray(defaults)) defaults.forEach(function (record) {
        if (isRecord(record)) append(service, library, record);
      });
    }
    // An initialized, deliberately empty library must stay empty after reload.
    if (!library.activeUrl && library.playlists.length) library.activeUrl = library.playlists[0].url;
    return library;
  }

  function getActive(library) {
    var index = findIndex(library, library && library.activeUrl);
    return index >= 0 ? library.playlists[index] : null;
  }

  function add(service, library, raw) {
    if (!isLibrary(library)) return null;
    var record = append(service, library, raw);
    if (record) library.activeUrl = record.url;
    return record;
  }

  function select(library, url) {
    if (findIndex(library, url) < 0) return false;
    library.activeUrl = url;
    return true;
  }

  function remove(library, url) {
    var index = findIndex(library, url);
    if (index < 0) return false;
    library.playlists.splice(index, 1);
    if (library.activeUrl === url) {
      var next = library.playlists[Math.min(index, library.playlists.length - 1)];
      library.activeUrl = next ? next.url : null;
    }
    return true;
  }

  return { create: create, getActive: getActive, add: add, select: select, remove: remove };
}));
