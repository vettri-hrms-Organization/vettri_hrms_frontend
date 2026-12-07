import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Fingerprint, ShieldCheck, Smartphone, Trash2 } from 'lucide-react';
import Dialog from '../ui/Dialog';
import Button from '../ui/Button';
import { passkeysApi } from '../../api/endpoints/attendance';
import { guessDeviceLabel, hasPlatformAuthenticator, isPasskeySupported, passkeyErrorMessage, registerThisDevice } from '../../utils/passkey';
import { formatDateIST } from '../../utils/formatDateTime';
import './passkey-devices.css';

export function usePasskeyStatus() {
  return useQuery({ queryKey: ['passkey-status'], queryFn: passkeysApi.status, staleTime: 60_000, retry: false });
}

/** One line under the check-in button: whether fingerprint / face check-in is set up, with a Manage link. */
export function PasskeyStatusLine({ status, onManage }) {
  if (!status) return null;
  const count = status.devices?.length || 0;
  if (!status.required && count === 0) return null;
  return (
    <div className={`hz-passkey-line${status.required && count === 0 ? ' is-warning' : ''}`}>
      <Fingerprint size={15} aria-hidden="true" />
      <span>
        {count > 0
          ? `Fingerprint / face check-in is on (${count} device${count === 1 ? '' : 's'})`
          : 'Your company requires fingerprint / face check-in. Register this phone once to continue.'}
      </span>
      <button type="button" className="btn btn-link btn-sm p-0" onClick={onManage}>{count > 0 ? 'Manage' : 'Register now'}</button>
    </div>
  );
}

/** Register this phone and see / remove registered devices. */
export function PasskeyDevicesDialog({ open, onClose }) {
  const queryClient = useQueryClient();
  const { data: status } = usePasskeyStatus();
  const [label, setLabel] = useState(guessDeviceLabel());
  const [error, setError] = useState('');
  const [platformReady, setPlatformReady] = useState(null);

  useEffect(() => {
    if (!open) return;
    setError('');
    hasPlatformAuthenticator().then(setPlatformReady);
  }, [open]);

  const register = useMutation({
    mutationFn: () => registerThisDevice(label.trim() || guessDeviceLabel()),
    onSuccess: () => {
      setError('');
      queryClient.invalidateQueries({ queryKey: ['passkey-status'] });
    },
    onError: (e) => setError(passkeyErrorMessage(e) || e?.response?.data?.message || 'This device could not be registered. Please try again.'),
  });
  const remove = useMutation({
    mutationFn: (id) => passkeysApi.remove(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['passkey-status'] }),
  });

  const devices = status?.devices || [];
  return (
    <Dialog open={open} onClose={onClose} title="Fingerprint / face check-in"
      description="Register your phone once. At check-in your phone asks for your fingerprint or face, the same way it unlocks. Your fingerprint and face never leave your phone."
      size="sm">
      <div className="hz-passkey">
        {devices.length > 0 && (
          <ul className="hz-passkey__list" aria-label="Registered devices">
            {devices.map((d) => (
              <li key={d.id}>
                <Smartphone size={16} aria-hidden="true" />
                <span>
                  <strong>{d.label}</strong>
                  <small>Added {formatDateIST(d.createdAt)}{d.lastUsedAt ? ` · Last used ${formatDateIST(d.lastUsedAt)}` : ''}</small>
                </span>
                <button type="button" className="btn btn-sm btn-light border-0" aria-label={`Remove ${d.label}`} onClick={() => remove.mutate(d.id)} disabled={remove.isPending}>
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}

        {!isPasskeySupported() ? (
          <div className="alert alert-warning mb-0">This browser does not support fingerprint / face sign-in. Open app.vettrihrms.in in Chrome (Android) or Safari (iPhone).</div>
        ) : platformReady === false ? (
          <div className="alert alert-warning mb-0">Turn on a screen lock with fingerprint or face unlock on this phone, then come back.</div>
        ) : (
          <div className="hz-passkey__register">
            <label className="form-label" htmlFor="passkey-label">Name this device</label>
            <div className="d-flex gap-2">
              <input id="passkey-label" className="form-control" value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} />
              <Button icon={Fingerprint} onClick={() => register.mutate()} loading={register.isPending}>Register this device</Button>
            </div>
          </div>
        )}
        {error && <div className="alert alert-danger mt-3 mb-0" role="alert">{error}</div>}
        {register.isSuccess && !error && (
          <div className="alert alert-success mt-3 mb-0 d-flex align-items-center gap-2"><ShieldCheck size={16} /> Done. You can now check in with your fingerprint or face.</div>
        )}
        <p className="hz-passkey__note">Lost or changed your phone? Remove it here, or ask HR to remove it, then register the new one.</p>
      </div>
    </Dialog>
  );
}
