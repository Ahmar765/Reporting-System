import { useEffect, useState } from 'react';

export default function useReportEditClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const update = () => setNow(new Date());
    const interval = window.setInterval(update, 30000);
    // Refresh exactly at company midnight even when this page stays open.
    const offset = 5 * 60 * 60 * 1000;
    let midnight: number;
    const schedule = () => { midnight = window.setTimeout(() => { update(); schedule(); }, 86400000 - (Date.now() + offset) % 86400000 + 10); };
    schedule();
    window.addEventListener('focus', update);
    return () => { window.clearInterval(interval); window.clearTimeout(midnight); window.removeEventListener('focus', update); };
  }, []);
  return now;
}
