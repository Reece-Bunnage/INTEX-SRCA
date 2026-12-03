/**
 * A small client for Google's Gemini API (generateContent) that returns
 * structured JSON matching a schema.
 *
 * Turned on by GEMINI_API_KEY. GEMINI_MODEL picks the model (default
 * gemini-3.5-flash-lite); when it is busy (429/503) or slow, the request is
 * tried once more on GEMINI_FALLBACK_MODEL (default gemini-flash-lite-latest).
 */

const API = 'https://generativelanguage.googleapis.com/v1beta/models';
const TIMEOUT_MS = 20_000;

const settings = () => ({
  key: process.env.GEMINI_API_KEY || '',
  model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  fallback: process.env.GEMINI_FALLBACK_MODEL || 'gemini-flash-lite-latest',
});

const isConfigured = () => Boolean(settings().key);

class GeminiError extends Error {
  constructor(message, { retry = false } = {}) {
    super(message);
    this.retry = retry;
  }
}

async function callModel(model, { system, input, schema, temperature = 0 }) {
  let response;
  try {
    response = await fetch(`${API}/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': settings().key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: input }] }],
        generationConfig: { temperature, responseMimeType: 'application/json', responseSchema: schema, thinkingConfig: { thinkingLevel: 'low' } },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    throw new GeminiError(error.name === 'TimeoutError' ? 'Gemini took too long to answer.' : 'Could not reach Gemini.', { retry: true });
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = (body.error && body.error.message) || `HTTP ${response.status}`;
    throw new GeminiError(`Gemini error ${response.status}: ${detail}`.slice(0, 280), { retry: [429, 500, 503, 504].includes(response.status) });
  }
  const text = ((body.candidates || [])[0]?.content?.parts || []).map((part) => part.text || '').join('');
  try {
    return JSON.parse(text);
  } catch {
    throw new GeminiError('Gemini did not return valid JSON.');
  }
}

/** Returns { model, data }: the JSON answer and the model that gave it. Replaced in tests. */
async function generateJson(request) {
  const { model, fallback } = settings();
  try {
    return { model, data: await callModel(model, request) };
  } catch (error) {
    if (!error.retry || !fallback || fallback === model) throw error;
    return { model: fallback, data: await callModel(fallback, request) };
  }
}

const gemini = { generateJson };

module.exports = { gemini, isConfigured, GeminiError };
