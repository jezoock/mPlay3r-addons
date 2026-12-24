// mPlay3r addon bundle: mplay3r.radio-freebox@1.1.0 (generated from plugins/radio-freebox/src)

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

const FREEBOX_MULTIPOSTE_M3U_URL = 'http://mafreebox.freebox.fr/freeboxtv/playlist.m3u';
const FREEBOX_PROVIDER_ID = 'freebox-multiposte';
const FREEBOX_PUBLIC_FM_FALLBACK = [
    {
        id: 'freebox:france-inter',
        name: 'France Inter',
        streamUrl: 'https://icecast.radiofrance.fr/franceinter-midfi.mp3',
        country: 'FR',
        genre: 'Généraliste · FM',
        codec: 'MP3',
        bitrate: 128,
        providerId: FREEBOX_PROVIDER_ID,
        isLive: true
    },
    {
        id: 'freebox:franceinfo',
        name: 'franceinfo',
        streamUrl: 'https://icecast.radiofrance.fr/franceinfo-midfi.mp3',
        country: 'FR',
        genre: 'Info · FM',
        codec: 'MP3',
        bitrate: 128,
        providerId: FREEBOX_PROVIDER_ID,
        isLive: true
    },
    {
        id: 'freebox:fip',
        name: 'FIP',
        streamUrl: 'https://icecast.radiofrance.fr/fip-hifi.aac',
        country: 'FR',
        genre: 'Éclectique · FM',
        codec: 'AAC',
        bitrate: 192,
        providerId: FREEBOX_PROVIDER_ID,
        isLive: true
    },
    {
        id: 'freebox:france-culture',
        name: 'France Culture',
        streamUrl: 'https://icecast.radiofrance.fr/franceculture-midfi.mp3',
        country: 'FR',
        genre: 'Culture · FM',
        codec: 'MP3',
        bitrate: 128,
        providerId: FREEBOX_PROVIDER_ID,
        isLive: true
    },
    {
        id: 'freebox:france-musique',
        name: 'France Musique',
        streamUrl: 'https://icecast.radiofrance.fr/francemusique-hifi.aac',
        country: 'FR',
        genre: 'Classique · FM',
        codec: 'AAC',
        bitrate: 192,
        providerId: FREEBOX_PROVIDER_ID,
        isLive: true
    },
    {
        id: 'freebox:mouv',
        name: "Mouv'",
        streamUrl: 'https://icecast.radiofrance.fr/mouv-midfi.mp3',
        country: 'FR',
        genre: 'Hip-Hop · FM',
        codec: 'MP3',
        bitrate: 128,
        providerId: FREEBOX_PROVIDER_ID,
        isLive: true
    }
];
const KNOWN_FR_RADIO_NAME_RE = /\b(?:radio|fip|france\s*inter|france\s*info|france\s*culture|france\s*musique|france\s*bleu|ici\s+[a-z]|mouv'?|rtl2?|europe\s*[12]|rmc|rfm|nrj|skyrock|nostalgie|fun\s*radio|nova|tsf\s*jazz|ch[eé]rie\s*fm|rire\s*&\s*chansons|bfm\s*radio|ou[iï]\s*fm|fg\s*dj|klassik|jazz\s*radio|sud\s*radio|beur\s*fm)\b/i;
function isFreeboxRadioEntry(title, url, group) {
    if (group && /radio/i.test(group)) {
        return true;
    }
    if (/[?&]type=radio\b|\/radio\b/i.test(url)) {
        return true;
    }
    if (/^\s*1\d{4}\s*[-–—]/.test(title)) {
        return true;
    }
    return KNOWN_FR_RADIO_NAME_RE.test(title);
}
function normalizeFreeboxStationName(rawTitle) {
    return rawTitle.replace(/^\s*\d{1,5}\s*[-–—]\s*/, '').replace(/\s*\((?:bas d[eé]bit|standard|hd|auto)\)\s*$/i, '').trim();
}
function parseFreeboxMultipostePlaylist(m3uContent) {
    const lines = m3uContent.replace(/\r\n?/g, '\n').split('\n');
    const stations = [];
    const seenNames = new Set();
    let pendingTitle = '';
    let pendingGroup = '';
    for (const rawLine of lines){
        const line = rawLine.trim();
        if (!line) {
            continue;
        }
        if (line.startsWith('#EXTINF:')) {
            const groupMatch = line.match(/group-title="([^"]*)"/i);
            pendingGroup = groupMatch?.[1]?.trim() ?? '';
            const commaIdx = line.indexOf(',');
            pendingTitle = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : '';
            continue;
        }
        if (line.startsWith('#EXTGRP:')) {
            pendingGroup = line.slice('#EXTGRP:'.length).trim();
            continue;
        }
        if (line.startsWith('#')) {
            continue;
        }
        if (!/^(?:https?|rtsp):\/\//i.test(line)) {
            pendingTitle = '';
            pendingGroup = '';
            continue;
        }
        if (isFreeboxRadioEntry(pendingTitle, line, pendingGroup)) {
            const name = normalizeFreeboxStationName(pendingTitle) || 'Freebox Radio';
            const dedupeKey = name.toLowerCase();
            if (!seenNames.has(dedupeKey)) {
                seenNames.add(dedupeKey);
                stations.push({
                    id: `freebox:${dedupeKey.replace(/[^a-z0-9]+/g, '-')}`,
                    name,
                    streamUrl: line,
                    country: 'FR',
                    genre: pendingGroup || 'Freebox Multiposte',
                    codec: line.toLowerCase().startsWith('rtsp://') ? 'RTSP' : 'STREAM',
                    providerId: FREEBOX_PROVIDER_ID,
                    isLive: true
                });
            }
        }
        pendingTitle = '';
        pendingGroup = '';
    }
    return stations;
}
function createFreeboxRadioProvider(fetcher, playlistUrl = FREEBOX_MULTIPOSTE_M3U_URL) {
    let cachedStations = null;
    const loadStations = async ()=>{
        if (cachedStations) {
            return cachedStations;
        }
        try {
            const res = await fetcher(playlistUrl);
            if (res.ok) {
                const text = await res.text();
                const parsed = parseFreeboxMultipostePlaylist(text);
                if (parsed.length > 0) {
                    cachedStations = parsed;
                    return parsed;
                }
            }
        } catch  {}
        cachedStations = [
            ...FREEBOX_PUBLIC_FM_FALLBACK
        ];
        return cachedStations;
    };
    return {
        id: FREEBOX_PROVIDER_ID,
        name: 'Freebox (Multiposte & FM FR)',
        description: 'Freebox multiposte M3U radio channels with French public FM IP fallback',
        async searchStations (query, options = {}) {
            const all = await loadStations();
            const q = query.trim().toLowerCase();
            const country = options.country?.trim().toUpperCase();
            const genre = options.genre?.trim().toLowerCase();
            const limit = options.limit ?? 30;
            return all.filter((station)=>{
                if (country && station.country && station.country !== country) {
                    return false;
                }
                if (genre && !(station.genre || '').toLowerCase().includes(genre)) {
                    return false;
                }
                if (!q) {
                    return true;
                }
                return `${station.name} ${station.genre ?? ''}`.toLowerCase().includes(q);
            }).slice(0, limit);
        },
        async listFeatured () {
            return (await loadStations()).slice(0, 20);
        }
    };
}

export const manifest = {
    id: 'mplay3r.radio-freebox',
    name: 'Freebox Radios (Multiposte)',
    version: '1.1.0',
    description: 'ISP box micro-plugin adding Freebox multiposte radio channels (and French public FM IP fallback streams) to the mPlay3r Radio plugin.',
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
        await provideBoxRadios(ctx, FREEBOX_MULTIPOSTE_M3U_URL, (playlistUrl)=>createFreeboxRadioProvider((input, init)=>ctx.fetch(input, init), playlistUrl));
    }
};
export default plugin;
