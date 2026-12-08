import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, ChevronDown, Fingerprint, KeyRound, ShieldCheck, XCircle } from 'lucide-react';
import Card from '../ui/Card';
import { authApi } from '../../api/endpoints/auth';
import { usePasskeyStatus, PasskeyDeviceManager } from '../attendance/PasskeyDevices';
import { MFA_STATUS_KEY } from './TwoFactorSection';
import { formatDateTimeIST } from '../../utils/formatDateTime';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { deferPasskeySetup } from '../../utils/passkey';
import './sign-in-methods.css';

function scrollToSection(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/**
 * Every way this person can sign in, side by side, so each one picks what suits them: password, fingerprint /
 * face on their own devices, and two-step verification for password sign-ins.
 */
export function SignInMethods() {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const required = !!user?.passkeyEnrollmentRequired;
  const passkeys = usePasskeyStatus();
  const mfa = useQuery({ queryKey: MFA_STATUS_KEY, queryFn: () => authApi.mfaStatus(), retry: false });
  // Company requires it for this person: open the device list straight away.
  const [devicesOpen, setDevicesOpen] = useState(required);

  function notOnThisDevice() {
    deferPasskeySetup(user?.id);
    navigate('/dashboard', { replace: true });
  }
  const deviceCount = passkeys.data?.devices?.length || 0;
  const mfaOn = !!mfa.data?.enabled;
  const mfaMethods = [mfa.data?.totpEnabled && 'authenticator app', mfa.data?.emailOtpEnabled && 'email code'].filter(Boolean);

  return (
    <Card title="Sign-in methods" subtitle="Use whichever suits you. Your password always works as a backup.">
      {required && (
        <div className="alert alert-warning d-flex flex-wrap align-items-center gap-2" role="alert">
          <Fingerprint size={18} aria-hidden="true" />
          <span className="flex-grow-1">Your company requires fingerprint / face sign-in for HR and admin accounts. Register this device below to continue.</span>
          <button type="button" className="btn btn-sm btn-link p-0" onClick={notOnThisDevice}>Not on this device</button>
        </div>
      )}
      <ul className="hz-signin-methods" id="sign-in-methods">
        <li className="hz-signin-method">
          <span className="hz-signin-method__icon" aria-hidden="true"><Fingerprint size={20} /></span>
          <div className="hz-signin-method__body">
            <strong>Fingerprint / face</strong>
            <span>{deviceCount > 0
              ? `On for ${deviceCount} device${deviceCount === 1 ? '' : 's'}. Fastest, and nobody can sign in as you without your device and your finger or face.`
              : 'Not set up. Sign in with one touch on your phone or laptop instead of typing a password.'}</span>
          </div>
          <span className={`hz-signin-method__state ${deviceCount > 0 ? 'is-on' : ''}`}>{deviceCount > 0 ? 'On' : 'Off'}</span>
          <button type="button" className="btn btn-sm btn-outline-primary" aria-expanded={devicesOpen} onClick={() => setDevicesOpen((v) => !v)}>
            {deviceCount > 0 ? 'Manage' : 'Set up'} <ChevronDown size={14} className={devicesOpen ? 'hz-rotate-180' : ''} aria-hidden="true" />
          </button>
          {devicesOpen && <div className="hz-signin-method__panel"><PasskeyDeviceManager onRegistered={() => refreshUser?.()} /></div>}
        </li>

        <li className="hz-signin-method">
          <span className="hz-signin-method__icon" aria-hidden="true"><KeyRound size={20} /></span>
          <div className="hz-signin-method__body">
            <strong>Password</strong>
            <span>Works on any device. Change it if you think someone else knows it.</span>
          </div>
          <span className="hz-signin-method__state is-on">On</span>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => scrollToSection('change-password')}>Change</button>
        </li>

        <li className="hz-signin-method">
          <span className="hz-signin-method__icon" aria-hidden="true"><ShieldCheck size={20} /></span>
          <div className="hz-signin-method__body">
            <strong>Two-step verification</strong>
            <span>{mfaOn
              ? `After your password, Vettri also asks for a code (${mfaMethods.join(' or ') || 'recovery code'}). Not needed with fingerprint / face.`
              : 'Adds a code after your password, so a stolen password alone is not enough.'}</span>
          </div>
          <span className={`hz-signin-method__state ${mfaOn ? 'is-on' : ''}`}>{mfaOn ? 'On' : 'Off'}</span>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => scrollToSection('two-factor')}>{mfaOn ? 'Manage' : 'Turn on'}</button>
        </li>
      </ul>
    </Card>
  );
}

/** The person's own last 10 sign-in attempts, with a nudge to change the password if one was not them. */
export function RecentSignIns() {
  const { data, isLoading, isError } = useQuery({ queryKey: ['auth', 'sign-ins'], queryFn: authApi.signIns, retry: false });
  return (
    <Card title="Recent sign-ins" subtitle="Don't recognise one? Change your password and remove devices you don't use.">
      {isLoading && <p className="text-muted mb-0">Loading…</p>}
      {isError && <p className="text-muted mb-0">Recent sign-ins could not be loaded.</p>}
      {!isLoading && !isError && (!data || data.length === 0) && <p className="text-muted mb-0">No sign-ins recorded yet.</p>}
      {data?.length > 0 && (
        <ul className="hz-signin-history">
          {data.map((entry, index) => (
            <li key={`${entry.at}-${index}`}>
              {entry.success
                ? <CheckCircle2 size={16} className="is-ok" aria-label="Signed in" />
                : <XCircle size={16} className="is-bad" aria-label="Failed" />}
              <span className="hz-signin-history__main">
                <strong>{entry.success ? 'Signed in' : entry.detail || 'Failed attempt'}</strong>
                <small>{entry.device}{entry.ipAddress ? ` · ${entry.ipAddress}` : ''}</small>
              </span>
              <time dateTime={entry.at}>{formatDateTimeIST(entry.at)}</time>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
