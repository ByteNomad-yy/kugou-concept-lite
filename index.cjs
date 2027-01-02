'use strict';

// Folium 2 source mod main entry for the KuGou concept version ("lite").
// The renderer never touches KuGou endpoints directly: it calls `folium.rpc.call`
// and this entry uses the vendored KuGouMusicApi v1.6.3 with the lite device profile.

const crypto = require('node:crypto');
const path = require('node:path');
const { createBridge } = require('./bridge.cjs');

const ANONYMOUS_SEARCH_SALT = 'LnT6xpN3khm36zse0QzvmgTZ3waWdRSA';
const ANONYMOUS_SEARCH_URL = 'http://complexsearch.kugou.com/v2/search/song';
const LEGACY_PLAY_INFO_URL = 'https://m.kugou.com/app/i/getSongInfo.php';
const LYRIC_SEARCH_URL = 'https://lyrics.kugou.com/search';
const MAX_KEYWORD_LENGTH = 200;

const md5 = (text) => crypto.createHash('md5').update(text).digest('hex');
const messageOf = (error) => (error instanceof Error ? error.message : String(error));
const isPageNumber = (value, max) => typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= max;
const isKugouHash = (value) => typeof value === 'string' && /^[0-9a-zA-Z]{1,64}$/.test(value);

function cutKeyword(keyword) {
  if (keyword.length <= MAX_KEYWORD_LENGTH) return keyword;
  const last = keyword.charCodeAt(MAX_KEYWORD_LENGTH - 1);
  const splitsPair = last >= 0xD800 && last <= 0xDBFF;
  return keyword.slice(0, MAX_KEYWORD_LENGTH - (splitsPair ? 1 : 0));
}

// KuGou Android signed anonymous search, used when the account-backed search returns nothing
// or before sign-in. Kept as a plain request (no arbitrary URL proxy in the RPC surface).
function buildAnonymousSearch(keyword, page, pagesize, now = Date.now()) {
  const mid = md5(String(now));
  const params = {
    sorttype: '0',
    keyword: cutKeyword(keyword),
    pagesize,
    page,
    userid: '0',
    appid: '3116',
    token: '',
    clienttime: Math.floor(now / 1000),
    iscorrection: '1',
    uuid: '-',
    mid,
    dfid: '-',
    clientver: '11070',
    platform: 'AndroidFilter',
  };
  const signatureSource = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('');
  params.signature = md5(`${ANONYMOUS_SEARCH_SALT}${signatureSource}${ANONYMOUS_SEARCH_SALT}`);
  const url = new URL(ANONYMOUS_SEARCH_URL);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
  return {
    url: url.toString(),
    headers: {
      'User-Agent': 'Android14-1070-11070-201-0-SearchSong-wifi',
      'KG-Rec': '1',
      'KG-RC': '1',
      'KG-CLIENTTIMEMS': String(now),
      mid,
      'x-router': 'complexsearch.kugou.com',
    },
  };
}

function buildLegacyPlayInfo(hash) {
  const url = new URL(LEGACY_PLAY_INFO_URL);
  url.searchParams.set('cmd', 'playInfo');
  url.searchParams.set('hash', hash);
  return {
    url: url.toString(),
    headers: {
      'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/124.0.0.0 Mobile Safari/537.36',
    },
  };
}

module.exports = function activate(api) {
  // KuGouMusicApi's request/signature layer reads process.env.platform at request time, while
  // vendor/kugou-api/loader.js restores the previous value right after loading. Keep it set to
  // 'lite' so Android-signed requests use the concept-edition appid/clientver/salt instead of
  // the standard edition's (the standard signature makes KuGou answer 20018 for a lite token).
  process.env.platform = 'lite';

  // KuGou media CDN needs CORS permission for the renderer's audio and cover elements.
  api.media.allow({ hosts: ['kugou.com', '*.kugou.com', 'kgimg.com', '*.kgimg.com'] });

  const bridge = createBridge({
    storage: api.storage,
    seal: api.seal,
    warn: (message, extra) => api.log.warn(message, extra),
    apiLoader: () => require(path.join(__dirname, 'vendor', 'kugou-api', 'loader.js')).load(),
  });

  // Third-party sources are known to the host as `folium.<mod id>.<source id>`.
  const [firstSource] = api.manifest?.sources ?? [];
  if (firstSource?.id) {
    api.diagnostics.register(`folium.${api.manifest.id}.${firstSource.id}`, {
      getDiagnostics: () => bridge.getStatus(),
    });
  }

  api.rpc.handle('request', async (operation, params) => {
    try {
      const data = await bridge.request(String(operation), params && typeof params === 'object' ? params : {});
      return { ok: true, data };
    } catch (error) {
      // The bridge's message contains operation/status/error_code and never credentials.
      return { ok: false, message: messageOf(error) };
    }
  });

  const askPlain = async (request) => {
    try {
      const response = await api.net.fetch(request.url, {
        method: 'GET',
        headers: request.headers,
        credentials: 'omit',
      });
      return { status: response.status, bodyText: await response.text() };
    } catch (error) {
      return { unreachable: true, message: messageOf(error) };
    }
  };

  api.rpc.handle('sessionInfo', () => bridge.getSessionInfo());

  api.rpc.handle('anonymousSearch', (keyword, page, pagesize) => {
    if (typeof keyword !== 'string' || !isPageNumber(page, 10000) || !isPageNumber(pagesize, 100)) {
      return Promise.reject(new TypeError('anonymousSearch expects a keyword and two page numbers'));
    }
    return askPlain(buildAnonymousSearch(keyword, page, pagesize));
  });

  api.rpc.handle('legacyPlayInfo', (hash) => {
    if (!isKugouHash(hash)) return Promise.reject(new TypeError('legacyPlayInfo expects a track hash'));
    return askPlain(buildLegacyPlayInfo(hash));
  });

  // KuGou's /v1/search lyric endpoint sometimes answers with an empty body; the classic
  // /search endpoint still supplies the candidate id + accesskey for /download.
  api.rpc.handle('lyricSearch', (hash) => {
    if (!isKugouHash(hash)) return Promise.reject(new TypeError('lyricSearch expects a track hash'));
    const url = new URL(LYRIC_SEARCH_URL);
    url.searchParams.set('ver', '1');
    url.searchParams.set('man', 'no');
    url.searchParams.set('client', 'android');
    url.searchParams.set('hash', hash);
    return askPlain({
      url: url.toString(),
      headers: { 'User-Agent': 'Android15-1070-11083-46-0-DiscoveryDRADProtocol-wifi' },
    });
  });
};
