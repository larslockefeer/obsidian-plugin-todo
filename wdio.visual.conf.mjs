import { config as e2eConfig } from './wdio.conf.mjs';

export const config = {
  ...e2eConfig,
  specs: ['./e2e/features/theme-appearance.feature'],
  exclude: [],
  capabilities: e2eConfig.capabilities.map((capability) => ({
    ...capability,
    'wdio:obsidianOptions': {
      ...capability['wdio:obsidianOptions'],
      appVersion: '1.16.2',
      installerVersion: '1.16.2',
    },
  })),
};
