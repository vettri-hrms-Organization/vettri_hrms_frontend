// Writes every Vettri page (label, path, section, permissions) to the backend so Ask Vettri can point people to
// real pages. Run after changing the menu:  node scripts/export-help-index.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { NAV_SECTIONS, NAV_INDEX } from '../src/components/layout/navConfig.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, '../../Vettri_HRMS_Backend/src/main/resources/assistant/vettri-help-index.json');
const sectionDescriptions = Object.fromEntries(NAV_SECTIONS.map((s) => [s.label, s.description || '']));

const seen = new Set();
const pages = NAV_INDEX
  .filter((item) => item.to && item.label && !item.to.startsWith('/settings/platform'))
  .filter((item) => {
    const key = `${item.label}|${item.to}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  })
  .map((item) => ({
    label: item.label,
    path: item.to,
    section: item.section || '',
    sectionDescription: sectionDescriptions[item.section] || '',
    permissions: item.permissionsAny || (item.permission ? [item.permission] : []),
    roles: item.roles || (item.role ? [item.role] : []),
  }));

writeFileSync(out, `${JSON.stringify({ generatedFrom: 'Vettri_HRMS_Frontend/src/components/layout/navConfig.js', pages }, null, 2)}\n`);
console.log(`Wrote ${pages.length} pages to ${out}`);
