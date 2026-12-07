import { Link } from 'react-router-dom';
import {
  ArrowRight, BadgeCheck, Building2, CalendarDays, Check, Clock3, LifeBuoy, MapPin, Network,
  ShieldCheck, UserPlus, Users, Wallet,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import './setup-progress.css';

// Presentation for the server's setup steps (GET /api/home/setup); unknown keys fall back gracefully.
const STEP_META = {
  company: { icon: Building2, minutes: 2, action: 'Add company details' },
  departments: { icon: Network, minutes: 3, action: 'Create departments' },
  designations: { icon: BadgeCheck, minutes: 3, action: 'Add designations' },
  locations: { icon: MapPin, minutes: 2, action: 'Add office locations' },
  team: { icon: UserPlus, minutes: 2, action: 'Invite HR and managers' },
};

const AFTER_SETUP = [
  { icon: Users, text: 'HR adds or imports employees' },
  { icon: CalendarDays, text: 'Leave policy and holiday calendar' },
  { icon: Clock3, text: 'Attendance, shifts and timesheets' },
  { icon: Wallet, text: 'Salary structures and payroll' },
];

function ProgressRing({ percent }) {
  return (
    <div className="hz-sp-ring" style={{ '--hz-sp-pct': `${percent * 3.6}deg` }} role="img" aria-label={`${percent}% of required setup complete`}>
      <div className="hz-sp-ring__inner">
        <strong>{percent}<small>%</small></strong>
      </div>
    </div>
  );
}

/** Workspace Setup while required steps are open: progress, a step timeline with the next step highlighted, and what comes after. */
export default function SetupProgressScreen({ setup }) {
  const { user } = useAuth();
  const steps = (setup?.steps || []).filter((step) => step.required);
  const doneCount = steps.filter((step) => step.done).length;
  const next = steps.find((step) => !step.done);
  const minutesLeft = steps.filter((step) => !step.done).reduce((sum, step) => sum + (STEP_META[step.key]?.minutes || 2), 0);

  return (
    <div className="hz-sp">
      <header className="hz-sp-hero">
        <ProgressRing percent={setup?.percent ?? 0} />
        <div className="hz-sp-hero__copy">
          <p className="hz-sp-hero__eyebrow">Workspace setup</p>
          <h1>Set up {user?.companyName || 'your workspace'}</h1>
          <p>Add your company details, structure and HR team. Then HR and managers can start adding employees, attendance, leave and payroll.</p>
          <ul className="hz-sp-hero__facts">
            <li><Check size={14} aria-hidden="true" /> {doneCount} of {steps.length} complete</li>
            {next && <li><Clock3 size={14} aria-hidden="true" /> About {minutesLeft} min left</li>}
            <li><ShieldCheck size={14} aria-hidden="true" /> You can change everything later</li>
          </ul>
        </div>
        {next && (
          <Link to={next.link} className="btn hz-sp-hero__cta">
            Continue setup <ArrowRight size={16} aria-hidden="true" />
          </Link>
        )}
      </header>

      <div className="hz-sp-body">
        <section className="hz-sp-card" aria-labelledby="hz-sp-steps-title">
          <div className="hz-sp-card__head">
            <h2 id="hz-sp-steps-title">Required steps</h2>
            <span className="hz-sp-count">{doneCount}/{steps.length}</span>
          </div>
          <ol className="hz-sp-steps">
            {steps.map((step, index) => {
              const meta = STEP_META[step.key] || { icon: Check, minutes: 2, action: 'Set up' };
              const Icon = meta.icon;
              const isNext = next?.key === step.key;
              const state = step.done ? 'done' : isNext ? 'next' : 'todo';
              return (
                <li key={step.key} className={`hz-sp-step is-${state}`}>
                  <span className="hz-sp-step__marker" aria-hidden="true">
                    {step.done ? <Check size={15} strokeWidth={3} /> : index + 1}
                  </span>
                  <div className="hz-sp-step__card">
                    <span className="hz-sp-step__icon" aria-hidden="true"><Icon size={19} /></span>
                    <div className="hz-sp-step__copy">
                      <div className="hz-sp-step__title">
                        <strong>{step.title}</strong>
                        <span className={`hz-sp-pill is-${state}`}>{step.done ? 'Done' : isNext ? 'Up next' : `~${meta.minutes} min`}</span>
                      </div>
                      <p>{step.detail}</p>
                      {isNext && (
                        <Link to={step.link} className="btn btn-primary btn-sm d-inline-flex align-items-center gap-2 mt-2">
                          {meta.action} <ArrowRight size={14} aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                    {!step.done && !isNext && <Link to={step.link} className="hz-sp-step__link">Set up</Link>}
                    {step.done && <Link to={step.link} className="hz-sp-step__link is-muted">Edit</Link>}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        <aside className="hz-sp-side">
          <section className="hz-sp-card">
            <div className="hz-sp-card__head"><h2>After setup</h2></div>
            <p className="hz-sp-muted">Your HR team takes over these, usually in the first week:</p>
            <ul className="hz-sp-after">
              {AFTER_SETUP.map(({ icon: Icon, text }) => (
                <li key={text}><span aria-hidden="true"><Icon size={15} /></span>{text}</li>
              ))}
            </ul>
          </section>

          <section className="hz-sp-card hz-sp-help">
            <LifeBuoy size={18} aria-hidden="true" />
            <div>
              <strong>Need a hand?</strong>
              <p className="hz-sp-muted mb-0">Our team can set this up with you. <Link to="/support">Contact support</Link></p>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
