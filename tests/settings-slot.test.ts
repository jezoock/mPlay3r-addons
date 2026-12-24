import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import librarySharePlugin from '../plugins/library-share/src/index';
import bboxPlugin from '../plugins/radio-bbox/src/index';
import freeboxPlugin from '../plugins/radio-freebox/src/index';
import liveboxPlugin from '../plugins/radio-livebox/src/index';
import sfrPlugin from '../plugins/radio-sfr/src/index';
import scraperPlugin from '../plugins/scraper/src/index';
import subsonicPlugin from '../plugins/source-subsonic/src/index';
import { ThemeSwitchController } from '../plugins/theme-classic/src/switcher';
import { mountWinampClassicLayout } from '../plugins/theme-classic/src/themes';
import type { MPlay3rPlugin, PluginContext, PluginDisposer, PluginSlotDescriptor, PluginSlotName, RadioProvider } from '../sdk/types';
import { withPage } from './fake-dom';
import type { FakeNode, FakePage } from './fake-dom';

const settle = () => new Promise(done => setTimeout(done, 5));

/** Activates `plugin` and gives what it shows in each place, with its storage and the addresses it asked for. */
async function start(plugin: MPlay3rPlugin, page: FakePage, saved: Record<string, unknown> = {}, answer: unknown = {}) {
  const storage = new Map(Object.entries(saved));
  const slots: PluginSlotDescriptor[] = [];
  const providers: RadioProvider[] = [];
  const fetched: string[] = [];
  const ctx = {
    manifest: plugin.manifest,
    playerTarget: '#mplay3r',
    storage: {
      get: async (key: string) => storage.get(key) ?? null,
      set: async (key: string, value: unknown) => void storage.set(key, value),
      remove: async (key: string) => void storage.delete(key),
    },
    fetch: async (url: string | URL) => {
      fetched.push(String(url));
      return new Response(typeof answer === 'string' ? answer : JSON.stringify(answer));
    },
    getState: () => ({ status: 'stopped', currentTrack: null, currentTime: 0, tracks: [], volume: 1, repeat: 'off' }),
    on: () => () => undefined,
    notify: async () => undefined,
    registerProvider: (_kind: string, provider: RadioProvider) => {
      providers.push(provider);
      return () => undefined;
    },
    registerSlot: (slot: PluginSlotDescriptor) => {
      slots.push(slot);
      return () => undefined;
    },
  } as unknown as PluginContext;
  await plugin.activate(ctx);
  return {
    storage,
    fetched,
    provider: () => providers[providers.length - 1],
    async mount(name: PluginSlotName) {
      const root = page.createElement('div');
      const slot = slots.find(item => item.slot === name);
      assert.ok(slot, `${plugin.manifest.id} has no "${name}"`);
      const unmount = (await slot.mount(root as unknown as HTMLElement, '#mplay3r')) as PluginDisposer;
      await settle();
      return { root, unmount };
    },
  };
}

const inputs = (root: FakeNode) => root.querySelectorAll('input');
const passwords = (root: FakeNode) => inputs(root).filter(input => input.type === 'password').length;
const labels = (root: FakeNode) => root.querySelectorAll('button').map(button => button.textContent);

describe('Settings of the addons', () => {
  for (const [plugin, defaultUrl] of [
    [bboxPlugin, 'http://mabbox.bytel.fr/radio/playlist.m3u'],
    [freeboxPlugin, 'http://mafreebox.freebox.fr/freeboxtv/playlist.m3u'],
    [liveboxPlugin, 'http://livebox.home/radio/playlist.m3u'],
    [sfrPlugin, 'http://neufbox/tv/playlist.m3u'],
  ] as const) {
    it(`${plugin.manifest.id}: the address of the radio list is saved and used at once`, () =>
      withPage(true, async page => {
        const custom = 'http://192.168.0.254:8080/list.m3u';
        const addon = await start(plugin, page, {}, '#EXTM3U\n#EXTINF:0,Radio Test\nhttp://192.168.0.254/radio/1');
        const { root, unmount } = await addon.mount('settings');
        const [input] = inputs(root);
        const [form] = root.querySelectorAll('form');

        await addon.provider().searchStations('');
        assert.deepEqual(addon.fetched, [defaultUrl]);

        for (const wrong of ['192.168.0.254', 'ftp://box/list', 'javascript:alert(1)', 'http://']) {
          await input.fill(wrong);
          await form.fire('submit');
          assert.match(root.textContent, /must start with http/, wrong);
          assert.equal(addon.storage.size, 0, wrong);
        }

        await input.fill(`  ${custom} `);
        await form.fire('submit');
        assert.equal(addon.storage.get('playlistUrl'), custom);
        await addon.provider().searchStations('');
        assert.deepEqual(addon.fetched, [defaultUrl, custom]);

        await input.fill('');
        await form.fire('submit');
        assert.equal(addon.storage.size, 0);
        await addon.provider().searchStations('');
        assert.deepEqual(addon.fetched, [defaultUrl, custom, defaultUrl]);

        unmount();
        assert.equal(root.children.length, 0);
      }));

    it(`${plugin.manifest.id}: starts with the saved address, unless it is not one`, () =>
      withPage(true, async page => {
        for (const [saved, expected] of [
          ['https://box.example/list.m3u', 'https://box.example/list.m3u'],
          ['nonsense', defaultUrl],
          [42, defaultUrl],
        ]) {
          const addon = await start(plugin, page, { playlistUrl: saved });
          await addon.provider().searchStations('');
          assert.deepEqual(addon.fetched, [expected]);
          const { root } = await addon.mount('settings');
          assert.equal(inputs(root)[0].value, expected === defaultUrl ? '' : expected);
        }
      }));
  }

  const subsonicAnswer = { 'subsonic-response': { status: 'ok', type: 'navidrome', version: '1.16', randomSongs: { song: [{ id: '1', title: 'One' }] } } };
  const fillAccount = async (root: FakeNode) => {
    const [url, user, password] = inputs(root);
    await url.fill('https://music.example');
    await user.fill('me');
    await password.fill('secret');
    await root.querySelectorAll('form')[0].fire('submit');
    await settle();
  };

  it('Subsonic: the account is in Settings, and the panel follows it', () =>
    withPage(true, async page => {
      const addon = await start(subsonicPlugin, page, {}, subsonicAnswer);
      const panel = (await addon.mount('panel')).root;
      assert.equal(passwords(panel), 0);
      await panel.button('Open settings').fire('click');
      assert.deepEqual(page.opened, ['plugins']);

      const settings = (await addon.mount('settings')).root;
      await fillAccount(settings);
      assert.equal((addon.storage.get('subsonicConfig') as { username: string }).username, 'me');
      assert.match(settings.textContent, /me@music\.example.*Connected \(navidrome 1\.16\)/);
      assert.equal(passwords(settings), 0);
      assert.match(panel.textContent, /One/);
      assert.ok(!labels(panel).includes('Disconnect'));

      await settings.button('Disconnect').fire('click');
      assert.equal(addon.storage.size, 0);
      assert.equal(passwords(settings), 1);
      assert.match(panel.textContent, /No server is connected/);
    }));

  it('Subsonic: a refused password leaves the form as it is, with the reason', () =>
    withPage(true, async page => {
      const refused = { 'subsonic-response': { status: 'failed', error: { code: 40, message: 'Wrong username or password' } } };
      const addon = await start(subsonicPlugin, page, {}, refused);
      const settings = (await addon.mount('settings')).root;
      await fillAccount(settings);
      assert.match(settings.textContent, /Wrong username or password/);
      assert.deepEqual(
        inputs(settings).map(input => input.value),
        ['https://music.example', 'me', 'secret'],
      );
      assert.equal(addon.storage.size, 0);
    }));

  it('Subsonic: without a Settings window, the account stays in the panel', () =>
    withPage(false, async page => {
      const addon = await start(subsonicPlugin, page, {}, subsonicAnswer);
      const { root, unmount } = await addon.mount('panel');
      await fillAccount(root);
      assert.match(root.textContent, /me@music\.example.*One/);
      await root.button('Disconnect').fire('click');
      assert.equal(passwords(root), 1);
      assert.ok(!labels(root).includes('Search'));
      unmount();
      assert.equal(root.children.length, 0);
    }));

  const openHostTab = async (panel: FakeNode) => panel.button('Share Local Library').fire('click');

  it('LAN share: folders and PIN are in Settings, and the panel follows them', () =>
    withPage(true, async page => {
      const addon = await start(librarySharePlugin, page);
      const panel = (await addon.mount('panel')).root;
      await openHostTab(panel);
      assert.match(panel.textContent, /No folders shared yet/);
      assert.ok(!labels(panel).includes('Rotate PIN') && !labels(panel).includes('+ Folder'));
      await panel.button('Folders and PIN').fire('click');
      assert.deepEqual(page.opened, ['plugins']);

      const { root: settings, unmount } = await addon.mount('settings');
      const add = async (path: string) => {
        await inputs(settings)[0].fill(path);
        await settings.querySelectorAll('form')[0].fire('submit');
      };
      await add('/home/me/Music');
      assert.match(settings.textContent, /\/home\/me\/Music/);
      assert.match(panel.textContent, /1 shared folder/);
      // A refused path is still there to be corrected.
      await add('../etc');
      assert.equal(inputs(settings)[0].value, '../etc');
      assert.doesNotMatch(panel.textContent, /2 shared folders/);

      const pin = () => /PIN: (\d{6})/.exec(panel.textContent)?.[1];
      const before = pin();
      const rotate = settings.button('Rotate PIN');
      rotate.focus();
      await rotate.fire('click');
      assert.notEqual(pin(), before);
      assert.match(settings.textContent, new RegExp(`PIN: ${pin()}`));
      assert.equal(page.activeElement?.textContent, 'Rotate PIN', 'the focus was lost');

      await settings.button('Remove').fire('click');
      assert.match(panel.textContent, /No folders shared yet/);
      unmount();
      assert.equal(settings.children.length, 0);
      await librarySharePlugin.deactivate?.();
    }));

  it('LAN share: without a Settings window, folders and PIN stay in the panel', () =>
    withPage(false, async page => {
      const addon = await start(librarySharePlugin, page);
      const panel = (await addon.mount('panel')).root;
      await openHostTab(panel);
      await inputs(panel)[0].fill('/srv/music');
      await panel.querySelectorAll('form')[0].fire('submit');
      assert.match(panel.textContent, /\/srv\/music/);
      assert.ok(labels(panel).includes('Rotate PIN'));
      assert.ok(!labels(panel).includes('Folders and PIN'));
      await librarySharePlugin.deactivate?.();
    }));

  it('Lyrics: the automatic search and the cache are in Settings, or in the panel without this window', async () => {
    await withPage(true, async page => {
      const addon = await start(scraperPlugin, page);
      const settings = (await addon.mount('settings')).root;
      const panel = (await addon.mount('panel')).root;
      assert.deepEqual(labels(panel), ['Refresh']);
      const saved = { autoScrape: true, fetchCoverArt: true, fetchLyrics: true, enrichTrackTags: true };
      const boxes = inputs(settings);
      assert.deepEqual(
        boxes.map(box => box.checked),
        Object.values(saved),
      );
      for (const [index, name] of Object.keys(saved).entries()) {
        boxes[index].checked = false;
        await boxes[index].fire('change');
        Object.assign(saved, { [name]: false });
        assert.deepEqual(addon.storage.get('scraperSettings'), saved);
      }
      await settings.button('Clear Cache (0)').fire('click');
      assert.match(panel.textContent, /Metadata cache cleared/);
    });
    await withPage(false, async page => {
      const addon = await start(scraperPlugin, page);
      const panel = (await addon.mount('panel')).root;
      assert.deepEqual(labels(panel), ['Auto: ON', 'Refresh', 'Clear Cache (0)']);
      await panel.button('Auto: ON').fire('click');
      assert.equal((addon.storage.get('scraperSettings') as { autoScrape: boolean }).autoScrape, false);
      assert.deepEqual(labels(panel), ['Auto: OFF', 'Refresh', 'Clear Cache (0)']);
    });
  });

  it('Winamp Classic: opens Settings, or the Store without this window', async () => {
    for (const [hasSettings, label, action] of [
      [true, 'SETTINGS', 'toggleSettings'],
      [false, 'ADDONS', 'toggleStore'],
    ] as const) {
      await withPage(hasSettings, async page => {
        const root = page.createElement('div');
        const ctx = { getState: () => ({ status: 'stopped', currentTrack: null, currentTime: 0, duration: 0, tracks: [], volume: 1, repeat: 'off' }), on: () => () => undefined };
        mountWinampClassicLayout(ctx as unknown as PluginContext, root as unknown as HTMLElement, '#mplay3r', () => undefined);
        const trigger = root.querySelectorAll('ds-trigger').find(item => item.textContent === label);
        assert.equal(trigger?.attributes.get('action'), action);
      });
    }
  });

  it('Winamp Classic: its panel shows the theme displayed, even chosen elsewhere', async () => {
    const storage = { get: async () => 'mplay3r.theme-classic:hifi-rack', set: async () => undefined } as unknown as PluginContext['storage'];
    let displayed: string | null = 'other:theme';
    // The player keeps the choice made in its Settings window.
    const adapter = { setActiveTheme: () => undefined, getActiveThemeKey: () => displayed };
    const switcher = new ThemeSwitchController(storage, async () => adapter);
    await switcher.load();
    assert.equal(await switcher.readDisplayedThemeKey(), 'other:theme');
    displayed = null;
    assert.equal(await switcher.readDisplayedThemeKey(), null);
  });
});
