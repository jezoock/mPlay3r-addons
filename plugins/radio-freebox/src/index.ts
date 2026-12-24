import { provideBoxRadios } from '../../../sdk/box-radio';
import type { MPlay3rPlugin, PluginContext, PluginManifest } from '../../../sdk/types';
import { createFreeboxRadioProvider, FREEBOX_MULTIPOSTE_M3U_URL } from './freebox-m3u';

export const manifest: PluginManifest = {
  id: 'mplay3r.radio-freebox',
  name: 'Freebox Radios (Multiposte)',
  version: '1.1.0',
  description:
    'ISP box micro-plugin adding Freebox multiposte radio channels (and French public FM IP fallback streams) to the mPlay3r Radio plugin.',
  category: 'source',
  permissions: ['network', 'ui-slot', 'storage'],
  minCoreVersion: '0.1.0',
  author: 'jezoock',
  homepage: 'https://github.com/jezoock/mPlay3r-addons',
  runtime: 'all',
};

export const plugin: MPlay3rPlugin = {
  manifest,

  async activate(ctx: PluginContext): Promise<void> {
    await provideBoxRadios(ctx, FREEBOX_MULTIPOSTE_M3U_URL, playlistUrl =>
      createFreeboxRadioProvider((input, init) => ctx.fetch(input, init), playlistUrl),
    );
  },
};

export default plugin;
