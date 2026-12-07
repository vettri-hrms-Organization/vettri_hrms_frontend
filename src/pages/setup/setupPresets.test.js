import test from 'node:test';
import assert from 'node:assert/strict';
import {
  departmentCode, industryKey, missingNames, recommendedDepartments, recommendedDesignations, recommendedHolidays, temporaryPassword,
} from './setupPresets.js';

test('industry text from signup maps to a preset, unknown falls back to general', () => {
  assert.equal(industryKey('IT / Software'), 'technology');
  assert.equal(industryKey('Textile manufacturing'), 'manufacturing');
  assert.equal(industryKey('Hospital'), 'healthcare');
  assert.equal(industryKey(''), 'general');
  assert.equal(industryKey('Something else'), 'general');
});

test('recommended departments always include HR and have no duplicates', () => {
  const depts = recommendedDepartments('Software');
  assert.ok(depts.includes('Human Resources'));
  assert.ok(depts.includes('Engineering'));
  assert.equal(new Set(depts.map((d) => d.toLowerCase())).size, depts.length);
});

test('larger companies get a deeper designation ladder', () => {
  assert.ok(recommendedDesignations('Retail', '1-10').includes('Founder / Director'));
  assert.ok(recommendedDesignations('Retail', '201-500').includes('General Manager'));
  assert.ok(recommendedDesignations('Software', '11-50').includes('Software Engineer'));
});

test('fixed-date national holidays use the requested year', () => {
  const holidays = recommendedHolidays(2027);
  assert.ok(holidays.some((h) => h.name === 'Republic Day' && h.date === '2027-01-26'));
  assert.ok(holidays.some((h) => h.name === 'Independence Day' && h.date === '2027-08-15'));
  assert.ok(holidays.every((h) => h.date.startsWith('2027-')));
});

test('department codes are short and unique', () => {
  const taken = new Set(['HR']);
  assert.equal(departmentCode('Human Resources', taken), 'HR2');
  assert.equal(departmentCode('Finance & Accounts', taken), 'FA');
  assert.equal(departmentCode('Sales', taken), 'SALE');
  assert.equal(departmentCode('Sales', taken), 'SALE2');
});

test('missingNames ignores case and duplicates', () => {
  assert.deepEqual(missingNames(['Sales', 'sales', 'HR', 'Ops'], ['hr']), ['Sales', 'Ops']);
});

test('temporary passwords meet the 8+ character rule', () => {
  const password = temporaryPassword();
  assert.ok(password.length >= 12);
  assert.match(password, /\d/);
  assert.match(password, /[A-Za-z]/);
});
