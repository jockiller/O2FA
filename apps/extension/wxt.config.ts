import { defineConfig } from 'wxt';

export default defineConfig({
  outDir: 'dist',
  modules: ['@wxt-dev/module-vue'],
  manifest: () => {
    const extensionKey = process.env.WXT_EXTENSION_KEY?.trim();
    return {
      name: 'O2FA',
      description: 'A private, local-first two-factor authenticator.',
      version: '0.1.2',
      permissions: ['activeTab', 'identity', 'scripting', 'storage', 'tabs'],
      host_permissions: [
        'https://oauth2.googleapis.com/*',
        'https://www.googleapis.com/*',
      ],
      optional_host_permissions: ['https://*/*', 'http://*/*'],
      ...(extensionKey ? { key: extensionKey } : {}),
      icons: {
        16: 'icons/icon-16.png',
        32: 'icons/icon-32.png',
        48: 'icons/icon-48.png',
        128: 'icons/icon-128.png',
      },
      action: {
        default_title: 'O2FA',
        default_icon: {
          16: 'icons/icon-16.png',
          32: 'icons/icon-32.png',
        },
      },
    };
  },
});
