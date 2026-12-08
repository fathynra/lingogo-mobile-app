// Terjemahan AI. Tidak ada panggilan jaringan nyata: fetch dipalsukan, sehingga
// penanganan kuota, kunci ditolak, dan balasan rusak bisa diuji secara pasti.

const JAWA = { code: 'jv_ID', name: 'Jawa', native_name: 'Basa Jawa' };

const reply = (obj) => Promise.resolve({
  ok: true,
  status: 200,
  json: () => Promise.resolve({
    candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }],
  }),
});

const httpFail = (status, body = {}) => Promise.resolve({
  ok: false, status, json: () => Promise.resolve(body),
});

function loadGemini({ apiKey = 'KUNCI', model = 'gemini-2.5-flash' } = {}) {
  let mod;
  jest.isolateModules(() => {
    jest.doMock('../src/config', () => ({
      GEMINI_API_KEY: apiKey,
      GEMINI_MODEL: model,
      GEMINI_TIMEOUT_MS: 2000,
    }));
    // eslint-disable-next-line global-require
    mod = require('../src/services/GeminiService');
  });
  return mod;
}

beforeEach(() => { global.fetch = jest.fn(); });

test('tanpa kunci, fitur dinyatakan mati dan tidak memanggil apa pun', async () => {
  const G = loadGemini({ apiKey: '' });
  expect(G.isConfigured()).toBe(false);
  await expect(G.translate({ sentence: 'halo', language: JAWA, ui: 'id' }))
    .rejects.toThrow('belum diaktifkan');
  expect(fetch).not.toHaveBeenCalled();
});

test('menerjemahkan dan mengembalikan pelafalan serta arti balik', async () => {
  const G = loadGemini();
  global.fetch = jest.fn(() => reply({
    translation: 'Sugeng enjing',
    pronunciation: 'su-GENG en-jing',
    back_translation: 'Selamat pagi',
    note: '',
  }));

  const r = await G.translate({ sentence: '  Selamat pagi  ', language: JAWA, ui: 'id' });
  expect(r).toEqual({
    source: 'Selamat pagi',
    translation: 'Sugeng enjing',
    pronunciation: 'su-GENG en-jing',
    back_translation: 'Selamat pagi',
    note: null,
    language: 'Jawa',
  });
});

test('bahasa tujuan diambil dari kota, tidak diminta ke pengguna', async () => {
  const G = loadGemini();
  global.fetch = jest.fn(() => reply({ translation: 'x', pronunciation: 'x', back_translation: 'x' }));
  await G.translate({ sentence: 'terima kasih', language: JAWA, ui: 'id' });

  const [url, opts] = fetch.mock.calls[0];
  expect(url).toContain('gemini-2.5-flash:generateContent');
  expect(opts.headers['x-goog-api-key']).toBe('KUNCI');

  const body = JSON.parse(opts.body);
  const prompt = body.contents[0].parts[0].text;
  expect(prompt).toContain('Jawa (Basa Jawa)');
  expect(prompt).toContain('terima kasih');
  expect(body.generationConfig.responseMimeType).toBe('application/json');
  expect(body.generationConfig.responseSchema.required).toContain('translation');
});

test('bahasa antarmuka Inggris mengubah bahasa sumber di perintah', async () => {
  const G = loadGemini();
  global.fetch = jest.fn(() => reply({ translation: 'x', pronunciation: 'x', back_translation: 'x' }));
  await G.translate({ sentence: 'good morning', language: JAWA, ui: 'en' });
  expect(JSON.parse(fetch.mock.calls[0][1].body).contents[0].parts[0].text)
    .toContain('The user writes in English');
});

test('JSON yang dibungkus pagar kode tetap terbaca', async () => {
  const G = loadGemini();
  global.fetch = jest.fn(() => Promise.resolve({
    ok: true,
    status: 200,
    json: () => Promise.resolve({
      candidates: [{
        content: {
          parts: [{
            text: '```json\n{"translation":"Matur nuwun","pronunciation":"ma-TUR nu-wun","back_translation":"Terima kasih"}\n```',
          }],
        },
      }],
    }),
  }));
  const r = await G.translate({ sentence: 'terima kasih', language: JAWA, ui: 'id' });
  expect(r.translation).toBe('Matur nuwun');
});

describe('kegagalan diubah jadi pesan yang bisa dibaca pengguna', () => {
  test('kuota habis', async () => {
    const G = loadGemini();
    global.fetch = jest.fn(() => httpFail(429));
    await expect(G.translate({ sentence: 'halo', language: JAWA, ui: 'id' }))
      .rejects.toMatchObject({ code: 'quota' });
  });

  test('kunci ditolak', async () => {
    const G = loadGemini();
    global.fetch = jest.fn(() => httpFail(403));
    await expect(G.translate({ sentence: 'halo', language: JAWA, ui: 'id' }))
      .rejects.toThrow('ditolak');
  });

  test('kunci tidak sah dilaporkan lewat pesan 400', async () => {
    const G = loadGemini();
    global.fetch = jest.fn(() => httpFail(400, { error: { message: 'API key not valid' } }));
    await expect(G.translate({ sentence: 'halo', language: JAWA, ui: 'id' }))
      .rejects.toMatchObject({ code: 'auth' });
  });

  test('jaringan putus', async () => {
    const G = loadGemini();
    global.fetch = jest.fn(() => Promise.reject(new Error('network')));
    await expect(G.translate({ sentence: 'halo', language: JAWA, ui: 'en' }))
      .rejects.toThrow('Could not reach');
  });

  test('balasan kosong', async () => {
    const G = loadGemini();
    global.fetch = jest.fn(() => Promise.resolve({
      ok: true, status: 200, json: () => Promise.resolve({ candidates: [] }),
    }));
    await expect(G.translate({ sentence: 'halo', language: JAWA, ui: 'id' }))
      .rejects.toMatchObject({ code: 'empty' });
  });

  test('balasan bukan JSON', async () => {
    const G = loadGemini();
    global.fetch = jest.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      json: () => Promise.resolve({
        candidates: [{ content: { parts: [{ text: 'maaf, saya tidak bisa' }] } }],
      }),
    }));
    await expect(G.translate({ sentence: 'halo', language: JAWA, ui: 'id' }))
      .rejects.toMatchObject({ code: 'bad_payload' });
  });

  test('kalimat kosong ditolak sebelum memanggil API', async () => {
    const G = loadGemini();
    await expect(G.translate({ sentence: '   ', language: JAWA, ui: 'id' })).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });
});
