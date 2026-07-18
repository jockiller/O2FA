export interface PasswordGeneratorOptions {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  numbers: boolean;
  special: boolean;
  avoidAmbiguous: boolean;
}

export const DEFAULT_PASSWORD_OPTIONS: PasswordGeneratorOptions = {
  length: 20,
  uppercase: true,
  lowercase: true,
  numbers: true,
  special: true,
  avoidAmbiguous: true,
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

export function generatePassword(options: PasswordGeneratorOptions): string {
  const length = Math.max(8, Math.min(128, Math.trunc(options.length) || DEFAULT_PASSWORD_OPTIONS.length));
  const enabled = (Object.keys(CHARACTER_GROUPS) as Array<keyof typeof CHARACTER_GROUPS>)
    .filter((group) => options[group])
    .map((group) => options.avoidAmbiguous
      ? [...CHARACTER_GROUPS[group]].filter((character) => !AMBIGUOUS_CHARACTERS.has(character)).join('')
      : CHARACTER_GROUPS[group]);
  if (!enabled.length) throw new Error('select-character-type');

  const result = enabled.map(pick);
  const pool = enabled.join('');
  while (result.length < length) result.push(pick(pool));
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = secureIndex(index + 1);
    [result[index], result[swapIndex]] = [result[swapIndex]!, result[index]!];
  }
  return result.join('');
}
