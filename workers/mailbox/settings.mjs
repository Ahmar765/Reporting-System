const emailPattern = /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/;

// Employees provide only the mailbox address and password. Server settings are managed here.
export function mailboxSettings(_body, email) {
  const username = String(email || '').trim();
  if (username.length > 254 || !emailPattern.test(username)) throw new Error('Enter the full mailbox email address as the username.');
  return { username, smtpHost: 'aibitsoft.com', smtpPort: 465, imapHost: 'aibitsoft.com', imapPort: 993 };
}

export function storedConnection(record, cleartext) {
  if (record.version === 2) {
    const value = JSON.parse(cleartext);
    return { ...mailboxSettings(value, record.email), password: value.password };
  }
  return { ...mailboxSettings({}, record.email), password: cleartext };
}
