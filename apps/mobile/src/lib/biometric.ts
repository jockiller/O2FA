import { authenticate, checkStatus } from '@tauri-apps/plugin-biometric';
import { invoke } from '@tauri-apps/api/core';

const LOG_PREFIX = '[O2FA biometric]';

function errorDetails(error: unknown) {
  return error instanceof Error
    ? { name: error.name, message: error.message, cause: error.cause }
    : { error: String(error) };
}

export async function biometricAvailable(): Promise<boolean> {
  try {
    const status = await checkStatus();
    console.info(LOG_PREFIX, 'Availability checked', status);
    return status.isAvailable === true;
  } catch (error) {
    console.error(LOG_PREFIX, 'Availability check failed', errorDetails(error));
    return false;
  }
}

export async function enableBiometric(password: string): Promise<void> {
  console.info(LOG_PREFIX, 'Enable started');
  if (!await biometricAvailable()) throw new Error('biometric-unavailable');
  console.info(LOG_PREFIX, 'Opening system authentication prompt');
  await authenticate('Enable biometric unlock for O2FA', {
    title: 'O2FA',
    subtitle: 'Confirm your fingerprint or face',
    allowDeviceCredential: false,
    confirmationRequired: false,
  });
  console.info(LOG_PREFIX, 'System authentication resolved successfully');
  await invoke('secure_secret_store', { value: password });
  console.info(LOG_PREFIX, 'Master password encrypted by the device keystore');
  console.info(LOG_PREFIX, 'Enable completed');
}

export async function biometricPassword(): Promise<string> {
  console.info(LOG_PREFIX, 'Unlock started; opening system authentication prompt');
  await authenticate('Unlock O2FA', {
    title: 'O2FA',
    subtitle: 'Unlock your authenticator',
    allowDeviceCredential: false,
    confirmationRequired: false,
  });
  console.info(LOG_PREFIX, 'System authentication resolved successfully');
  const value = await invoke<string | null>('secure_secret_retrieve');
  console.info(LOG_PREFIX, 'Device keystore decrypt resolved', { hasValue: Boolean(value) });
  if (!value) throw new Error('biometric-secret-missing');
  return value;
}

export async function disableBiometric(): Promise<void> {
  console.info(LOG_PREFIX, 'Disable started');
  await invoke('secure_secret_remove');
  console.info(LOG_PREFIX, 'Disable completed');
}
