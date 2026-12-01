import { useRef } from 'react';
import { Paperclip, Send, X } from 'lucide-react';
import { mailFileSize } from './mail-utils';
export type MailDraft = { to: string; subject: string; text: string; replyUid?: string };
export default function MailComposer({ draft, files, busy, onChange, onFiles, onSend, onCancel }: { draft: MailDraft; files: File[]; busy: boolean; onChange: (draft: MailDraft) => void; onFiles: (files: File[]) => void; onSend: (event: React.FormEvent) => void; onCancel: () => void }) {
  const picker = useRef<HTMLInputElement>(null);
  return <form className="mail-compose panel" onSubmit={onSend}><div className="mail-compose-head"><h2>{draft.replyUid ? 'Reply to email' : 'New message'}</h2><button type="button" className="text-button" disabled={busy} onClick={onCancel}>Cancel</button></div><fieldset className="mail-compose-fields" disabled={busy}>
    <label>To<input type="email" required multiple value={draft.to} onChange={event => onChange({ ...draft, to: event.target.value })} placeholder="recipient@example.com" /></label>
    <label>Subject<input required value={draft.subject} onChange={event => onChange({ ...draft, subject: event.target.value })} /></label>
    <label>Message<textarea rows={10} required={!files.length} autoFocus value={draft.text} onChange={event => onChange({ ...draft, text: event.target.value })} /></label>
    {files.length > 0 && <ul className="mail-attachments" aria-label="Selected attachments">{files.map((file, index) => <li key={index}><Paperclip size={16} aria-hidden="true" /><span>{file.name}<small>{mailFileSize(file.size)}</small></span><button type="button" className="icon-button" aria-label={`Remove ${file.name}`} onClick={() => onFiles(files.filter((_, i) => i !== index))}><X size={16} /></button></li>)}</ul>}
    <div className="mail-compose-foot"><div><input ref={picker} type="file" multiple hidden onChange={event => { onFiles([...files, ...Array.from(event.target.files || [])]); event.target.value = ''; }} /><button type="button" className="secondary" onClick={() => picker.current?.click()}><Paperclip size={16} />Add attachments</button><small className="muted">Up to 10 files, 5 MB total</small></div><button type="submit" className="primary"><Send size={16} />{busy ? 'Sending...' : 'Send email'}</button></div>
  </fieldset></form>;
}
