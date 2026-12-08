import { GEMINI_API_KEY, GEMINI_MODEL, GEMINI_TIMEOUT_MS } from '../config';

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

// Bentuk balasan dipaksa lewat responseSchema, jadi tidak perlu menebak teks bebas.
const SCHEMA = {
  type: 'OBJECT',
  properties: {
    translation: { type: 'STRING' },
    pronunciation: { type: 'STRING' },
    back_translation: { type: 'STRING' },
    note: { type: 'STRING' },
  },
  required: ['translation', 'pronunciation', 'back_translation'],
};

const MESSAGES = {
  not_configured: {
    id: 'Fitur terjemahan AI belum diaktifkan di aplikasi ini.',
    en: 'AI translation is not enabled in this build.',
  },
  timeout: {
    id: 'Terjemahan terlalu lama, coba lagi.',
    en: 'The translation took too long, please try again.',
  },
  unreachable: {
    id: 'Tidak dapat menghubungi layanan terjemahan.',
    en: 'Could not reach the translation service.',
  },
  auth: {
    id: 'API key terjemahan ditolak.',
    en: 'The translation API key was rejected.',
  },
  quota: {
    id: 'Kuota terjemahan habis, coba lagi nanti.',
    en: 'Translation quota exhausted, please try again later.',
  },
  empty: {
    id: 'Terjemahan tidak dapat dibuat untuk kalimat itu.',
    en: 'A translation could not be produced for that sentence.',
  },
  bad_payload: {
    id: 'Balasan layanan terjemahan tidak dapat dibaca.',
    en: 'The translation response could not be read.',
  },
};

export class TranslateError extends Error {
  constructor(code, ui = 'id') {
    const tmpl = MESSAGES[code] || MESSAGES.unreachable;
    super(tmpl[ui] || tmpl.en);
    this.code = code;
  }
}

export const isConfigured = () => Boolean(GEMINI_API_KEY);

function buildPrompt({ sentence, language, ui }) {
  const target = language?.native_name
    ? `${language.name} (${language.native_name})`
    : language?.name || 'bahasa daerah setempat';
  const source = ui === 'en' ? 'English' : 'Indonesian';
  return [
    `You translate short traveller phrases into ${target}, a regional language of Indonesia.`,
    `The user writes in ${source}. Translate this sentence: "${sentence}"`,
    '',
    'Rules:',
    `- "translation": the sentence in ${target}, written in Latin script, polite register`,
    '  suitable for a visitor speaking to a stranger.',
    '- "pronunciation": a syllable-by-syllable guide for an',
    `  ${ui === 'en' ? 'English' : 'Indonesian'} speaker, lowercase with hyphens between`,
    '  syllables and the stressed syllable in capitals, e.g. "su-GENG en-jing".',
    `- "back_translation": what the translation literally means, in ${source}.`,
    '- "note": at most one short sentence, only if the phrase needs care about politeness',
    '  level or local custom. Leave it empty otherwise.',
    `- Answer in ${source} for "back_translation" and "note".`,
    `- If you are not confident the sentence can be rendered in ${target}, still give the`,
    '  closest natural phrasing and say so in "note".',
  ].join('\n');
}

/**
 * Terjemahkan satu kalimat ke bahasa daerah destinasi.
 *
 * Bahasa tujuan diambil dari kota yang sedang dibuka, jadi pengguna tidak perlu memilih
 * bahasa lagi. Model AI tidak berjalan di perangkat maupun di STB: aplikasi hanya
 * memanggil Gemini API lewat internet.
 */
export async function translate({ sentence, language, ui = 'id' }) {
  const text = (sentence || '').trim();
  if (!text) throw new TranslateError('empty', ui);
  if (!GEMINI_API_KEY) throw new TranslateError('not_configured', ui);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);
  let res;
  try {
    res = await fetch(`${BASE}/${encodeURIComponent(GEMINI_MODEL)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: buildPrompt({ sentence: text, language, ui }) }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: SCHEMA,
          temperature: 0.3,
        },
      }),
      signal: controller.signal,
    });
  } catch (e) {
    throw new TranslateError(e.name === 'AbortError' ? 'timeout' : 'unreachable', ui);
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 429) throw new TranslateError('quota', ui);
  if (res.status === 401 || res.status === 403) throw new TranslateError('auth', ui);
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const msg = String(body?.error?.message || '');
    throw new TranslateError(/api key/i.test(msg) ? 'auth' : 'unreachable', ui);
  }

  const data = await res.json().catch(() => null);
  const raw = (data?.candidates?.[0]?.content?.parts || [])
    .map((p) => p.text || '').join('').trim();
  if (!raw) throw new TranslateError('empty', ui);

  let parsed;
  try {
    // Jaga-jaga bila model membungkus JSON dengan pagar kode ```json
    parsed = JSON.parse(raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''));
  } catch {
    throw new TranslateError('bad_payload', ui);
  }
  if (!parsed?.translation) throw new TranslateError('empty', ui);

  return {
    source: text,
    translation: String(parsed.translation).trim(),
    pronunciation: parsed.pronunciation ? String(parsed.pronunciation).trim() : null,
    back_translation: parsed.back_translation ? String(parsed.back_translation).trim() : null,
    note: parsed.note ? String(parsed.note).trim() : null,
    language: language?.name || null,
  };
}
