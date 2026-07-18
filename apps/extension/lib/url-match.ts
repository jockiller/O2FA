import type { VaultAccount } from './types';

export interface PageContext {
  hostname: string;
  path: string;
}

const IGNORED_DOMAIN_PARTS = new Set([
  'www', 'com', 'net', 'org', 'edu', 'gov', 'mil', 'int', 'io', 'ai', 'app', 'dev', 'co',
  'cn', 'uk', 'us', 'jp', 'de', 'fr', 'au', 'ca', 'me', 'info', 'biz', 'xyz',
]);

function normalizeHostname(value: string): string {
  return value.toLowerCase().replace(/\.$/, '').replace(/^\[|\]$/g, '');
}

function isIpAddress(value: string): boolean {
  const hostname = normalizeHostname(value);
  if (hostname.includes(':')) return /^[0-9a-f:]+$/i.test(hostname);
  const parts = hostname.split('.');
  return parts.length === 4 && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255);
}

function keywordTerms(keywords: string[]): string[] {
  return [...new Set(
    keywords
      .flatMap((keyword) => keyword.toLowerCase().split(/[\s,]+/))
      .flatMap((keyword) => isIpAddress(keyword) ? [normalizeHostname(keyword)] : keyword.split('.'))
      .map((term) => term.trim())
      .filter((term) => term.length >= 2 && !IGNORED_DOMAIN_PARTS.has(term)),
  )];
}

export function parsePageUrl(raw?: string): PageContext | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return {
      hostname: normalizeHostname(url.hostname),
      path: url.pathname.toLowerCase(),
    };
  } catch {
    return null;
  }
}

export function suggestedKeyword(page: PageContext | null): string {
  return pageKeywords(page).join(' ');
}

export function pageKeywords(page: PageContext | null): string[] {
  if (!page) return [];
  if (isIpAddress(page.hostname)) return [page.hostname];
  return [...new Set(
    page.hostname
      .split('.')
      .map((part) => part.trim().toLowerCase())
      .filter((part) => part.length >= 2 && !IGNORED_DOMAIN_PARTS.has(part) && !/^\d+$/.test(part)),
  )];
}

function searchableAccountText(account: VaultAccount): string {
  return [
    account.issuer,
    account.account,
    account.notes,
    ...account.keywords,
    ...(account.customFields ?? []).flatMap((field) => [field.name, field.value]),
  ].join(' ').toLowerCase();
}

export function matchScore(account: VaultAccount, page: PageContext | null): number {
  if (!page) return 0;
  const rules = account.keywords.map((keyword) => keywordTerms([keyword])).filter((terms) => terms.length > 0);
  if (rules.length > 0) {
    const matched = rules.some((terms) =>
      terms.every((term) => isIpAddress(term) ? page.hostname === term : page.hostname.includes(term)),
    );
    return matched ? 100 : 0;
  }
  const searchable = searchableAccountText(account);
  const termScore = pageKeywords(page).filter((keyword) => searchable.includes(keyword)).length * 20;
  return termScore;
}

export function matchesSearch(account: VaultAccount, query: string): boolean {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const searchable = searchableAccountText(account);
  return terms.every((term) => searchable.includes(term));
}
