import { useState } from 'react';
import { Mail, LockKeyhole, Eye, EyeOff, ArrowRight, Inbox, Send } from 'lucide-react';

type Credentials = { email: string; password: string };
type Props = { value: Credentials; busy: boolean; connected: boolean; onChange: (value: Credentials) => void; onSubmit: (event: React.FormEvent) => void; onCancel: () => void };

export default function MailboxConnect({ value, busy, connected, onChange, onSubmit, onCancel }: Props) {
  const [showPassword, setShowPassword] = useState(false);
  return <form className="mail-connect panel" onSubmit={onSubmit} aria-busy={busy}>
    <div className="mail-connect-heading"><span className="mail-connect-icon"><Mail size={24} aria-hidden="true" /></span><div><h2>Connect your work email</h2><p>Your mailbox, inside Aibit BD Reporting.</p></div></div>
    <div className="mail-connect-features"><span><Inbox size={15} aria-hidden="true" />Inbox</span><span><Send size={15} aria-hidden="true" />Sent &amp; send email</span></div>
    <fieldset disabled={busy} className="mail-connect-fields">
      <label>Email address<input type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required placeholder="you@aibitsoft.com" value={value.email} onChange={event => onChange({ ...value, email: event.target.value })} /></label>
      <label>Email password<span className="mail-password-input"><input type={showPassword ? 'text' : 'password'} autoComplete="current-password" required placeholder="Enter your mailbox password" value={value.password} onChange={event => onChange({ ...value, password: event.target.value })} /><button type="button" className="icon-button" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword(shown => !shown)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></span></label>
      <p className="mail-connect-security"><LockKeyhole size={15} aria-hidden="true" /><span>Your connection is encrypted. Use your email password, not your reporting-system password.</span></p>
      <button type="submit" className="primary mail-connect-submit">{busy ? 'Connecting...' : 'Connect mailbox'}{!busy && <ArrowRight size={17} aria-hidden="true" />}</button>
      {connected && <button type="button" className="text-button mail-connect-cancel" onClick={onCancel}>Back to mailbox</button>}
    </fieldset>
  </form>;
}
