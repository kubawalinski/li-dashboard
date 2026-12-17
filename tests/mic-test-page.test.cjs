const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const pagePath = path.join(root, 'mic-test.html');
const page = fs.readFileSync(pagePath, 'utf8');

test('mic test page is a single root file with no external dependencies', () => {
  assert.equal(fs.existsSync(pagePath), true);
  assert.match(page, /<title>Test mikrofonu<\/title>/);
  assert.match(page, /lang="pl"/);
  assert.doesNotMatch(page, /<script[^>]+src=/i);
  assert.doesNotMatch(page, /<link[^>]+href=/i);
  assert.doesNotMatch(page, /@import/i);
  assert.doesNotMatch(page, /url\(\s*['"]?(?:https?:|\/\/)/i);
  assert.equal(/https?:\/\//i.test(page), false);
  assert.equal(page.includes('localStorage'), false);
  assert.equal(page.includes('li-dashboard'), false);
});

test('dashboard does not link to the mic test page', () => {
  for (const file of ['index.html', 'app.js', 'styles.css', 'manifest.webmanifest', 'solar-theme.js']) {
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    assert.equal(text.includes('mic-test'), false, file);
  }
});

test('page exposes the requested controls and diagnostics', () => {
  const required = [
    'Nagraj',
    "textContent = 'Stop'",
    'Test dyktowania (pl-PL)',
    'Kopiuj raport',
    'window.isSecureContext',
    'location.protocol',
    'navigator.userAgent',
    'navigator.mediaDevices',
    'getUserMedia({ audio: true })',
    'MediaRecorder',
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'SpeechRecognition',
    'webkitSpeechRecognition',
    "name: 'microphone'",
    'enumerateDevices',
    'audioinput',
    'createAnalyser',
    'getByteTimeDomainData',
    'pl-PL',
    '<audio id="playback" controls',
    'name=',
    'message='
  ];
  for (const needle of required) {
    assert.equal(page.includes(needle), true, needle);
  }
  assert.match(page, /navigator\.mediaDevices\.getUserMedia\(\{\s*audio:\s*true\s*\}\)/);
});

test('inline script parses', () => {
  const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 1);
  const tmp = path.join(os.tmpdir(), 'mic-test-inline-check.js');
  fs.writeFileSync(tmp, scripts[0][1]);
  execFileSync(process.execPath, ['--check', tmp], { stdio: 'pipe' });
});
