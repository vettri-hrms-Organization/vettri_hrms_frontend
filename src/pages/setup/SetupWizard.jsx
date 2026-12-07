import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight, Building2, CalendarRange, Check, Clock3, Compass, LayoutDashboard, MapPin, Network, PartyPopper, ShieldCheck, Users, Wallet,
} from 'lucide-react';
import Button from '../../components/ui/Button';
import { homeApi, startProductTour } from '../../api/endpoints/home';
import { shiftsApi } from '../../api/endpoints/shifts';
import { useAuth } from '../../hooks/useAuth';
import { useT } from '../../i18n/LanguageContext';
import { CompanyStep, EmployeesStep, HolidaysStep, LocationStep, StructureStep, TeamStep, WorkweekStep } from './SetupSteps';
import './setup-wizard.css';

// Each wizard step maps to the server's setup checklist keys (GET /api/home/setup) so "done" is always truthful.
export const WIZARD_STEPS = [
  { key: 'company', serverKeys: ['company'], icon: Building2, title: 'Company details', subtitle: 'Your registered name and address, used on letters and invoices.', Component: CompanyStep },
  { key: 'structure', serverKeys: ['departments', 'designations'], icon: Network, title: 'Departments & job titles', subtitle: 'We have suggested common ones for your industry. Tap to adjust.', Component: StructureStep },
  { key: 'location', serverKeys: ['locations'], icon: MapPin, title: 'Office location', subtitle: 'Where your team works, so mobile check-in knows the office.', Component: LocationStep },
  { key: 'workweek', serverKeys: [], icon: Clock3, title: 'Working hours & weekly off', subtitle: 'Office timings and which days are off.', Component: WorkweekStep },
  { key: 'holidays', serverKeys: ['holidays'], icon: CalendarRange, title: 'Holiday calendar', subtitle: 'National holidays are ready; add your festival holidays.', Component: HolidaysStep },
  { key: 'team', serverKeys: ['team'], icon: ShieldCheck, title: 'Invite HR & managers', subtitle: 'Give the people who run HR their own login.', Component: TeamStep },
  { key: 'employees', serverKeys: ['employees'], icon: Users, title: 'Add employees', subtitle: 'Import everyone from Excel, or add a few now.', Component: EmployeesStep },
];

/** Which wizard steps are done and which are required, from the server checklist (+ shifts for working hours). */
export function stepStatus(setup, hasShift) {
  const byKey = Object.fromEntries((setup?.steps || []).map((s) => [s.key, s]));
  return WIZARD_STEPS.map((step) => {
    const server = step.serverKeys.map((k) => byKey[k]).filter(Boolean);
    const done = step.key === 'workweek' ? !!hasShift : server.length > 0 && server.every((s) => s.done);
    return { key: step.key, done, required: server.some((s) => s.required) };
  });
}

export default function SetupWizard() {
  const t = useT();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const { data: setup, isLoading } = useQuery({ queryKey: ['home-setup'], queryFn: homeApi.setup });
  const { data: onboarding } = useQuery({ queryKey: ['home-onboarding'], queryFn: homeApi.onboarding, staleTime: 5 * 60_000 });
  const { data: shifts } = useQuery({ queryKey: ['shifts'], queryFn: shiftsApi.list, retry: false });
  const status = useMemo(() => stepStatus(setup, (shifts || []).length > 0), [setup, shifts]);
  const stepParam = params.get('step');
  const fromParam = WIZARD_STEPS.findIndex((s) => s.key === stepParam);
  const [index, setIndex] = useState(fromParam >= 0 ? fromParam : stepParam === 'done' ? WIZARD_STEPS.length : null);
  const headingRef = useRef(null);

  // Open on the first step that still needs doing.
  useEffect(() => {
    if (index !== null || isLoading || !setup) return;
    const firstOpen = status.findIndex((s) => !s.done);
    setIndex(firstOpen >= 0 ? firstOpen : WIZARD_STEPS.length);
  }, [index, isLoading, setup, status]);

  useEffect(() => {
    if (index === null) return;
    const key = index >= WIZARD_STEPS.length ? 'done' : WIZARD_STEPS[index].key;
    if (params.get('step') !== key) setParams({ step: key }, { replace: true });
    headingRef.current?.focus();
  }, [index]); // eslint-disable-line react-hooks/exhaustive-deps

  if (setup && !setup.visible && !setup.steps?.length) {
    return (
      <div className="hz-wizard hz-wizard--empty">
        <h1>{t('Workspace setup')}</h1>
        <p>{t('Only workspace admins can set up the workspace. Ask your admin if something is missing.')}</p>
        <Link to="/dashboard" className="btn btn-primary">{t('Go to dashboard')}</Link>
      </div>
    );
  }
  if (isLoading || index === null) return <div className="hz-wizard"><div className="hz-wizard__loading">{t('Loading...')}</div></div>;

  const go = (i) => {
    queryClient.invalidateQueries({ queryKey: ['home-setup'] });
    setIndex(Math.max(0, Math.min(i, WIZARD_STEPS.length)));
  };
  const nav = { next: () => go(index + 1), back: index > 0 ? () => go(index - 1) : null, skip: () => go(index + 1) };
  const requiredLeft = status.filter((s) => s.required && !s.done).length;
  const doneCount = status.filter((s) => s.done).length;
  const percent = Math.round((doneCount / WIZARD_STEPS.length) * 100);
  const finished = index >= WIZARD_STEPS.length;
  const step = WIZARD_STEPS[index];
  const StepComponent = step?.Component;
  const company = { industry: onboarding?.industry, companySize: onboarding?.companySize };

  return (
    <div className="hz-wizard">
      <header className="hz-wizard__top">
        <div>
          <p className="hz-wizard__eyebrow">{t('Setup Assistant')}</p>
          <h1 className="hz-wizard__title">{t('Set up')} {user?.companyName || t('your workspace')}</h1>
        </div>
        <div className="hz-wizard__progress" aria-label={`${percent}% ${t('complete')}`}>
          <div className="hz-wizard__progress-bar"><span style={{ width: `${percent}%` }} /></div>
          <small>{doneCount} / {WIZARD_STEPS.length} {t('done')}{requiredLeft ? ` · ${requiredLeft} ${t('required left')}` : ''}</small>
        </div>
        <Link to="/dashboard" className="btn btn-link hz-wizard__exit">{t('Save & exit')}</Link>
      </header>

      <div className="hz-wizard__body">
        <nav className="hz-wizard__rail" aria-label={t('Setup steps')}>
          <ol>
            {WIZARD_STEPS.map((s, i) => {
              const st = status[i];
              const Icon = s.icon;
              return (
                <li key={s.key}>
                  <button
                    type="button"
                    className={`hz-wizard__rail-item${i === index ? ' is-active' : ''}${st.done ? ' is-done' : ''}`}
                    aria-current={i === index ? 'step' : undefined}
                    onClick={() => go(i)}
                  >
                    <span className="hz-wizard__rail-num">{st.done ? <Check size={13} strokeWidth={3} aria-label={t('Done')} /> : i + 1}</span>
                    <Icon size={16} aria-hidden="true" />
                    <span className="hz-wizard__rail-label">{t(s.title)}</span>
                    {st.required && !st.done && <span className="hz-wizard__required">{t('Required')}</span>}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <main className="hz-wizard__panel">
          {finished ? (
            <FinishPanel status={status} onTour={() => { navigate('/dashboard'); window.setTimeout(startProductTour, 500); }} onGoto={go} headingRef={headingRef} />
          ) : (
            <>
              <div className="hz-wizard__panel-head">
                <span className="hz-wizard__step-icon" aria-hidden="true"><step.icon size={22} /></span>
                <div>
                  <p className="hz-wizard__eyebrow">{t('Step')} {index + 1} {t('of')} {WIZARD_STEPS.length}{status[index].done ? ` · ${t('Done')}` : ''}</p>
                  <h2 ref={headingRef} tabIndex={-1}>{t(step.title)}</h2>
                  <p className="hz-wizard__subtitle">{t(step.subtitle)}</p>
                </div>
              </div>
              <StepComponent key={step.key} nav={nav} company={company} />
            </>
          )}
        </main>
      </div>
    </div>
  );
}

function FinishPanel({ status, onTour, onGoto, headingRef }) {
  const t = useT();
  const open = WIZARD_STEPS.map((s, i) => ({ ...s, ...status[i], index: i })).filter((s) => !s.done);
  const requiredOpen = open.filter((s) => s.required);
  return (
    <div className="hz-wizard__finish">
      <span className="hz-wizard__finish-icon" aria-hidden="true"><PartyPopper size={30} /></span>
      <h2 ref={headingRef} tabIndex={-1}>{requiredOpen.length ? t('Almost there') : t('Your workspace is ready!')}</h2>
      <p>
        {requiredOpen.length
          ? t('A couple of required steps are still open. Finish them so your HR team can start.')
          : t('Your team can start using Vettri now. Take a 1-minute tour to see where everything is.')}
      </p>
      {open.length > 0 && (
        <ul className="hz-wizard__open">
          {open.map((s) => (
            <li key={s.key}>
              <button type="button" className="btn btn-link px-0" onClick={() => onGoto(s.index)}>{t(s.title)}</button>
              {s.required && <span className="hz-wizard__required">{t('Required')}</span>}
            </li>
          ))}
        </ul>
      )}
      <div className="d-flex gap-2 flex-wrap justify-content-center">
        <Button icon={Compass} onClick={onTour}>{t('Take the 1-minute tour')}</Button>
        <Link to="/dashboard" className="btn btn-outline-secondary d-inline-flex align-items-center gap-2"><LayoutDashboard size={16} /> {t('Go to dashboard')}</Link>
      </div>
      <div className="hz-wizard__next">
        <h3>{t('When you are ready')}</h3>
        <Link to="/salary/employees"><Wallet size={16} aria-hidden="true" /> {t('Set up salary structures')} <ArrowRight size={14} aria-hidden="true" /></Link>
        <Link to="/settings/leave?tab=types"><CalendarRange size={16} aria-hidden="true" /> {t('Review leave types and balances')} <ArrowRight size={14} aria-hidden="true" /></Link>
        <Link to="/attendance/devices"><Clock3 size={16} aria-hidden="true" /> {t('Connect a biometric device')} <ArrowRight size={14} aria-hidden="true" /></Link>
      </div>
    </div>
  );
}
