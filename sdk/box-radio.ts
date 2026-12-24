/** What the radio addons of the ISP boxes have in common (inlined in their bundles). */
import type { PluginContext, RadioProvider } from './types';

const PLAYLIST_URL_KEY = 'playlistUrl';

function readWebAddress(value: unknown): string | null {
  const text = typeof value === 'string' ? value.trim() : '';
  try {
    return /^https?:$/.test(new URL(text).protocol) ? text : null;
  } catch {
    return null;
  }
}

/** Provides the radios listed by the box, at its usual address or at the one given in the settings of the addon. */
export async function provideBoxRadios(
  ctx: PluginContext,
  defaultUrl: string,
  createProvider: (playlistUrl: string) => RadioProvider,
): Promise<void> {
  let customUrl = readWebAddress(await ctx.storage.get(PLAYLIST_URL_KEY));
  // The same `id` replaces the previous provider.
  const provide = () => ctx.registerProvider('radio', createProvider(customUrl ?? defaultUrl));
  provide();

  ctx.registerSlot({
    id: 'playlist-address',
    slot: 'settings',
    title: 'Radio list',
    mount(root) {
      const form = document.createElement('form');
      const label = document.createElement('label');
      const input = document.createElement('input');
      const save = document.createElement('button');
      const note = document.createElement('p');

      form.noValidate = true;
      form.style.cssText = 'display:flex;flex-wrap:wrap;align-items:end;gap:0.5rem;font-size:0.75rem';
      label.style.cssText = 'display:flex;flex:1 1 14rem;flex-direction:column;gap:0.25rem';
      input.style.cssText =
        'padding:0.3rem 0.5rem;border-radius:6px;border:1px solid var(--mp-border);background:var(--mp-surface);color:var(--mp-text);font-size:0.75rem';
      save.style.cssText =
        'padding:0.3rem 0.65rem;border-radius:999px;border:1px solid var(--ds-color-primary-base);background:var(--mp-accent-soft);color:var(--ds-color-primary-base);font-size:0.73rem;font-weight:600;cursor:pointer';
      note.style.cssText = 'flex-basis:100%;margin:0;color:var(--mp-text-muted);overflow-wrap:anywhere';

      input.type = 'url';
      input.placeholder = defaultUrl;
      input.value = customUrl ?? '';
      save.type = 'submit';
      save.textContent = 'Save';
      note.setAttribute('role', 'status');
      note.textContent = `Leave empty to use ${defaultUrl}`;

      form.addEventListener('submit', async event => {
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
      return () => form.remove();
    },
  });
}
