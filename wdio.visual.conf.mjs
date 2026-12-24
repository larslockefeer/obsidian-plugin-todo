import { config as e2eConfig } from './wdio.conf.mjs';
import { prepareVisualThemes } from './e2e/visual-themes.mjs';

const themes = await prepareVisualThemes();

export const config = {
  ...e2eConfig,
  specs: ['./e2e/features/theme-appearance.feature', './e2e/features/settings-appearance.feature'],
  exclude: [],
  capabilities: e2eConfig.capabilities.map((capability) => ({
    ...capability,
    'goog:chromeOptions': { args: ['--disable-lcd-text', '--font-render-hinting=none'] },
    'wdio:obsidianOptions': {
      ...capability['wdio:obsidianOptions'],
      appVersion: '1.16.2',
      installerVersion: '1.16.2',
      themes,
    },
  })),
};
