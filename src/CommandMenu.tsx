import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowUpRight, Search, X, type LucideIcon } from 'lucide-react';

export type WorkspaceCommand = { id: string; label: string; icon: LucideIcon; keywords?: string };

/** Navigation only: commands use the same permissions and unsaved-work guard as the sidebar. */
export default function CommandMenu({ commands, onNavigate }: {
  commands: WorkspaceCommand[];
  onNavigate: (page: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const filtered = commands.filter(command => `${command.label} ${command.keywords || ''}`.toLowerCase().includes(query.trim().toLowerCase()));
  const open = () => {
    setQuery('');
    dialog.current?.showModal();
    input.current?.focus();
  };
  useEffect(() => {
    const shortcut = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        // Do not stack a navigation dialog over another modal workflow.
        if (document.querySelector('dialog[open]') && !dialog.current?.open) return;
        event.preventDefault();
        if (dialog.current?.open) dialog.current.close();
        else open();
      }
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);
  const moveFocus = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const options = Array.from(dialog.current?.querySelectorAll<HTMLButtonElement>('[data-command]') || []);
    if (!options.length) return;
    event.preventDefault();
    const current = options.indexOf(document.activeElement as HTMLButtonElement);
    const next = current < 0 ? (event.key === 'ArrowDown' ? 0 : options.length - 1)
      : (current + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
    options[next].focus();
  };
  return <>
    <button type="button" className="workspace-search" aria-label="Search workspace" aria-haspopup="dialog" onClick={open}>
      <Search size={17} aria-hidden="true" /><span>Jump to a page…</span><kbd>Ctrl K</kbd>
    </button>
    <dialog ref={dialog} className="command-menu" aria-labelledby="command-title" onKeyDown={moveFocus} onClick={event => {
      if (event.target === dialog.current) {
        const bounds = dialog.current.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.current.close();
      }
    }}>
      <h2 id="command-title" className="sr-only">Go to a workspace page</h2>
      <div className="command-search"><Search size={20} aria-hidden="true" />
        <input ref={input} aria-label="Find a page" type="search" placeholder="Where would you like to go?" autoComplete="off" value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => {
          if (event.key === 'Enter' && filtered.length) {
            event.preventDefault(); dialog.current?.close(); onNavigate(filtered[0].id);
          }
        }} />
        <button type="button" className="icon-button" aria-label="Close page search" onClick={() => dialog.current?.close()}><X size={18} /></button>
      </div>
      <p className="command-caption" role="status">{filtered.length ? `${filtered.length} pages in your workspace` : 'No pages found. Try “reports” or “settings”.'}</p>
      <ul className="command-results" aria-label="Workspace pages">{filtered.map(({ id, label, icon: Icon }) => <li key={id}>
        <button type="button" data-command onClick={() => { dialog.current?.close(); onNavigate(id); }}><span className="command-icon"><Icon size={19} aria-hidden="true" /></span><span>{label}</span><ArrowUpRight size={16} aria-hidden="true" /></button>
      </li>)}</ul>
      <div className="command-footer"><span><kbd>↑</kbd><kbd>↓</kbd> to move · <kbd>Enter</kbd> to open</span><span><kbd>Esc</kbd> to close</span></div>
    </dialog>
  </>;
}
