import { Mail, X } from 'lucide-react';
import type { MailNotifications } from './useMailboxNotifications';
export default function MailArrival({ notifications, onOpen }: { notifications: MailNotifications; onOpen: () => void }) {
  if (!notifications.alert) return null;
  return <div className="mail-arrival" role="status"><Mail size={21} aria-hidden="true" /><div><strong>{notifications.alert.count === 1 ? 'New email' : `${notifications.alert.count} new emails`}</strong><span>{notifications.alert.from}</span><span>{notifications.alert.subject || '(No subject)'}</span><button type="button" className="text-button" onClick={() => { onOpen(); notifications.dismiss(); }}>Open mailbox</button></div><button type="button" className="icon-button" aria-label="Dismiss new email notification" onClick={notifications.dismiss}><X size={16} /></button></div>;
}
