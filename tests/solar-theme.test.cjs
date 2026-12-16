const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const solar = require('../solar-theme.js');

const WARSAW = { lat: 52.2297, lon: 21.0122 };
const NEW_YORK = { lat: 40.7128, lon: -74.006 };
const TOKYO = { lat: 35.6762, lon: 139.6503 };
const TROMSO = { lat: 69.6492, lon: 18.9553 };

test('parseCoordinates accepts Google Maps, space, semicolon and compass formats', () => {
  assert.deepEqual(solar.parseCoordinates('52.2297, 21.0122'), WARSAW);
  assert.deepEqual(solar.parseCoordinates('52.2297 21.0122'), WARSAW);
  assert.deepEqual(solar.parseCoordinates('52,2297; 21,0122'), WARSAW);
  assert.deepEqual(solar.parseCoordinates('52.2297° N, 21.0122° E'), WARSAW);
  assert.deepEqual(solar.parseCoordinates('40.7128 N, 74.0060 W'), NEW_YORK);
  assert.deepEqual(solar.parseCoordinates('33.8688° S, 151.2093° E'), { lat: -33.8688, lon: 151.2093 });
  assert.deepEqual(solar.parseCoordinates('-33.86884, 151.20929'), { lat: -33.8688, lon: 151.2093 });
});

test('parseCoordinates rejects malformed, out-of-range and contradictory inputs', () => {
  const invalid = [
    '', '   ', null, undefined, 52.2, {},
    '52.2297', '52.2297, 21.0122, 10',
    '90.0001, 21.0', '-91, 21', '52, 180.1', '52, -181',
    '52.2 E, 21.0 N', '52.2 N, 21.0 N', '-52.2 S, 21.0 E',
    'NaN, 21', 'Infinity, 21', 'Warszawa'
  ];
  for (const input of invalid) {
    assert.equal(solar.parseCoordinates(input), null, `should reject ${String(input)}`);
  }
});

test('formatCoordinates and formatCoordinatesInput format valid locations cleanly', () => {
  assert.equal(solar.formatCoordinates(WARSAW), '52.23°N, 21.01°E');
  assert.equal(solar.formatCoordinates(NEW_YORK), '40.71°N, 74.01°W');
  assert.equal(solar.formatCoordinatesInput(WARSAW), '52.2297, 21.0122');
  assert.equal(solar.formatCoordinates(null), '');
  assert.equal(solar.formatCoordinatesInput({ lat: 999, lon: 0 }), '');
});

test('solar schedule matches official sunrise/sunset horizon across seasons in central Europe', () => {
  const samples = [
    { date: '2026-03-20T12:00:00Z', srMinUtc: 4 * 60 + 38, ssMinUtc: 16 * 60 + 49 },
    { date: '2026-06-21T12:00:00Z', srMinUtc: 2 * 60 + 14, ssMinUtc: 19 * 60 + 1 },
    { date: '2026-09-23T12:00:00Z', srMinUtc: 4 * 60 + 23, ssMinUtc: 16 * 60 + 32 },
    { date: '2026-12-21T12:00:00Z', srMinUtc: 6 * 60 + 43, ssMinUtc: 14 * 60 + 25 }
  ];
  for (const item of samples) {
    const schedule = solar.getSolarSchedule(new Date(item.date), WARSAW);
    assert.ok(schedule.sunrise instanceof Date);
    assert.ok(schedule.sunset instanceof Date);
    const srMin = schedule.sunrise.getUTCHours() * 60 + schedule.sunrise.getUTCMinutes();
    const ssMin = schedule.sunset.getUTCHours() * 60 + schedule.sunset.getUTCMinutes();
    assert.ok(Math.abs(srMin - item.srMinUtc) <= 3, `sunrise drift on ${item.date}: got ${srMin}, expected ~${item.srMinUtc}`);
    assert.ok(Math.abs(ssMin - item.ssMinUtc) <= 3, `sunset drift on ${item.date}: got ${ssMin}, expected ~${item.ssMinUtc}`);
    assert.ok(Math.abs(solar.getSunAltitude(schedule.sunrise, WARSAW) - solar.SUNRISE_ALTITUDE_DEG) < 0.05);
    assert.ok(Math.abs(solar.getSunAltitude(schedule.sunset, WARSAW) - solar.SUNRISE_ALTITUDE_DEG) < 0.05);
  }
});

test('auto theme switches to light 15 minutes after sunrise and dark 15 minutes before sunset', () => {
  const schedule = solar.getSolarSchedule(new Date('2026-12-21T12:00:00Z'), WARSAW);
  assert.equal(schedule.lightStart.getTime() - schedule.sunrise.getTime(), 15 * 60000);
  assert.equal(schedule.sunset.getTime() - schedule.darkStart.getTime(), 15 * 60000);

  assert.equal(solar.getAutoTheme(new Date(schedule.sunrise.getTime()), WARSAW), 'dark');
  assert.equal(solar.getAutoTheme(new Date(schedule.lightStart.getTime() - 1000), WARSAW), 'dark');
  assert.equal(solar.getAutoTheme(new Date(schedule.lightStart.getTime()), WARSAW), 'light');
  assert.equal(solar.getAutoTheme(new Date(schedule.darkStart.getTime() - 1000), WARSAW), 'light');
  assert.equal(solar.getAutoTheme(new Date(schedule.darkStart.getTime()), WARSAW), 'dark');
  assert.equal(solar.getAutoTheme(new Date(schedule.sunset.getTime()), WARSAW), 'dark');
});

test('auto theme handles western and eastern longitudes across UTC date boundaries', () => {
  // 2026-06-21 20:00 EDT = 2026-06-22T00:00Z (sunset in New York is ~20:30 EDT = 00:30Z)
  assert.equal(solar.getAutoTheme(new Date('2026-06-22T00:00:00Z'), NEW_YORK), 'light');
  // 2026-06-21 20:20 EDT = 2026-06-22T00:20Z (within 15 min before sunset -> dark)
  assert.equal(solar.getAutoTheme(new Date('2026-06-22T00:20:00Z'), NEW_YORK), 'dark');

  // 2026-06-21 04:30 JST = 2026-06-20T19:30Z (sunrise in Tokyo is ~04:25 JST = 19:25Z; +15 min is 19:40Z)
  assert.equal(solar.getAutoTheme(new Date('2026-06-20T19:30:00Z'), TOKYO), 'dark');
  // 2026-06-21 05:00 JST = 2026-06-20T20:00Z (more than 15 min after sunrise -> light)
  assert.equal(solar.getAutoTheme(new Date('2026-06-20T20:00:00Z'), TOKYO), 'light');
});

test('polar day stays light and polar night stays dark without NaN', () => {
  const summer = solar.getSolarSchedule(new Date('2026-06-21T12:00:00Z'), TROMSO);
  assert.equal(summer.polarState, 'day');
  assert.equal(solar.getAutoTheme(new Date('2026-06-21T23:00:00Z'), TROMSO), 'light');

  const winter = solar.getSolarSchedule(new Date('2026-12-21T12:00:00Z'), TROMSO);
  assert.equal(winter.polarState, 'night');
  assert.equal(solar.getAutoTheme(new Date('2026-12-21T12:00:00Z'), TROMSO), 'dark');
});

test('nextThemeMode flips visual look immediately on first tap from Auto and visits all three modes', () => {
  const day = new Date('2026-06-21T12:00:00Z');
  assert.equal(solar.resolveTheme('auto', day, WARSAW), 'light');
  assert.equal(solar.nextThemeMode('auto', day, WARSAW), 'dark');
  assert.equal(solar.nextThemeMode('dark', day, WARSAW), 'light');
  assert.equal(solar.nextThemeMode('light', day, WARSAW), 'auto');

  const night = new Date('2026-06-21T22:00:00Z');
  assert.equal(solar.resolveTheme('auto', night, WARSAW), 'dark');
  assert.equal(solar.nextThemeMode('auto', night, WARSAW), 'light');
  assert.equal(solar.nextThemeMode('light', night, WARSAW), 'dark');
  assert.equal(solar.nextThemeMode('dark', night, WARSAW), 'auto');
});

test('without saved location, theme falls back safely to manual light/dark toggle', () => {
  const now = new Date('2026-06-21T12:00:00Z');
  assert.equal(solar.getAutoTheme(now, null), null);
  assert.equal(solar.resolveTheme('auto', now, null, 'dark'), 'dark');
  assert.equal(solar.resolveTheme('auto', now, null, 'light'), 'light');
  assert.equal(solar.nextThemeMode('auto', now, null, 'dark'), 'light');
  assert.equal(solar.nextThemeMode('light', now, null, 'light'), 'dark');
});

test('browser script exports window.LiSolarTheme without CommonJS', () => {
  const code = fs.readFileSync(path.join(__dirname, '..', 'solar-theme.js'), 'utf8');
  const context = { window: {} };
  context.globalThis = context;
  vm.runInNewContext(code, context);
  assert.equal(typeof context.window.LiSolarTheme.parseCoordinates, 'function');
  assert.equal(typeof context.window.LiSolarTheme.resolveTheme, 'function');
  const parsed = context.window.LiSolarTheme.parseCoordinates('52.2297, 21.0122');
  assert.equal(parsed.lat, WARSAW.lat);
  assert.equal(parsed.lon, WARSAW.lon);
});
