import { readFile, writeFile } from 'node:fs/promises';

const path = new URL('../lib/google-auth-migration.generated.js', import.meta.url);
const source = await readFile(path, 'utf8');
let fixed = source.replace(
  'import * as $protobuf from "protobufjs/minimal";',
  'import $protobuf from "protobufjs/minimal.js";',
);
if (!fixed.includes('import $protobuf from "protobufjs/minimal.js";')) {
  throw new Error('Generated protobuf import did not match the expected template');
}
fixed = fixed
  .replace('    OtpParameters.prototype.secret = $util.newBuffer([]);', '    const C = OtpParameters;\n    OtpParameters.prototype.secret = $util.newBuffer([]);')
  .replace('    MigrationPayload.prototype.otpParameters = $util.emptyArray;', '    const C = MigrationPayload;\n    MigrationPayload.prototype.otpParameters = $util.emptyArray;');
if (!fixed.includes('const C = OtpParameters;') || !fixed.includes('const C = MigrationPayload;')) {
  throw new Error('Generated protobuf constructors did not match the expected template');
}
await writeFile(path, fixed);
