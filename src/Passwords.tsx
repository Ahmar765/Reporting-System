import { useEffect, useRef, useState } from 'react';
import { api, type Row } from './api';
import { Field } from './components';

export function PasswordForm({ employee, onDone, onCancel }: { employee?: Row; onDone?: () => void; onCancel?: () => void }) {
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState('');
  const firstInput = useRef<HTMLInputElement>(null);
  useEffect(() => { setCurrent(''); setPassword(''); setConfirmation(''); setError(''); setSuccess(''); }, [employee?.id]);
  return <form className="panel password-panel" onSubmit={async e => {
    e.preventDefault(); setError(''); setSuccess('');
    if (password !== confirmation) { setError('The new passwords do not match.'); return; }
    setBusy(true);
    try {
      const result = await api(employee ? `/users/${employee.id}/password` : '/auth/password', { current, password });
      setCurrent(''); setPassword(''); setConfirmation('');
      if (!employee) { window.location.reload(); return; }
      setSuccess(result.auditPending ? 'Password updated. The audit confirmation is pending.' : 'Employee password updated. They can sign in with the new password.');
      onDone?.();
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }}>
    <h2>{employee ? `Set password · ${employee.name}` : 'Change your password'}</h2>
    <p className="muted">{employee ? 'Confirm your administrator password, then set the employee’s new password here.' : 'Enter your current password and choose a new one. You will sign in again after saving.'}</p>
    {error && <p className="error" role="alert">{error}</p>}
    {success && <p className="notice" role="status">{success}</p>}
    <fieldset className="password-fields" disabled={busy}>
      <Field label={employee ? 'Your administrator password' : 'Current password'}><input ref={firstInput} required type="password" autoComplete="current-password" maxLength={128} value={current} onChange={e => setCurrent(e.target.value)} /></Field>
      <div className="form-grid"><Field label="New password (12+ characters)"><input required type="password" autoComplete="new-password" minLength={12} maxLength={128} value={password} onChange={e => setPassword(e.target.value)} /></Field>
        <Field label="Confirm new password"><input required type="password" autoComplete="new-password" minLength={12} maxLength={128} value={confirmation} onChange={e => setConfirmation(e.target.value)} /></Field></div>
      <div className="inline"><button className="primary" disabled={busy}>{busy ? 'Saving…' : employee ? 'Set employee password' : 'Change my password'}</button>{onCancel && <button type="button" onClick={onCancel}>Cancel</button>}</div>
    </fieldset>
  </form>;
}

export default function Passwords({ data }: { data: Row }) {
  const [employeeId, setEmployeeId] = useState('');
  const employees = data.users.filter((u: Row) => u.access === 'employee' && !u.deleted_at);
  const employee = employees.find((u: Row) => String(u.id) === employeeId);
  return <><div className="section-intro"><div><span className="eyebrow">ACCOUNT SECURITY</span><h1>Manage passwords</h1><p>Update passwords directly in your workspace.</p></div></div>
    <PasswordForm />
    {data.user.access === 'admin' && <><section className="panel"><h2>Employee passwords</h2><Field label="Choose an employee"><select value={employeeId} onChange={e => setEmployeeId(e.target.value)}><option value="">Select an employee</option>{employees.map((u: Row) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field></section>
      {employee && <PasswordForm key={employee.id} employee={employee} />}</>}
  </>;
}
