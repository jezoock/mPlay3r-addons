import { findSettings, openSettingsWith, rebuild } from '../../../sdk/settings';
import type { MPlay3rPlugin, PluginContext, PluginDisposer, PluginManifest } from '../../../sdk/types';
import { createSubsonicMediaSourceProvider, SubsonicClient } from './client';
import type { SubsonicConfig, SubsonicPlaylist, SubsonicSong } from './client';

export const manifest: PluginManifest = {
  id: 'mplay3r.source-subsonic',
  name: 'Subsonic & Navidrome Connector',
  version: '1.1.0',
  description:
    'Connect to self-hosted Subsonic, OpenSubsonic, Navidrome, or Airsonic servers using salted MD5 token authentication, search songs/playlists, play random mixes, and expose a MediaSourceProvider.',
  category: 'source',
  permissions: ['network', 'playlist-write', 'playback-control', 'ui-slot', 'storage'],
  minCoreVersion: '0.1.0',
  author: 'jezoock',
  homepage: 'https://github.com/jezoock/mPlay3r-addons',
  runtime: 'all',
};

const SUBSONIC_CONFIG_KEY = 'subsonicConfig';
const SUB_INPUT_CSS =
  'padding:0.28rem 0.5rem;border-radius:6px;border:1px solid var(--mp-border);background:var(--mp-bg);color:var(--mp-text);font-size:0.75rem';
const SUB_ROW_CSS =
  'display:flex;align-items:center;justify-content:space-between;gap:0.45rem;padding:0.35rem 0.5rem;border-radius:6px;border:1px solid var(--mp-border);background:var(--mp-bg)';

function subEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  css: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (css) node.style.cssText = css;
  if (text !== undefined) node.textContent = text;
  return node;
}

function subBtn(
  label: string,
  onClick: () => void,
  variant: 'ghost' | 'accent' | 'solid' = 'ghost',
): HTMLButtonElement {
  const styles: Record<'ghost' | 'accent' | 'solid', string> = {
    ghost:
      'padding:0.2rem 0.48rem;border-radius:6px;border:1px solid var(--mp-border);background:transparent;color:var(--mp-text);font-size:0.71rem;cursor:pointer',
    accent:
      'padding:0.2rem 0.55rem;border-radius:999px;border:1px solid var(--ds-color-primary-base);background:var(--mp-accent-soft);color:var(--ds-color-primary-base);font-size:0.71rem;font-weight:600;cursor:pointer',
    solid:
      'padding:0.26rem 0.65rem;border-radius:999px;border:1px solid var(--ds-color-primary-base);background:var(--ds-color-primary-base);color:var(--mp-accent-contrast);font-size:0.73rem;font-weight:600;cursor:pointer',
  };
  const btn = subEl('button', styles[variant], label);
  btn.type = 'button';
  btn.addEventListener('click', onClick);
  return btn;
}

export const plugin: MPlay3rPlugin = {
  manifest,

  async activate(ctx: PluginContext): Promise<void> {
    const client = new SubsonicClient((input, init) => ctx.fetch(input, init));
    const saved = await ctx.storage.get<SubsonicConfig>(SUBSONIC_CONFIG_KEY);
    if (saved && typeof saved.baseUrl === 'string' && saved.username && saved.password) {
      try {
        client.configure(saved);
      } catch {
        // Ignore invalid persisted settings.
      }
    }

    ctx.registerProvider('media-source', createSubsonicMediaSourceProvider(client));

    const playSongs = async (songs: SubsonicSong[], label: string) => {
      if (songs.length === 0) return;
      await ctx.playlist.clearPlaylist();
      await ctx.playlist.addTracks(
        songs.map(s => ({
          src: client.getStreamUrl(s.id),
          title: s.title,
          artist: s.artist,
          album: s.album,
          duration: s.duration,
          format: s.suffix ? s.suffix.toUpperCase() : 'STREAM',
        })),
        true,
      );
      await ctx.notify(`Streaming ${label}`, 'success');
    };

    /** What shows the account, called when it changes. */
    const views = new Set<() => void>();
    const accountChanged = () => views.forEach(view => view());

    /** The account: a form to connect, then who is connected. */
    const mountAccount = (root: HTMLElement): PluginDisposer => {
      let urlDraft = '';
      let userDraft = '';
      let passDraft = '';
      let statusLine = '';
      let busy = false;

      const connect = async () => {
        busy = true;
        render();
        try {
          const nextCfg = client.configure({ baseUrl: urlDraft, username: userDraft, password: passDraft });
          const ping = await client.ping();
          if (!ping.ok) {
            client.clearConfig();
            throw new Error(ping.errorMessage || 'Authentication failed');
          }
          await ctx.storage.set(SUBSONIC_CONFIG_KEY, nextCfg);
          passDraft = '';
          statusLine = `Connected (${[ping.serverType || 'Subsonic', ping.serverVersion].filter(Boolean).join(' ')})`;
          busy = false;
          accountChanged();
        } catch (err) {
          busy = false;
          statusLine = err instanceof Error ? err.message : 'Connection failed.';
          render();
          await ctx.notify(statusLine, 'error');
        }
      };

      const disconnect = async () => {
        client.clearConfig();
        statusLine = '';
        await ctx.storage.remove(SUBSONIC_CONFIG_KEY);
        accountChanged();
      };

      const field = (type: string, name: string, placeholder: string, css: string, value: string, save: (value: string) => void) => {
        const input = subEl('input', `${SUB_INPUT_CSS};${css}`);
        input.type = type;
        input.placeholder = placeholder;
        input.setAttribute('aria-label', name);
        input.value = value;
        input.addEventListener('input', () => save(input.value));
        return input;
      };

      const render = () => {
        // While the password is checked, the client is configured but nobody is connected yet.
        const cfg = busy ? null : client.getConfig();
        if (cfg) {
          const head = subEl('div', SUB_ROW_CSS);
          const info = subEl('div', 'min-width:0;flex:1');
          info.append(
            subEl('div', 'font-size:0.79rem;font-weight:700', `${cfg.username}@${new URL(cfg.baseUrl).host}`),
            subEl('div', 'font-size:0.68rem;color:var(--mp-text-muted)', statusLine || 'Subsonic / Navidrome connected'),
          );
          head.append(info, subBtn('Disconnect', () => void disconnect()));
          rebuild(root, head);
          return;
        }

        const form = subEl('form', 'display:flex;flex-wrap:wrap;gap:0.35rem');
        const connectBtn = subBtn(busy ? '…' : 'Connect', () => undefined, 'solid');
        connectBtn.type = 'submit';
        form.addEventListener('submit', event => {
          event.preventDefault();
          if (!busy) void connect();
        });
        form.append(
          field('url', 'Server address', 'https://navidrome.example.com', 'flex:1 1 11rem', urlDraft, value => (urlDraft = value)),
          field('text', 'Username', 'Username', 'width:7rem', userDraft, value => (userDraft = value)),
          field('password', 'Password', 'Password', 'width:7rem', passDraft, value => (passDraft = value)),
          connectBtn,
        );
        const status = subEl('div', 'font-size:0.72rem;color:var(--mp-text-muted)', statusLine);
        status.setAttribute('role', 'status');
        rebuild(root, form, status);
      };

      views.add(render);
      render();
      return () => {
        views.delete(render);
        root.innerHTML = '';
      };
    };

    ctx.registerSlot({ id: 'subsonic-account', slot: 'settings', title: 'Subsonic server', mount: mountAccount });

    ctx.registerSlot({
      id: 'subsonic-panel',
      slot: 'panel',
      title: 'Subsonic',
      mount(container) {
        let queryDraft = '';
        let statusLine = '';
        let songs: SubsonicSong[] = [];
        let playlists: SubsonicPlaylist[] = [];
        let busy = false;

        const library = subEl('div', 'display:flex;flex-direction:column;gap:0.45rem');
        // Without a Settings window, the account stays here.
        const account = findSettings(ctx.playerTarget) ? null : subEl('div', 'margin-bottom:0.45rem');
        const unmountAccount = account && mountAccount(account);

        const refreshPlaylists = async () => {
          if (!client.isConfigured()) return;
          try {
            playlists = await client.getPlaylists();
          } catch {
            playlists = [];
          }
        };

        const runSearch = async (random = false) => {
          if (!client.isConfigured()) return;
          busy = true;
          render();
          try {
            songs = random || !queryDraft.trim() ? await client.getRandomSongs(20) : await client.searchSongs(queryDraft, 25);
            statusLine = songs.length === 0 ? 'No matching tracks found.' : `${songs.length} track(s)`;
          } catch (err) {
            // Disconnected meanwhile: there is nothing to report.
            if (client.isConfigured()) {
              statusLine = err instanceof Error ? err.message : 'Subsonic search failed.';
              await ctx.notify(statusLine, 'error');
            }
          } finally {
            busy = false;
            render();
          }
        };

        const render = () => {
          library.innerHTML = '';
          if (!client.isConfigured()) {
            if (!account) {
              const row = subEl('div', SUB_ROW_CSS);
              const text = subEl('span', 'font-size:0.75rem;color:var(--mp-text-muted)', 'No server is connected.');
              row.append(text, openSettingsWith(subBtn('Open settings', () => undefined, 'solid'), ctx.playerTarget));
              library.append(row);
            }
            return;
          }

          const searchBar = subEl('div', 'display:flex;gap:0.35rem;flex-wrap:wrap');
          const qIn = subEl('input', `${SUB_INPUT_CSS};flex:1 1 8rem`);
          qIn.type = 'search';
          qIn.placeholder = 'Search Navidrome / Subsonic…';
          qIn.value = queryDraft;
          qIn.addEventListener('input', () => {
            queryDraft = qIn.value;
          });
          qIn.addEventListener('keydown', e => {
            if (e.key === 'Enter') void runSearch(false);
          });
          searchBar.append(
            qIn,
            subBtn(busy ? '…' : 'Search', () => void runSearch(false), 'solid'),
            subBtn('Random Mix', () => void runSearch(true), 'accent'),
          );
          library.append(searchBar, subEl('div', 'font-size:0.68rem;color:var(--mp-text-muted)', statusLine));

          if (playlists.length > 0) {
            const plRow = subEl('div', 'display:flex;flex-wrap:wrap;gap:0.25rem;align-items:center');
            plRow.append(subEl('span', 'font-size:0.69rem;color:var(--mp-text-muted)', 'Playlists:'));
            for (const pl of playlists.slice(0, 12)) {
              plRow.append(
                subBtn(
                  `${pl.name} (${pl.songCount})`,
                  () => {
                    void client
                      .getPlaylistSongs(pl.id)
                      .then(items => playSongs(items, pl.name))
                      .catch(err => ctx.notify(err instanceof Error ? err.message : 'Playlist error', 'error'));
                  },
                  'accent',
                ),
              );
            }
            library.append(plRow);
          }

          const list = subEl('div', 'display:flex;flex-direction:column;gap:0.28rem;max-height:13rem;overflow-y:auto');
          for (const song of songs) {
            const row = subEl('div', SUB_ROW_CSS);
            const meta = subEl('div', 'min-width:0;flex:1');
            meta.append(
              subEl('div', 'font-size:0.78rem;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap', song.title),
              subEl('div', 'font-size:0.68rem;color:var(--mp-text-muted)', [song.artist, song.album, song.suffix?.toUpperCase()].filter(Boolean).join(' · ')),
            );
            row.append(meta, subBtn('Play', () => void playSongs([song], song.title), 'accent'));
            list.append(row);
          }
          library.append(list);
        };

        const showLibrary = () => {
          songs = [];
          playlists = [];
          statusLine = '';
          render();
          if (client.isConfigured()) {
            void refreshPlaylists().then(() => runSearch(true));
          }
        };

        container.innerHTML = '';
        container.append(...(account ? [account] : []), library);
        views.add(showLibrary);
        showLibrary();
        return () => {
          views.delete(showLibrary);
          unmountAccount?.();
          container.innerHTML = '';
        };
      },
    });
  },
};

export default plugin;
