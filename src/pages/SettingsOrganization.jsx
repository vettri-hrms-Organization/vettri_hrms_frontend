import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LocateFixed, MapPin, Pencil, Plus, Search } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { departmentsApi, designationsApi, teamsApi } from '../api/endpoints/organization';
import { attendanceApi, passkeysApi } from '../api/endpoints/attendance';
import { useAuth } from '../hooks/useAuth';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import { SkeletonText } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/Toast';
import PageHeader from '../components/ui/PageHeader';
import Tabs from '../components/ui/Tabs';
import OfficeLocationMap from '../components/attendance/OfficeLocationMap';

const TABS = [
  { key: 'departments', label: 'Departments' },
  { key: 'designations', label: 'Designations' },
  { key: 'teams', label: 'Teams' },
  { key: 'locations', label: 'Office locations', icon: MapPin },
  { key: 'attendance-policy', label: 'Attendance policy', icon: LocateFixed },
];

export default function SettingsOrganization() {
  // Setup steps link straight to a tab (?tab=designations).
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState(() => (TABS.some((item) => item.key === searchParams.get('tab')) ? searchParams.get('tab') : 'departments'));
  useEffect(() => {
    const requested = searchParams.get('tab');
    if (requested && TABS.some((item) => item.key === requested)) setTab(requested);
  }, [searchParams]);
  const { user, hasPermission, hasRole } = useAuth();
  const hasOrganizationPermission = (code) => hasRole('SUPER_ADMIN')
    || (hasPermission(code) && user?.scopes?.[code]?.includes('ORGANIZATION'));
  const canManageOrganization = hasOrganizationPermission('ORG_MANAGE');
  const canViewLocations = [
    'OFFICE_LOCATION_VIEW', 'OFFICE_LOCATION_CREATE', 'OFFICE_LOCATION_UPDATE',
    'OFFICE_LOCATION_DEACTIVATE', 'ORG_MANAGE',
  ].some(hasOrganizationPermission);
  const canCreateLocations = ['OFFICE_LOCATION_CREATE', 'ORG_MANAGE']
    .some(hasOrganizationPermission);
  const canUpdateLocations = ['OFFICE_LOCATION_UPDATE', 'ORG_MANAGE']
    .some(hasOrganizationPermission);
  const canDeactivateLocations = ['OFFICE_LOCATION_DEACTIVATE', 'ORG_MANAGE']
    .some(hasOrganizationPermission);
  const visibleTabs = TABS.filter((item) => {
    if (item.key === 'locations') return canViewLocations;
    if (item.key === 'attendance-policy') return hasPermission('ATTENDANCE_MANAGE');
    return hasPermission('ORG_VIEW') || canManageOrganization;
  });

  useEffect(() => {
    if (!visibleTabs.some((item) => item.key === tab)) {
      setTab(visibleTabs[0]?.key || '');
    }
  }, [tab, visibleTabs]);

  return (
    <div className="hz-admin-page hz-admin-page--organization hz-settings-page d-flex flex-column gap-4">
      <PageHeader eyebrow="Settings" title="Organization Settings" description="The structure your employees, teams, and reporting lines are built on" />

      <Tabs items={visibleTabs} value={tab} onChange={setTab} />

      {tab === 'departments' && <DepartmentsPanel canManage={canManageOrganization} />}
      {tab === 'designations' && <DesignationsPanel canManage={canManageOrganization} />}
      {tab === 'teams' && <TeamsPanel canManage={canManageOrganization} />}
      {tab === 'locations' && (
        <OfficeLocationsPanel
          canCreate={canCreateLocations}
          canUpdate={canUpdateLocations}
          canDeactivate={canDeactivateLocations}
        />
      )}
      {tab === 'attendance-policy' && <AttendancePolicyPanel canManage={hasPermission('ATTENDANCE_MANAGE')} />}
      {tab === 'attendance-policy' && <WorkingWeekPanel canManage={hasPermission('ATTENDANCE_MANAGE')} />}
      {visibleTabs.length === 0 && <p className="alert alert-info mb-0">You do not have access to organization settings.</p>}
    </div>
  );
}

function AttendancePolicyPanel({ canManage }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data: policy, isLoading, isError, refetch } = useQuery({
    queryKey: ['attendance-policy'],
    queryFn: attendanceApi.policy,
  });
  const [form, setForm] = useState({
    attendanceMethod: 'HYBRID',
    manualRegularizationEnabled: true,
    regularizationApprovalRequired: true,
    gracePeriodMinutes: 10,
    requireSelfieAtCheckIn: false,
    selfieRetentionDays: 90,
    checkInVerification: 'LOCATION',
  });

  useEffect(() => {
    if (policy) {
      setForm({
        attendanceMethod: policy.attendanceMethod,
        manualRegularizationEnabled: policy.manualRegularizationEnabled,
        regularizationApprovalRequired: policy.regularizationApprovalRequired,
        gracePeriodMinutes: policy.gracePeriodMinutes,
        requireSelfieAtCheckIn: !!policy.requireSelfieAtCheckIn,
        selfieRetentionDays: policy.selfieRetentionDays ?? 90,
        checkInVerification: policy.checkInVerification || 'LOCATION',
      });
    }
  }, [policy]);

  const save = useMutation({
    mutationFn: attendanceApi.updatePolicy,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['attendance-policy'] });
      toast.success('Attendance policy saved.');
    },
    onError: (error) => toast.error(error.response?.data?.message || 'Could not save the attendance policy.'),
  });

  const methods = [
    { value: 'HYBRID', label: 'Hybrid', description: 'Biometric in office; Web/App check-in for approved remote work.' },
    { value: 'BIOMETRIC_ONLY', label: 'Biometric only', description: 'Employees record office attendance using assigned biometric devices.' },
    { value: 'WEB_APP_ONLY', label: 'Web / App only', description: 'Employees check in through Vettri, with office location verification.' },
  ];

  return (
    <Panel title="Attendance policy" canAdd={false}>
      {isLoading && <SkeletonText lines={4} />}
      {isError && <div className="alert alert-danger mb-0">Could not load this policy. <button type="button" className="btn btn-link p-0" onClick={refetch}>Try again</button></div>}
      {!isLoading && !isError && (
        <div className="d-flex flex-column gap-4">
          <section aria-labelledby="attendance-method-heading">
            <div className="mb-3">
              <h3 id="attendance-method-heading" className="h6 mb-1">Attendance method</h3>
              <p className="text-muted-hz mb-0" style={{ fontSize: 13 }}>Choose how attendance is recorded across your organization.</p>
            </div>
            <div className="d-grid gap-2">
              {methods.map((method) => (
                <label key={method.value} className="d-flex align-items-start gap-3 p-3 rounded-3" style={{ border: `1px solid ${form.attendanceMethod === method.value ? 'var(--hz-primary-400)' : 'var(--hz-border)'}`, background: form.attendanceMethod === method.value ? 'var(--hz-primary-50)' : 'var(--hz-surface)' }}>
                  <input type="radio" name="attendance-method" className="form-check-input mt-1" value={method.value} checked={form.attendanceMethod === method.value} disabled={!canManage} onChange={() => setForm({ ...form, attendanceMethod: method.value })} />
                  <span><strong>{method.label}</strong><small className="d-block text-muted-hz mt-1">{method.description}</small></span>
                </label>
              ))}
            </div>
          </section>

          <div className="row g-3">
            <div className="col-12 col-md-6">
              <div className="d-flex align-items-center justify-content-between border rounded-3 p-3 h-100">
                <span><strong className="d-block">Biometric attendance</strong><small className="text-muted-hz">Determined by the selected method</small></span>
                <span className="badge text-bg-light">{policy.biometricEnabled ? 'On' : 'Not required'}</span>
              </div>
            </div>
            <div className="col-12 col-md-6">
              <div className="d-flex align-items-center justify-content-between border rounded-3 p-3 h-100">
                <span><strong className="d-block">Remote / WFH check-in</strong><small className="text-muted-hz">Remote check-in requires approved WFH</small></span>
                <span className="badge text-bg-light">{policy.remoteCheckInEnabled ? 'Available by policy' : 'Disabled'}</span>
              </div>
            </div>
            <div className="col-12 col-md-6">
              <label className="form-label" htmlFor="regularization-enabled">Manual regularization</label>
              <select id="regularization-enabled" className="form-select" value={String(form.manualRegularizationEnabled)} disabled={!canManage} onChange={(event) => setForm({ ...form, manualRegularizationEnabled: event.target.value === 'true' })}>
                <option value="true">Enabled</option>
                <option value="false">Disabled</option>
              </select>
            </div>
            <div className="col-12 col-md-6">
              <label className="form-label" htmlFor="regularization-approval">Regularization approval</label>
              <select id="regularization-approval" className="form-select" value={String(form.regularizationApprovalRequired)} disabled={!canManage || !form.manualRegularizationEnabled} onChange={(event) => setForm({ ...form, regularizationApprovalRequired: event.target.value === 'true' })}>
                <option value="true">Approval required</option>
                <option value="false">Apply automatically</option>
              </select>
            </div>
            <div className="col-12 col-md-6">
              <label className="form-label" htmlFor="attendance-grace">Grace period</label>
              <select id="attendance-grace" className="form-select" value={form.gracePeriodMinutes} disabled={!canManage} onChange={(event) => setForm({ ...form, gracePeriodMinutes: Number(event.target.value) })}>
                {[0, 5, 10, 15, 20, 30, 45, 60].map((minutes) => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
              </select>
              <small className="text-muted-hz">Stored in policy for attendance reporting; late rules require configured shifts.</small>
            </div>
            <div className="col-12 col-md-6">
              <label className="form-label" htmlFor="attendance-selfie">Selfie at check-in</label>
              <select id="attendance-selfie" className="form-select" value={String(form.requireSelfieAtCheckIn)} disabled={!canManage} onChange={(event) => setForm({ ...form, requireSelfieAtCheckIn: event.target.value === 'true' })}>
                <option value="false">Not required</option>
                <option value="true">Required for Web/App check-in</option>
              </select>
              <small className="text-muted-hz">Employees take a front-camera selfie with their GPS check-in. No face recognition is used.</small>
            </div>
            <div className="col-12 col-md-6">
              <label className="form-label" htmlFor="attendance-selfie-retention">Keep selfies for</label>
              <select id="attendance-selfie-retention" className="form-select" value={form.selfieRetentionDays} disabled={!canManage} onChange={(event) => setForm({ ...form, selfieRetentionDays: Number(event.target.value) })}>
                {[...new Set([7, 15, 30, 60, 90, 180, 365, form.selfieRetentionDays])].sort((a, b) => a - b).map((days) => <option key={days} value={days}>{days} days</option>)}
              </select>
              <small className="text-muted-hz">Older selfies are deleted automatically every night.</small>
            </div>
            <div className="col-12 col-md-6">
              <label className="form-label" htmlFor="attendance-verification">Verify who is checking in</label>
              <select id="attendance-verification" className="form-select" value={form.checkInVerification} disabled={!canManage} onChange={(event) => setForm({ ...form, checkInVerification: event.target.value })}>
                <option value="LOCATION">Location only</option>
                <option value="PASSKEY">Fingerprint / face on the employee's phone + location</option>
              </select>
              <small className="text-muted-hz">
                Each employee registers their phone once; check-in then asks for the phone's own fingerprint or face unlock, so nobody can check in for someone else. Fingerprints and faces never leave the phone. To also block fake-GPS apps, add the office network under Office locations.
              </small>
            </div>
          </div>
          {canManage && <div className="d-flex justify-content-end"><Button onClick={() => save.mutate(form)} loading={save.isPending}>Save attendance policy</Button></div>}
        </div>
      )}
    </Panel>
  );
}

const WEEKDAYS = [
  { value: 'MONDAY', label: 'Monday' },
  { value: 'TUESDAY', label: 'Tuesday' },
  { value: 'WEDNESDAY', label: 'Wednesday' },
  { value: 'THURSDAY', label: 'Thursday' },
  { value: 'FRIDAY', label: 'Friday' },
  { value: 'SATURDAY', label: 'Saturday' },
  { value: 'SUNDAY', label: 'Sunday' },
];

const WEEKLY_OFF_MODES = [
  { value: 'WORKING', label: 'Working day' },
  { value: 'ALL', label: 'Off every week' },
  { value: '2_4', label: 'Off on 2nd & 4th' },
  { value: '1_3', label: 'Off on 1st & 3rd' },
  { value: '1_3_5', label: 'Off on 1st, 3rd & 5th' },
];

// Tokens look like "SUNDAY" (every week) or "SATURDAY#2" (2nd of the month) - see WorkingWeek.java.
function weeklyOffModesFromTokens(tokens = []) {
  const occurrences = {};
  tokens.forEach((token) => {
    const [day, week] = String(token).split('#');
    if (!week) occurrences[day] = 'ALL';
    else if (occurrences[day] !== 'ALL') occurrences[day] = [...(occurrences[day] || []), Number(week)];
  });
  return Object.fromEntries(WEEKDAYS.map(({ value }) => {
    const entry = occurrences[value];
    if (!entry) return [value, 'WORKING'];
    if (entry === 'ALL') return [value, 'ALL'];
    return [value, [...entry].sort((a, b) => a - b).join('_')];
  }));
}

function weeklyOffTokensFromModes(modes) {
  return WEEKDAYS.flatMap(({ value }) => {
    const mode = modes[value];
    if (!mode || mode === 'WORKING') return [];
    if (mode === 'ALL') return [value];
    return mode.split('_').map((week) => `${value}#${week}`);
  });
}

function WorkingWeekPanel({ canManage }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['attendance-working-week'],
    queryFn: attendanceApi.workingWeek,
  });
  const [modes, setModes] = useState(() => weeklyOffModesFromTokens(['SATURDAY', 'SUNDAY']));

  useEffect(() => {
    if (data) setModes(weeklyOffModesFromTokens(data.weeklyOffDays || []));
  }, [data]);

  const save = useMutation({
    mutationFn: () => attendanceApi.updateWorkingWeek(weeklyOffTokensFromModes(modes)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['attendance-working-week'] });
      toast.success('Working week saved.');
    },
    onError: (error) => toast.error(error.response?.data?.message || 'Could not save the working week.'),
  });

  return (
    <Panel title="Working week" canAdd={false}>
      {isLoading && <SkeletonText lines={3} />}
      {isError && <div className="alert alert-danger mb-0">Could not load the working week. <button type="button" className="btn btn-link p-0" onClick={refetch}>Try again</button></div>}
      {!isLoading && !isError && (
        <div className="d-flex flex-column gap-3">
          <p className="text-muted-hz mb-0" style={{ fontSize: 13 }}>
            Weekly offs are skipped when counting leave days and are marked WO in the attendance muster. Company holidays are managed separately.
          </p>
          <div className="row g-3">
            {WEEKDAYS.map((day) => {
              const current = modes[day.value] || 'WORKING';
              const known = WEEKLY_OFF_MODES.some((mode) => mode.value === current);
              return (
                <div key={day.value} className="col-12 col-sm-6 col-lg-4">
                  <label className="form-label" htmlFor={`weekly-off-${day.value}`}>{day.label}</label>
                  <select id={`weekly-off-${day.value}`} className="form-select" value={current} disabled={!canManage} onChange={(event) => setModes({ ...modes, [day.value]: event.target.value })}>
                    {WEEKLY_OFF_MODES.map((mode) => <option key={mode.value} value={mode.value}>{mode.label}</option>)}
                    {!known && <option value={current}>Off on weeks {current.split('_').join(', ')}</option>}
                  </select>
                </div>
              );
            })}
          </div>
          {canManage && <div className="d-flex justify-content-end"><Button onClick={() => save.mutate()} loading={save.isPending}>Save working week</Button></div>}
        </div>
      )}
    </Panel>
  );
}

function DepartmentsPanel({ canManage }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', code: '', description: '' });

  const { data: departments, isLoading } = useQuery({ queryKey: ['departments'], queryFn: departmentsApi.list });
  const create = useMutation({
    mutationFn: departmentsApi.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['departments'] });
      setForm({ name: '', code: '', description: '' });
      setShowForm(false);
    },
  });

  const toggleActive = useMutation({
    mutationFn: ({ id, active }) => (active ? departmentsApi.deactivate(id) : departmentsApi.activate(id)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['departments'] }),
    onError: (err) => toast.error(err.response?.data?.message || 'Could not update this department.'),
  });

  return (
    <Panel
      canManage={canManage}
      title="Departments"
      showForm={showForm}
      onToggleForm={() => setShowForm((s) => !s)}
      form={
        <form
          className="row g-2 align-items-end"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate(form);
          }}
        >
          <div className="col-4">
            <input className="form-control" placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>
          <div className="col-3">
            <input className="form-control" placeholder="Code (e.g. ENG)" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
          </div>
          <div className="col-3">
            <input className="form-control" placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="col-2">
            <Button type="submit" size="sm" loading={create.isPending} className="w-100 justify-content-center">
              Add
            </Button>
          </div>
        </form>
      }
    >
      {isLoading && <SkeletonText lines={4} />}
      {!isLoading && departments?.length === 0 && <EmptyState title="No departments yet" description="Add your first department above." />}
      {!isLoading &&
        departments?.map((d) => (
          <Row
            key={d.id}
            left={d.name}
            sub={d.code}
            right={`${d.employeeCount} employee${d.employeeCount === 1 ? '' : 's'}`}
            active={d.active}
            onToggleActive={() => toggleActive.mutate({ id: d.id, active: d.active })}
            toggling={toggleActive.isPending}
          />
        ))}
    </Panel>
  );
}

function DesignationsPanel({ canManage }) {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: '', level: '', departmentId: '' });

  const { data: designations, isLoading } = useQuery({ queryKey: ['designations'], queryFn: designationsApi.list });
  const { data: departments = [] } = useQuery({ queryKey: ['departments'], queryFn: departmentsApi.list });
  const create = useMutation({
    mutationFn: designationsApi.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['designations'] });
      setForm({ title: '', level: '', departmentId: '' });
      setShowForm(false);
    },
  });

  return (
    <Panel
      canManage={canManage}
      title="Designations"
      showForm={showForm}
      onToggleForm={() => setShowForm((s) => !s)}
      form={
        <form
          className="row g-2 align-items-end"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate({ ...form, level: form.level ? Number(form.level) : null, departmentId: form.departmentId || null });
          }}
        >
          <div className="col-4">
            <input className="form-control" placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          </div>
          <div className="col-2">
            <input className="form-control" placeholder="Level" type="number" value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })} />
          </div>
          <div className="col-4">
            <select className="form-select" value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>
              <option value="">Any department</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="col-2">
            <Button type="submit" size="sm" loading={create.isPending} className="w-100 justify-content-center">
              Add
            </Button>
          </div>
        </form>
      }
    >
      {isLoading && <SkeletonText lines={4} />}
      {!isLoading && designations?.length === 0 && <EmptyState title="No designations yet" description="Add your first designation above." />}
      {!isLoading &&
        designations?.map((d) => (
          <Row key={d.id} left={d.title} sub={d.departmentName || 'Any department'} right={d.level != null ? `Level ${d.level}` : ''} active={d.active} />
        ))}
    </Panel>
  );
}

function TeamsPanel({ canManage }) {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', departmentId: '' });

  const { data: teams, isLoading } = useQuery({ queryKey: ['teams'], queryFn: teamsApi.list });
  const { data: departments = [] } = useQuery({ queryKey: ['departments'], queryFn: departmentsApi.list });
  const create = useMutation({
    mutationFn: teamsApi.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teams'] });
      setForm({ name: '', departmentId: '' });
      setShowForm(false);
    },
  });

  return (
    <Panel
      canManage={canManage}
      title="Teams"
      showForm={showForm}
      onToggleForm={() => setShowForm((s) => !s)}
      form={
        <form
          className="row g-2 align-items-end"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate({ ...form, departmentId: form.departmentId || null });
          }}
        >
          <div className="col-5">
            <input className="form-control" placeholder="Team name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>
          <div className="col-5">
            <select className="form-select" value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>
              <option value="">Any department</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="col-2">
            <Button type="submit" size="sm" loading={create.isPending} className="w-100 justify-content-center">
              Add
            </Button>
          </div>
        </form>
      }
    >
      {isLoading && <SkeletonText lines={4} />}
      {!isLoading && teams?.length === 0 && <EmptyState title="No teams yet" description="Add your first team above." />}
      {!isLoading &&
        teams?.map((t) => (
          <Row key={t.id} left={t.name} sub={t.departmentName || 'Any department'} right={`${t.memberCount} member${t.memberCount === 1 ? '' : 's'}`} active={t.active} />
        ))}
    </Panel>
  );
}

function OfficeLocationsPanel({ canCreate, canUpdate, canDeactivate }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [showForm, setShowForm] = useState(false);
  const [editingLocation, setEditingLocation] = useState(null);
  const [form, setForm] = useState(emptyOfficeLocation());
  const [search, setSearch] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchMessage, setSearchMessage] = useState('');
  const [reverseGeocoding, setReverseGeocoding] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
  const reverseRequestRef = useRef(0);
  const {
    data: locations,
    isLoading,
    isError,
    refetch,
  } = useQuery({ queryKey: ['attendance-office-locations'], queryFn: attendanceApi.officeLocations });
  const save = useMutation({
    mutationFn: ({ id, payload }) => id ? attendanceApi.updateOfficeLocation(id, payload) : attendanceApi.createOfficeLocation(payload),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['attendance-office-locations'] }); resetForm(); },
    onError: (error) => toast.error(error.response?.data?.message || 'Could not save this office location.'),
  });
  const toggle = useMutation({
    mutationFn: ({ id, active }) => attendanceApi.setOfficeLocationStatus(id, !active),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['attendance-office-locations'] }),
    onError: (error) => toast.error(error.response?.data?.message || 'Could not update this office location.'),
  });

  useEffect(() => {
    if (search.trim().length < 3) {
      setSuggestions([]);
      setSearchMessage(search.trim() ? 'Enter at least 3 characters to search.' : '');
      return undefined;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSearchMessage('');
      try {
        const results = await attendanceApi.searchOfficeLocations(search.trim(), controller.signal);
        setSuggestions(results);
        setSearchMessage(results.length ? '' : 'No locations found. Try a nearby landmark or street.');
      } catch (error) {
        if (error.code !== 'ERR_CANCELED' && error.name !== 'CanceledError') {
          setSuggestions([]);
          setSearchMessage(error.response?.status === 429
            ? 'Location search is temporarily unavailable. You can adjust the map pin manually.'
            : 'Location search is unavailable. Please try again or use your current location.');
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 450);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [search]);

  function searchLocation(value) {
    setSearch(value);
  }

  function selectLocation(location) {
    setSearch(location.displayName);
    setSuggestions([]);
    setSearchMessage('');
    applyGeocodeResult(location);
  }

  function applyGeocodeResult(result) {
    setForm((current) => ({ ...current, address: result.address || result.displayName || '', city: result.city || '', state: result.state || '', country: result.country || '', latitude: String(result.latitude), longitude: String(result.longitude) }));
  }

  async function reverseGeocode(latitude, longitude) {
    const requestId = ++reverseRequestRef.current;
    setReverseGeocoding(true);
    setLocationMessage('');
    try {
      const result = await attendanceApi.reverseGeocode(latitude, longitude);
      if (requestId !== reverseRequestRef.current) return;
      setForm((current) => ({ ...current, ...(result ? { address: result.address || result.displayName || '', city: result.city || '', state: result.state || '', country: result.country || '' } : {}), latitude: String(latitude), longitude: String(longitude) }));
      if (!result) setLocationMessage('Address details were not found, but the selected coordinates are ready to save.');
    } catch (error) {
      if (requestId !== reverseRequestRef.current) return;
      setForm((current) => ({ ...current, latitude: String(latitude), longitude: String(longitude) }));
      setLocationMessage(error.response?.status === 429
        ? 'Location search is temporarily unavailable. You can adjust the map pin manually.'
        : 'Address lookup failed. The selected coordinates are still ready to save.');
    } finally {
      if (requestId === reverseRequestRef.current) setReverseGeocoding(false);
    }
  }

  // The office's public IP as seen by the server (use while on the office Wi-Fi); added to the list, not replacing it.
  async function fillCurrentNetwork() {
    try {
      const { ip } = await passkeysApi.currentNetwork();
      setForm((current) => {
        const existing = (current.allowedNetworks || '').split(/[,\s]+/).filter(Boolean);
        return existing.includes(ip) ? current : { ...current, allowedNetworks: [...existing, ip].join(', ') };
      });
    } catch {
      toast.error('Could not read this network. Type the office IP address instead.');
    }
  }

  function useCurrentLocation() {
    setLocationMessage('');
    if (!navigator.geolocation) {
      setLocationMessage('Unable to determine your current location. Please search for the office instead.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (coords.accuracy > 150) setLocationMessage('Location found with limited accuracy. Drag the pin to the office entrance if needed.');
        reverseGeocode(coords.latitude, coords.longitude);
      },
      () => setLocationMessage('Unable to determine your current location. Please search for the office instead.'),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  }

  function resetForm() {
    setForm(emptyOfficeLocation());
    setEditingLocation(null);
    setSearch('');
    setSuggestions([]);
    setSearchMessage('');
    setLocationMessage('');
    setShowForm(false);
  }

  function editLocation(location) {
    setEditingLocation(location);
    setForm({ name: location.name || '', address: location.address || '', city: location.city || '', state: location.state || '', country: location.country || '', latitude: String(location.latitude), longitude: String(location.longitude), allowedRadiusMeters: location.allowedRadiusMeters || 150, allowedNetworks: location.allowedNetworks || '' });
    setSearch(location.address || '');
    setShowForm(true);
  }

  function submit(event) {
    event.preventDefault();
    const latitude = Number(form.latitude);
    const longitude = Number(form.longitude);
    const radius = Number(form.allowedRadiusMeters);
    if (!form.name.trim() || !Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180 || !Number.isInteger(radius) || radius < 10 || radius > 5000) {
      toast.warning('Enter an office name, pick a location on the map, and set a radius between 10 and 5,000 metres.');
      return;
    }
    save.mutate({ id: editingLocation?.id, payload: { ...form, name: form.name.trim(), latitude, longitude, allowedRadiusMeters: radius, allowedNetworks: (form.allowedNetworks || '').trim() || null } });
  }

  return (
    <Panel canManage={canCreate || (showForm && canUpdate)} canAdd={canCreate} title="Office locations" showForm={showForm} onToggleForm={() => { if (showForm) resetForm(); else setShowForm(true); }} form={(
      <form className="office-location-form" onSubmit={submit}>
        <div className="office-location-form__section">
          <div className="office-location-form__section-heading">
            <span className="office-location-form__step">01</span>
            <div>
              <h4>{editingLocation ? 'Edit office location' : 'Add office location'}</h4>
              <p>Name this workplace and find its address.</p>
            </div>
          </div>
          <div className="mb-3">
            <label className="form-label" htmlFor="office-name">Office Name</label>
            <input id="office-name" className="form-control" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Kilpauk Office" required />
          </div>
          <div className="position-relative">
            <label className="form-label" htmlFor="office-search">Search location</label>
            <div className="office-location-search-input">
              <Search size={17} aria-hidden="true" />
              <input id="office-search" value={search} onChange={(event) => searchLocation(event.target.value)} placeholder="Search company address..." autoComplete="off" />
              {searching && <span className="office-location-search-status">Searching</span>}
            </div>
            {searching && <div className="office-location-status">Searching locations...</div>}
            {!searching && searchMessage && <div className="office-location-status">{searchMessage}</div>}
            {suggestions.length > 0 && <div className="office-location-suggestions">{suggestions.map((location, index) => <button type="button" key={`${location.displayName}-${index}`} className="office-location-suggestion" onClick={() => selectLocation(location)}><MapPin size={15} /><span><strong>{location.city || location.displayName}</strong><small>{location.displayName}</small></span></button>)}</div>}
          </div>
        </div>

        <div className="office-location-form__section">
          <div className="office-location-form__section-heading">
            <span className="office-location-form__step">02</span>
            <div>
              <h4>Location preview</h4>
              <p>Review the address and coordinates before saving.</p>
            </div>
          </div>
          <div className="row g-3 mb-3">
            <div className="col-12 col-lg-7"><label className="form-label" htmlFor="office-address">Address</label><input id="office-address" className="form-control" value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} placeholder="Automatically populated" /></div>
            <div className="col-12 col-lg-5"><label className="form-label" htmlFor="office-city">City</label><input id="office-city" className="form-control" value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} placeholder="Chennai" /></div>
            <div className="col-12 col-md-6"><label className="form-label" htmlFor="office-state">State</label><input id="office-state" className="form-control" value={form.state} onChange={(event) => setForm({ ...form, state: event.target.value })} placeholder="Tamil Nadu" /></div>
            <div className="col-12 col-md-6"><label className="form-label" htmlFor="office-country">Country</label><input id="office-country" className="form-control" value={form.country} onChange={(event) => setForm({ ...form, country: event.target.value })} placeholder="India" /></div>
          </div>
          <div className="office-location-map-wrap">
            {form.latitude && form.longitude ? <OfficeLocationMap latitude={Number(form.latitude)} longitude={Number(form.longitude)} onPositionChange={({ latitude, longitude }) => reverseGeocode(latitude, longitude)} /> : <div className="office-location-map office-location-map--empty"><MapPin size={28} /><span>Select a search result to preview the location</span></div>}
            <Button type="button" size="sm" variant="secondary" icon={LocateFixed} onClick={useCurrentLocation} className="office-location-current">Use my current location</Button>
          </div>
          {reverseGeocoding && <div className="office-location-status">Updating address from the selected pin...</div>}
          {locationMessage && <div className="office-location-status office-location-status--warning">{locationMessage}</div>}
          <div className="row g-3">
            <div className="col-12 col-md-4"><label className="form-label" htmlFor="office-latitude">Latitude</label><input id="office-latitude" className="form-control" value={form.latitude} placeholder="Selected on map" readOnly required /></div>
            <div className="col-12 col-md-4"><label className="form-label" htmlFor="office-longitude">Longitude</label><input id="office-longitude" className="form-control" value={form.longitude} placeholder="Selected on map" readOnly required /></div>
            <div className="col-12 col-md-4"><label className="form-label" htmlFor="office-radius">Allowed radius</label><div className="input-group"><input id="office-radius" className="form-control" type="number" min="10" max="5000" value={form.allowedRadiusMeters} onChange={(event) => setForm({ ...form, allowedRadiusMeters: event.target.value })} required /><span className="input-group-text">meters</span></div></div>
            <div className="col-12">
              <label className="form-label" htmlFor="office-networks">Office network <span className="text-muted-hz">(optional)</span></label>
              <div className="input-group">
                <input id="office-networks" className="form-control" value={form.allowedNetworks || ''} maxLength={500} placeholder="e.g. 49.36.12.10 or 49.36.12.0/24" onChange={(event) => setForm({ ...form, allowedNetworks: event.target.value })} />
                <button type="button" className="btn btn-outline-secondary" onClick={fillCurrentNetwork}>Use this network</button>
              </div>
              <small className="text-muted-hz">When set, check-ins here must come from the office Wi-Fi, which fake-GPS apps cannot get around. Click "Use this network" while connected to the office Wi-Fi. Leave empty to allow any connection.</small>
            </div>
          </div>
        </div>

        <div className="office-location-form__actions"><Button type="submit" icon={MapPin} loading={save.isPending} className="office-location-save">{editingLocation ? 'Update Location' : 'Save Location'}</Button></div>
      </form>
    )}>
    {isLoading && <SkeletonText lines={4} />}
    {isError && <ErrorState description="Couldn't load office locations. Check your access or try again." onRetry={refetch} />}
    {!isLoading && !isError && locations?.length === 0 && <EmptyState icon={MapPin} title="No office locations yet" description={canCreate ? 'Add your first office and its GPS coordinates above.' : 'No office locations have been added.'} />}
    {!isLoading && !isError && locations?.map((location) => <Row key={location.id} left={location.name} sub={`${location.latitude}, ${location.longitude} · ${location.allowedRadiusMeters}m radius${location.allowedNetworks ? ' · Office network only' : ''}`} right={location.address || 'No address'} active={location.active} onEdit={canUpdate ? () => editLocation(location) : undefined} onToggleActive={canDeactivate ? () => toggle.mutate({ id: location.id, active: location.active }) : undefined} toggling={toggle.isPending} />)}
  </Panel>
  );
}

function emptyOfficeLocation() {
  return { name: '', address: '', city: '', state: '', country: '', latitude: '', longitude: '', allowedRadiusMeters: 150, allowedNetworks: '' };
}

function Panel({ title, showForm, onToggleForm, form, children, canManage = true, canAdd = canManage }) {
  return (
    <Card
      title={title}
      actions={canAdd && (
        <Button size="sm" variant="secondary" icon={Plus} onClick={onToggleForm}>
          {showForm ? 'Close' : 'Add'}
        </Button>
      )}
    >
      {canManage && showForm && <div className="mb-4 pb-3" style={{ borderBottom: '1px solid var(--hz-border)' }}>{form}</div>}
      <div className="d-flex flex-column gap-1">{children}</div>
    </Card>
  );
}

function Row({ left, sub, right, active, onEdit, onToggleActive, toggling }) {
  return (
    <div className="d-flex align-items-center justify-content-between py-2" style={{ borderBottom: '1px solid var(--hz-border)' }}>
      <div>
        <div style={{ fontSize: 'var(--hz-text-sm)', fontWeight: 600 }}>{left}</div>
        <div style={{ fontSize: 12, color: 'var(--hz-text-muted)' }}>{sub}</div>
      </div>
      <div className="d-flex align-items-center gap-2">
        <span style={{ fontSize: 'var(--hz-text-sm)', color: 'var(--hz-text-secondary)' }}>{right}</span>
        {onEdit && <button type="button" className="btn btn-sm btn-light border-0" onClick={onEdit} title="Edit office location" aria-label="Edit office location"><Pencil size={14} /></button>}
        {!active && <Badge variant="neutral">Inactive</Badge>}
        {onToggleActive && (
          <button
            type="button"
            className="btn btn-sm btn-light border-0"
            onClick={onToggleActive}
            disabled={toggling}
            style={{ fontSize: 12, color: active ? 'var(--hz-danger-600)' : 'var(--hz-success-600)' }}
          >
            {active ? 'Deactivate' : 'Activate'}
          </button>
        )}
      </div>
    </div>
  );
}
