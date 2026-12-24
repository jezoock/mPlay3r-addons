// mPlay3r addon bundle: mplay3r.radio-bbox@1.1.0 (generated from plugins/radio-bbox/src)

const PLAYLIST_URL_KEY = 'playlistUrl';
function readWebAddress(value) {
    const text = typeof value === 'string' ? value.trim() : '';
    try {
        return /^https?:$/.test(new URL(text).protocol) ? text : null;
    } catch  {
        return null;
    }
}
async function provideBoxRadios(ctx, defaultUrl, createProvider) {
    let customUrl = readWebAddress(await ctx.storage.get(PLAYLIST_URL_KEY));
    const provide = ()=>ctx.registerProvider('radio', createProvider(customUrl ?? defaultUrl));
    provide();
    ctx.registerSlot({
        id: 'playlist-address',
        slot: 'settings',
        title: 'Radio list',
        mount (root) {
            const form = document.createElement('form');
            const label = document.createElement('label');
            const input = document.createElement('input');
            const save = document.createElement('button');
            const note = document.createElement('p');
            form.noValidate = true;
            form.style.cssText = 'display:flex;flex-wrap:wrap;align-items:end;gap:0.5rem;font-size:0.75rem';
            label.style.cssText = 'display:flex;flex:1 1 14rem;flex-direction:column;gap:0.25rem';
            input.style.cssText = 'padding:0.3rem 0.5rem;border-radius:6px;border:1px solid var(--mp-border);background:var(--mp-surface);color:var(--mp-text);font-size:0.75rem';
            save.style.cssText = 'padding:0.3rem 0.65rem;border-radius:999px;border:1px solid var(--ds-color-primary-base);background:var(--mp-accent-soft);color:var(--ds-color-primary-base);font-size:0.73rem;font-weight:600;cursor:pointer';
            note.style.cssText = 'flex-basis:100%;margin:0;color:var(--mp-text-muted);overflow-wrap:anywhere';
            input.type = 'url';
            input.placeholder = defaultUrl;
            input.value = customUrl ?? '';
            save.type = 'submit';
            save.textContent = 'Save';
            note.setAttribute('role', 'status');
            note.textContent = `Leave empty to use ${defaultUrl}`;
            form.addEventListener('submit', async (event)=>{
                event.preventDefault();
                const next = readWebAddress(input.value);
                input.setAttribute('aria-invalid', String(!next && input.value.trim() !== ''));
                if (!next && input.value.trim()) {
                    note.textContent = 'This address must start with http:// or https://';
                    return;
                }
                try {
                    await (next ? ctx.storage.set(PLAYLIST_URL_KEY, next) : ctx.storage.remove(PLAYLIST_URL_KEY));
                } catch (error) {
                    note.textContent = `Unable to save: ${error instanceof Error ? error.message : error}`;
                    return;
                }
                customUrl = next;
                provide();
                note.textContent = next ? 'Saved. The next search of radios uses this address.' : `Saved. ${defaultUrl} is used.`;
            });
            label.append('Address of the radio list', input);
            form.append(label, save, note);
            root.append(form);
            return ()=>form.remove();
        }
    });
}

const BBOX_DEFAULT_M3U_URL = 'http://mabbox.bytel.fr/radio/playlist.m3u';
const BBOX_PROVIDER_ID = 'bbox-bouygues';
const BBOX_FM_FALLBACK = [
    {
        id: 'bbox:rtl',
        name: 'RTL',
        streamUrl: 'https://streamer-02.rtl.fr/rtl-1-44-128',
        country: 'FR',
        genre: 'Généraliste · FM',
        codec: 'MP3',
        bitrate: 128,
        providerId: BBOX_PROVIDER_ID,
        isLive: true
    },
    {
        id: 'bbox:europe1',
        name: 'Europe 1',
        streamUrl: 'https://stream.europe1.fr/europe1.mp3',
        country: 'FR',
        genre: 'Info · FM',
        codec: 'MP3',
        bitrate: 128,
        providerId: BBOX_PROVIDER_ID,
        isLive: true
    },
    {
        id: 'bbox:france-inter',
        name: 'France Inter',
        streamUrl: 'https://icecast.radiofrance.fr/franceinter-midfi.mp3',
        country: 'FR',
        genre: 'Généraliste · FM',
        codec: 'MP3',
        bitrate: 128,
        providerId: BBOX_PROVIDER_ID,
        isLive: true
    },
    {
        id: 'bbox:fip',
        name: 'FIP',
        streamUrl: 'https://icecast.radiofrance.fr/fip-hifi.aac',
        country: 'FR',
        genre: 'Éclectique · FM',
        codec: 'AAC',
        bitrate: 192,
        providerId: BBOX_PROVIDER_ID,
        isLive: true
    },
    {
        id: 'bbox:nova',
        name: 'Radio Nova',
        streamUrl: 'https://novazz.ice.infomaniak.ch/novazz-128.mp3',
        country: 'FR',
        genre: 'Éclectique · FM',
        codec: 'MP3',
        bitrate: 128,
        providerId: BBOX_PROVIDER_ID,
        isLive: true
    },
    {
        id: 'bbox:tsf-jazz',
        name: 'TSF Jazz',
        streamUrl: 'https://tsfjazz.ice.infomaniak.ch/tsfjazz-high.mp3',
        country: 'FR',
        genre: 'Jazz · FM',
        codec: 'MP3',
        bitrate: 128,
        providerId: BBOX_PROVIDER_ID,
        isLive: true
    }
];
const BBOX_RADIO_NAME_RE = /\b(?:radio|fip|france\s*(?:inter|info|culture|musique|bleu)|ici\s+[a-z]|mouv'?|rtl2?|europe\s*[12]|rmc|rfm|nrj|skyrock|nostalgie|fun\s*radio|nova|tsf\s*jazz|ch[eé]rie\s*fm|rire\s*&\s*chansons|bfm\s*radio|ou[iï]\s*fm)\b/i;
function isBboxRadioEntry(title, url, group) {
    if (group && /radio/i.test(group)) return true;
    if (/[?&]type=radio\b|\/radio\b/i.test(url)) return true;
    if (/^\s*(?:6\d{2}|8\d{2})\s*[-–—]/.test(title)) return true;
    return BBOX_RADIO_NAME_RE.test(title);
}
function normalizeBboxStationName(rawTitle) {
    return rawTitle.replace(/^\s*\d{1,5}\s*[-–—]\s*/, '').replace(/\s*\((?:bas d[eé]bit|standard|hd|sd|auto)\)\s*$/i, '').trim();
}
function parseBboxRadioPlaylist(m3uContent) {
    const lines = m3uContent.replace(/\r\n?/g, '\n').split('\n');
    const stations = [];
    const seen = new Set();
    let pendingTitle = '';
    let pendingGroup = '';
    for (const rawLine of lines){
        const line = rawLine.trim();
        if (!line) continue;
        if (line.startsWith('#EXTINF:')) {
            const groupMatch = /group-title="([^"]*)"/i.exec(line);
            pendingGroup = groupMatch?.[1]?.trim() || '';
            const commaIdx = line.indexOf(',');
            pendingTitle = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : '';
            continue;
        }
        if (line.startsWith('#')) continue;
        if (!/^(?:https?|rtsp):\/\/\S+/i.test(line)) {
            pendingTitle = '';
            pendingGroup = '';
            continue;
        }
        const rawName = pendingTitle || line.split('/').pop() || 'Bbox Radio';
        if (isBboxRadioEntry(rawName, line, pendingGroup)) {
            const cleanName = normalizeBboxStationName(rawName);
            const dedupeKey = cleanName.toLowerCase();
            if (cleanName && !seen.has(dedupeKey)) {
                seen.add(dedupeKey);
                stations.push({
                    id: `bbox:${dedupeKey.replace(/[^a-z0-9]+/g, '-')}`,
                    name: cleanName,
                    streamUrl: line,
                    country: 'FR',
                    genre: pendingGroup || 'Bbox Radio',
                    codec: line.startsWith('rtsp://') ? 'RTSP' : 'STREAM',
                    providerId: BBOX_PROVIDER_ID,
                    isLive: true
                });
            }
        }
        pendingTitle = '';
        pendingGroup = '';
    }
    return stations;
}
function createBboxRadioProvider(fetcher, playlistUrl = BBOX_DEFAULT_M3U_URL) {
    let cached = null;
    const loadStations = async ()=>{
        if (cached) return cached;
        try {
            const res = await fetcher(playlistUrl);
            if (res.ok) {
                const parsed = parseBboxRadioPlaylist(await res.text());
                if (parsed.length > 0) {
                    cached = parsed;
                    return parsed;
                }
            }
        } catch  {}
        cached = [
            ...BBOX_FM_FALLBACK
        ];
        return cached;
    };
    return {
        id: BBOX_PROVIDER_ID,
        name: 'Bbox (Bouygues)',
        description: 'Bouygues Bbox local M3U radio bouquet with French FM/DAB+ IP fallback.',
        async listFeatured () {
            return loadStations();
        },
        async searchStations (query, options) {
            const all = await loadStations();
            const q = (query || '').trim().toLowerCase();
            const genre = (options?.genre || '').trim().toLowerCase();
            const limit = options?.limit ?? 30;
            return all.filter((st)=>{
                if (q && !st.name.toLowerCase().includes(q) && !(st.genre || '').toLowerCase().includes(q)) return false;
                if (genre && !(st.genre || '').toLowerCase().includes(genre)) return false;
                return true;
            }).slice(0, limit);
        }
    };
}

export const manifest = {
    id: 'mplay3r.radio-bbox',
    name: 'Bbox Radios (Bouygues)',
    version: '1.1.0',
    description: 'ISP box micro-plugin adding Bouygues Bbox local M3U radio bouquet (and French FM/DAB+ IP fallback streams) to the mPlay3r Radio plugin.',
    category: 'source',
    permissions: [
        'network',
        'ui-slot',
        'storage'
    ],
    minCoreVersion: '0.1.0',
    author: 'jezoock',
    homepage: 'https://github.com/jezoock/mPlay3r-addons',
    runtime: 'all'
};
export const plugin = {
    manifest,
    async activate (ctx) {
        await provideBoxRadios(ctx, BBOX_DEFAULT_M3U_URL, (playlistUrl)=>createBboxRadioProvider((input, init)=>ctx.fetch(input, init), playlistUrl));
    }
};
export default plugin;
