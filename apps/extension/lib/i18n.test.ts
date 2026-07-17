import { describe, expect, it } from 'vitest';
import { resolveLocale, translate } from './i18n';

describe('i18n', () => {
  it('follows Chinese browser language variants in auto mode', () => {
    expect(resolveLocale('auto', 'zh-CN')).toBe('zh-CN');
    expect(resolveLocale('auto', 'zh-TW')).toBe('zh-CN');
    expect(resolveLocale('auto', ' ZH-hans ')).toBe('zh-CN');
  });

  it('detects every supported browser language', () => {
    expect(resolveLocale('auto', 'en-US')).toBe('en');
    expect(resolveLocale('auto', 'ja-JP')).toBe('ja');
    expect(resolveLocale('auto', 'ko-KR')).toBe('ko');
    expect(resolveLocale('auto', 'ru-RU')).toBe('ru');
    expect(resolveLocale('auto', 'es-MX')).toBe('es');
    expect(resolveLocale('auto', 'fr-CA')).toBe('fr');
    expect(resolveLocale('auto', 'de-DE')).toBe('de');
    expect(resolveLocale('auto', 'pt-PT')).toBe('pt-BR');
    expect(resolveLocale('auto')).toBe('en');
  });

  it('honors a manual language preference', () => {
    expect(resolveLocale('en', 'zh-CN')).toBe('en');
    expect(resolveLocale('zh-CN', 'en-US')).toBe('zh-CN');
  });

  it('translates static and interpolated messages', () => {
    expect(translate('zh-CN', 'brand.slogan')).toBe('验证码 一个就够了');
    expect(translate('en', 'brand.slogan')).toBe('one for 2fa');
    expect(translate('zh-CN', 'toast.associatedHost', { host: 'gmail.google.com' }))
      .toBe('已关联 gmail.google.com');
    expect(translate('en', 'trash.expiresInDays', { days: 3 }))
      .toBe('Automatically deleted in 3 days');
    expect(translate('ja', 'common.cancel')).toBe('キャンセル');
    expect(translate('ko', 'account.counter')).toBe('현재 카운터');
    expect(translate('ru', 'settings.title')).toBe('Настройки');
    expect(translate('es', 'common.save')).toBe('Guardar');
    expect(translate('fr', 'common.close')).toBe('Fermer');
    expect(translate('de', 'common.back')).toBe('Zurück');
    expect(translate('pt-BR', 'common.confirm')).toBe('Confirmar');
  });

  it('keeps an unresolved placeholder visible', () => {
    expect(translate('en', 'backup.lastBackup')).toBe('Last backup: {time}');
  });
});
