import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Fingerprint, ShieldCheck } from 'lucide-react';
import Dialog from '../ui/Dialog';
import Button from '../ui/Button';
import { useToast } from '../ui/Toast';
import { usePasskeyStatus } from '../attendance/PasskeyDevices';
import { guessDeviceLabel, hasPlatformAuthenticator, passkeyErrorMessage, registerThisDevice } from '../../utils/passkey';

const DISMISS_KEY = 'vettri.passkeyOffer.dismissed';

function dismissedFor(userId) {
  try { return (localStorage.getItem(DISMISS_KEY) || '').split(',').includes(String(userId)); } catch { return true; }
}

function rememberDismissed(userId) {
  try {
    const ids = new Set((localStorage.getItem(DISMISS_KEY) || '').split(',').filter(Boolean));
    ids.add(String(userId));
    localStorage.setItem(DISMISS_KEY, [...ids].join(','));
  } catch { /* storage blocked: the offer may show again, which is harmless */ }
}

/**
 * After a password sign-in on a device with fingerprint / face unlock, offer once to set it up so the next
 * sign-in (and check-in) is one touch. "Not now" is remembered on this device; it can be set up later from
 * My Attendance or the account menu.
 */
export default function PasskeySetupOffer({ enabled, userId }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const status = usePasskeyStatus(!!enabled);
  const [capable, setCapable] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    hasPlatformAuthenticator().then((ok) => { if (!cancelled) setCapable(ok); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!enabled || !capable || !userId || !status.data || status.data.registered || dismissedFor(userId)) return undefined;
    const timer = window.setTimeout(() => setOpen(true), 1500);
    return () => window.clearTimeout(timer);
  }, [enabled, capable, userId, status.data]);

  const setUp = useMutation({
    mutationFn: () => registerThisDevice(guessDeviceLabel()),
    onSuccess: () => {
      rememberDismissed(userId);
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ['passkey-status'] });
      toast.success('Done. Next time tap "Sign in with fingerprint / face".');
    },
    onError: (e) => setError(passkeyErrorMessage(e) || 'This device could not be set up. You can try again later from My Attendance.'),
  });

  function notNow() {
    rememberDismissed(userId);
    setOpen(false);
  }

  return (
    <Dialog
      open={open}
      onClose={notNow}
      title="Sign in faster next time"
      description="Use this device's fingerprint or face unlock instead of typing your password. It also works for attendance check-in. You can change this any time under your name > Sign-in & security."
      size="sm"
      footer={(
        <div className="d-flex justify-content-end gap-2 w-100">
          <Button variant="secondary" onClick={notNow} disabled={setUp.isPending}>Not now</Button>
          <Button icon={Fingerprint} onClick={() => setUp.mutate()} loading={setUp.isPending}>Set up</Button>
        </div>
      )}
    >
      <p className="d-flex align-items-start gap-2 mb-0 small" style={{ color: 'var(--hz-text-secondary)' }}>
        <ShieldCheck size={16} style={{ flexShrink: 0, marginTop: 2, color: 'var(--hz-success-600, #16a34a)' }} aria-hidden="true" />
        Your fingerprint and face never leave this device. Vettri only receives a secure key, and your password keeps working too.
      </p>
      {error && <div className="alert alert-danger mt-3 mb-0" role="alert">{error}</div>}
    </Dialog>
  );
}
