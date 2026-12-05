const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const library = require('../playlist-library.js');
const links = require('../playlist-links.js');

const spotifyId = '37i9dQZF1DX4WYpdgoIcn6';
const secondId = '1QkdXx1YHG7UmH4kwZWoWK';
const thirdId = '1234567890123456789012';
const spotifyUrl = `https://open.spotify.com/playlist/${spotifyId}`;
const secondUrl = `https://open.spotify.com/playlist/${secondId}`;
const thirdUrl = `https://open.spotify.com/playlist/${thirdId}`;
const youtubeUrl = 'https://www.youtube.com/playlist?list=PLC77007E23FF423C6';

test('a fresh library starts with valid canonical defaults and selects the first', () => {
  const state = library.create('spotify', null, [
    { url: `${spotifyUrl}?si=tracking`, title: '  Do\n auta  ' },
    { url: secondUrl, title: 'Druga' },
    { url: spotifyUrl, title: 'Duplicate' },
    { url: youtubeUrl, title: 'Wrong provider' },
    null
  ]);
  assert.deepEqual(state, {
    playlists: [{ url: spotifyUrl, title: 'Do auta' }, { url: secondUrl, title: 'Druga' }],
    activeUrl: spotifyUrl
  });
  assert.equal(library.getActive(state), state.playlists[0]);
});

test('legacy single playlist migrates without losing its selection or cached title', () => {
  const old = { url: `${secondUrl}?si=old`, title: '  Old   title ', name: 'Ignored manual name' };
  const state = library.create('spotify', old, [{ url: spotifyUrl, title: 'Default' }]);
  assert.deepEqual(state, {
    playlists: [{ url: secondUrl, title: 'Old title' }, { url: spotifyUrl, title: 'Default' }],
    activeUrl: secondUrl
  });
  assert.deepEqual(old, { url: `${secondUrl}?si=old`, title: '  Old   title ', name: 'Ignored manual name' });
  assert.equal(library.create('spotify', { url: secondUrl, name: 'Old manual name' }, []).playlists[0].title, '');
});

test('modern storage preserves active selection and does not add defaults again', () => {
  const saved = {
    playlists: [{ url: spotifyUrl, title: 'First' }, { url: secondUrl, title: 'Second' }],
    activeUrl: secondUrl
  };
  const state = library.create('spotify', saved, [{ url: thirdUrl, title: 'New default' }]);
  assert.deepEqual(state, saved);
  assert.notEqual(state.playlists, saved.playlists);
  assert.notEqual(state.playlists[0], saved.playlists[0]);
  assert.deepEqual(library.create('spotify', { playlists: [], activeUrl: null }, [{ url: spotifyUrl }]), {
    playlists: [], activeUrl: null
  });
});

test('stored records are validated, deduplicated and titles are bounded plain text', () => {
  const state = library.create('spotify', {
    playlists: [
      null, [], spotifyUrl, { url: 'javascript:alert(1)' }, { url: youtubeUrl },
      { url: `${spotifyUrl}?si=share`, title: 'x'.repeat(250) },
      { url: spotifyUrl, title: 'Duplicate title' },
      { url: secondUrl, title: 123 }
    ],
    activeUrl: 'https://evil.test'
  }, []);
  assert.deepEqual(state, {
    playlists: [{ url: spotifyUrl, title: 'x'.repeat(200) }, { url: secondUrl, title: '' }],
    activeUrl: spotifyUrl
  });
});

test('unexpected storage shapes and unknown services fail safely', () => {
  [null, undefined, [], 'corrupt', 42, true, { playlists: 'bad' }, { url: null }].forEach(saved => {
    assert.deepEqual(library.create('spotify', saved, 'bad defaults'), { playlists: [], activeUrl: null });
  });
  assert.deepEqual(library.create('unsupported', { url: spotifyUrl }, [{ url: spotifyUrl }]), {
    playlists: [], activeUrl: null
  });
  assert.deepEqual(library.create('youtube', { playlists: [{ url: 'https://www.youtube.com/playlist?list=RDabc123456789' }] }, []), {
    playlists: [], activeUrl: null
  });
});

test('adding a playlist activates it and canonical duplicates reuse their cached title', () => {
  const state = library.create('spotify', null, [{ url: spotifyUrl, title: 'Cached title' }]);
  const added = library.add('spotify', state, { url: secondId, title: '  Second\t playlist ' });
  assert.deepEqual(added, { url: secondUrl, title: 'Second playlist' });
  assert.equal(library.getActive(state), added);
  const duplicate = library.add('spotify', state, { url: `${spotifyUrl}?si=tracking`, title: 'Replacement' });
  assert.equal(duplicate, state.playlists[0]);
  assert.equal(duplicate.title, 'Cached title');
  assert.equal(state.playlists.length, 2);
  assert.equal(state.activeUrl, spotifyUrl);
  const snapshot = JSON.stringify(state);
  assert.equal(library.add('spotify', state, youtubeUrl), null);
  assert.equal(JSON.stringify(state), snapshot);
});

test('YouTube libraries accept bare IDs and preserve playlist identifier case', () => {
  const state = library.create('youtube', null, []);
  const record = library.add('youtube', state, 'PL_example-ID_1234');
  assert.deepEqual(record, { url: 'https://www.youtube.com/playlist?list=PL_example-ID_1234', title: '' });
  assert.equal(state.activeUrl, record.url);
  assert.equal(library.add('youtube', state, 'RDM7lc1UVf-VE'), null);
  assert.equal(state.playlists.length, 1);
});

test('selection only activates a saved playlist and persists through normalization', () => {
  const state = library.create('spotify', null, [{ url: spotifyUrl }, { url: secondUrl }]);
  assert.equal(library.select(state, secondUrl), true);
  assert.equal(library.getActive(state).url, secondUrl);
  assert.equal(library.select(state, thirdUrl), false);
  assert.equal(state.activeUrl, secondUrl);
  assert.deepEqual(library.create('spotify', JSON.parse(JSON.stringify(state)), []), state);
});

test('removing an inactive playlist preserves selection and active removal chooses its next neighbor', () => {
  const state = library.create('spotify', null, [{ url: spotifyUrl }, { url: secondUrl }, { url: thirdUrl }]);
  library.select(state, secondUrl);
  assert.equal(library.remove(state, spotifyUrl), true);
  assert.equal(state.activeUrl, secondUrl);
  assert.equal(library.remove(state, secondUrl), true);
  assert.equal(state.activeUrl, thirdUrl);
  assert.equal(library.getActive(state).url, thirdUrl);
  assert.equal(library.remove(state, secondUrl), false);
  assert.equal(library.remove(state, thirdUrl), true);
  assert.equal(library.getActive(state), null);
  assert.deepEqual(state, { playlists: [], activeUrl: null });
  assert.deepEqual(library.create('spotify', JSON.parse(JSON.stringify(state)), [{ url: spotifyUrl }]), state);
});

test('removing the final active item selects the preceding playlist', () => {
  const state = library.create('spotify', null, [{ url: spotifyUrl }, { url: secondUrl }, { url: thirdUrl }]);
  library.select(state, thirdUrl);
  assert.equal(library.remove(state, thirdUrl), true);
  assert.equal(state.activeUrl, secondUrl);
  library.select(state, spotifyUrl);
  assert.equal(library.remove(state, spotifyUrl), true);
  assert.equal(state.activeUrl, secondUrl);
});

test('malformed mutation targets and missing selections are safe', () => {
  [null, undefined, false, {}, [], { playlists: null }].forEach(state => {
    assert.equal(library.getActive(state), null);
    assert.equal(library.add('spotify', state, spotifyId), null);
    assert.equal(library.select(state, spotifyUrl), false);
    assert.equal(library.remove(state, spotifyUrl), false);
  });
  const state = { playlists: [null, {}], activeUrl: spotifyUrl };
  assert.equal(library.getActive(state), null);
  assert.equal(library.select(state, spotifyUrl), false);
  assert.equal(library.remove(state, spotifyUrl), false);
});

test('browser script exports the API using the existing playlist parser', () => {
  const context = { window: { LiPlaylistLinks: links } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../playlist-library.js'), 'utf8'), context);
  const browserLibrary = context.window.LiPlaylistLibrary;
  assert.deepEqual(Object.keys(browserLibrary).sort(), ['add', 'create', 'getActive', 'remove', 'select']);
  const state = browserLibrary.create('spotify', null, [{ url: spotifyUrl }]);
  assert.equal(browserLibrary.getActive(state).url, spotifyUrl);
});
