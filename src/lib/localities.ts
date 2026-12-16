const stateNames: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California',
  CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia',
  FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois',
  IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana',
  ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota',
  MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada',
  NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York',
  NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon',
  PA: 'Pennsylvania', PR: 'Puerto Rico', RI: 'Rhode Island', SC: 'South Carolina',
  SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont',
  VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
};

export type AtlasArea = { id: string; name: string; inSample: boolean; footnote: string };

// The atlas names the Census metro. Its state suffix can contain several codes.
export function groupLocalities(areas: AtlasArea[]) {
  const groups = new Map<string, AtlasArea[]>();
  for (const area of areas) {
    const suffix = /,\s*([A-Z]{2}(?:-[A-Z]{2})*)$/.exec(area.name.trim())?.[1];
    if (!suffix) throw new Error(`Missing metro state codes for ${area.id}: ${area.name}`);
    for (const code of new Set(suffix.split('-'))) {
      if (!stateNames[code]) throw new Error(`Unknown state code ${code} for ${area.id}`);
      const members = groups.get(code) ?? [];
      members.push(area);
      groups.set(code, members);
    }
  }
  return Array.from(groups, ([code, members]) => ({
    code,
    name: stateNames[code]!,
    areas: members.sort((a, b) => a.name.localeCompare(b.name, 'en')),
  })).sort((a, b) => a.name.localeCompare(b.name, 'en'));
}
