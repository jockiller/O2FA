import { defineConfig } from 'wxt';

export default defineConfig({
  outDir: 'dist',
  modules: ['@wxt-dev/module-vue'],
  manifest: ({ browser }) => {
    const extensionKey = process.env.WXT_EXTENSION_KEY?.trim();
    return {
      name: 'O2FA',
      description: '__MSG_extensionDescription__',
      default_locale: 'en',
      version: '0.1.3',
      permissions: ['activeTab', 'scripting', 'storage', 'tabs'],
      optional_host_permissions: ['https://*/*', 'http://*/*'],
      ...(browser !== 'firefox' && extensionKey ? { key: extensionKey } : {}),
      ...(browser === 'firefox' ? {
        browser_specific_settings: {
          gecko: {
            id: 'o2fa-chonggaoxu@gmail.com',
            strict_min_version: '115.0',
            data_collection_permissions: { required: ['none'] },
          },
        },
      } : {}),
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
