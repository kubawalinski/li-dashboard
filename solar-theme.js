(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LiSolarTheme = factory();
  }
}(typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  var DEG2RAD = Math.PI / 180;
  var RAD2DEG = 180 / Math.PI;
  var MS_PER_MINUTE = 60000;
  var MS_PER_DAY = 86400000;
  var UNIX_EPOCH_JD = 2440587.5;
  var J2000_JD = 2451545.0;
  // Standard official sunrise/sunset horizon accounting for refraction (34') and solar radius (16').
  var SUNRISE_ALTITUDE_DEG = -0.833;
  var SUNRISE_ZENITH_RAD = (90 - SUNRISE_ALTITUDE_DEG) * DEG2RAD;
  var DEFAULT_OFFSET_MINUTES = 15;
  var MODES = ['auto', 'light', 'dark'];

  function toValidDate(value) {
    var date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
    return isNaN(date.getTime()) ? new Date() : date;
  }

  function normalizeDegrees(angle) {
    var value = angle % 360;
    return value < 0 ? value + 360 : value;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function roundCoord(value) {
    return Math.round(value * 10000) / 10000;
  }

  function normalizeLocation(location) {
    if (!location || typeof location !== 'object') return null;
    var lat = location.lat;
    var lon = location.lon;
    if (typeof lat !== 'number' || !isFinite(lat) || lat < -90 || lat > 90) return null;
    if (typeof lon !== 'number' || !isFinite(lon) || lon < -180 || lon > 180) return null;
    return { lat: roundCoord(lat), lon: roundCoord(lon) };
  }

  function parseCoordinatePart(raw, positiveDir, negativeDir, maxAbs) {
    var text = raw.trim().replace(/°/g, '').trim();
    var match = /^([+-]?\d+(?:[.,]\d+)?)\s*([NSEW])?$/i.exec(text);
    if (!match) return null;
    var numericText = match[1].replace(',', '.');
    var value = Number(numericText);
    if (!isFinite(value)) return null;
    var dir = match[2] ? match[2].toUpperCase() : '';
    if (dir) {
      if (dir !== positiveDir && dir !== negativeDir) return null;
      if (match[1].charAt(0) === '-' || match[1].charAt(0) === '+') return null;
      if (dir === negativeDir) value = -value;
    }
    if (Math.abs(value) > maxAbs) return null;
    return value;
  }

  function parseCoordinates(raw) {
    if (typeof raw !== 'string') return null;
    var text = raw.trim();
    if (!text || text.length > 80) return null;
    var parts;
    if (text.indexOf(';') >= 0) {
      parts = text.split(';');
    } else if (text.indexOf(',') >= 0) {
      parts = text.split(',');
    } else {
      parts = text.split(/\s+/);
    }
    if (parts.length !== 2) return null;
    var lat = parseCoordinatePart(parts[0], 'N', 'S', 90);
    var lon = parseCoordinatePart(parts[1], 'E', 'W', 180);
    if (lat === null || lon === null) return null;
    return normalizeLocation({ lat: lat, lon: lon });
  }

  function formatCoordinates(location) {
    var coords = normalizeLocation(location);
    if (!coords) return '';
    var latDir = coords.lat >= 0 ? 'N' : 'S';
    var lonDir = coords.lon >= 0 ? 'E' : 'W';
    return Math.abs(coords.lat).toFixed(2) + '°' + latDir + ', ' + Math.abs(coords.lon).toFixed(2) + '°' + lonDir;
  }

  function formatCoordinatesInput(location) {
    var coords = normalizeLocation(location);
    if (!coords) return '';
    return coords.lat.toFixed(4) + ', ' + coords.lon.toFixed(4);
  }

  // NOAA solar equations (based on Jean Meeus, Astronomical Algorithms).
  function solarParameters(julianDay) {
    var t = (julianDay - J2000_JD) / 36525;
    var l0 = normalizeDegrees(280.46646 + t * (36000.76983 + t * 0.0003032));
    var m = 357.52911 + t * (35999.05029 - 0.0001537 * t);
    var mRad = m * DEG2RAD;
    var e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
    var center = Math.sin(mRad) * (1.914602 - t * (0.004817 + 0.000014 * t))
      + Math.sin(2 * mRad) * (0.019993 - 0.000101 * t)
      + Math.sin(3 * mRad) * 0.000289;
    var trueLon = l0 + center;
    var omega = 125.04 - 1934.136 * t;
    var apparentLon = trueLon - 0.00569 - 0.00478 * Math.sin(omega * DEG2RAD);
    var meanObliquity = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
    var obliquity = meanObliquity + 0.00256 * Math.cos(omega * DEG2RAD);
    var obliquityRad = obliquity * DEG2RAD;
    var declination = Math.asin(clamp(Math.sin(obliquityRad) * Math.sin(apparentLon * DEG2RAD), -1, 1));
    var y = Math.tan(obliquityRad / 2);
    y = y * y;
    var l0Rad = l0 * DEG2RAD;
    var eqTime = 4 * RAD2DEG * (
      y * Math.sin(2 * l0Rad)
      - 2 * e * Math.sin(mRad)
      + 4 * e * y * Math.sin(mRad) * Math.cos(2 * l0Rad)
      - 0.5 * y * y * Math.sin(4 * l0Rad)
      - 1.25 * e * e * Math.sin(2 * mRad)
    );
    return { declination: declination, eqTime: eqTime };
  }

  function getSunAltitude(date, location) {
    var coords = normalizeLocation(location);
    if (!coords) return null;
    var instant = toValidDate(date);
    var jd = instant.getTime() / MS_PER_DAY + UNIX_EPOCH_JD;
    var params = solarParameters(jd);
    var utcMinutes = instant.getUTCHours() * 60
      + instant.getUTCMinutes()
      + instant.getUTCSeconds() / 60
      + instant.getUTCMilliseconds() / 60000;
    var trueSolarTime = ((utcMinutes + params.eqTime + 4 * coords.lon) % 1440 + 1440) % 1440;
    var hourAngleRad = (trueSolarTime / 4 - 180) * DEG2RAD;
    var latRad = coords.lat * DEG2RAD;
    var sinAlt = Math.sin(latRad) * Math.sin(params.declination)
      + Math.cos(latRad) * Math.cos(params.declination) * Math.cos(hourAngleRad);
    return Math.asin(clamp(sinAlt, -1, 1)) * RAD2DEG;
  }

  function computeEventUtcMinutes(dayUtcMidnightMs, latRad, lon, isSunrise) {
    var noonJd = (dayUtcMidnightMs + (720 - 4 * lon) * MS_PER_MINUTE) / MS_PER_DAY + UNIX_EPOCH_JD;
    var minutes = 720 - 4 * lon;
    // Two iterations refine solar declination and equation of time to the actual event moment.
    for (var pass = 0; pass < 2; pass += 1) {
      var jd = pass === 0 ? noonJd : (dayUtcMidnightMs + minutes * MS_PER_MINUTE) / MS_PER_DAY + UNIX_EPOCH_JD;
      var params = solarParameters(jd);
      var denom = Math.cos(latRad) * Math.cos(params.declination);
      if (Math.abs(denom) < 1e-12) return null;
      var cosHa = (Math.cos(SUNRISE_ZENITH_RAD) - Math.sin(latRad) * Math.sin(params.declination)) / denom;
      if (cosHa > 1 || cosHa < -1) return null;
      var haDeg = Math.acos(cosHa) * RAD2DEG;
      minutes = isSunrise
        ? 720 - 4 * (lon + haDeg) - params.eqTime
        : 720 - 4 * (lon - haDeg) - params.eqTime;
    }
    return minutes;
  }

  function getSolarSchedule(date, location, offsetMinutes) {
    var coords = normalizeLocation(location);
    if (!coords) return null;
    var instant = toValidDate(date);
    var offset = typeof offsetMinutes === 'number' && isFinite(offsetMinutes) ? offsetMinutes : DEFAULT_OFFSET_MINUTES;
    // Shift by solar longitude so the UTC date matches the local solar calendar day anywhere on Earth.
    var localSolarDate = new Date(instant.getTime() + coords.lon * 4 * MS_PER_MINUTE);
    var dayUtcMidnightMs = Date.UTC(
      localSolarDate.getUTCFullYear(),
      localSolarDate.getUTCMonth(),
      localSolarDate.getUTCDate()
    );
    var latRad = coords.lat * DEG2RAD;
    var sunriseMin = computeEventUtcMinutes(dayUtcMidnightMs, latRad, coords.lon, true);
    var sunsetMin = computeEventUtcMinutes(dayUtcMidnightMs, latRad, coords.lon, false);
    if (sunriseMin === null || sunsetMin === null) {
      var noonAlt = getSunAltitude(new Date(dayUtcMidnightMs + (720 - 4 * coords.lon) * MS_PER_MINUTE), coords);
      return {
        sunrise: null,
        sunset: null,
        lightStart: null,
        darkStart: null,
        polarState: noonAlt >= SUNRISE_ALTITUDE_DEG ? 'day' : 'night'
      };
    }
    var sunriseMs = dayUtcMidnightMs + Math.round(sunriseMin * MS_PER_MINUTE);
    var sunsetMs = dayUtcMidnightMs + Math.round(sunsetMin * MS_PER_MINUTE);
    return {
      sunrise: new Date(sunriseMs),
      sunset: new Date(sunsetMs),
      lightStart: new Date(sunriseMs + offset * MS_PER_MINUTE),
      darkStart: new Date(sunsetMs - offset * MS_PER_MINUTE),
      polarState: null
    };
  }

  function normalizeMode(value) {
    return MODES.indexOf(value) >= 0 ? value : 'auto';
  }

  function getAutoTheme(date, location, offsetMinutes) {
    var coords = normalizeLocation(location);
    if (!coords) return null;
    var instant = toValidDate(date);
    var schedule = getSolarSchedule(instant, coords, offsetMinutes);
    if (!schedule) return null;
    if (schedule.polarState === 'day') return 'light';
    if (schedule.polarState === 'night') return 'dark';
    var time = instant.getTime();
    return time >= schedule.lightStart.getTime() && time < schedule.darkStart.getTime() ? 'light' : 'dark';
  }

  function resolveTheme(mode, date, location, fallbackTheme, offsetMinutes) {
    var fallback = fallbackTheme === 'light' ? 'light' : 'dark';
    var normalized = normalizeMode(mode);
    if (normalized === 'light' || normalized === 'dark') return normalized;
    var autoTheme = getAutoTheme(date, location, offsetMinutes);
    return autoTheme || fallback;
  }

  function nextThemeMode(mode, date, location, fallbackTheme, offsetMinutes) {
    var coords = normalizeLocation(location);
    if (!coords) {
      var current = resolveTheme(mode, date, null, fallbackTheme, offsetMinutes);
      return current === 'dark' ? 'light' : 'dark';
    }
    var normalized = normalizeMode(mode);
    var autoTheme = getAutoTheme(date, coords, offsetMinutes);
    var oppositeTheme = autoTheme === 'light' ? 'dark' : 'light';
    // Tapping out of Auto immediately flips the active look before offering the third mode.
    if (normalized === 'auto') return oppositeTheme;
    if (normalized === oppositeTheme) return autoTheme;
    return 'auto';
  }

  return {
    SUNRISE_ALTITUDE_DEG: SUNRISE_ALTITUDE_DEG,
    DEFAULT_OFFSET_MINUTES: DEFAULT_OFFSET_MINUTES,
    normalizeLocation: normalizeLocation,
    parseCoordinates: parseCoordinates,
    formatCoordinates: formatCoordinates,
    formatCoordinatesInput: formatCoordinatesInput,
    normalizeMode: normalizeMode,
    getSunAltitude: getSunAltitude,
    getSolarSchedule: getSolarSchedule,
    getAutoTheme: getAutoTheme,
    resolveTheme: resolveTheme,
    nextThemeMode: nextThemeMode
  };
}));
