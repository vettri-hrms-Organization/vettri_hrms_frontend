import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Check, Copy, Download, LocateFixed, MapPin, Plus, Search, Sparkles, Trash2, Upload } from 'lucide-react';
import Button from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';
import { useT } from '../../i18n/LanguageContext';
import { billingApi } from '../../api/endpoints/billing';
import { departmentsApi, designationsApi } from '../../api/endpoints/organization';
import { attendanceApi } from '../../api/endpoints/attendance';
import { shiftsApi } from '../../api/endpoints/shifts';
import { holidaysApi } from '../../api/endpoints/leave';
import { usersApi } from '../../api/endpoints/users';
import { employeesApi } from '../../api/endpoints/employees';
import { GST_STATES, isValidGstin, normalizeGstin } from '../../utils/gstin';
import {
  RECOMMENDED_SHIFT, WEEKLY_OFF_PRESETS, departmentCode, missingNames, recommendedDepartments,
  recommendedDesignations, recommendedHolidays, temporaryPassword,
} from './setupPresets';

const STATE_OPTIONS = Object.entries(GST_STATES)
  .map(([code, name]) => ({ code: String(code).padStart(2, '0'), name }))
  .sort((a, b) => a.name.localeCompare(b.name));

const errorText = (error, fallback) => error?.response?.data?.message || error?.message || fallback;

/** Back / Skip / primary action row shared by every step. */
export function StepFooter({ onBack, onSkip, primaryLabel = 'Save & continue', onPrimary, busy, primaryDisabled, hint }) {
  const t = useT();
  return (
    <div className="hz-wizard__footer">
      <div>{onBack && <button type="button" className="btn btn-link px-0" onClick={onBack}>{t('Back')}</button>}</div>
      <div className="d-flex align-items-center gap-2 flex-wrap justify-content-end">
        {hint && <small className="text-muted me-1">{t(hint)}</small>}
        {onSkip && <Button variant="secondary" onClick={onSkip} disabled={busy}>{t('Skip for now')}</Button>}
        <Button onClick={onPrimary} loading={busy} disabled={primaryDisabled || busy}>{t(primaryLabel)}</Button>
      </div>
    </div>
  );
}

function RecommendButton({ onClick, label = 'Use recommended' }) {
  const t = useT();
  return (
    <button type="button" className="hz-wizard__recommend" onClick={onClick}>
      <Sparkles size={14} aria-hidden="true" /> {t(label)}
    </button>
  );
}

function Chip({ selected, locked, children, onClick }) {
  return (
    <button
      type="button"
      className={`hz-wizard__chip${selected ? ' is-selected' : ''}${locked ? ' is-locked' : ''}`}
      aria-pressed={selected}
      disabled={locked}
      onClick={onClick}
    >
      {(selected || locked) && <Check size={13} strokeWidth={3} aria-hidden="true" />}
      {children}
    </button>
  );
}

// ---------------------------------------------------------------- 1. Company details

export function CompanyStep({ nav }) {
  const t = useT();
  const toast = useToast();
  const { data: profile, isLoading } = useQuery({ queryKey: ['billing-profile'], queryFn: billingApi.profile });
  const [form, setForm] = useState({ legalName: '', billingAddress: '', stateCode: '', gstin: '' });
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (!profile) return;
    setForm({
      legalName: profile.legalName || profile.companyName || '',
      billingAddress: profile.billingAddress || '',
      stateCode: profile.stateCode ? String(profile.stateCode).padStart(2, '0') : '',
      gstin: profile.gstin || '',
    });
  }, [profile]);

  // A GSTIN starts with the state code, so typing one fills the state in.
  function setGstin(value) {
    const gstin = normalizeGstin(value);
    setForm((f) => ({ ...f, gstin, stateCode: !f.stateCode && /^\d{2}/.test(gstin) && GST_STATES[Number(gstin.slice(0, 2))] ? gstin.slice(0, 2) : f.stateCode }));
  }

  async function save() {
    const next = {};
    if (!form.legalName.trim()) next.legalName = 'Enter the registered company name.';
    if (!form.billingAddress.trim()) next.billingAddress = 'Enter the registered address.';
    if (!form.stateCode) next.stateCode = 'Choose the state.';
    if (form.gstin && !isValidGstin(form.gstin)) next.gstin = 'This GSTIN does not look right. Leave it blank if you do not have one.';
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      await billingApi.updateProfile({
        legalName: form.legalName.trim(), billingAddress: form.billingAddress.trim(), gstin: form.gstin || null,
        stateCode: form.stateCode, state: GST_STATES[Number(form.stateCode)] || GST_STATES[form.stateCode] || null,
        poNumber: profile?.poNumber || null,
      });
      nav.next();
    } catch (error) {
      toast.error(errorText(error, 'Could not save company details.'));
    } finally {
      setBusy(false);
    }
  }

  if (isLoading) return <div className="hz-wizard__loading">{t('Loading...')}</div>;
  return (
    <>
      <div className="row g-3">
        <div className="col-12">
          <label className="form-label" htmlFor="setup-legal">{t('Registered company name')}</label>
          <input id="setup-legal" className={`form-control${errors.legalName ? ' is-invalid' : ''}`} value={form.legalName} onChange={(e) => setForm({ ...form, legalName: e.target.value })} placeholder="e.g. Acme Technologies Private Limited" />
          {errors.legalName && <div className="invalid-feedback">{t(errors.legalName)}</div>}
        </div>
        <div className="col-12">
          <label className="form-label" htmlFor="setup-address">{t('Registered address')}</label>
          <textarea id="setup-address" rows={2} className={`form-control${errors.billingAddress ? ' is-invalid' : ''}`} value={form.billingAddress} onChange={(e) => setForm({ ...form, billingAddress: e.target.value })} placeholder={t('Door no, street, area, city, PIN code')} />
          {errors.billingAddress && <div className="invalid-feedback">{t(errors.billingAddress)}</div>}
        </div>
        <div className="col-md-6">
          <label className="form-label" htmlFor="setup-gstin">{t('GSTIN')} <span className="text-muted">({t('optional')})</span></label>
          <input id="setup-gstin" className={`form-control${errors.gstin ? ' is-invalid' : ''}`} value={form.gstin} onChange={(e) => setGstin(e.target.value)} placeholder="33ABCDE1234F1Z5" maxLength={15} />
          {errors.gstin && <div className="invalid-feedback">{t(errors.gstin)}</div>}
        </div>
        <div className="col-md-6">
          <label className="form-label" htmlFor="setup-state">{t('State')}</label>
          <select id="setup-state" className={`form-select${errors.stateCode ? ' is-invalid' : ''}`} value={form.stateCode} onChange={(e) => setForm({ ...form, stateCode: e.target.value })}>
            <option value="">{t('Choose state')}</option>
            {STATE_OPTIONS.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
          </select>
          {errors.stateCode && <div className="invalid-feedback">{t(errors.stateCode)}</div>}
        </div>
      </div>
      <p className="hz-wizard__note">{t('Used on offer letters, payslips and your tax invoices.')}</p>
      <StepFooter onPrimary={save} busy={busy} onSkip={nav.skip} />
    </>
  );
}

// ---------------------------------------------------------------- 2. Departments & designations

export function StructureStep({ nav, company }) {
  const t = useT();
  const toast = useToast();
  const queryClient = useQueryClient();
  const departments = useQuery({ queryKey: ['departments'], queryFn: departmentsApi.list });
  const designations = useQuery({ queryKey: ['designations'], queryFn: designationsApi.list });
  const existingDepts = useMemo(() => (departments.data || []).map((d) => d.name), [departments.data]);
  const existingTitles = useMemo(() => (designations.data || []).map((d) => d.title), [designations.data]);
  const suggestedDepts = useMemo(() => recommendedDepartments(company?.industry), [company?.industry]);
  const suggestedTitles = useMemo(() => recommendedDesignations(company?.industry, company?.companySize), [company?.industry, company?.companySize]);
  const [pickedDepts, setPickedDepts] = useState([]);
  const [pickedTitles, setPickedTitles] = useState([]);
  const [customDept, setCustomDept] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const initialised = useRef(false);

  // First visit with nothing set up yet: pre-tick the recommendations so "Save & continue" just works.
  useEffect(() => {
    if (initialised.current || departments.isLoading || designations.isLoading) return;
    initialised.current = true;
    if (!existingDepts.length) setPickedDepts(suggestedDepts);
    if (!existingTitles.length) setPickedTitles(suggestedTitles);
  }, [departments.isLoading, designations.isLoading, existingDepts, existingTitles, suggestedDepts, suggestedTitles]);

  const toggle = (list, setList, name) => setList(list.includes(name) ? list.filter((n) => n !== name) : [...list, name]);
  function addCustom(value, setValue, list, setList) {
    const name = value.trim();
    if (!name) return;
    if (!list.some((n) => n.toLowerCase() === name.toLowerCase())) setList([...list, name]);
    setValue('');
  }

  const deptChoices = missingNames([...suggestedDepts, ...pickedDepts], existingDepts);
  const titleChoices = missingNames([...suggestedTitles, ...pickedTitles], existingTitles);
  const totalDepts = existingDepts.length + missingNames(pickedDepts, existingDepts).length;
  const totalTitles = existingTitles.length + missingNames(pickedTitles, existingTitles).length;

  async function save() {
    setBusy(true);
    try {
      const taken = new Set((departments.data || []).map((d) => String(d.code || '').toUpperCase()));
      for (const name of missingNames(pickedDepts, existingDepts)) {
        await departmentsApi.create({ name, code: departmentCode(name, taken) });
      }
      for (const title of missingNames(pickedTitles, existingTitles)) {
        await designationsApi.create({ title });
      }
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['departments'] }), queryClient.invalidateQueries({ queryKey: ['designations'] })]);
      nav.next();
    } catch (error) {
      toast.error(errorText(error, 'Could not save departments and designations.'));
      queryClient.invalidateQueries({ queryKey: ['departments'] });
      queryClient.invalidateQueries({ queryKey: ['designations'] });
    } finally {
      setBusy(false);
    }
  }

  if (departments.isLoading || designations.isLoading) return <div className="hz-wizard__loading">{t('Loading...')}</div>;
  return (
    <>
      <section className="hz-wizard__group">
        <div className="hz-wizard__group-head">
          <h3>{t('Departments')}</h3>
          <RecommendButton onClick={() => setPickedDepts(missingNames(suggestedDepts, existingDepts))} />
        </div>
        <div className="hz-wizard__chips">
          {existingDepts.map((name) => <Chip key={`x-${name}`} locked>{name}</Chip>)}
          {deptChoices.map((name) => <Chip key={name} selected={pickedDepts.includes(name)} onClick={() => toggle(pickedDepts, setPickedDepts, name)}>{name}</Chip>)}
        </div>
        <form className="hz-wizard__add" onSubmit={(e) => { e.preventDefault(); addCustom(customDept, setCustomDept, pickedDepts, setPickedDepts); }}>
          <input className="form-control form-control-sm" value={customDept} onChange={(e) => setCustomDept(e.target.value)} placeholder={t('Add another department')} aria-label={t('Add another department')} />
          <Button size="sm" variant="secondary" icon={Plus} type="submit">{t('Add')}</Button>
        </form>
      </section>

      <section className="hz-wizard__group">
        <div className="hz-wizard__group-head">
          <h3>{t('Job titles (designations)')}</h3>
          <RecommendButton onClick={() => setPickedTitles(missingNames(suggestedTitles, existingTitles))} />
        </div>
        <div className="hz-wizard__chips">
          {existingTitles.map((name) => <Chip key={`x-${name}`} locked>{name}</Chip>)}
          {titleChoices.map((name) => <Chip key={name} selected={pickedTitles.includes(name)} onClick={() => toggle(pickedTitles, setPickedTitles, name)}>{name}</Chip>)}
        </div>
        <form className="hz-wizard__add" onSubmit={(e) => { e.preventDefault(); addCustom(customTitle, setCustomTitle, pickedTitles, setPickedTitles); }}>
          <input className="form-control form-control-sm" value={customTitle} onChange={(e) => setCustomTitle(e.target.value)} placeholder={t('Add another job title')} aria-label={t('Add another job title')} />
          <Button size="sm" variant="secondary" icon={Plus} type="submit">{t('Add')}</Button>
        </form>
      </section>

      <p className="hz-wizard__note">{t('Tap to select or unselect. You can rename or add more later in Settings.')}</p>
      <StepFooter
        onBack={nav.back}
        onSkip={nav.skip}
        onPrimary={save}
        busy={busy}
        primaryDisabled={!totalDepts || !totalTitles}
        hint={!totalDepts || !totalTitles ? 'Pick at least one of each' : null}
      />
    </>
  );
}

// ---------------------------------------------------------------- 3. Office location

export function LocationStep({ nav }) {
  const t = useT();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data: locations = [], isLoading } = useQuery({ queryKey: ['office-locations'], queryFn: attendanceApi.officeLocations });
  const [name, setName] = useState('Head Office');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [place, setPlace] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);

  useEffect(() => { if (!isLoading && !locations.length) setAdding(true); }, [isLoading, locations.length]);

  useEffect(() => {
    if (query.trim().length < 3 || place?.label === query) { setResults([]); return undefined; }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const found = await attendanceApi.searchOfficeLocations(query.trim(), controller.signal);
        setResults(found || []);
        setMessage(found?.length ? '' : 'No places found. Try the street, area or a nearby landmark.');
      } catch (error) {
        if (error.name !== 'CanceledError' && error.code !== 'ERR_CANCELED') setMessage('Search is busy right now. Use your current location instead.');
      } finally {
        setSearching(false);
      }
    }, 400);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [query]); // eslint-disable-line react-hooks/exhaustive-deps

  function choose(result) {
    const label = result.displayName || result.address || '';
    setPlace({ ...result, label });
    setQuery(label);
    setResults([]);
    setMessage('');
  }

  function useCurrent() {
    if (!navigator.geolocation) { setMessage('Your browser cannot share location. Search for the office instead.'); return; }
    setMessage('Finding you...');
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      let info = null;
      try { info = await attendanceApi.reverseGeocode(coords.latitude, coords.longitude); } catch { /* coordinates are enough */ }
      choose({ ...(info || {}), latitude: coords.latitude, longitude: coords.longitude, displayName: info?.displayName || info?.address || `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}` });
    }, () => setMessage('Location permission was blocked. Search for the office instead.'), { enableHighAccuracy: true, timeout: 10000 });
  }

  async function save() {
    if (!adding) { nav.next(); return; }
    if (!name.trim() || !place) { setMessage('Search for the office address or use your current location.'); return; }
    setBusy(true);
    try {
      await attendanceApi.createOfficeLocation({
        name: name.trim(), address: place.address || place.displayName || '', city: place.city || '', state: place.state || '',
        country: place.country || 'India', latitude: Number(place.latitude), longitude: Number(place.longitude), allowedRadiusMeters: 150,
      });
      await queryClient.invalidateQueries({ queryKey: ['office-locations'] });
      nav.next();
    } catch (error) {
      toast.error(errorText(error, 'Could not save the office location.'));
    } finally {
      setBusy(false);
    }
  }

  if (isLoading) return <div className="hz-wizard__loading">{t('Loading...')}</div>;
  return (
    <>
      {locations.length > 0 && (
        <ul className="hz-wizard__list">
          {locations.map((l) => <li key={l.id}><MapPin size={15} aria-hidden="true" /> <strong>{l.name}</strong> <span className="text-muted">{[l.city, l.state].filter(Boolean).join(', ')}</span></li>)}
        </ul>
      )}
      {!adding ? (
        <button type="button" className="btn btn-link px-0" onClick={() => setAdding(true)}><Plus size={14} /> {t('Add another office')}</button>
      ) : (
        <div className="row g-3">
          <div className="col-md-5">
            <label className="form-label" htmlFor="setup-loc-name">{t('Office name')}</label>
            <input id="setup-loc-name" className="form-control" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="col-md-7 position-relative">
            <label className="form-label" htmlFor="setup-loc-search">{t('Address')}</label>
            <div className="input-group">
              <span className="input-group-text"><Search size={15} aria-hidden="true" /></span>
              <input id="setup-loc-search" className="form-control" value={query} onChange={(e) => { setQuery(e.target.value); setPlace(null); }} placeholder={t('Search street, area or landmark')} autoComplete="off" />
            </div>
            {results.length > 0 && (
              <ul className="hz-wizard__suggestions" role="listbox">
                {results.slice(0, 6).map((r, i) => (
                  <li key={`${r.latitude}-${r.longitude}-${i}`}><button type="button" role="option" aria-selected="false" onClick={() => choose(r)}>{r.displayName || r.address}</button></li>
                ))}
              </ul>
            )}
          </div>
          <div className="col-12 d-flex align-items-center gap-3 flex-wrap">
            <Button variant="secondary" size="sm" icon={LocateFixed} onClick={useCurrent}>{t("I'm at the office - use my location")}</Button>
            {searching && <small className="text-muted">{t('Searching...')}</small>}
            {place && <small className="text-success d-inline-flex align-items-center gap-1"><Check size={14} /> {t('Location set')}</small>}
          </div>
        </div>
      )}
      {message && <p className="hz-wizard__note hz-wizard__note--warn">{t(message)}</p>}
      <p className="hz-wizard__note">{t('Employees can check in from the mobile app within 150 m of this office. You can change the radius later.')}</p>
      <StepFooter onBack={nav.back} onSkip={nav.skip} onPrimary={save} busy={busy} primaryLabel={adding ? 'Save & continue' : 'Continue'} />
    </>
  );
}

// ---------------------------------------------------------------- 4. Working hours & weekly off

export function WorkweekStep({ nav }) {
  const t = useT();
  const toast = useToast();
  const queryClient = useQueryClient();
  const week = useQuery({ queryKey: ['working-week'], queryFn: attendanceApi.workingWeek });
  const shifts = useQuery({ queryKey: ['shifts'], queryFn: shiftsApi.list });
  const [preset, setPreset] = useState('sat-sun');
  const [start, setStart] = useState(RECOMMENDED_SHIFT.startTime);
  const [end, setEnd] = useState(RECOMMENDED_SHIFT.endTime);
  const [busy, setBusy] = useState(false);
  const existingShift = (shifts.data || []).find((s) => s.companyDefault) || (shifts.data || [])[0];

  useEffect(() => {
    const days = week.data?.weeklyOffDays;
    if (!days?.length) return;
    const match = WEEKLY_OFF_PRESETS.find((p) => p.days.length === days.length && p.days.every((d) => days.includes(d)));
    setPreset(match ? match.key : 'current');
  }, [week.data]);

  async function save() {
    setBusy(true);
    try {
      const chosen = WEEKLY_OFF_PRESETS.find((p) => p.key === preset);
      if (chosen) await attendanceApi.updateWorkingWeek(chosen.days);
      if (!existingShift) {
        const created = await shiftsApi.create({ ...RECOMMENDED_SHIFT, startTime: start, endTime: end, active: true });
        if (created?.id) await shiftsApi.makeDefault(created.id).catch(() => {});
      }
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['working-week'] }), queryClient.invalidateQueries({ queryKey: ['shifts'] })]);
      nav.next();
    } catch (error) {
      toast.error(errorText(error, 'Could not save working hours.'));
    } finally {
      setBusy(false);
    }
  }

  if (week.isLoading || shifts.isLoading) return <div className="hz-wizard__loading">{t('Loading...')}</div>;
  return (
    <>
      <section className="hz-wizard__group">
        <h3>{t('Weekly off')}</h3>
        <div className="hz-wizard__options" role="radiogroup" aria-label={t('Weekly off')}>
          {preset === 'current' && (
            <label className="hz-wizard__option is-selected"><input type="radio" checked readOnly /> {t('Keep current')} <small>({(week.data?.weeklyOffDays || []).join(', ')})</small></label>
          )}
          {WEEKLY_OFF_PRESETS.map((p) => (
            <label key={p.key} className={`hz-wizard__option${preset === p.key ? ' is-selected' : ''}`}>
              <input type="radio" name="weekly-off" checked={preset === p.key} onChange={() => setPreset(p.key)} /> {t(p.label)}
            </label>
          ))}
        </div>
      </section>
      <section className="hz-wizard__group">
        <h3>{t('Office timings')}</h3>
        {existingShift ? (
          <p className="mb-0">{t('Default shift')}: <strong>{existingShift.name}</strong> ({existingShift.startTime?.slice(0, 5)} - {existingShift.endTime?.slice(0, 5)}). <Link to="/settings/shifts">{t('Change in Shift settings')}</Link></p>
        ) : (
          <div className="d-flex gap-3 flex-wrap align-items-end">
            <div>
              <label className="form-label" htmlFor="setup-start">{t('Starts at')}</label>
              <input id="setup-start" type="time" className="form-control" value={start} onChange={(e) => setStart(e.target.value)} />
            </div>
            <div>
              <label className="form-label" htmlFor="setup-end">{t('Ends at')}</label>
              <input id="setup-end" type="time" className="form-control" value={end} onChange={(e) => setEnd(e.target.value)} />
            </div>
            <small className="text-muted pb-2">{t('Includes a 1-hour break and 15 minutes grace for late check-in.')}</small>
          </div>
        )}
      </section>
      <StepFooter onBack={nav.back} onSkip={nav.skip} onPrimary={save} busy={busy} />
    </>
  );
}

// ---------------------------------------------------------------- 5. Holidays

export function HolidaysStep({ nav }) {
  const t = useT();
  const toast = useToast();
  const queryClient = useQueryClient();
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const { data: holidays = [], isLoading } = useQuery({ queryKey: ['setup-holidays'], queryFn: holidaysApi.list });
  const existingDates = useMemo(() => new Set(holidays.map((h) => String(h.date).slice(0, 10))), [holidays]);
  const suggestions = useMemo(() => recommendedHolidays(year), [year]);
  const [picked, setPicked] = useState({});
  const [custom, setCustom] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setPicked(Object.fromEntries(suggestions.filter((h) => !h.optional && !existingDates.has(h.date)).map((h) => [h.date, true])));
  }, [suggestions, existingDates]);

  const toAdd = [
    ...suggestions.filter((h) => picked[h.date] && !existingDates.has(h.date)),
    ...custom.filter((h) => h.name.trim() && h.date && !existingDates.has(h.date)),
  ];

  async function save() {
    setBusy(true);
    try {
      for (const h of toAdd) await holidaysApi.create({ name: h.name.trim(), date: h.date, holidayType: 'MANDATORY' });
      await queryClient.invalidateQueries({ queryKey: ['setup-holidays'] });
      nav.next();
    } catch (error) {
      toast.error(errorText(error, 'Could not save holidays.'));
      queryClient.invalidateQueries({ queryKey: ['setup-holidays'] });
    } finally {
      setBusy(false);
    }
  }

  const fmt = (date) => new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', weekday: 'short' });
  if (isLoading) return <div className="hz-wizard__loading">{t('Loading...')}</div>;
  return (
    <>
      <div className="d-flex align-items-center gap-2 mb-3">
        {[thisYear, thisYear + 1].map((y) => (
          <button key={y} type="button" className={`hz-wizard__chip${year === y ? ' is-selected' : ''}`} aria-pressed={year === y} onClick={() => setYear(y)}>{y}</button>
        ))}
      </div>
      <ul className="hz-wizard__checklist">
        {suggestions.map((h) => {
          const added = existingDates.has(h.date);
          return (
            <li key={h.date}>
              <label className={added ? 'is-added' : ''}>
                <input type="checkbox" className="form-check-input" checked={added || !!picked[h.date]} disabled={added} onChange={(e) => setPicked({ ...picked, [h.date]: e.target.checked })} />
                <span className="hz-wizard__holiday-name">{t(h.name)}</span>
                <span className="text-muted">{fmt(h.date)}</span>
                {added && <small className="text-success">{t('Added')}</small>}
              </label>
            </li>
          );
        })}
      </ul>
      <section className="hz-wizard__group">
        <h3>{t('Festivals your office observes')}</h3>
        <p className="hz-wizard__note mt-0">{t('Dates for Pongal, Holi, Diwali, Eid and others change every year, so add the ones you follow.')}</p>
        {custom.map((h, i) => (
          <div key={i} className="hz-wizard__row">
            <input className="form-control form-control-sm" placeholder={t('Holiday name')} aria-label={t('Holiday name')} value={h.name} onChange={(e) => setCustom(custom.map((c, j) => (j === i ? { ...c, name: e.target.value } : c)))} />
            <input type="date" className="form-control form-control-sm" aria-label={t('Date')} value={h.date} min={`${year}-01-01`} max={`${year}-12-31`} onChange={(e) => setCustom(custom.map((c, j) => (j === i ? { ...c, date: e.target.value } : c)))} />
            <button type="button" className="btn btn-sm btn-light" aria-label={t('Remove')} onClick={() => setCustom(custom.filter((_, j) => j !== i))}><Trash2 size={14} /></button>
          </div>
        ))}
        <button type="button" className="btn btn-link btn-sm px-0" onClick={() => setCustom([...custom, { name: '', date: '' }])}><Plus size={14} /> {t('Add a festival holiday')}</button>
      </section>
      <StepFooter onBack={nav.back} onSkip={nav.skip} onPrimary={save} busy={busy} primaryLabel={toAdd.length ? `Add ${toAdd.length} & continue` : 'Continue'} />
    </>
  );
}

// ---------------------------------------------------------------- 6. HR & managers

const ROLE_OPTIONS = [
  { value: 'HR_ADMIN', label: 'HR Manager', help: 'Runs attendance, leave, payroll and employee records' },
  { value: 'MANAGER', label: 'Team Lead', help: 'Approves leave and sees their team' },
];

export function TeamStep({ nav }) {
  const t = useT();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data: users = [], isLoading } = useQuery({ queryKey: ['users'], queryFn: usersApi.list });
  const staff = users.filter((u) => u.active !== false && (u.roles || []).some((r) => r === 'HR_ADMIN' || r === 'MANAGER'));
  const [row, setRow] = useState({ fullName: '', email: '', role: 'HR_ADMIN' });
  const [created, setCreated] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function add(event) {
    event?.preventDefault();
    if (!row.fullName.trim() || !/^\S+@\S+\.\S+$/.test(row.email.trim())) { setError('Enter a name and a valid email.'); return; }
    setError('');
    setBusy(true);
    const password = temporaryPassword();
    try {
      const email = row.email.trim().toLowerCase();
      await usersApi.create({ username: email, email, fullName: row.fullName.trim(), temporaryPassword: password, roleNames: [row.role] });
      setCreated([...created, { ...row, email, password }]);
      setRow({ fullName: '', email: '', role: row.role });
      await queryClient.invalidateQueries({ queryKey: ['users'] });
    } catch (e) {
      toast.error(errorText(e, 'Could not add this person.'));
    } finally {
      setBusy(false);
    }
  }

  function copy(person) {
    const text = `${t('Your Vettri HRMS login')}\n${window.location.origin}/login\n${t('Email')}: ${person.email}\n${t('Temporary password')}: ${person.password}\n${t('You will be asked to set your own password on first sign-in.')}`;
    navigator.clipboard?.writeText(text).then(() => toast.success(t('Copied. Share it on WhatsApp or email.')), () => {});
  }

  if (isLoading) return <div className="hz-wizard__loading">{t('Loading...')}</div>;
  return (
    <>
      {staff.length > 0 && (
        <ul className="hz-wizard__list">
          {staff.map((u) => <li key={u.id}><Check size={15} className="text-success" aria-hidden="true" /> <strong>{u.fullName}</strong> <span className="text-muted">{u.email}</span></li>)}
        </ul>
      )}
      {created.map((p) => (
        <div key={p.email} className="hz-wizard__credential">
          <div>
            <strong>{p.fullName}</strong> <span className="text-muted">{p.email}</span>
            <div className="small">{t('Temporary password')}: <code>{p.password}</code></div>
          </div>
          <Button size="sm" variant="secondary" icon={Copy} onClick={() => copy(p)}>{t('Copy login details')}</Button>
        </div>
      ))}
      <form className="hz-wizard__team-form" onSubmit={add}>
        <input className="form-control" placeholder={t('Full name')} aria-label={t('Full name')} value={row.fullName} onChange={(e) => setRow({ ...row, fullName: e.target.value })} />
        <input className="form-control" type="email" placeholder={t('Work email')} aria-label={t('Work email')} value={row.email} onChange={(e) => setRow({ ...row, email: e.target.value })} />
        <select className="form-select" aria-label={t('Role')} value={row.role} onChange={(e) => setRow({ ...row, role: e.target.value })}>
          {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{t(r.label)}</option>)}
        </select>
        <Button type="submit" variant="secondary" icon={Plus} loading={busy}>{t('Add')}</Button>
      </form>
      {error && <p className="hz-wizard__note hz-wizard__note--warn">{t(error)}</p>}
      <ul className="hz-wizard__note list-unstyled">
        {ROLE_OPTIONS.map((r) => <li key={r.value}><strong>{t(r.label)}</strong>: {t(r.help)}</li>)}
      </ul>
      <StepFooter
        onBack={nav.back}
        onSkip={staff.length ? null : nav.skip}
        onPrimary={nav.next}
        primaryLabel="Continue"
        primaryDisabled={!staff.length && !created.length}
        hint={!staff.length && !created.length ? 'Add at least one person, or skip' : null}
      />
    </>
  );
}

// ---------------------------------------------------------------- 7. Employees

export function EmployeesStep({ nav }) {
  const t = useT();
  const toast = useToast();
  const queryClient = useQueryClient();
  const departments = useQuery({ queryKey: ['departments'], queryFn: departmentsApi.list });
  const designations = useQuery({ queryKey: ['designations'], queryFn: designationsApi.list });
  const today = new Date().toISOString().slice(0, 10);
  const blank = { firstName: '', lastName: '', email: '', dateOfJoining: today, departmentId: '', designationId: '' };
  const [form, setForm] = useState(blank);
  const [added, setAdded] = useState([]);
  const [busy, setBusy] = useState(false);

  async function add(event) {
    event.preventDefault();
    if (!form.firstName.trim() || !form.lastName.trim() || !/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      toast.error(t('Enter first name, last name and a valid email.'));
      return;
    }
    setBusy(true);
    try {
      await employeesApi.create({
        ...form, firstName: form.firstName.trim(), lastName: form.lastName.trim(), email: form.email.trim().toLowerCase(),
        departmentId: form.departmentId || null, designationId: form.designationId || null,
      });
      setAdded([...added, `${form.firstName} ${form.lastName}`]);
      setForm({ ...blank, departmentId: form.departmentId, designationId: form.designationId });
      queryClient.invalidateQueries({ queryKey: ['home-setup'] });
    } catch (error) {
      toast.error(errorText(error, 'Could not add this employee.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="hz-wizard__split">
        <div className="hz-wizard__card">
          <Upload size={20} aria-hidden="true" />
          <h3>{t('Have a list? Import from Excel')}</h3>
          <p>{t('Download our template, paste your employee list and upload it. Best for 10+ people.')}</p>
          <div className="d-flex gap-2 flex-wrap">
            <Button size="sm" variant="secondary" icon={Download} onClick={() => employeesApi.downloadImportTemplate()}>{t('Download template')}</Button>
            <Link to="/employees/import" className="btn btn-sm btn-primary">{t('Upload file')}</Link>
          </div>
        </div>
        <form className="hz-wizard__card" onSubmit={add}>
          <Plus size={20} aria-hidden="true" />
          <h3>{t('Or add a few right here')}</h3>
          <div className="row g-2">
            <div className="col-6"><input className="form-control form-control-sm" placeholder={t('First name')} aria-label={t('First name')} value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} /></div>
            <div className="col-6"><input className="form-control form-control-sm" placeholder={t('Last name')} aria-label={t('Last name')} value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} /></div>
            <div className="col-12"><input className="form-control form-control-sm" type="email" placeholder={t('Work email')} aria-label={t('Work email')} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div className="col-6">
              <select className="form-select form-select-sm" aria-label={t('Department')} value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>
                <option value="">{t('Department')}</option>
                {(departments.data || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div className="col-6">
              <select className="form-select form-select-sm" aria-label={t('Designation')} value={form.designationId} onChange={(e) => setForm({ ...form, designationId: e.target.value })}>
                <option value="">{t('Designation')}</option>
                {(designations.data || []).map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
              </select>
            </div>
            <div className="col-6"><label className="small text-muted" htmlFor="setup-doj">{t('Joining date')}</label><input id="setup-doj" type="date" className="form-control form-control-sm" value={form.dateOfJoining} onChange={(e) => setForm({ ...form, dateOfJoining: e.target.value })} /></div>
            <div className="col-6 d-flex align-items-end"><Button size="sm" type="submit" icon={Plus} loading={busy} className="w-100 justify-content-center">{t('Add employee')}</Button></div>
          </div>
          {added.length > 0 && <p className="small text-success mt-2 mb-0"><Check size={14} /> {t('Added')}: {added.join(', ')}</p>}
        </form>
      </div>
      <StepFooter onBack={nav.back} onPrimary={nav.next} primaryLabel="Finish setup" />
    </>
  );
}
