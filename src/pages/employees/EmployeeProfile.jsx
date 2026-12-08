import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { employeesApi } from '../../api/endpoints/employees';
import { leaveRequestsApi } from '../../api/endpoints/leave';
import { attendanceApi } from '../../api/endpoints/attendance';
import { documentsApi, DOCUMENT_TYPE_LABEL, MANDATORY_DOCUMENTS, DOCUMENT_TYPE_METADATA } from '../../api/endpoints/documents';
import { canReviewDocuments, canUploadOwnDocuments, getExpiryPresentation } from '../../api/documentPolicy';
import { ArrowLeft, BadgeCheck, Mail, Phone, MapPin, Calendar, Briefcase, Users, ChevronDown, Fingerprint, Pencil, Check, X, CalendarDays, Clock, FileText, Plus, Trash2, AlertTriangle, Network, ClipboardList, Search, Send, UserX, CheckCircle2, Download } from 'lucide-react';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import StatusBadge from '../../components/ui/StatusBadge';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import Avatar from '../../components/ui/Avatar';
import Button from '../../components/ui/Button';
import Dialog from '../../components/ui/Dialog';
import FormField from '../../components/ui/FormField';
import ErrorState from '../../components/ui/ErrorState';
import EmptyState from '../../components/ui/EmptyState';
import { SkeletonText } from '../../components/ui/Skeleton';
import { statusMeta, STATUS_META, SELECTABLE_STATUSES, EMPLOYMENT_TYPE_LABEL } from './statusMeta';
import ExitStatusDialog, { isExitStatus } from './ExitStatusDialog';
import { BankStatutoryCard } from './BankStatutoryFields';
import { PhotoControls, ProfileSections } from './SelfServiceProfile';
import { EmployeePasskeysCard } from '../../components/attendance/PasskeyDevices';
import { leaveStatusMeta } from '../leave/leaveStatusMeta';
import { useBreadcrumbLabel } from '../../components/layout/BreadcrumbContext';
import Tabs from '../../components/ui/Tabs';
import { useAuth } from '../../hooks/useAuth';
import ApplyLeaveModal from '../leave/ApplyLeaveModal';
import LeaveSelfServicePanel from '../leave/LeaveSelfServicePanel';
import { formatDateIST, formatTimeIST } from '../../utils/formatDateTime';
import { formatLeaveDuration } from '../../utils/formatLeave';
import { categoricalColor } from '../../design-system/palette';
import { ScrollText, ListChecks, PenLine, UserCheck, LogOut } from 'lucide-react';
import EmployeeLettersTab from '../letters/EmployeeLettersTab';
import EmployeeOnboardingTab from '../onboarding/EmployeeOnboardingTab';
import SelfieThumb from '../../components/attendance/SelfieThumb';
import WorkLocationGratuityCards from './WorkLocationGratuityCards';
import CustomFieldsCard from './CustomFieldsCard';

const TABS = [
  { key: 'overview', label: 'Profile', icon: ClipboardList },
  { key: 'job', label: 'Job', icon: Briefcase },
  { key: 'hierarchy', label: 'Organization', icon: Network },
  { key: 'attendance', label: 'Attendance', icon: Clock },
  { key: 'leave', label: 'Leave', icon: CalendarDays },
  { key: 'documents', label: 'Documents', icon: FileText },
  { key: 'letters', label: 'Letters', icon: ScrollText },
  { key: 'onboarding', label: 'Onboarding', icon: ListChecks },
];
// Only on your own profile: things that are about you, not something HR looks up.
const OWN_TABS = [
  { key: 'signatures', label: 'E-signatures', icon: PenLine },
  { key: 'probation', label: 'Probation', icon: UserCheck },
  { key: 'resignation', label: 'Resignation', icon: LogOut },
];
const VALID_TAB_KEYS = TABS.map((tab) => tab.key);
const EMPLOYEE_TAB_KEYS = ['overview', 'job', 'attendance', 'leave', 'documents', 'letters', 'onboarding'];
const OWN_TAB_KEYS = OWN_TABS.map((tab) => tab.key);

import CreateOwnProfile from './CreateOwnProfile';
import './my-profile.css';

const OwnSignatures = lazy(() => import('../esign/Signatures'));
const OwnResignation = lazy(() => import('../exit/MyResignation'));
const OwnProbation = lazy(() => import('../probation/Probation').then((module) => ({ default: module.Mine })));

export default function EmployeeProfile() {
  const { id } = useParams();
  const { user, hasPermission } = useAuth();
  const employeeId = id || user?.employeeId;
  const isEmployee = !!user?.employeeId && !hasPermission('EMPLOYEE_MANAGE');
  const isOwnProfile = !!user?.employeeId && String(employeeId) === String(user.employeeId);
  const availableTabs = useMemo(() => {
    const base = isEmployee ? TABS.filter((item) => EMPLOYEE_TAB_KEYS.includes(item.key)) : TABS;
    return isOwnProfile ? [...base, ...OWN_TABS] : base;
  }, [isEmployee, isOwnProfile]);
  const availableTabKeys = useMemo(() => availableTabs.map((item) => item.key), [availableTabs]);
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = availableTabKeys.includes(searchParams.get('tab')) ? searchParams.get('tab') : 'overview';
  const [tab, setTab] = useState(initialTab);
  const queryClient = useQueryClient();
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [showApplyLeave, setShowApplyLeave] = useState(false);

  useEffect(() => {
    const requestedTab = searchParams.get('tab');
    setTab(availableTabKeys.includes(requestedTab) ? requestedTab : 'overview');
  }, [searchParams, availableTabKeys]);
  function changeTab(key) {
    setTab(key);
    setSearchParams(key === 'overview' ? {} : { tab: key }, { replace: true });
  }

  const { data: employee, isLoading, isError, refetch } = useQuery({
    queryKey: ['employee', employeeId],
    queryFn: () => employeesApi.getById(employeeId),
    enabled: !!employeeId,
  });

  useBreadcrumbLabel(employee?.fullName);

  const [pendingExitStatus, setPendingExitStatus] = useState(null);
  const changeStatus = useMutation({
    mutationFn: (input) => {
      const { status, reason, lastWorkingDate } = typeof input === 'string' ? { status: input } : input;
      return employeesApi.updateStatus(id, status, reason, lastWorkingDate);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employee', employeeId] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      setStatusMenuOpen(false);
      setPendingExitStatus(null);
    },
  });

  function selectStatus(key) {
    if (isExitStatus(key)) {
      setStatusMenuOpen(false);
      setPendingExitStatus(key);
      return;
    }
    changeStatus.mutate(key);
  }

  // My Profile for an admin whose login has no employee record yet.
  if (!employeeId) return <CreateOwnProfile />;

  if (isLoading) {
    return (
      <Card>
        <SkeletonText lines={8} />
      </Card>
    );
  }

  if (isError || !employee) {
    return <ErrorState description="Couldn't load this employee." onRetry={refetch} />;
  }

  const meta = statusMeta(employee.status);

  return (
    <div className="hz-profile d-flex flex-column gap-4">
      {id && <Link to="/employees" className="d-inline-flex align-items-center gap-1 text-decoration-none" style={{ color: 'var(--hz-text-secondary)', fontSize: 'var(--hz-text-sm)', width: 'fit-content' }}>
        <ArrowLeft size={15} /> Back to Employees
      </Link>}

      <section className="hz-profile-hero" aria-labelledby="profile-name">
        <div className="hz-profile-hero__cover" aria-hidden="true" />
        <div className="hz-profile-hero__main">
          <div className="hz-profile-hero__identity">
            <span className="hz-profile-hero__avatar">
              <Avatar name={employee.fullName} src={employee.profilePhotoUrl} size="xl" />
            </span>
            <div className="hz-profile-hero__copy">
              <div className="hz-profile-hero__name-row">
                <h1 id="profile-name">{employee.fullName}</h1>
                <Badge variant={meta.variant} dot>
                  {meta.label}
                </Badge>
              </div>
              <p className="hz-profile-hero__role">
                {employee.designationTitle || 'No designation set'}{employee.departmentName ? ` · ${employee.departmentName}` : ''}
              </p>
            </div>
          </div>

          <div className="hz-profile-hero__actions">
            {(String(user?.employeeId) === String(employee.id) || hasPermission('EMPLOYEE_MANAGE')) && <PhotoControls employee={employee} />}
            {employee.email && (
              <a href={`mailto:${employee.email}`} className="btn btn-outline-secondary btn-sm d-inline-flex align-items-center gap-2">
                <Mail size={15} aria-hidden="true" /> Email
              </a>
            )}
          {hasPermission('EMPLOYEE_MANAGE') && String(user?.employeeId) !== String(employee.id) && (
          <div className="position-relative">
            <Button variant="secondary" size="sm" onClick={() => setStatusMenuOpen((o) => !o)}>
              Change Status <ChevronDown size={14} />
            </Button>
            {statusMenuOpen && (
              <>
                <div className="position-fixed top-0 start-0 w-100 h-100" style={{ zIndex: 15 }} onClick={() => setStatusMenuOpen(false)} />
                <div className="position-absolute end-0 mt-2 hz-surface" style={{ width: 200, zIndex: 20, padding: 6 }}>
                  {SELECTABLE_STATUSES.map((key) => {
                    const val = STATUS_META[key];
                    return (
                    <button
                      key={key}
                      disabled={key === employee.status || changeStatus.isPending}
                      onClick={() => selectStatus(key)}
                      className="btn btn-light border-0 w-100 text-start px-2 py-2 d-flex align-items-center gap-2"
                      style={{ opacity: key === employee.status ? 0.5 : 1 }}
                    >
                      <Badge variant={val.variant} dot>
                        {val.label}
                      </Badge>
                    </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
          )}
          </div>
        </div>

        <ProfileContactLine employee={employee} />

        <ul className="hz-myprofile-chips" aria-label="Key facts">
          {employee.employeeCode && <li><BadgeCheck size={14} aria-hidden="true" /> {employee.employeeCode}</li>}
          <li><Calendar size={14} aria-hidden="true" /> Joined {employee.dateOfJoining ? formatDateIST(employee.dateOfJoining) : 'date not set'}{formatTenure(employee.dateOfJoining) && <em>{formatTenure(employee.dateOfJoining)}</em>}</li>
          <li><Briefcase size={14} aria-hidden="true" /> {EMPLOYMENT_TYPE_LABEL[employee.employmentType] || employee.employmentType || 'Employment type not set'}</li>
          {employee.lastWorkingDate && <li className="is-warning"><CalendarDays size={14} aria-hidden="true" /> Last working day {formatDateIST(employee.lastWorkingDate)}</li>}
        </ul>
      </section>

      <div className="hz-myprofile-layout hz-myprofile-layout--full">
        <div className="hz-myprofile-main">
      <Tabs items={availableTabs} value={tab} onChange={changeTab} />

      {tab === 'overview' && <OverviewTab employee={employee} />}
      {tab === 'job' && <JobTab employee={employee} />}
      {tab === 'hierarchy' && <HierarchyTab employee={employee} />}
      {tab === 'attendance' && <AttendanceTab employee={employee} />}
      {tab === 'leave' && <LeaveTab employee={employee} onApplyLeave={() => setShowApplyLeave(true)} />}
      {tab === 'letters' && <EmployeeLettersTab employee={employee} />}
      {tab === 'onboarding' && <EmployeeOnboardingTab employee={employee} />}
      {isOwnProfile && OWN_TAB_KEYS.includes(tab) && (
        <Suspense fallback={<Card><SkeletonText lines={4} /></Card>}>
          {tab === 'signatures' && <OwnSignatures embedded />}
          {tab === 'probation' && <OwnProbation showEmpty />}
          {tab === 'resignation' && <OwnResignation embedded />}
        </Suspense>
      )}
      {tab === 'documents' && (
        <DocumentsTab
          employee={employee}
          canUploadOwnDocument={canUploadOwnDocuments(user, employee.id)}
          canReviewDocuments={canReviewDocuments(user)}
        />
      )}

        </div>
      </div>

      {showApplyLeave && <ApplyLeaveModal defaultEmployeeId={employee.id} onClose={() => setShowApplyLeave(false)} />}

      <ExitStatusDialog
        open={!!pendingExitStatus}
        status={pendingExitStatus}
        employeeName={employee.fullName}
        loading={changeStatus.isPending}
        onClose={() => setPendingExitStatus(null)}
        onConfirm={({ lastWorkingDate, reason }) => changeStatus.mutate({ status: pendingExitStatus, lastWorkingDate, reason })}
      />
    </div>
  );
}

/** "2 yrs 3 mos" since the joining date; null when unknown or in the future. */
function formatTenure(dateOfJoining) {
  if (!dateOfJoining) return null;
  const start = new Date(`${dateOfJoining}T00:00:00`);
  const now = new Date();
  let months = (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth());
  if (now.getDate() < start.getDate()) months -= 1;
  if (Number.isNaN(months) || months < 0) return null;
  if (months === 0) return 'Joined this month';
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const parts = [];
  if (years) parts.push(`${years} yr${years === 1 ? '' : 's'}`);
  if (rest) parts.push(`${rest} mo${rest === 1 ? '' : 's'}`);
  return `${parts.join(' ')} tenure`;
}

/**
 * One line in the header with how to reach the person and where they sit: email, phone, office address,
 * manager and direct reports. (Previously a separate left column that left half the page empty.)
 */
function ProfileContactLine({ employee }) {
  const reports = employee.directReports || [];
  return (
    <dl className="hz-profile-contactline" aria-label="Contact and reporting">
      <ContactItem icon={Mail} label="Email" value={employee.email} href={employee.email ? `mailto:${employee.email}` : null} />
      <ContactItem icon={Phone} label="Phone" value={employee.phone} href={employee.phone ? `tel:${employee.phone.replace(/\s+/g, '')}` : null} />
      <ContactItem icon={Users} label="Reports to" value={employee.reportingManagerName} />
      <div className="hz-profile-contactline__item">
        <dt><Network size={14} aria-hidden="true" /> Direct reports</dt>
        <dd>
          {reports.length === 0 ? <span className="is-empty">None</span> : (
            <span className="hz-myprofile-people">
              {reports.slice(0, 5).map((r) => (
                <Link key={r.id} to={`/employees/${r.id}`} title={r.fullName}><Avatar name={r.fullName} src={r.profilePhotoUrl} size="sm" /></Link>
              ))}
              {reports.length > 5 && <span className="hz-myprofile-people__more">+{reports.length - 5}</span>}
            </span>
          )}
        </dd>
      </div>
      {employee.address && <ContactItem icon={MapPin} label="Address" value={employee.address} wide />}
    </dl>
  );
}

function ContactItem({ icon: Icon, label, value, href, wide = false }) {
  return (
    <div className={`hz-profile-contactline__item${wide ? ' hz-profile-contactline__item--wide' : ''}`}>
      <dt><Icon size={14} aria-hidden="true" /> {label}</dt>
      <dd>{value && href ? <a href={href}>{value}</a> : <span className={value ? '' : 'is-empty'}>{value || 'Not set'}</span>}</dd>
    </div>
  );
}

function OverviewTab({ employee }) {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const { user, hasPermission } = useAuth();
  const [editingBiometric, setEditingBiometric] = useState(false);
  const [invitationResent, setInvitationResent] = useState(false);
  const [confirmDisable, setConfirmDisable] = useState(false);
  // Mirrors the backend rules: resend needs EMPLOYEE_CREATE, account status
  // needs EMPLOYEE_MANAGE. Nobody may disable their own login from here.
  const isOwnRecord = !!user?.employeeId && String(user.employeeId) === String(employee.id);
  const canResendInvitation = hasPermission('EMPLOYEE_CREATE');
  const canDisableAccount = hasPermission('EMPLOYEE_MANAGE') && !isOwnRecord;
  const canManageBiometric = hasPermission('EMPLOYEE_MANAGE');
  const [pinValue, setPinValue] = useState(employee.biometricDeviceUserId || '');
  const accountStatus = employee.accountStatus || (employee.linkedUserId ? 'ACTIVE' : 'INVITED');
  const sendInvitation = useMutation({
    mutationFn: () => employeesApi.resendInvitation(employee.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employee', id] });
      setInvitationResent(true);
    },
  });
  const disableAccount = useMutation({
    mutationFn: () => employeesApi.setAccountStatus(employee.id, 'DISABLED'),
    onSuccess: () => {
      setConfirmDisable(false);
      queryClient.invalidateQueries({ queryKey: ['employee', id] });
    },
    onError: () => setConfirmDisable(false),
  });

  const saveBiometric = useMutation({
    mutationFn: () => employeesApi.setBiometricMapping(employee.id, pinValue),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employee', id] });
      setEditingBiometric(false);
    },
  });

  return (
    <div className="row g-3">
      <div className="col-12">
        <Card title="Account" subtitle="Login access for this employee">
          <div className="hz-profile-account d-flex align-items-center justify-content-between flex-wrap gap-3">
            <div className="hz-profile-account__rows"><InfoRow icon={Mail} label="Email" value={employee.email} /><InfoRow label="Employee ID" value={employee.employeeCode} /></div>
            <div className="d-flex align-items-center gap-2 flex-wrap">
              <StatusBadge status={accountStatus} />
              {canResendInvitation && accountStatus !== 'ACTIVE' && accountStatus !== 'DISABLED' && <Button size="sm" icon={Send} loading={sendInvitation.isPending} onClick={() => sendInvitation.mutate()}>{sendInvitation.isPending ? 'Sending' : 'Resend Invitation'}</Button>}
              {canDisableAccount && accountStatus === 'ACTIVE' && <Button size="sm" variant="danger" icon={UserX} loading={disableAccount.isPending} onClick={() => setConfirmDisable(true)}>Disable Account</Button>}
            </div>
          </div>
          {(sendInvitation.isError || disableAccount.isError) && <div className="mt-3 text-danger small">{sendInvitation.error?.response?.data?.message || disableAccount.error?.response?.data?.message || 'Account action failed.'}</div>}
        </Card>
        <ConfirmDialog
          open={confirmDisable}
          onClose={() => setConfirmDisable(false)}
          onConfirm={() => disableAccount.mutate()}
          loading={disableAccount.isPending}
          title={`Disable ${employee.fullName}'s account?`}
          description="They will be signed out and won't be able to log in until an administrator re-enables the account."
          confirmLabel="Disable account"
        />
        <Dialog
          open={invitationResent}
          onClose={() => setInvitationResent(false)}
          title="Invitation Resent Successfully"
          footer={<Button onClick={() => setInvitationResent(false)}>Done</Button>}
          size="sm"
        >
          <p className="mb-0">A new invitation link has been sent to {employee.email}.</p>
        </Dialog>
      </div>
      {/* Joining date, employment type and team are in the header and the Job tab, so they are not repeated here. */}
      <div className={canManageBiometric ? 'col-12 col-lg-6' : 'col-12'}>
        {/* HR edits colleagues' bank details directly; everyone (HR included) requests changes to their own. */}
        <BankStatutoryCard employee={employee} canEdit={hasPermission('EMPLOYEE_MANAGE') && !isOwnRecord} canRequestChange={isOwnRecord} InfoRow={InfoRow} />
      </div>
      {/* Only HR maps the device PIN; employees see it read-only as "Attendance ID" on the Job tab. */}
      {canManageBiometric && <div className="col-12 col-lg-6">
        <Card title="Biometric Enrollment" subtitle="The PIN this employee is enrolled under on the fingerprint device">
          <div className="d-flex align-items-center gap-2 py-2">
            <Fingerprint size={15} style={{ color: 'var(--hz-text-muted)', flexShrink: 0 }} />
            {editingBiometric ? (
              <>
                <input
                  className="form-control form-control-sm"
                  style={{ width: 140 }}
                  value={pinValue}
                  onChange={(e) => setPinValue(e.target.value)}
                  placeholder="Device PIN"
                  autoFocus
                />
                <button className="btn btn-sm btn-light border-0" onClick={() => saveBiometric.mutate()} aria-label="Save biometric mapping">
                  <Check size={14} />
                </button>
                <button className="btn btn-sm btn-light border-0" onClick={() => setEditingBiometric(false)} aria-label="Cancel editing biometric mapping">
                  <X size={14} />
                </button>
              </>
            ) : (
              <>
                <span style={{ fontSize: 'var(--hz-text-sm)', fontWeight: 500 }}>
                  {employee.biometricDeviceUserId || 'Not mapped'}
                </span>
                <button className="btn btn-sm btn-light border-0 p-1" onClick={() => setEditingBiometric(true)} aria-label="Edit biometric mapping">
                  <Pencil size={12} />
                </button>
              </>
            )}
          </div>
          {saveBiometric.isError && <div className="text-danger small">{saveBiometric.error?.response?.data?.message || 'Could not save the device PIN.'}</div>}
        </Card>
      </div>}
      {/* HR: the employee's fingerprint / face devices, to remove a lost or replaced phone. Only people with a login. */}
      {canManageBiometric && !isOwnRecord && employee.linkedUserId && (
        <div className="col-12 col-lg-6">
          <EmployeePasskeysCard employeeId={employee.id} employeeName={employee.firstName || employee.fullName} />
        </div>
      )}
      <ProfileSections employee={employee} isOwnRecord={isOwnRecord} canManage={hasPermission('EMPLOYEE_MANAGE')} />
      <div className="col-12">
        <CustomFieldsCard employeeId={employee.id} />
      </div>
    </div>
  );
}

function JobTab({ employee }) {
  return (
    <div className="row g-3">
      <div className="col-12 col-lg-6">
        <Card title="Job Details">
          <InfoRow label="Employee ID" value={employee.employeeCode} />
          <InfoRow icon={Briefcase} label="Job Title" value={employee.designationTitle} />
          <InfoRow label="Employment Type" value={EMPLOYMENT_TYPE_LABEL[employee.employmentType] || employee.employmentType} />
          <InfoRow icon={Calendar} label="Date of Joining" value={employee.dateOfJoining ? new Date(employee.dateOfJoining).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : null} />
          <InfoRow icon={Clock} label="Attendance ID" value={employee.biometricDeviceUserId} />
        </Card>
      </div>
      <div className="col-12 col-lg-6">
        <Card title="Organization">
          <InfoRow label="Department" value={employee.departmentName} />
          <InfoRow label="Team" value={employee.teamName} />
          <InfoRow icon={Users} label="Reports To" value={employee.reportingManagerName} />
        </Card>
      </div>
      {/* The office (and so the holiday calendar) is set in the Work location card; the home address is in the contact strip. */}
      <WorkLocationGratuityCards employee={employee} />
    </div>
  );
}

function HierarchyTab({ employee }) {
  return (
    <div className="row g-3">
      <div className="col-12 col-lg-6">
        <Card title="Reports To">
          {employee.reportingManagerId ? (
            <Link to={`/employees/${employee.reportingManagerId}`} className="d-flex align-items-center gap-2 text-decoration-none">
              <Avatar name={employee.reportingManagerName} size="md" />
              <div>
                <div style={{ fontWeight: 600, fontSize: 'var(--hz-text-sm)', color: 'var(--hz-text-primary)' }}>
                  {employee.reportingManagerName}
                </div>
                <div style={{ fontSize: 12, color: 'var(--hz-text-muted)' }}>{employee.reportingManagerDesignation}</div>
              </div>
            </Link>
          ) : (
            <EmptyState icon={Users} title="No manager set" description="This employee doesn't have a reporting manager assigned." />
          )}
        </Card>
      </div>
      <div className="col-12 col-lg-6">
        <Card title="Direct Reports" subtitle={`${employee.directReports?.length || 0} people`}>
          {employee.directReports?.length ? (
            <div className="d-flex flex-column gap-3">
              {employee.directReports.map((report) => (
                <Link key={report.id} to={`/employees/${report.id}`} className="d-flex align-items-center gap-2 text-decoration-none">
                  <Avatar name={report.fullName} size="sm" />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 'var(--hz-text-sm)', color: 'var(--hz-text-primary)' }}>{report.fullName}</div>
                    <div style={{ fontSize: 12, color: 'var(--hz-text-muted)' }}>{report.designationTitle || '—'}</div>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState icon={Users} title="No direct reports" />
          )}
        </Card>
      </div>
    </div>
  );
}

function AttendanceTab({ employee }) {
  const queryClient = useQueryClient();
  const { user, hasPermission } = useAuth();
  const canManageAttendance = hasPermission('ATTENDANCE_MANAGE');
  const isOwnRecord = !!user?.employeeId && String(user.employeeId) === String(employee.id);
  const [configurationForm, setConfigurationForm] = useState({
    attendanceMethodOverride: '',
    biometricDeviceId: '',
    biometricDeviceUserId: '',
  });
  const { data: records, isLoading, isError, refetch } = useQuery({
    queryKey: ['attendance-employee', String(employee.id)],
    queryFn: () => attendanceApi.byEmployee(employee.id),
  });
  const { data: sessions = [] } = useQuery({
    queryKey: ['attendance-employee-sessions', String(employee.id)],
    queryFn: () => attendanceApi.employeeSessions(employee.id),
  });
  const configuration = useQuery({
    queryKey: ['attendance-employee-configuration', String(employee.id)],
    queryFn: () => attendanceApi.employeeConfiguration(employee.id),
  });
  const devices = useQuery({
    queryKey: ['attendance-biometric-devices', String(employee.id)],
    queryFn: () => attendanceApi.biometricDevices(employee.id),
    enabled: canManageAttendance,
  });
  const saveConfiguration = useMutation({
    mutationFn: () => attendanceApi.updateEmployeeConfiguration(employee.id, {
      attendanceMethodOverride: configurationForm.attendanceMethodOverride || null,
      biometricDeviceId: configurationForm.biometricDeviceId ? Number(configurationForm.biometricDeviceId) : null,
      biometricDeviceUserId: configurationForm.biometricDeviceUserId || null,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['attendance-employee-configuration', String(employee.id)] });
    },
  });

  useEffect(() => {
    if (configuration.data) {
      setConfigurationForm({
        attendanceMethodOverride: configuration.data.attendanceMethodOverride || '',
        biometricDeviceId: configuration.data.biometricDeviceId ? String(configuration.data.biometricDeviceId) : '',
        biometricDeviceUserId: configuration.data.biometricDeviceUserId || '',
      });
    }
  }, [configuration.data]);

  return (
    <div className="d-flex flex-column gap-4">
    {isOwnRecord && (
      <div className="hz-dash__notice hz-profile-checkin-hint">
        <Clock size={16} aria-hidden="true" />
        <span>Need to check in or out, or request WFH? Use My Attendance.</span>
        <Link to="/my-attendance" className="btn btn-sm btn-primary">Open My Attendance</Link>
      </div>
    )}
    <Card title="Attendance configuration" subtitle="Effective policy and biometric enrollment">
      {configuration.isLoading && <SkeletonText lines={2} />}
      {configuration.isError && <ErrorState description="Couldn't load attendance configuration." onRetry={configuration.refetch} />}
      {!configuration.isLoading && !configuration.isError && (
        <div className="d-flex flex-column gap-3">
          <div className="d-flex align-items-center justify-content-between flex-wrap gap-2">
            <span><strong>Effective method</strong><small className="d-block text-muted-hz">{configuration.data.effectiveAttendanceMethod?.replaceAll('_', ' ')}</small></span>
            <Badge variant={configuration.data.biometricEnrolled ? 'success' : 'warning'} dot>
              {configuration.data.biometricEnrolled ? 'Biometric enrolled' : 'Biometric mapping required'}
            </Badge>
          </div>
          {canManageAttendance ? (
            <form className="row g-3 align-items-end" onSubmit={(event) => { event.preventDefault(); saveConfiguration.mutate(); }}>
              <div className="col-12 col-md-4">
                <label className="form-label" htmlFor="employee-attendance-method">Employee attendance method</label>
                <select id="employee-attendance-method" className="form-select" value={configurationForm.attendanceMethodOverride} onChange={(event) => setConfigurationForm({ ...configurationForm, attendanceMethodOverride: event.target.value })}>
                  <option value="">Use organization default</option>
                  <option value="HYBRID">Hybrid</option>
                  <option value="BIOMETRIC_ONLY">Biometric only</option>
                  <option value="WEB_APP_ONLY">Web / App only</option>
                </select>
              </div>
              <div className="col-12 col-md-4">
                <label className="form-label" htmlFor="employee-biometric-device">Biometric device</label>
                <select id="employee-biometric-device" className="form-select" value={configurationForm.biometricDeviceId} onChange={(event) => setConfigurationForm({ ...configurationForm, biometricDeviceId: event.target.value })}>
                  <option value="">No device assigned</option>
                  {(devices.data || []).map((device) => <option key={device.id} value={device.id}>{device.name}{device.online ? '' : ' · Offline'}</option>)}
                </select>
              </div>
              <div className="col-12 col-md-3">
                <label className="form-label" htmlFor="employee-biometric-id">Biometric user ID</label>
                <input id="employee-biometric-id" className="form-control" maxLength={30} value={configurationForm.biometricDeviceUserId} onChange={(event) => setConfigurationForm({ ...configurationForm, biometricDeviceUserId: event.target.value })} />
              </div>
              <div className="col-12 col-md-1">
                <Button type="submit" className="w-100" loading={saveConfiguration.isPending}>Save</Button>
              </div>
              {saveConfiguration.isError && <div className="col-12"><div className="alert alert-danger mb-0" role="alert">{saveConfiguration.error.response?.data?.message || 'Could not save attendance configuration.'}</div></div>}
              {devices.isError && <div className="col-12"><div className="alert alert-warning mb-0" role="status">Biometric device list is unavailable; check attendance/device permissions.</div></div>}
            </form>
          ) : (
            <p className="mb-0 text-muted-hz" style={{ fontSize: 13 }}>Your attendance method is managed by your organization.</p>
          )}
          {canManageAttendance && configuration.data.biometricDeviceName && (
            <small className="text-muted-hz">Assigned device: {configuration.data.biometricDeviceName} · Biometric ID: {configuration.data.biometricDeviceUserId || 'Not assigned'}</small>
          )}
        </div>
      )}
    </Card>

    <Card title="Attendance sessions" subtitle="Daily check-in and check-out details">
      {sessions.length === 0 ? (
        <EmptyState icon={Clock} title="No attendance sessions" description="Web/App check-ins and approved regularizations will appear here." />
      ) : (
        <div className="table-responsive">
          <table className="table mb-0 align-middle hz-table" aria-label="Employee attendance sessions">
            <thead><tr><th>Date</th><th>Work mode</th><th>Check in</th><th>Check out</th><th>Source</th><th>Status</th><th>Selfie</th></tr></thead>
            <tbody>{sessions.map((session) => (
              <tr key={session.id}>
                <td>{session.attendanceDate}</td>
                <td>{session.wfh ? 'WFH' : session.locationType || 'Office'}</td>
                <td>{session.checkInTime ? formatTimeIST(session.checkInTime) : '—'}</td>
                <td>{session.checkOutTime ? formatTimeIST(session.checkOutTime) : '—'}</td>
                <td>{session.source || '—'}</td>
                <td><Badge variant={session.status === 'CHECKED_OUT' ? 'success' : 'info'} dot={false}>{session.status}</Badge></td>
                <td><SelfieThumb session={session} label={session.attendanceDate} /></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </Card>

    <Card title="Punch history" bodyClassName="p-0">
      {isLoading && (
        <div className="p-4">
          <SkeletonText lines={5} />
        </div>
      )}
      {isError && <ErrorState description="Couldn't load attendance records." onRetry={refetch} />}
      {!isLoading && !isError && records?.length === 0 && (
        <EmptyState icon={Clock} title="No punches recorded" description="Attendance records from biometric devices will show up here." />
      )}
      {!isLoading && !isError && records?.length > 0 && (
        <div className="table-responsive">
        <table className="table mb-0 align-middle hz-table" aria-label="Employee attendance history">
          <thead>
            <tr style={{ fontSize: 'var(--hz-text-xs)', color: 'var(--hz-text-muted)', textTransform: 'uppercase' }}>
              <th className="ps-4">Date</th>
              <th>Time</th>
              <th>Type</th>
              <th>Source</th>
              <th>Verify Mode</th>
              <th className="pe-4">Device</th>
            </tr>
          </thead>
          <tbody>
            {records.map((r) => (
              <tr key={r.id}>
                <td className="ps-4" style={{ fontSize: 'var(--hz-text-sm)' }}>{formatDateIST(r.punchTime)}</td>
                <td style={{ fontSize: 'var(--hz-text-sm)', color: 'var(--hz-text-secondary)' }}>{formatTimeIST(r.punchTime)}</td>
                <td>
                  <Badge variant={r.punchType === 'IN' ? 'success' : r.punchType === 'OUT' ? 'danger' : 'neutral'}>{r.punchType}</Badge>
                </td>
                <td style={{ fontSize: 'var(--hz-text-sm)' }}>{r.source || 'BIOMETRIC'}</td>
                <td style={{ fontSize: 'var(--hz-text-sm)' }}>{r.verifyMode || '—'}</td>
                <td className="pe-4" style={{ fontSize: 'var(--hz-text-sm)' }}>{r.deviceName || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}
    </Card>
    </div>
  );
}

function DocumentsTab({ employee, canUploadOwnDocument, canReviewDocuments: canReview }) {
  const queryClient = useQueryClient();
  const [showAdd, setShowAdd] = useState(false);
  const [reviewingDocument, setReviewingDocument] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [documentSearch, setDocumentSearch] = useState('');

  const { data: documents, isLoading, isError, refetch } = useQuery({
    queryKey: ['employee-documents', String(employee.id)],
    queryFn: () => documentsApi.byEmployee(employee.id),
  });

  const remove = useMutation({
    mutationFn: documentsApi.remove,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['employee-documents', String(employee.id)] }),
  });

  const review = useMutation({
    mutationFn: ({ documentId, approved, reason }) => documentsApi.review(documentId, approved, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employee-documents', String(employee.id)] });
      setReviewingDocument(null);
      setRejectionReason('');
      setReviewError('');
    },
    onError: (error) => setReviewError(error.response?.data?.message || 'Could not update this document.'),
  });

  const visibleDocuments = (documents || []).filter((docItem) => {
    const searchValue = documentSearch.trim().toLowerCase();
    if (!searchValue) return true;
    return [DOCUMENT_TYPE_LABEL[docItem.documentType], docItem.documentNumber, docItem.notes]
      .filter(Boolean)
      .some((value) => value.toLowerCase().includes(searchValue));
  });
  function docStatusLabel(status) {
    switch ((status || '').toUpperCase()) {
      case 'PENDING_REVIEW': return 'Pending review';
      case 'APPROVED': return 'Approved';
      case 'REJECTED': return 'Rejected';
      case 'MISSING': return 'Missing';
      default: return 'Missing';
    }
  }

  async function downloadDocument(documentItem) {
    const response = await documentsApi.download(documentItem.id);
    const blob = new Blob([response.data], { type: response.headers['content-type'] || 'application/octet-stream' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = documentItem.originalFileName || 'document';
    link.click();
    window.URL.revokeObjectURL(url);
  }

  function submitReview(approved) {
    const reason = rejectionReason.trim();
    if (!approved && !reason) {
      setReviewError('A rejection reason is required.');
      return;
    }
    if (!reviewingDocument) return;
    setReviewError('');
    review.mutate({
      documentId: reviewingDocument.id,
      approved,
      reason: approved ? null : reason,
    });
  }

  return (
    <Card
      title="Documents"
      subtitle="ID proof, visas, certifications, and contracts on file"
      actions={
        canUploadOwnDocument ? (
          <Button size="sm" variant="secondary" icon={Plus} onClick={() => setShowAdd(true)}>
            Upload Document
          </Button>
        ) : null
      }
      bodyClassName="p-0"
    >
      {!isLoading && !isError && (
        <div className="hz-mandatory-documents" aria-label="Mandatory employee documents">
          <div className="hz-mandatory-documents__heading">
            <div>
              <strong>Mandatory documents</strong>
              <span>Required employee records</span>
            </div>
            <span className="hz-mandatory-documents__count">
              {MANDATORY_DOCUMENTS.filter((required) => documents?.some((employeeDocument) => employeeDocument.documentType === required.type && employeeDocument.status === 'APPROVED')).length}/{MANDATORY_DOCUMENTS.length} complete
            </span>
          </div>
          <div className="hz-mandatory-documents__grid">
            {MANDATORY_DOCUMENTS.map((required) => {
              const requiredDocument = documents?.find((item) => item.documentType === required.type);
              const requiredStatus = requiredDocument?.status?.toUpperCase();
              const isPending = requiredStatus === 'PENDING' || requiredStatus === 'UNDER_REVIEW' || requiredStatus === 'PENDING_REVIEW';
              const status = isPending ? 'Pending review' : requiredStatus === 'APPROVED' ? 'Approved' : requiredStatus === 'REJECTED' ? 'Rejected' : 'Missing';
              return (
                <div key={required.type} className={`hz-mandatory-document hz-mandatory-document--${isPending ? 'pending' : requiredDocument ? 'uploaded' : 'missing'}`}>
                  {requiredDocument ? <CheckCircle2 size={16} aria-hidden="true" /> : <AlertTriangle size={16} aria-hidden="true" />}
                  <span>
                    <strong>{required.label}</strong>
                    <small>{status}</small>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {!isLoading && !isError && documents?.length > 0 && (
        <div className="hz-profile-document-search">
          <Search size={16} aria-hidden="true" />
          <input type="search" value={documentSearch} onChange={(event) => setDocumentSearch(event.target.value)} placeholder="Search documents" aria-label="Search employee documents" />
        </div>
      )}
      {isLoading && (
        <div className="p-4">
          <SkeletonText lines={4} />
        </div>
      )}
      {isError && <ErrorState description="Couldn't load documents." onRetry={refetch} />}
      {!isLoading && !isError && documents?.length === 0 && (
        <EmptyState
          icon={FileText}
          title="No documents on file"
          description={canUploadOwnDocument
            ? 'Upload your mandatory documents or track visas, certifications, and contracts.'
            : 'Documents uploaded by this employee will appear here.'}
        />
      )}
      {!isLoading && !isError && documents?.length > 0 && visibleDocuments.length === 0 && (
        <EmptyState icon={Search} title="No documents found" description={`Nothing matches "${documentSearch}".`} />
      )}
      {!isLoading && !isError && visibleDocuments.length > 0 && (
        <div className="table-responsive">
        <table className="table mb-0 align-middle hz-table" aria-label="Employee documents">
          <thead>
            <tr style={{ fontSize: 'var(--hz-text-xs)', color: 'var(--hz-text-muted)', textTransform: 'uppercase' }}>
              <th className="ps-4">Type</th>
              <th>Number</th>
              <th>Issued</th>
              <th>Expires</th>
              <th className="pe-4 text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            {visibleDocuments.map((d) => {
              const expiry = getExpiryPresentation(d);
              const status = (d.status || '').toUpperCase();
              return (
                <tr key={d.id}>
                  <td className="ps-4" style={{ fontSize: 'var(--hz-text-sm)', fontWeight: 600 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <span>{DOCUMENT_TYPE_LABEL[d.documentType] || d.documentType}</span>
                      <small style={{ color: 'var(--hz-text-muted)' }}>{docStatusLabel(status)}</small>
                      {status === 'REJECTED' && d.rejectionReason && (
                        <small style={{ color: 'var(--hz-danger-600)' }}>Reason: {d.rejectionReason}</small>
                      )}
                    </div>
                  </td>
                  <td style={{ fontSize: 'var(--hz-text-sm)', color: 'var(--hz-text-secondary)' }}>{d.documentNumber || '—'}</td>
                  <td style={{ fontSize: 'var(--hz-text-sm)', color: 'var(--hz-text-secondary)' }}>
                    {d.issueDate ? new Date(d.issueDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}
                  </td>
                  <td style={{ fontSize: 'var(--hz-text-sm)' }}>
                    <span style={{ color: expiry.color, fontWeight: expiry.label ? 600 : 400 }}>
                      {expiry.date}
                      {expiry.label && (
                        <>
                          {' '}
                          <AlertTriangle size={12} style={{ marginBottom: 2 }} /> {expiry.label}
                        </>
                      )}
                    </span>
                  </td>
                  <td className="pe-4 text-end">
                    {d.s3ObjectKey && (
                      <button
                        type="button"
                        className="btn btn-sm btn-light border-0 me-2"
                        onClick={() => downloadDocument(d)}
                      >
                        Download
                      </button>
                    )}
                    {canReview && status === 'PENDING_REVIEW' && (
                      <button
                        type="button"
                        className="btn btn-sm btn-light border-0 me-2"
                        onClick={() => {
                          setReviewingDocument(d);
                          setRejectionReason('');
                          setReviewError('');
                        }}
                      >
                        Review
                      </button>
                    )}
                    {canReview && <button
                      className="btn btn-sm btn-light border-0"
                      style={{ color: 'var(--hz-danger-600)' }}
                      onClick={() => remove.mutate(d.id)}
                      disabled={remove.isPending}
                      aria-label={`Delete ${DOCUMENT_TYPE_LABEL[d.documentType] || d.documentType} record`}
                    >
                      <Trash2 size={14} />
                    </button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        </div>
      )}

      {showAdd && canUploadOwnDocument && <AddDocumentModal employeeId={employee.id} onClose={() => setShowAdd(false)} />}
      {reviewingDocument && canReview && (
        <Dialog open onClose={() => setReviewingDocument(null)} title="Review Employee Document" size="sm">
          <div className="d-flex flex-column gap-3">
            <div><strong>Employee:</strong> {employee.fullName}</div>
            <div><strong>Document:</strong> {DOCUMENT_TYPE_LABEL[reviewingDocument.documentType] || reviewingDocument.documentType}</div>
            <div><strong>Document number:</strong> {reviewingDocument.documentNumber || '—'}</div>
            <div><strong>Issue date:</strong> {reviewingDocument.issueDate ? new Date(`${reviewingDocument.issueDate}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</div>
            <div><strong>Expiry date:</strong> {getExpiryPresentation(reviewingDocument).date}</div>
            <div><strong>Status:</strong> {docStatusLabel(reviewingDocument.status)}</div>
            {reviewingDocument.s3ObjectKey && (
              <Button type="button" variant="secondary" icon={Download} onClick={() => downloadDocument(reviewingDocument)}>
                Download document
              </Button>
            )}
            <FormField
              as="textarea"
              label="Rejection reason (required to reject)"
              rows={3}
              value={rejectionReason}
              onChange={(value) => {
                setRejectionReason(value);
                if (reviewError) setReviewError('');
              }}
            />
            {reviewError && (
              <div role="alert" className="px-3 py-2" style={{ background: 'var(--hz-danger-50)', color: 'var(--hz-danger-600)', borderRadius: 8, fontSize: 13 }}>
                {reviewError}
              </div>
            )}
            <div className="d-flex justify-content-end gap-2">
              <Button type="button" variant="secondary" onClick={() => submitReview(false)} loading={review.isPending}>
                Reject
              </Button>
              <Button type="button" onClick={() => submitReview(true)} loading={review.isPending}>
                Approve
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </Card>
  );
}

function AddDocumentModal({ employeeId, onClose }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ documentType: 'ID_PROOF', documentNumber: '', issueDate: '', expiryDate: '', notes: '' });
  const [file, setFile] = useState(null);
  const [error, setError] = useState(null);
  const expiryNotApplicable = DOCUMENT_TYPE_METADATA[form.documentType]?.expiryApplicable === false;

  const create = useMutation({
    mutationFn: () => documentsApi.upload(employeeId, file, form),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employee-documents', String(employeeId)] });
      onClose();
    },
    onError: (err) => setError(err.response?.data?.message || 'Could not add this document.'),
  });

  function set(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  function setDocumentType(documentType) {
    setForm((currentForm) => ({
      ...currentForm,
      documentType,
      expiryDate: DOCUMENT_TYPE_METADATA[documentType]?.expiryApplicable === false ? '' : currentForm.expiryDate,
    }));
  }

  function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    if (!file) {
      setError('Please attach a document file.');
      return;
    }
    create.mutate();
  }

  return (
    <Dialog open onClose={onClose} title="Upload Document" size="sm">
      <form onSubmit={handleSubmit}>
        {error && (
          <div className="mb-3 px-3 py-2" style={{ background: 'var(--hz-danger-50)', color: 'var(--hz-danger-600)', borderRadius: 8, fontSize: 13 }}>
            {error}
          </div>
        )}

        <FormField as="select" label="Document Type" required value={form.documentType} onChange={setDocumentType}>
          {Object.entries(DOCUMENT_TYPE_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </FormField>

        <div className="mb-3">
          <label className="form-label">Document File</label>
          <input
            className="form-control"
            type="file"
            onChange={(event) => setFile(event.target.files?.[0] || null)}
            accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.txt,application/pdf,image/jpeg,image/png,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
          />
        </div>

        <FormField label="Document Number (optional)" value={form.documentNumber} onChange={(v) => set('documentNumber', v)} />

        <div className="row g-3 mb-3">
          <FormField col={expiryNotApplicable ? 12 : 6} label="Issue Date (optional)" type="date" value={form.issueDate} onChange={(v) => set('issueDate', v)} />
          {!expiryNotApplicable && (
            <FormField col={6} label="Expiry Date" type="date" required value={form.expiryDate} onChange={(v) => set('expiryDate', v)} />
          )}
        </div>

        <FormField as="textarea" label="Notes (optional)" rows={2} value={form.notes} onChange={(v) => set('notes', v)} />

        <div className="d-flex justify-content-end gap-2 mt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={create.isPending}>
            Add Document
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function LeaveTab({ employee, onApplyLeave }) {
  const year = new Date().getFullYear();
  const { user } = useAuth();
  // Your own full leave page is My Leave; HR viewing a colleague goes to Leave Management.
  const historyLink = user?.employeeId && String(user.employeeId) === String(employee.id) ? '/my-leave#leave-history' : '/leave';
  const { data: balances, isLoading: balancesLoading } = useQuery({
    queryKey: ['leave-balance', String(employee.id), year],
    queryFn: () => leaveRequestsApi.balance(employee.id, year),
  });
  const { data: requests, isLoading: requestsLoading } = useQuery({
    queryKey: ['leave-requests-employee', String(employee.id)],
    queryFn: () => leaveRequestsApi.byEmployee(employee.id),
  });

  const leaveBalances = Array.isArray(balances) ? balances : [];
  const totalAvailable = leaveBalances.reduce((total, balance) => total + (Number(balance.remainingDays) || 0), 0);
  const pendingByType = (requests || []).reduce((accumulator, request) => {
    if (!request || request.status !== 'PENDING') return accumulator;
    const key = request.leaveTypeName || 'Leave';
    accumulator[key] = (accumulator[key] || 0) + (Number(request.days) || 0);
    return accumulator;
  }, {});

  return (
    <div className="row g-3">
      {/* Summary on the left, one card per leave type filling the rest of the row. */}
      <div className="col-12">
        <section className="hz-leave-summary" aria-label="Leave balance">
          <div className="hz-leave-summary__total">
            <span className="hz-leave-summary__eyebrow">Total available</span>
            <div className="hz-leave-summary__number">
              <strong>{formatLeaveNumber(totalAvailable)}</strong>
              <span>days</span>
            </div>
            <p>{leaveBalances.length ? `Across ${leaveBalances.length} leave type${leaveBalances.length === 1 ? '' : 's'} in ${year}` : 'No leave balances available'}</p>
            <div className="hz-leave-summary__actions">
              <Button size="sm" icon={Plus} onClick={onApplyLeave}>Request leave</Button>
              <Link to={historyLink} className="btn btn-sm btn-outline-secondary">View history</Link>
            </div>
          </div>

          {balancesLoading ? (
            <div className="hz-leave-summary__types" aria-label="Loading leave balances">
              {[1, 2, 3].map((item) => <div className="hz-leave-type hz-leave-type--loading" key={item}><SkeletonText lines={3} /></div>)}
            </div>
          ) : leaveBalances.length ? (
            <ul className="hz-leave-summary__types" aria-label="Leave balances by type">
              {leaveBalances.map((balance, index) => {
                const available = Number(balance.remainingDays) || 0;
                const used = Number(balance.usedDays) || 0;
                const pending = pendingByType[balance.leaveTypeName] || 0;
                const total = (Number(balance.allocatedDays) || 0) + (Number(balance.carriedForwardDays) || 0);
                const percentage = total > 0 ? Math.min(100, Math.max(0, (available / total) * 100)) : 0;
                const accent = categoricalColor(index);
                const code = getLeaveCode(balance.leaveTypeName);

                return (
                  <li key={balance.leaveTypeId || `${balance.leaveTypeName}-${index}`} className="hz-leave-type" style={{ '--hz-leave-accent': accent }}
                    aria-label={`${balance.leaveTypeName}: ${formatLeaveNumber(available)} of ${formatLeaveNumber(total)} days available, ${formatLeaveNumber(used)} used, ${formatLeaveNumber(pending)} pending.`}>
                    <div className="hz-leave-type__head">
                      <span className="hz-leave-type__code">{code}</span>
                      <span className="hz-leave-type__name">{balance.leaveTypeName}</span>
                    </div>
                    <div className="hz-leave-type__value">
                      <strong>{formatLeaveNumber(available)}</strong>
                      <span>of {formatLeaveNumber(total)} days left</span>
                    </div>
                    <div className="hz-leave-type__bar" aria-hidden="true"><span style={{ width: `${percentage}%` }} /></div>
                    <div className="hz-leave-type__foot">
                      <span>Used <b>{formatLeaveNumber(used)}</b></span>
                      <span>Pending <b>{formatLeaveNumber(pending)}</b></span>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="hz-leave-summary__empty">
              <EmptyState icon={CalendarDays} title="No leave balances available" description="No leave data is available for this employee yet." />
            </div>
          )}
        </section>
      </div>

      <div className="col-12">
        <Card title="Request History">
          {requestsLoading && <SkeletonText lines={4} />}
          {!requestsLoading && requests?.length === 0 && (
            <EmptyState icon={CalendarDays} title="No leave requests yet" />
          )}
          {!requestsLoading && requests?.length > 0 && (
            <div className="d-flex flex-column gap-3">
              {requests.map((r) => {
                const meta = leaveStatusMeta(r.status);
                return (
                  <div key={r.id} className="d-flex align-items-center justify-content-between">
                    <div>
                      <div style={{ fontSize: 'var(--hz-text-sm)', fontWeight: 600 }}>{r.leaveTypeName}</div>
                      <div style={{ fontSize: 12, color: 'var(--hz-text-muted)' }}>
                        {new Date(r.startDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} – {new Date(r.endDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} · {formatLeaveDuration(r)}
                      </div>
                    </div>
                    <Badge variant={meta.variant} dot>
                      {meta.label}
                    </Badge>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
      {/* Accrual as of today, balance ledger, comp-off and encashment (leave policies). */}
      <div className="col-12">
        <LeaveSelfServicePanel employeeId={employee.id} />
      </div>
    </div>
  );
}


function getLeaveCode(name = '') {
  const words = name.split(/\s+/).filter(Boolean);
  if (!words.length) return 'LV';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return words.slice(0, 2).map((word) => word[0]).join('').toUpperCase();
}

function formatLeaveNumber(value) {
  const number = Number(value) || 0;
  if (Number.isInteger(number)) return String(number);
  return String(Number(number.toFixed(2)));
}

function InfoRow({ icon: Icon, label, value }) {
  return (
    // Fixed icon slot and label column, so values line up whether or not a row has an icon.
    <div className="py-2" style={{ display: 'grid', gridTemplateColumns: '16px minmax(110px, 38%) minmax(0, 1fr)', alignItems: 'center', columnGap: 8, borderBottom: '1px solid var(--hz-border)' }}>
      <span aria-hidden="true" style={{ display: 'inline-flex' }}>{Icon && <Icon size={15} style={{ color: 'var(--hz-text-muted)' }} />}</span>
      <span style={{ fontSize: 'var(--hz-text-sm)', fontWeight: 500, color: 'var(--hz-text-muted)' }}>{label}</span>
      <span style={{ fontSize: 'var(--hz-text-base)', fontWeight: 600, color: 'var(--hz-text-primary)', fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>{value || '—'}</span>
    </div>
  );
}
