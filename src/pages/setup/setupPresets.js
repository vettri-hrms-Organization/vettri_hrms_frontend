// "Use recommended" values for the Setup Assistant. Pure data + helpers so they can be unit-tested.
// Industry keys follow the signup form's free-text industry; anything unknown falls back to GENERAL.

const COMMON_DEPARTMENTS = ['Management', 'Human Resources', 'Finance & Accounts', 'Operations'];

const INDUSTRY_DEPARTMENTS = {
  technology: ['Engineering', 'Product', 'Quality Assurance', 'Sales', 'Customer Success'],
  manufacturing: ['Production', 'Quality Control', 'Maintenance', 'Stores & Purchase', 'Sales'],
  retail: ['Store Operations', 'Sales', 'Inventory', 'Marketing', 'Customer Service'],
  healthcare: ['Medical', 'Nursing', 'Front Office', 'Pharmacy', 'Administration'],
  education: ['Academics', 'Administration', 'Admissions', 'Student Services'],
  services: ['Sales', 'Client Services', 'Marketing', 'Administration'],
  logistics: ['Fleet', 'Warehouse', 'Dispatch', 'Sales', 'Customer Service'],
  construction: ['Projects', 'Site Engineering', 'Procurement', 'Safety', 'Sales'],
  general: ['Sales', 'Marketing', 'Administration', 'Customer Service'],
};

const INDUSTRY_MATCHERS = [
  ['technology', /tech|software|it\b|saas|digital|internet/i],
  ['manufacturing', /manufactur|factory|industrial|production|textile|automobile/i],
  ['retail', /retail|shop|store|e-?commerce|fmcg/i],
  ['healthcare', /health|hospital|clinic|pharma|medical/i],
  ['education', /educat|school|college|training|academy/i],
  ['logistics', /logistic|transport|supply|courier|warehouse/i],
  ['construction', /construct|real estate|infra|builder/i],
  ['services', /service|consult|agency|finance|bank|insurance|bpo/i],
];

export function industryKey(industry) {
  const text = String(industry || '');
  const match = INDUSTRY_MATCHERS.find(([, pattern]) => pattern.test(text));
  return match ? match[0] : 'general';
}

export function recommendedDepartments(industry) {
  return unique([...COMMON_DEPARTMENTS, ...INDUSTRY_DEPARTMENTS[industryKey(industry)]]);
}

const SMALL_DESIGNATIONS = ['Founder / Director', 'Manager', 'Team Lead', 'Executive', 'Associate', 'Intern'];
const LARGE_DESIGNATIONS = ['Director', 'General Manager', 'Senior Manager', 'Manager', 'Assistant Manager', 'Team Lead', 'Senior Executive', 'Executive', 'Associate', 'Trainee'];

/** companySize is the signup value, e.g. "1-10", "51-200", "500+". */
export function recommendedDesignations(industry, companySize) {
  const firstNumber = Number(String(companySize || '').match(/\d+/)?.[0] || 0);
  const base = firstNumber >= 51 ? LARGE_DESIGNATIONS : SMALL_DESIGNATIONS;
  const extra = industryKey(industry) === 'technology' ? ['Software Engineer', 'Senior Software Engineer'] : [];
  return unique([...base, ...extra]);
}

/** National holidays that fall on the same date every year. Festivals move each year, so admins add those themselves. */
export function recommendedHolidays(year) {
  return [
    { name: 'New Year\'s Day', date: `${year}-01-01`, optional: true },
    { name: 'Republic Day', date: `${year}-01-26` },
    { name: 'May Day', date: `${year}-05-01`, optional: true },
    { name: 'Independence Day', date: `${year}-08-15` },
    { name: 'Gandhi Jayanti', date: `${year}-10-02` },
    { name: 'Christmas', date: `${year}-12-25` },
  ];
}

export const RECOMMENDED_SHIFT = { name: 'General Shift', code: 'GEN', startTime: '09:30', endTime: '18:30', breakMinutes: 60, graceInMinutes: 15 };

export const WEEK_DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];

export const WEEKLY_OFF_PRESETS = [
  { key: 'sun', label: 'Sunday only', days: ['SUNDAY'] },
  { key: 'sat-sun', label: 'Saturday & Sunday', days: ['SATURDAY', 'SUNDAY'] },
  { key: 'alt-sat', label: 'Sunday + 2nd & 4th Saturday', days: ['SUNDAY', 'SATURDAY#2', 'SATURDAY#4'] },
];

/** Short unique department code from its name: "Human Resources" -> "HR", clashes get a number. */
export function departmentCode(name, taken = new Set()) {
  const words = String(name).toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  let base = words.length > 1 ? words.map((w) => w[0]).join('').slice(0, 5) : (words[0] || 'DEPT').slice(0, 4);
  if (base.length < 2) base = (words.join('') || 'DEPT').slice(0, 4);
  let code = base;
  for (let i = 2; taken.has(code); i += 1) code = `${base}${i}`;
  taken.add(code);
  return code;
}

/** Names from `wanted` that are not already in `existing` (case-insensitive). */
export function missingNames(wanted, existing) {
  const have = new Set(existing.map((n) => String(n).trim().toLowerCase()));
  return unique(wanted).filter((n) => !have.has(n.trim().toLowerCase()));
}

/** A readable temporary password: letters, digits and a symbol, at least 12 characters. */
export function temporaryPassword(random = Math.random) {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const pick = (set, n) => Array.from({ length: n }, () => set[Math.floor(random() * set.length)]).join('');
  return `${pick(letters, 4)}-${pick(digits, 4)}-${pick(letters, 4)}!`;
}

function unique(list) {
  const seen = new Set();
  return list.filter((item) => {
    const key = String(item).trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
