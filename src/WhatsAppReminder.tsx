import { useEffect, useId, useRef, useState } from 'react';
import { MessageCircle, Monitor, Smartphone, X } from 'lucide-react';
import './whatsapp-reminder.css';

export default function WhatsAppReminder({ name, date }: { name: string; date: string }) {
  const [open, setOpen] = useState(false);
  return <><button type="button" className="whatsapp-button" aria-label={`WhatsApp reminder for ${name}, ${date}`} onClick={() => setOpen(true)}><MessageCircle size={16} aria-hidden="true" />WhatsApp</button>{open && <ReminderDialog name={name} date={date} onClose={() => setOpen(false)} />}</>;
}

function ReminderDialog({ name, date, onClose }: { name: string; date: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId(), messageId = useId();
  const [message, setMessage] = useState(`Hi ${name}, your daily report for ${date} is overdue. Please complete and submit it in Aibit BD Reporting.\n\n${window.location.origin}/reports\n\nThank you.`);
  useEffect(() => {
    const node = dialog.current;
    const trigger = document.activeElement;
    node?.showModal();
    return () => { node?.close(); if (trigger instanceof HTMLElement) trigger.focus(); };
  }, []);
  const text = encodeURIComponent(message);
  return <dialog ref={dialog} className="whatsapp-dialog" aria-labelledby={titleId} onCancel={onClose} onClick={event => { if (event.target === dialog.current) { const rect = dialog.current.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose(); } }}>
    <div className="whatsapp-dialog-heading"><h2 id={titleId}>Share reminder on WhatsApp</h2><button type="button" className="icon-button" aria-label="Close WhatsApp reminder" onClick={onClose}><X size={20} /></button></div>
    <p>Choose the app or WhatsApp Web, then select the employee and send the message.</p>
    <label htmlFor={messageId}>Reminder message</label>
    <textarea id={messageId} rows={6} value={message} onChange={event => setMessage(event.target.value)} />
    <div className="whatsapp-options">
      <a className="whatsapp-button" href={message.trim() ? `whatsapp://send?text=${text}` : undefined} aria-disabled={!message.trim()}><Smartphone size={18} aria-hidden="true" />WhatsApp App</a>
      <a className="whatsapp-button" href={message.trim() ? `https://web.whatsapp.com/send?text=${text}` : undefined} target="_blank" rel="noopener noreferrer" aria-disabled={!message.trim()}><Monitor size={18} aria-hidden="true" />WhatsApp Web</a>
    </div>
    <small>The app must be installed, or you must sign in to WhatsApp Web. You choose the recipient and send it there.</small>
  </dialog>;
}
