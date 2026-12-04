/**
 * "Right now in Honiara" for the site footer: the day and time in Honiara,
 * and today's weather there.
 *
 * Weather comes from Open-Meteo (free, no account or key). The server asks at
 * most once every 30 minutes and keeps the answer, so pages never wait for
 * it: a page uses whatever is saved, and an old answer is refreshed in the
 * background. If the service can't be reached, the footer shows just the time.
 * Nothing about visitors is sent; the request only names Honiara's location.
 */

const TIME_ZONE = 'Pacific/Guadalcanal'; // Honiara's time zone (UTC+11, no daylight saving)
const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast?latitude=-9.43&longitude=159.95'
  + '&current=temperature_2m,weather_code,is_day&timezone=Pacific%2FGuadalcanal';
const KEEP_FOR = 30 * 60 * 1000; // ask again after 30 minutes
const WAIT_AT_MOST = 2500; // give up on a slow answer after 2.5 seconds

// Which little animated icon to show for a weather code (WMO).
function kindOf(code, isDay) {
  if (code <= 1) return isDay ? 'sun' : 'moon';
  if (code === 2) return isDay ? 'partly' : 'moon';
  if (code === 3 || code <= 48) return 'cloud';
  if (code <= 82) return 'rain';
  return 'storm';
}

// Open-Meteo weather codes (WMO) in plain words.
function describe(code) {
  if (code === 0) return 'clear skies';
  if (code <= 2) return 'partly cloudy';
  if (code === 3) return 'cloudy';
  if (code <= 48) return 'foggy';
  if (code <= 57) return 'light rain';
  if (code <= 67) return 'rain';
  if (code <= 82) return 'rain showers';
  if (code <= 99) return 'thunderstorms';
  return null;
}

let saved = null; // { tempC, label, at }
let asking = null;

async function refresh() {
  if (asking) return asking;
  asking = (async () => {
    try {
      const res = await fetch(WEATHER_URL, { signal: AbortSignal.timeout(WAIT_AT_MOST) });
      if (!res.ok) return;
      const current = (await res.json()).current || {};
      const label = describe(current.weather_code);
      if (typeof current.temperature_2m === 'number' && label) {
        saved = {
          tempC: Math.round(current.temperature_2m),
          tempF: Math.round(current.temperature_2m * 9 / 5 + 32), // shown on the site
          label,
          kind: kindOf(current.weather_code, current.is_day === 1),
          at: Date.now(),
        };
      }
    } catch {
      // No internet or a slow service: keep the last answer (or none).
    } finally {
      asking = null;
    }
  })();
  return asking;
}

/** Saved weather (or null). Starts a background refresh when it is old. */
function weather() {
  // Tests (node --test sets NODE_TEST_CONTEXT) never call the internet.
  if (process.env.NODE_ENV === 'test' || process.env.NODE_TEST_CONTEXT) return null;
  if (!saved || Date.now() - saved.at > KEEP_FOR) refresh();
  return saved;
}

// Fetch the weather as soon as the server starts, so even the first visitor
// sees the temperature (otherwise it would only arrive on the second page).
weather();

/** "Thursday, 9:14 am" in Honiara, worked out on the server for the first view. */
function nowText(date = new Date()) {
  const day = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: TIME_ZONE }).format(date);
  const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TIME_ZONE }).format(date)
    .replace(' AM', ' am').replace(' PM', ' pm');
  return `${day}, ${time}`;
}

module.exports = { TIME_ZONE, weather, nowText, describe };
