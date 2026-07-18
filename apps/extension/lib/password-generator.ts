export interface PasswordGeneratorOptions {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  numbers: boolean;
  special: boolean;
  avoidAmbiguous: boolean;
  minNumbers?: number;
  minSpecial?: number;
}

export interface PassphraseGeneratorOptions {
  words: number;
  separator: string;
  capitalize: boolean;
  includeNumber: boolean;
}

export interface UsernameGeneratorOptions {
  capitalize: boolean;
  includeNumber: boolean;
}

export const DEFAULT_PASSWORD_OPTIONS: PasswordGeneratorOptions = {
  length: 20,
  uppercase: true,
  lowercase: true,
  numbers: true,
  special: true,
  avoidAmbiguous: true,
  minNumbers: 1,
  minSpecial: 1,
};

export const DEFAULT_PASSPHRASE_OPTIONS: PassphraseGeneratorOptions = {
  words: 4,
  separator: '-',
  capitalize: false,
  includeNumber: true,
};

export const DEFAULT_USERNAME_OPTIONS: UsernameGeneratorOptions = {
  capitalize: false,
  includeNumber: true,
};

const CHARACTER_GROUPS = {
  uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  lowercase: 'abcdefghijklmnopqrstuvwxyz',
  numbers: '0123456789',
  special: '!@#$%^&*()-_=+[]{};:,.?',
} as const;
const AMBIGUOUS_CHARACTERS = new Set('Il1O0o|`\'"');

function secureIndex(max: number): number {
  if (!Number.isSafeInteger(max) || max <= 0) throw new Error('invalid-character-pool');
  const limit = Math.floor(0x1_0000_0000 / max) * max;
  const value = new Uint32Array(1);
  do crypto.getRandomValues(value); while (value[0]! >= limit);
  return value[0]! % max;
}

function pick(characters: string): string {
  return characters[secureIndex(characters.length)]!;
}

const WORDS = [
  'amber', 'apple', 'atlas', 'bamboo', 'beacon', 'birch', 'breeze', 'brook',
  'cedar', 'cloud', 'comet', 'coral', 'delta', 'ember', 'falcon', 'fern',
  'field', 'fjord', 'forest', 'frost', 'galaxy', 'garden', 'glade', 'harbor',
  'hazel', 'island', 'jade', 'lake', 'lantern', 'leaf', 'lotus', 'maple',
  'meadow', 'meteor', 'mint', 'moon', 'moss', 'nebula', 'ocean', 'olive',
  'orbit', 'pearl', 'pine', 'pixel', 'plum', 'quartz', 'rain', 'reef',
  'river', 'robin', 'sage', 'shadow', 'sky', 'solar', 'spark', 'stone',
  'storm', 'sunset', 'timber', 'valley', 'violet', 'willow', 'wind', 'zenith',
] as const;

function randomNumber(): string {
  return String(secureIndex(10));
}

function randomWord(capitalize = false): string {
  const word = `${WORDS[secureIndex(WORDS.length)]!}${WORDS[secureIndex(WORDS.length)]!}`;
  return capitalize ? `${word[0]!.toUpperCase()}${word.slice(1)}` : word;
}

export function generateUsername(options: UsernameGeneratorOptions = DEFAULT_USERNAME_OPTIONS): string {
  return `${randomWord(options.capitalize)}${options.includeNumber ? randomNumber() : ''}`;
}

export function generatePassphrase(options: PassphraseGeneratorOptions): string {
  const wordCount = Math.max(3, Math.min(20, Math.trunc(options.words) || DEFAULT_PASSPHRASE_OPTIONS.words));
  const separator = options.separator.slice(0, 10);
  const result = Array.from({ length: wordCount }, () => randomWord(options.capitalize));
  if (options.includeNumber) {
    const index = secureIndex(result.length);
    result[index] = `${result[index]}${randomNumber()}`;
  }
  return result.join(separator);
}

export function generatePassword(options: PasswordGeneratorOptions): string {
  const length = Math.max(8, Math.min(128, Math.trunc(options.length) || DEFAULT_PASSWORD_OPTIONS.length));
  const enabled = (Object.keys(CHARACTER_GROUPS) as Array<keyof typeof CHARACTER_GROUPS>)
    .filter((group) => options[group])
    .map((group) => options.avoidAmbiguous
      ? [...CHARACTER_GROUPS[group]].filter((character) => !AMBIGUOUS_CHARACTERS.has(character)).join('')
      : CHARACTER_GROUPS[group]);
  if (!enabled.length) throw new Error('select-character-type');

  const minimumNumbers = options.numbers ? Math.max(0, Math.min(length, Math.trunc(options.minNumbers ?? 1))) : 0;
  const minimumSpecial = options.special ? Math.max(0, Math.min(length, Math.trunc(options.minSpecial ?? 1))) : 0;
  const required = enabled.length + Math.max(0, minimumNumbers - 1) + Math.max(0, minimumSpecial - 1);
  if (required > length) throw new Error('minimum-counts-exceed-length');

  const result = enabled.map(pick);
  const numberPool = options.avoidAmbiguous
    ? [...CHARACTER_GROUPS.numbers].filter((character) => !AMBIGUOUS_CHARACTERS.has(character)).join('')
    : CHARACTER_GROUPS.numbers;
  const specialPool = options.avoidAmbiguous
    ? [...CHARACTER_GROUPS.special].filter((character) => !AMBIGUOUS_CHARACTERS.has(character)).join('')
    : CHARACTER_GROUPS.special;
  while (options.numbers && result.filter((character) => numberPool.includes(character)).length < minimumNumbers) result.push(pick(numberPool));
  while (options.special && result.filter((character) => specialPool.includes(character)).length < minimumSpecial) result.push(pick(specialPool));
  const pool = enabled.join('');
  while (result.length < length) result.push(pick(pool));
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = secureIndex(index + 1);
    [result[index], result[swapIndex]] = [result[swapIndex]!, result[index]!];
  }
  return result.join('');
}
