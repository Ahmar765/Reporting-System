import { EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { auth } from './config';
import { accountAdminUrl } from './account-admin-config';

export async function resetEmployeePassword(uid: string, employeeId: number, current: string, password: string) {
  const endpoint = (import.meta.env.VITE_ACCOUNT_ADMIN_URL as string | undefined) || accountAdminUrl;
  if (!endpoint) throw Error('Employee password reset is temporarily unavailable.');
  const url = new URL(endpoint);
  if (url.protocol !== 'https:') throw Error('Employee password reset is temporarily unavailable.');
  if (!auth.currentUser?.email) throw Error('Please sign in again.');
  if (typeof current !== 'string' || !current) throw Error('Enter your administrator password.');
  if (typeof password !== 'string' || password.length < 12 || password.length > 128) throw Error('Use a password with 12 to 128 characters.');
  await reauthenticateWithCredential(auth.currentUser, EmailAuthProvider.credential(auth.currentUser.email, current));
  const token = await auth.currentUser.getIdToken(true);
  const response = await fetch(new URL('/employee-password', url), { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ uid, employeeId, password }), signal: AbortSignal.timeout(45000) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(result.error || 'The password change could not be confirmed. Check the new password before retrying.');
  return result;
}
