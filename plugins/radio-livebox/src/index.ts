import { provideBoxRadios } from '../../../sdk/box-radio';
import type { MPlay3rPlugin, PluginContext, PluginManifest } from '../../../sdk/types';
import { createLiveboxRadioProvider, LIVEBOX_DEFAULT_M3U_URL } from './livebox-m3u';

export const manifest: PluginManifest = {
  id: 'mplay3r.radio-livebox',
  name: 'Livebox Radios (Orange)',
  version: '1.1.0',
  description:
    'ISP box micro-plugin adding Orange Livebox local M3U radio bouquet (and French public/private FM IP fallback streams) to the mPlay3r Radio plugin.',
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
    await provideBoxRadios(ctx, LIVEBOX_DEFAULT_M3U_URL, playlistUrl =>
      createLiveboxRadioProvider((input, init) => ctx.fetch(input, init), playlistUrl),
    );
  },
};

export default plugin;
