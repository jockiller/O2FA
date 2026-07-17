const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function normalizeBase32(value: string): string {
  return value.toUpperCase().replace(/[\s=-]/g, '');
}

export function decodeBase32(value: string): Uint8Array<ArrayBuffer> {
  const normalized = normalizeBase32(value);
  if (!normalized) throw new Error('密钥不能为空');

  let bits = 0;
  let buffer = 0;
  const output: number[] = [];

  for (const character of normalized) {
    const index = ALPHABET.indexOf(character);
    if (index < 0) throw new Error('密钥不是有效的 Base32 编码');
    buffer = (buffer << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      output.push((buffer >>> bits) & 0xff);
    }
  }

  return new Uint8Array(output);
}

export function encodeBase32(bytes: Uint8Array): string {
  let bits = 0;
  let buffer = 0;
  let output = '';

  for (const byte of bytes) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      output += ALPHABET[(buffer >>> bits) & 31];
    }
  }
  if (bits > 0) output += ALPHABET[(buffer << (5 - bits)) & 31];
  return output;
}
