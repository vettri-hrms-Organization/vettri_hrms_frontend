import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';
import { homeApi } from '../../api/endpoints/home';
import { useAuth } from '../../hooks/useAuth';
import Dialog from '../ui/Dialog';
import Button from '../ui/Button';
import './setup-gate.css';

// Required workspace setup comes from GET /api/home/setup (locked = a required step is still open).
// Admins are reminded once per sign-in with a popup they can skip; nothing is blocked.
const SKIP_KEY = 'vettri.setupPrompt.skipped';

export function useWorkspaceSetup() {
  const { user, selectedCompanyId } = useAuth();
  const platformStaff = !!user?.roles?.includes('SUPER_ADMIN');
  const query = useQuery({
    queryKey: ['home-setup'],
    queryFn: homeApi.setup,
    enabled: !!user && !(platformStaff && !selectedCompanyId),
    staleTime: 15_000,
  });
  const setup = query.data;
  const incomplete = !platformStaff && setup?.locked === true;
  return { setup, incomplete, refetch: query.refetch };
}

function readSkipped(userId) {
  try { return sessionStorage.getItem(SKIP_KEY) === String(userId); } catch { return false; }
}

/** Keeps the "Complete your workspace details" popup closed for this sign-in (e.g. after the welcome popup). */
export function suppressSetupPrompt(userId) {
  rememberSkipped(userId);
}

function rememberSkipped(userId) {
  try { sessionStorage.setItem(SKIP_KEY, String(userId)); } catch { /* storage blocked: the popup just shows again */ }
}

function requiredSteps(setup) {
  return (setup?.steps || []).filter((step) => step.required);
}

function ProgressRing({ percent, small = false }) {
  return (
    <div className={`hz-setup-ring${small ? ' hz-setup-ring--sm' : ''}`} style={{ '--hz-setup-pct': `${percent * 3.6}deg` }} role="img" aria-label={`${percent}% of required setup complete`}>
      <div className="hz-setup-ring__inner">
        <strong>{percent}%</strong>
        <span>complete</span>
      </div>
    </div>
  );
}

/** Popup shown after sign-in while required setup is incomplete. "Skip for now" hides it until the next sign-in. */
export function SetupPrompt({ setup, userId }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(() => !readSkipped(userId));
  const steps = requiredSteps(setup);
  const left = steps.filter((step) => !step.done);

  function skip() {
    rememberSkipped(userId);
    setOpen(false);
  }

  function setUpNow() {
    rememberSkipped(userId);
    setOpen(false);
    navigate('/onboarding');
  }

  return (
    <Dialog
      open={open}
      onClose={skip}
      title="Complete your workspace details"
      description={`Finish setting up ${user?.companyName || 'your company'} so your HR team and managers can start using Vettri.`}
      size="md"
      footer={(
        <div className="d-flex justify-content-end gap-2 w-100">
          <Button variant="secondary" onClick={skip}>Skip for now</Button>
          <Button icon={ArrowRight} onClick={setUpNow}>Set up now</Button>
        </div>
      )}
    >
      <div className="hz-setup-prompt">
        <ProgressRing percent={setup?.percent ?? 0} small />
        <div className="hz-setup-prompt__body">
          <strong>{left.length === 1 ? '1 step left' : `${left.length} steps left`}</strong>
          <ul>
            {steps.map((step) => (
              <li key={step.key} className={step.done ? 'is-done' : ''}>
                <span className="hz-setup-prompt__tick" aria-hidden="true">{step.done && <Check size={12} strokeWidth={3} />}</span>
                {step.title}
                {step.done && <span className="visually-hidden"> (done)</span>}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Dialog>
  );
}
