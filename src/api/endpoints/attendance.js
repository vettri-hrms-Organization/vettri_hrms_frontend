import { axiosClient, API_BASE_URL } from '../axiosClient';
import { tokenStorage } from '../../auth/tokenStorage';

export const attendanceApi = {
  byDate: (date) => axiosClient.get('/api/attendance', { params: date ? { date } : {} }).then((res) => res.data),
  byEmployee: (employeeId) => axiosClient.get(`/api/attendance/employee/${employeeId}`).then((res) => res.data),
  unmapped: () => axiosClient.get('/api/attendance/unmapped').then((res) => res.data),
  exceptions: (date) => axiosClient.get('/api/attendance/exceptions', { params: date ? { date } : {} }).then((res) => res.data),
  checkIn: (payload) => axiosClient.post('/api/attendance/check-in', payload).then((res) => res.data),
  checkOut: (payload) => axiosClient.post('/api/attendance/check-out', payload).then((res) => res.data),
  today: () => axiosClient.get('/api/attendance/today').then((res) => res.data),
  myHistory: (from, to) => axiosClient.get('/api/attendance/me/history', { params: { from, to } }).then((res) => res.data),
  context: () => axiosClient.get('/api/attendance/policy/context').then((res) => res.data),
  policy: () => axiosClient.get('/api/attendance/policy').then((res) => res.data),
  updatePolicy: (payload) => axiosClient.put('/api/attendance/policy', payload).then((res) => res.data),
  workingWeek: () => axiosClient.get('/api/attendance/policy/working-week').then((res) => res.data),
  updateWorkingWeek: (weeklyOffDays) => axiosClient.put('/api/attendance/policy/working-week', { weeklyOffDays }).then((res) => res.data),
  downloadMonthlyMuster: (year, month) => axiosClient
    .get('/api/attendance/muster/export', { params: { year, month }, responseType: 'blob' })
    .then((res) => {
      const url = URL.createObjectURL(res.data); const anchor = document.createElement('a');
      anchor.href = url; anchor.download = `attendance-muster-${year}-${String(month).padStart(2, '0')}.xlsx`; anchor.click(); URL.revokeObjectURL(url);
    }),
  employeeConfiguration: (employeeId) => axiosClient.get(`/api/attendance/employee/${employeeId}/configuration`).then((res) => res.data),
  updateEmployeeConfiguration: (employeeId, payload) => axiosClient.put(`/api/attendance/employee/${employeeId}/configuration`, payload).then((res) => res.data),
  biometricDevices: (employeeId) => axiosClient.get(`/api/attendance/employee/${employeeId}/biometric-devices`).then((res) => res.data),
  employeeSessions: (employeeId) => axiosClient.get(`/api/attendance/employee/${employeeId}/sessions`).then((res) => res.data),
  // Check-in selfie (JPEG/PNG blob). Needs the Authorization header, so it is fetched via axios, not <img src>.
  sessionSelfie: (sessionId) => axiosClient.get(`/api/attendance/sessions/${sessionId}/selfie`, { responseType: 'blob' }).then((res) => res.data),
  officeLocations: () => axiosClient.get('/api/attendance/office-locations').then((res) => res.data),
  createOfficeLocation: (payload) => axiosClient.post('/api/attendance/office-locations', payload).then((res) => res.data),
    updateOfficeLocation: (id, payload) => axiosClient.put(`/api/attendance/office-locations/${id}`, payload).then((res) => res.data),
  setOfficeLocationStatus: (id, active) => axiosClient.patch(`/api/attendance/office-locations/${id}/status`, null, { params: { active } }).then((res) => res.data),
    searchOfficeLocations: (query, signal) => axiosClient.get('/api/attendance/geocoding/search', { params: { query }, signal }).then((res) => res.data),
    reverseGeocode: (latitude, longitude, signal) => axiosClient.get('/api/attendance/geocoding/reverse', { params: { latitude, longitude }, signal }).then((res) => res.data),
  team: (date) => axiosClient.get('/api/attendance/team', { params: date ? { date } : {} }).then((res) => res.data),
  myWfh: () => axiosClient.get('/api/attendance/wfh/my').then((res) => res.data),
  teamWfh: () => axiosClient.get('/api/attendance/wfh/team').then((res) => res.data),
  requestWfh: (payload) => axiosClient.post('/api/attendance/wfh/request', payload).then((res) => res.data),
  approveWfh: (id, note) => axiosClient.patch(`/api/attendance/wfh/${id}/approve`, null, { params: note ? { note } : {} }).then((res) => res.data),
  rejectWfh: (id, note) => axiosClient.patch(`/api/attendance/wfh/${id}/reject`, null, { params: note ? { note } : {} }).then((res) => res.data),
  myRegularizations: () => axiosClient.get('/api/attendance/regularizations/mine').then((res) => res.data),
  pendingRegularizations: () => axiosClient.get('/api/attendance/regularizations/pending').then((res) => res.data),
  requestRegularization: (payload) => axiosClient.post('/api/attendance/regularizations', payload).then((res) => res.data),
  reviewRegularization: (id, approved, note) => axiosClient.patch(`/api/attendance/regularizations/${id}/review`, { approved, note }).then((res) => res.data),
  // EventSource can't set an Authorization header, so the access token
  // rides along as a query param for this one connection - see the
  // matching comment in JwtAuthenticationFilter on the backend.
  streamUrl: () => `${API_BASE_URL}/api/attendance/stream?token=${encodeURIComponent(tokenStorage.getAccessToken() || '')}`,
};

export const workSessionApi = {
  start: (workingMode = 'OFFICE') => axiosClient.post('/api/worksession/start', { workingMode }).then((res) => res.data),
  stop: () => axiosClient.post('/api/worksession/stop').then((res) => res.data),
};

export const devicesApi = {
  list: () => axiosClient.get('/api/devices').then((res) => res.data),
  register: (payload) => axiosClient.post('/api/devices', payload).then((res) => res.data),
  rename: (id, deviceName) => axiosClient.patch(`/api/devices/${id}/rename`, { deviceName }).then((res) => res.data),
};

/** Phone fingerprint / face unlock ("passkey") for verified check-in. See utils/passkey.js. */
export const passkeysApi = {
  status: () => axiosClient.get('/api/attendance/passkeys/status').then((res) => res.data),
  registerOptions: () => axiosClient.post('/api/attendance/passkeys/register/options').then((res) => res.data),
  register: (payload) => axiosClient.post('/api/attendance/passkeys/register', payload).then((res) => res.data),
  remove: (id) => axiosClient.delete(`/api/attendance/passkeys/${id}`),
  checkInOptions: () => axiosClient.post('/api/attendance/passkeys/check-in/options', null, { _skipOfflineQueue: true }).then((res) => res.data),
  employeeDevices: (employeeId) => axiosClient.get(`/api/attendance/passkeys/employee/${employeeId}`).then((res) => res.data),
  removeEmployeeDevice: (employeeId, id) => axiosClient.delete(`/api/attendance/passkeys/employee/${employeeId}/${id}`),
  currentNetwork: () => axiosClient.get('/api/attendance/passkeys/network').then((res) => res.data),
};

/** Company policy for fingerprint / face sign-in (OPTIONAL | REQUIRED_ADMINS); admins only. */
passkeysApi.signInPolicy = () => axiosClient.get('/api/attendance/passkeys/policy').then((res) => res.data);
passkeysApi.updateSignInPolicy = (policy) => axiosClient.put('/api/attendance/passkeys/policy', { policy }).then((res) => res.data);
