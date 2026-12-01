import { useEffect, useState } from 'react';
import { Inbox, Send, PenLine, RefreshCw, LockKeyhole, MailCheck, Volume2, VolumeX, LogOut } from 'lucide-react';
import { auth } from './firebase/config';
import { mailRequest } from './mail-api';
import { mailAttachments } from './mail-utils';
import type { MailItem, MailNotifications } from './useMailboxNotifications';
import MailboxConnect from './MailboxConnect';
import MailComposer, { type MailDraft } from './MailComposer';
import MailMessageView, { type OpenMail } from './MailMessageView';
import MailSearch, { type MailFilters } from './MailSearch';
import './mailbox.css';

const emptyDraft: MailDraft = { to: '', subject: '', text: '' };
export default function Mailbox({ notifications, onDirty }: { notifications: MailNotifications; onDirty?: (dirty: boolean) => void }) {
  const [folder, setFolder] = useState<'inbox' | 'sent'>('inbox');
  const connected = notifications.connection === 'connected';
  const address = notifications.address;
  const loadError = notifications.syncError || notifications.errors[folder];
  const [items, setItems] = useState<MailItem[]>(notifications.inbox || []);
  const [selected, setSelected] = useState<OpenMail | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [compose, setCompose] = useState(false);
  const [credentials, setCredentials] = useState({ email: auth.currentUser?.email || '', password: '' });
  const [draft, setDraft] = useState<MailDraft>(emptyDraft);
  const [files, setFiles] = useState<File[]>([]);
  const [showConnect, setShowConnect] = useState(false);
  const [search, setSearch] = useState<{ filters: MailFilters; messages: MailItem[]; limited: boolean } | null>(null);
  const selectedFolder = selected?.folder || folder;
  const displayed = search ? search.messages : items;
  const title = folder === 'inbox' ? 'Inbox' : 'Sent';
  const runSearch = async (filters: MailFilters) => {
    setBusy(true); setMessage(''); setSelected(null);
    try { const data = await mailRequest('/search', filters); setSearch({ filters, messages: data.messages || [], limited: !!data.limited }); }
    catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  };
  useEffect(() => {
    onDirty?.(compose && !!(draft.to || draft.subject || draft.text || files.length));
    return () => onDirty?.(false);
  }, [compose, draft, files, onDirty]);
  const refresh = async () => {
    setBusy(true); setMessage(''); setSelected(null);
    try { await notifications.refresh(); }
    finally { setBusy(false); }
  };
  useEffect(() => {
    if (notifications.address) setCredentials(value => ({ ...value, email: notifications.address }));
  }, [notifications.address]);
  useEffect(() => {
    setItems((folder === 'inbox' ? notifications.inbox : notifications.sent) || []);
  }, [notifications.inbox, notifications.sent, folder]);
  const connect = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      const result = await mailRequest('/connect', { email: credentials.email.trim(), password: credentials.password });
      setCredentials(value => ({ ...value, password: '' })); setShowConnect(false);
      await notifications.onConnected(result.address || credentials.email);
    } catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  };
  const disconnect = async () => {
    if (compose && (draft.to || draft.subject || draft.text || files.length) && !window.confirm('Discard this unsent email and disconnect the mailbox?')) return;
    setBusy(true); setMessage('');
    try {
      await notifications.disconnect(); setShowConnect(false); setSelected(null); setSearch(null); setItems([]); setCompose(false); setDraft(emptyDraft); setFiles([]); setCredentials(value => ({ ...value, password: '' }));
    } catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  };
  const openMessage = async (item: MailItem) => {
    setBusy(true); setMessage('');
    try {
      const data = await mailRequest(`/message?folder=${item.folder || folder}&uid=${encodeURIComponent(item.uid)}`);
      setSelected({ ...item, preview: data.text || '', replyTo: data.replyTo, attachments: data.attachments });
      if (!item.folder || item.folder === folder) setItems(value => value.map(mail => mail.uid === item.uid ? { ...mail, unread: false } : mail));
      setSearch(value => value ? { ...value, messages: value.messages.map(mail => mail.uid === item.uid && mail.folder === item.folder ? { ...mail, unread: false } : mail) } : null);
      void notifications.refresh();
    } catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  };
  const selectFiles = (next: File[]) => {
    if (next.length > 10 || next.reduce((sum, file) => sum + file.size, 0) > 5 * 1024 * 1024) { setMessage('Choose up to 10 files, totalling 5 MB or less.'); return; }
    setFiles(next); setMessage('');
  };
  const reply = () => {
    if (!selected?.replyTo) return;
    setDraft({ to: selected.replyTo, subject: /^re:/i.test(selected.subject) ? selected.subject : 'Re: ' + selected.subject, text: '\n\nOn ' + selected.date + ', ' + selected.from + ' wrote:\n' + selected.preview.slice(0, 20000).split('\n').map(line => '> ' + line).join('\n'), replyUid: selected.uid });
    setFiles([]); setCompose(true);
  };
  const send = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      const result = await mailRequest('/send', { ...draft, attachments: await mailAttachments(files) });
      setDraft(emptyDraft); setFiles([]); setCompose(false); setSearch(null); setFolder('sent'); await refresh();
      setMessage(result.warning || 'Email sent and saved in Sent.');
    } catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  };
  const download = async (id: number, filename: string) => {
    setBusy(true); setMessage('');
    try {
      const blob = await mailRequest(`/attachment?folder=${selectedFolder}&uid=${selected!.uid}&id=${id}`, undefined, true);
      const url = URL.createObjectURL(blob), link = document.createElement('a');
      link.href = url; link.download = filename; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  };
  return <section className="mailbox-page">
    <header className="mailbox-header"><div><span className="eyebrow">WORKSPACE EMAIL</span><h1>Mailbox</h1><p>{connected ? `Connected as ${address}` : 'Read and send email from your work account.'}</p></div>{connected && <div className="mailbox-actions"><button type="button" className="secondary" onClick={() => void notifications.toggleSound()} aria-pressed={notifications.sound}>{notifications.sound ? <Volume2 size={16} /> : <VolumeX size={16} />}{notifications.sound ? 'Sound on' : 'Enable sound'}</button><button type="button" className="secondary" onClick={() => void (search ? runSearch(search.filters) : refresh())} disabled={busy}><RefreshCw size={16} />Refresh</button><button type="button" className="primary" disabled={busy} onClick={() => { setDraft(emptyDraft); setFiles([]); setCompose(true); setSelected(null); }}><PenLine size={16} />Compose</button><button type="button" className="secondary" disabled={busy} onClick={() => void disconnect()}><LogOut size={16} />Logout mailbox</button></div>}</header>
    {connected && !showConnect && !compose && <MailSearch busy={busy} active={!!search} onSearch={filters => void runSearch(filters)} onClear={() => { setSearch(null); setSelected(null); void refresh(); }} />}
    {(message || loadError) && <div className="mailbox-notice" role="status">{message || loadError}{!message && <button type="button" className="text-button" onClick={() => void refresh()} disabled={busy}>Try again</button>}</div>}
    {!showConnect && !connected && notifications.connection !== 'disconnected' ? <div className="mail-preparing panel" role="status" aria-busy={notifications.connection === 'checking'}><Inbox size={28} /><h2>{notifications.connection === 'error' ? 'Unable to load your mailbox' : 'Preparing your mailbox'}</h2><p>{notifications.connection === 'error' ? 'Your saved connection will be checked again. You do not need to re-enter your password.' : 'Loading your saved connection and latest emails...'}</p></div> : showConnect || !connected ? <MailboxConnect value={credentials} busy={busy} connected={connected} onChange={setCredentials} onSubmit={connect} onCancel={() => setShowConnect(false)} /> : compose ? <MailComposer draft={draft} files={files} busy={busy} onChange={setDraft} onFiles={selectFiles} onSend={send} onCancel={() => setCompose(false)} /> : <div className="mail-client panel"><aside className="mail-folders"><button type="button" disabled={busy} className={folder === 'inbox' ? 'selected' : ''} onClick={() => { setSearch(null); setFolder('inbox'); setSelected(null); notifications.dismiss(); }}><Inbox size={17} />Inbox{notifications.unread > 0 && <span className="count">{notifications.unread}</span>}</button><button type="button" disabled={busy} className={folder === 'sent' ? 'selected' : ''} onClick={() => { setSearch(null); setFolder('sent'); setSelected(null); }}><Send size={17} />Sent</button><button type="button" className="mail-connect-link" onClick={() => setShowConnect(true)}><LockKeyhole size={16} />Mailbox settings</button></aside><section className="mail-content">{selected ? <MailMessageView mail={selected} folder={selectedFolder} busy={busy} onBack={() => setSelected(null)} onReply={reply} onDownload={(id, filename) => void download(id, filename)} /> : <><div className="mail-list-title"><h2>{search ? 'Search results' : title}</h2><span>{displayed.length} {search ? 'matches' : 'latest messages'}</span></div>{search?.limited && <div className="mail-search-results-note">Showing up to 50 matches per folder. Attachment search checks the newest 500 matching emails per folder. Narrow your filters to find more specific results.</div>}{busy || (!search && (folder === 'inbox' ? notifications.inbox : notifications.sent) === null && !loadError) ? <div className="mail-empty" role="status">Loading messages...</div> : displayed.length ? <div className="mail-list">{displayed.map(item => <button type="button" key={`${item.folder || folder}-${item.uid}`} className={'mail-row' + (item.unread ? ' unread' : '')} onClick={() => void openMessage(item)}><span className="mail-avatar">{(item.from || '?')[0].toUpperCase()}</span><span className="mail-row-main"><b>{item.from}</b><strong>{item.subject || '(No subject)'}</strong>{search && <small>{item.folder === 'sent' ? 'Sent' : 'Inbox'}</small>}</span><time>{item.date ? new Date(item.date).toLocaleString() : ''}</time></button>)}</div> : <div className="mail-empty"><MailCheck size={30} /><b>{search ? 'No matching emails' : loadError && (folder === 'inbox' ? notifications.inbox : notifications.sent) === null ? 'Messages could not be loaded' : `Your ${title.toLowerCase()} is clear`}</b><span>{search ? 'Try different keywords or reset the filters.' : 'New messages are checked automatically.'}</span></div>}</>}</section></div>}
  </section>;
}
