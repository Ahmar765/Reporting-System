import { useEffect, useRef, useState } from 'react';
import { Download, RefreshCw, X } from 'lucide-react';
import './pwa.css';
type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

export function usePwa() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(() => window.matchMedia('(display-mode: standalone)').matches || !!(navigator as Navigator & { standalone?: boolean }).standalone);
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  useEffect(() => {
    const install = (event: Event) => { event.preventDefault(); setPrompt(event as InstallPrompt); };
    const done = () => { setInstalled(true); setPrompt(null); };
    window.addEventListener('beforeinstallprompt', install); window.addEventListener('appinstalled', done);
    let active = true;
    if ('serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(registration => {
      const detect = () => { if (active && registration.waiting && navigator.serviceWorker.controller) setWaiting(registration.waiting); };
      detect();
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        worker?.addEventListener('statechange', () => { if (active && worker.state === 'installed' && navigator.serviceWorker.controller) setWaiting(worker); });
      });
      void registration.update().catch(() => { /* Check again when the app reopens online. */ });
    }).catch(() => { /* The online app remains available if installation is restricted. */ });
    return () => { active = false; window.removeEventListener('beforeinstallprompt', install); window.removeEventListener('appinstalled', done); };
  }, []);
  const install = async () => { if (prompt) { await prompt.prompt(); const choice = await prompt.userChoice; setPrompt(null); if (choice.outcome === 'accepted') setInstalled(true); return true; } return false; };
  const update = () => {
    if (!waiting || !window.confirm('Update the app now? Save any unfinished report or email first.')) return;
    navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true });
    waiting.postMessage({ type: 'SKIP_WAITING' });
  };
  return { installed, prompt, waiting, install, update };
}

export default function PwaControls({ state }: { state: ReturnType<typeof usePwa> }) {
  const [help, setHelp] = useState(false);
  return <>{!state.installed && <button type="button" onClick={() => void state.install().then(shown => { if (!shown) setHelp(true); })}><Download size={18} />Install app</button>}{state.waiting && <button type="button" onClick={state.update}><RefreshCw size={18} />Update available</button>}{help && <InstallHelp onClose={() => setHelp(false)} />}</>;
}
function InstallHelp({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { const node = dialog.current, trigger = document.activeElement; node?.showModal(); return () => { node?.close(); if (trigger instanceof HTMLElement) trigger.focus(); }; }, []);
  return <dialog ref={dialog} className="pwa-dialog" aria-labelledby="install-app-title" onCancel={onClose}><div className="pwa-dialog-heading"><h2 id="install-app-title">Install Aibit BD Reporting</h2><button type="button" className="icon-button" aria-label="Close install instructions" onClick={onClose}><X size={18} /></button></div><p>Open the reporting system like an app from your home screen or desktop.</p><ul><li><strong>Chrome or Edge:</strong> use the install icon in the address bar, or choose “Install app” from the browser menu.</li><li><strong>iPhone or iPad:</strong> open this site in Safari, tap Share, then “Add to Home Screen”.</li></ul><p>Reports and email sync when you’re connected to the internet.</p></dialog>;
}
