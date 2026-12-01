import { mailboxApiUrl } from './firebase/mail-api-config';
const MAIL_API = import.meta.env.VITE_MAIL_API_URL || mailboxApiUrl;

export async function mailRequest(path: string, body?: unknown, binary = false) {
  if (!MAIL_API) throw new Error('Mailbox service is not deployed yet.');
  const { auth } = await import('./firebase/config');
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in again.');
  const token = await user.getIdToken();
  let response: Response;
  try {
    response = await fetch(MAIL_API + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(60000)
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new Error('Mailbox connection timed out. Check the mail server settings and try again.');
    }
    throw new Error('Could not reach the mailbox service. Check the connection and try again.');
  }
  if (binary && response.ok) return response.blob();
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Mailbox request failed.');
  return data;
}
