import * as P from './data/parts.ts';
import { SWITCHES } from './data/switches.ts';

export interface Build {
  case: string; caseColor: string; weight: string; mount: string; plate: string; switch: string;
  capMat: string; profile: string; thick: string; capColor: string;
  caseFoam: string; plateFoam: string; peFoam: string; pads: string;
  tape: string; lube: string; films: string; stabs: string; forceBreak: string; desk: string;
}
export type Field = keyof Build;

/** Order is the share-link order. Only ever append, so old links keep working. */
export const FIELDS: { key: Field; label: string; options: { id: string; name: string; note?: string }[] }[] = [
  { key: 'case', label: 'Case', options: P.CASES },
  { key: 'caseColor', label: 'Case color', options: [0, 1, 2, 3, 4].map(i => ({ id: String(i), name: `Color ${i + 1}` })) },
  { key: 'weight', label: 'Weight', options: P.WEIGHTS },
  { key: 'mount', label: 'Mount', options: P.MOUNTS },
  { key: 'plate', label: 'Plate', options: P.PLATES },
  { key: 'switch', label: 'Switch', options: SWITCHES },
  { key: 'capMat', label: 'Keycap plastic', options: P.CAP_MATS },
  { key: 'profile', label: 'Keycap profile', options: P.PROFILES },
  { key: 'thick', label: 'Keycap thickness', options: P.THICKNESS },
  { key: 'capColor', label: 'Keycap colors', options: P.CAP_COLORS },
  { key: 'caseFoam', label: 'Case foam', options: P.CASE_FOAMS },
  { key: 'plateFoam', label: 'Plate foam', options: P.PLATE_FOAMS },
  { key: 'peFoam', label: 'PE foam', options: P.PE_FOAMS },
  { key: 'pads', label: 'Switch pads', options: P.PADS },
  { key: 'tape', label: 'Tape mod', options: P.TAPES },
  { key: 'lube', label: 'Lube', options: P.LUBE },
  { key: 'films', label: 'Switch films', options: P.FILMS },
  { key: 'stabs', label: 'Stabilizers', options: P.STABS },
  { key: 'forceBreak', label: 'Force break mod', options: P.FORCE_BREAK },
  { key: 'desk', label: 'Desk', options: P.DESKS },
];
export const FIELD = Object.fromEntries(FIELDS.map(f => [f.key, f])) as Record<Field, (typeof FIELDS)[number]>;

export const STOCK: Build = {
  case: 'abs', caseColor: '0', weight: 'none', mount: 'tray', plate: 'steel', switch: 'mxred', capMat: 'abs', profile: 'oem', thick: 'thin', capColor: 'ink',
  caseFoam: 'none', plateFoam: 'none', peFoam: 'none', pads: 'none', tape: '0', lube: '0', films: '0', stabs: 'rattly', forceBreak: '0', desk: 'bare',
};

export const PRESETS: { id: string; name: string; blurb: string; build: Build }[] = [
  { id: 'creamy', name: 'Creamy', blurb: 'Lubed Milky Yellows, POM plate, full foam. Soft and rounded.', build: { ...STOCK, case: 'alu', caseColor: '4', weight: 'brass', mount: 'gasket', plate: 'pom', switch: 'gatyellow', capMat: 'pbt', profile: 'cherry', thick: 'thick', capColor: 'clay', caseFoam: 'poron', plateFoam: 'poron', peFoam: 'pe', pads: 'poron', tape: '1', lube: '1', films: '1', stabs: 'tuned', forceBreak: '1', desk: 'mat' } },
  { id: 'thocky', name: 'Thocky', blurb: 'Polycarbonate case and plate, thick PBT. Deep.', build: { ...STOCK, case: 'pc', caseColor: '1', weight: 'brass', mount: 'gasket', plate: 'pc', switch: 'u4t', capMat: 'pbt', profile: 'mt3', thick: 'thick', capColor: 'dusk', caseFoam: 'silicone', tape: '2', lube: '1', films: '1', stabs: 'tuned', desk: 'mat' } },
  { id: 'clacky', name: 'Clacky', blurb: 'Aluminum, carbon plate, thin ABS. Sharp and quick.', build: { ...STOCK, case: 'alu', caseColor: '1', weight: 'steel', mount: 'top', plate: 'cf', switch: 'akkoyellow', capMat: 'abs', profile: 'cherry', thick: 'thin', capColor: 'chalk', lube: '1', stabs: 'tuned', forceBreak: '1', desk: 'mat' } },
  { id: 'marbly', name: 'Marbly', blurb: 'PE sheet and FR4 under light linears. Poppy.', build: { ...STOCK, case: 'alu', caseColor: '3', weight: 'steel', mount: 'gasket', plate: 'fr4', switch: 'macchiato', capMat: 'pbt', profile: 'cherry', thick: 'thick', capColor: 'moss', caseFoam: 'eva', peFoam: 'pe', pads: 'pe', tape: '1', lube: '1', films: '0', stabs: 'tuned', forceBreak: '1', desk: 'mat' } },
  { id: 'stock', name: 'Stock', blurb: 'Plastic tray-mount prebuilt, nothing done to it.', build: STOCK },
  { id: 'warm', name: 'Woody', blurb: 'Walnut case, brass plate, heavy linears.', build: { ...STOCK, case: 'walnut', weight: 'brass', mount: 'top', plate: 'brass', switch: 'mxblack', capMat: 'pbt', profile: 'sa', thick: 'thick', capColor: 'chalk', caseFoam: 'eva', lube: '1', films: '1', stabs: 'tuned', desk: 'mat' } },
];

const VERSION = '1';
/** A share code is the version, then one short id per field in FIELDS order: "1.alu.0.brass…" */
export const encode = (b: Build) => [VERSION, ...FIELDS.map(f => b[f.key])].join('.');
export function decode(code: string): Build | null {
  const [v, ...ids] = code.split('.');
  if (v !== VERSION || !ids.length) return null;
  const b = { ...STOCK };
  FIELDS.forEach((f, i) => { if (f.options.some(o => o.id === ids[i])) b[f.key] = ids[i]; });
  return b;
}
export function randomBuild(rnd: () => number = Math.random): Build {
  const b = { ...STOCK };
  for (const f of FIELDS) b[f.key] = f.options[Math.floor(rnd() * f.options.length)].id;
  return b;
}
export const find = <T extends { id: string }>(list: T[], id: string): T => list.find(o => o.id === id) ?? list[0];
