import { useCallback, useEffect, useRef, useState } from 'react';
import { mailRequest } from './mail-api';

export type MailItem = { uid: string; from: string; subject: string; date: string; preview: string; unread?: boolean; folder?: 'inbox' | 'sent' };
type Alert = { count: number; subject: string; from: string };

export default function useMailboxNotifications(userId?: number) {
  const activeUser = useRef(userId);
  activeUser.current = userId;
  const [owner, setOwner] = useState(userId);
  const [connection, setConnection] = useState<'checking' | 'connected' | 'disconnected' | 'error'>('checking');
  const [address, setAddress] = useState('');
  const [syncError, setSyncError] = useState('');
  const [errors, setErrors] = useState({ inbox: '', sent: '' });
  const [sent, setSent] = useState<MailItem[] | null>(null);
  const [inbox, setInbox] = useState<MailItem[] | null>(null);
  const [unread, setUnread] = useState(0);
  const [alert, setAlert] = useState<Alert | null>(null);
  const [sound, setSound] = useState(false);
  const [soundReady, setSoundReady] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const soundRef = useRef(false);
  const tracking = useRef<{ address: string; validity: string; max: number } | null>(null);
  const connected = useRef(false), generation = useRef(0);
  const pending = useRef<{ generation: number; promise: Promise<void> } | null>(null);

  const chime = useCallback(() => {
    const context = audio.current;
    if (!soundRef.current || !context || context.state !== 'running') return;
    [660, 880].forEach((frequency, index) => {
      const oscillator = context.createOscillator(), gain = context.createGain();
      const start = context.currentTime + index * .16;
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, start); gain.gain.linearRampToValueAtTime(.1, start + .02); gain.gain.exponentialRampToValueAtTime(.001, start + .22);
      oscillator.connect(gain); gain.connect(context.destination); oscillator.start(start); oscillator.stop(start + .24);
    });
  }, []);

  const refresh = useCallback(async () => {
    if (!userId) return;
    const current = generation.current;
    const { auth } = await import('./firebase/config');
    if (!auth.currentUser || current !== generation.current) return;
    if (pending.current?.generation === current) return pending.current.promise;
    const operation = (async () => {
      try {
        if (!connected.current) {
          const settings = await mailRequest('/settings');
          if (current !== generation.current) return;
          if (!settings.address) { setConnection('disconnected'); setSyncError(''); return; }
          connected.current = true; setAddress(settings.address); setConnection('connected');
        }
        const loadInbox = async () => {
          const data = await mailRequest('/messages?folder=inbox');
          if (current !== generation.current) return;
          const messages: MailItem[] = data.messages || [];
          const previous = tracking.current;
          const max = messages.reduce((value, message) => Math.max(value, Number(message.uid)), 0);
          const validity = String(data.uidValidity || '');
          if (previous && previous.address === data.address && previous.validity === validity) {
            const added = messages.filter(message => Number(message.uid) > previous.max && message.unread);
            if (added.length) { setAlert(value => ({ count: (value?.count || 0) + added.length, from: added[0].from, subject: added[0].subject })); chime(); }
          }
          tracking.current = { address: data.address, validity, max: Math.max(previous && previous.address === data.address && previous.validity === validity ? previous.max : 0, max) };
          setInbox(messages); setUnread(data.unreadCount ?? messages.filter(message => message.unread).length);
        };
        const loadSent = async () => {
          const data = await mailRequest('/messages?folder=sent');
          if (current === generation.current) setSent(data.messages || []);
        };
        const results = await Promise.allSettled([loadInbox(), loadSent()]);
        if (current !== generation.current) return;
        setSyncError('');
        setErrors({ inbox: results[0].status === 'rejected' ? (results[0].reason as Error).message : '', sent: results[1].status === 'rejected' ? (results[1].reason as Error).message : '' });

      } catch (error) {
        if (current !== generation.current) return;
        setSyncError((error as Error).message);
        if (!connected.current) setConnection('error');
      }
    })();
    pending.current = { generation: current, promise: operation };
    try { await operation; } finally { if (pending.current?.generation === current) pending.current = null; }
  }, [userId, chime]);

  const onConnected = async (nextAddress: string) => {
    if (activeUser.current !== userId) return;
    generation.current++; connected.current = true; tracking.current = null;
    setAddress(nextAddress); setConnection('connected'); setSyncError(''); setErrors({ inbox: '', sent: '' }); setInbox(null); setSent(null); setUnread(0); setAlert(null);
    await refresh();
  };

  const disconnect = async () => {
    const current = generation.current;
    await mailRequest('/disconnect', {});
    if (current !== generation.current || activeUser.current !== userId) return;
    generation.current++; connected.current = false; tracking.current = null;
    setAddress(''); setConnection('disconnected'); setSyncError(''); setErrors({ inbox: '', sent: '' }); setInbox(null); setSent(null); setUnread(0); setAlert(null);
  };

  const refreshLatest = async () => {
    const current = generation.current;
    if (pending.current?.generation === current) await pending.current.promise;
    if (current === generation.current && activeUser.current === userId) await refresh();
  };

  useEffect(() => {
    generation.current++; connected.current = false; tracking.current = null; setOwner(userId); setConnection('checking'); setAddress(''); setSyncError(''); setErrors({ inbox: '', sent: '' }); setInbox(null); setSent(null); setUnread(0); setAlert(null);
    let enabled = false;
    try { enabled = localStorage.getItem('mail-sound-' + userId) === 'on'; } catch { /* Storage may be unavailable. */ }
    setSound(enabled); soundRef.current = enabled;
    void refresh();
    const interval = window.setInterval(() => void refresh(), 30000);
    const reconnect = () => { connected.current = false; tracking.current = null; void refresh(); };
    window.addEventListener('focus', refresh); window.addEventListener('online', refresh); window.addEventListener('mailbox-connected', reconnect);
    return () => { generation.current++; window.clearInterval(interval); window.removeEventListener('focus', refresh); window.removeEventListener('online', refresh); window.removeEventListener('mailbox-connected', reconnect); };
  }, [userId, refresh]);

  useEffect(() => {
    if (!sound) return;
    const activate = () => {
      try { audio.current ||= new AudioContext(); void audio.current.resume().then(() => setSoundReady(audio.current?.state === 'running')); } catch { setSoundReady(false); }
    };
    window.addEventListener('pointerdown', activate); window.addEventListener('keydown', activate);
    return () => { window.removeEventListener('pointerdown', activate); window.removeEventListener('keydown', activate); };
  }, [sound]);

  const toggleSound = async () => {
    if (sound && soundReady) { setSound(false); soundRef.current = false; try { localStorage.setItem('mail-sound-' + userId, 'off'); } catch { /* Optional preference. */ } return; }
    try {
      audio.current ||= new AudioContext(); await audio.current.resume();
      const ready = audio.current.state === 'running'; setSoundReady(ready); setSound(ready); soundRef.current = ready;
      if (ready) { try { localStorage.setItem('mail-sound-' + userId, 'on'); } catch { /* Optional preference. */ } chime(); }
    } catch { setSoundReady(false); }
  };
  useEffect(() => () => { void audio.current?.close(); }, []);
  const scoped = owner === userId;
  return { inbox: scoped ? inbox : null, sent: scoped ? sent : null, connection: scoped ? connection : 'checking' as const, address: scoped ? address : '', syncError: scoped ? syncError : '', errors: scoped ? errors : { inbox: '', sent: '' }, unread: scoped ? unread : 0, alert: scoped ? alert : null, dismiss: () => setAlert(null), sound: scoped && sound && soundReady, toggleSound, refresh: refreshLatest, onConnected, disconnect };
}
export type MailNotifications = ReturnType<typeof useMailboxNotifications>;
