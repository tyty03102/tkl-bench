/**
 * Parts lists. Everything the app knows about a part lives here: the interface, the 3D board and the
 * sound model all read these tables, so adding a part means adding a row.
 *
 * Material numbers are handbook values. E = stiffness (GPa), rho = density (kg/m3),
 * loss = how quickly the material itself eats vibration (0.001 rings like a bell, 0.1 is dead).
 */
export interface Option { id: string; name: string; note: string }

export interface CasePart extends Option {
  E: number; rho: number; loss: number; wall: number; // wall and floor thickness, mm
  metal: boolean; body: number; // body: how strongly the shell radiates low notes
  look: 'metal' | 'frost' | 'clear' | 'plastic' | 'wood'; colors: string[];
}
export const CASES: CasePart[] = [
  { id: 'alu', name: 'Aluminum', note: 'Dense and stiff. Clean, with a faint metal ring if nothing damps it.', E: 69, rho: 2700, loss: .004, wall: 5, metal: true, body: .8, look: 'metal', colors: ['#3b4654', '#b9bec4', '#7a2f3a', '#2f5d57', '#d8c9ae'] },
  { id: 'pc', name: 'Polycarbonate', note: 'Soft and lossy. Deep, round, a little muted.', E: 2.4, rho: 1200, loss: .05, wall: 6, metal: false, body: 1.12, look: 'frost', colors: ['#dfe6ea', '#a9bccb', '#4b4f57'] },
  { id: 'acrylic', name: 'Acrylic', note: 'Harder than polycarbonate. Brighter and glassier.', E: 3.2, rho: 1180, loss: .032, wall: 7, metal: false, body: .95, look: 'clear', colors: ['#cfe3ea', '#e9b8c0', '#b7d9c0'] },
  { id: 'abs', name: 'ABS plastic', note: 'Thin walls. Light and hollow unless you fill it.', E: 2.2, rho: 1050, loss: .03, wall: 2.6, metal: false, body: 1.2, look: 'plastic', colors: ['#2a2c30', '#d9d6cc', '#5a6472'] },
  { id: 'mahogany', name: 'Mahogany', note: 'Light tonewood. Warm, with soft highs.', E: 10, rho: 560, loss: .022, wall: 9, metal: false, body: 1.02, look: 'wood', colors: ['#7c3f27'] },
  { id: 'walnut', name: 'Walnut', note: 'Denser wood. Warm, slightly tighter than mahogany.', E: 11.6, rho: 640, loss: .017, wall: 9, metal: false, body: .96, look: 'wood', colors: ['#553a28'] },
];

export interface WeightPart extends Option { mass: number; color: string }
export const WEIGHTS: WeightPart[] = [
  { id: 'none', name: 'No weight', note: 'Just the case.', mass: 0, color: '' },
  { id: 'brass', name: 'Brass weight', note: 'About 0.9 kg under the board. Steadies the case and lowers it slightly.', mass: .9, color: '#c9a24e' },
  { id: 'steel', name: 'Steel weight', note: 'About 0.8 kg of stainless under the board.', mass: .8, color: '#b4b9bf' },
];

export interface MountPart extends Option { couple: number; edge: number; loss: number; uneven: number }
export const MOUNTS: MountPart[] = [
  // couple: how much vibration reaches the case. edge: how firmly the plate edge is held.
  { id: 'gasket', name: 'Gasket', note: 'Plate floats on soft strips. Softer landing, less case sound.', couple: .34, edge: .82, loss: .045, uneven: .15 },
  { id: 'top', name: 'Top mount', note: 'Plate screwed to the upper case. Firm and even, more case sound.', couple: .8, edge: 1.2, loss: .008, uneven: .25 },
  { id: 'tray', name: 'Tray mount', note: 'PCB screwed to posts. Firm near a post, looser between them.', couple: 1, edge: 1, loss: .004, uneven: 1 },
  { id: 'oring', name: 'O-ring', note: 'Plate held by a rubber ring. Bouncy, well isolated.', couple: .4, edge: .88, loss: .045, uneven: .12 },
];

export interface PlatePart extends Option { E: number; rho: number; loss: number; mm: number; color: string; look: 'metal' | 'plastic' | 'carbon' | 'frost' | 'none' }
export const PLATES: PlatePart[] = [
  { id: 'alu', name: 'Aluminum', note: 'The common choice. Balanced, slightly bright.', E: 69, rho: 2700, loss: .012, mm: 1.5, color: '#aeb4bb', look: 'metal' },
  { id: 'brass', name: 'Brass', note: 'Heavy and hard. Bright, with a dense landing.', E: 100, rho: 8500, loss: .01, mm: 1.5, color: '#c8a04a', look: 'metal' },
  { id: 'steel', name: 'Steel', note: 'Stiffest plate. Sharp and loud.', E: 195, rho: 7850, loss: .008, mm: 1.5, color: '#8f959c', look: 'metal' },
  { id: 'fr4', name: 'FR4', note: 'Circuit board material. Neutral and lively.', E: 22, rho: 1850, loss: .025, mm: 1.6, color: '#23272c', look: 'plastic' },
  { id: 'pc', name: 'Polycarbonate', note: 'Flexible. Deep and soft.', E: 2.4, rho: 1200, loss: .055, mm: 1.5, color: '#dbe3e8', look: 'frost' },
  { id: 'pom', name: 'POM', note: 'Slippery, flexible plastic. Deep and muted.', E: 2.9, rho: 1410, loss: .06, mm: 1.5, color: '#ecebe4', look: 'plastic' },
  { id: 'cf', name: 'Carbon fiber', note: 'Light and stiff. Crisp, higher pitched.', E: 60, rho: 1600, loss: .018, mm: 1.5, color: '#1b1d20', look: 'carbon' },
  { id: 'none', name: 'No plate', note: 'Switches sit in the PCB alone. Soft, flexible, rounder.', E: 0, rho: 0, loss: 0, mm: 0, color: '', look: 'none' },
];

export interface CapMat extends Option { E: number; rho: number; loss: number; rough: number }
export const CAP_MATS: CapMat[] = [
  { id: 'abs', name: 'ABS', note: 'Smooth with a slight shine. Brighter, thinner sound.', E: 2.2, rho: 1050, loss: .02, rough: .38 },
  { id: 'pbt', name: 'PBT', note: 'Matte and textured. Denser and lower.', E: 2.5, rho: 1330, loss: .026, rough: .86 },
  { id: 'pom', name: 'POM', note: 'Heavy, waxy feel. Low and smooth.', E: 2.9, rho: 1410, loss: .045, rough: .55 },
];
export interface Profile extends Option { rows: [height: number, tilt: number][]; top: number; vol: number; hollow: number } // mm, degrees, top width share, plastic volume (rel.), air volume (rel.)
export const PROFILES: Profile[] = [
  { id: 'cherry', name: 'Cherry', note: 'Low and sculpted.', rows: [[9.4, 1], [8.2, 6], [7.4, 9], [8.2, 13], [8.2, 13]], top: .66, vol: 1, hollow: 1 },
  { id: 'oem', name: 'OEM', note: 'A little taller than Cherry. Found on most prebuilts.', rows: [[11.2, -1], [9.7, 5], [9, 9], [9.6, 13], [9.6, 13]], top: .66, vol: 1.12, hollow: 1.25 },
  { id: 'sa', name: 'SA', note: 'Tall and rounded. Big hollow caps, lower and louder.', rows: [[15.4, -5], [13.6, 0], [12.6, 5], [13.4, 11], [13.4, 11]], top: .62, vol: 1.55, hollow: 2.05 },
  { id: 'mt3', name: 'MT3', note: 'Tall with a deep dish. Solid and low.', rows: [[14.4, -5], [12.2, 1], [11.2, 6], [12, 12], [12, 12]], top: .64, vol: 1.5, hollow: 1.75 },
  { id: 'xda', name: 'XDA', note: 'Same height everywhere, wide flat tops.', rows: [[8.8, 0], [8.8, 0], [8.8, 0], [8.8, 0], [8.8, 0]], top: .8, vol: 1.12, hollow: 1.05 },
];
export const THICKNESS = [
  { id: 'thin', name: 'Thin', note: 'About 1.0 mm walls.', mm: 1 },
  { id: 'thick', name: 'Thick', note: 'About 1.5 mm walls.', mm: 1.5 },
];
export const CAP_COLORS = [
  { id: 'chalk', name: 'Chalk', base: '#e4e1d8', mod: '#8d9498', accent: '#c4553f', ink: '#34393d' },
  { id: 'ink', name: 'Ink', base: '#33373d', mod: '#23262b', accent: '#d9a441', ink: '#d8dadb' },
  { id: 'moss', name: 'Moss', base: '#d9dccb', mod: '#54695a', accent: '#d98e4a', ink: '#2e3a31' },
  { id: 'dusk', name: 'Dusk', base: '#c9cfdd', mod: '#4a5375', accent: '#d77a8b', ink: '#262b40' },
  { id: 'clay', name: 'Clay', base: '#ead9c6', mod: '#a5674b', accent: '#3f6470', ink: '#48302a' },
];

/** fill: how much of the cavity it kills. hf: how much it absorbs highs. mass: added weight. */
export interface FoamPart extends Option { fill: number; hf: number; mass: number; color: string }
export const CASE_FOAMS: FoamPart[] = [
  { id: 'none', name: 'None', note: 'Empty case.', fill: 0, hf: 0, mass: 0, color: '' },
  { id: 'poron', name: 'Poron', note: 'Dense open-cell foam. Kills most of the hollow ring.', fill: .85, hf: .8, mass: .1, color: '#2b2d31' },
  { id: 'eva', name: 'EVA', note: 'Closed-cell foam. Less absorbent than Poron.', fill: .65, hf: .55, mass: .08, color: '#3f454c' },
  { id: 'silicone', name: 'Silicone', note: 'Poured rubber. Heavy, leaves the lows and removes the ring.', fill: .95, hf: .6, mass: .4, color: '#8794a0' },
];
export const PLATE_FOAMS: FoamPart[] = [
  { id: 'none', name: 'None', note: 'Open gap between plate and PCB.', fill: 0, hf: 0, mass: 0, color: '' },
  { id: 'poron', name: 'Poron', note: 'Fills the gap around the switches. Quieter plate.', fill: .8, hf: .85, mass: .04, color: '#26282c' },
  { id: 'eva', name: 'EVA', note: 'Lighter filling, keeps more of the plate sound.', fill: .55, hf: .6, mass: .03, color: '#4a5058' },
];
export const PE_FOAMS: FoamPart[] = [
  { id: 'none', name: 'None', note: 'No sheet over the PCB.', fill: 0, hf: 0, mass: 0, color: '' },
  { id: 'pe', name: 'PE sheet', note: 'Thin sheet under the switches. Adds the poppy, marbly note.', fill: .35, hf: .5, mass: .004, color: '#e9ecef' },
];
export const PADS: FoamPart[] = [
  { id: 'none', name: 'None', note: 'Switch pins straight on the PCB.', fill: 0, hf: 0, mass: 0, color: '' },
  { id: 'poron', name: 'Poron pads', note: 'One small pad under each switch. Softens the landing.', fill: .3, hf: .45, mass: .003, color: '#2f3238' },
  { id: 'pe', name: 'PE pads', note: 'Thin foam under each switch. A lighter pop.', fill: .2, hf: .3, mass: .002, color: '#e6e8ea' },
];
export const TAPES: Option[] = [
  { id: '0', name: 'None', note: 'Bare PCB back.' }, { id: '1', name: '1 layer', note: 'Painter’s tape on the PCB back. Softer highs.' },
  { id: '2', name: '2 layers', note: 'Softer again, a bit more body.' }, { id: '3', name: '3 layers', note: 'The most you would normally use.' },
];
export const STABS: Option[] = [
  { id: 'tuned', name: 'Tuned', note: 'Lubed and balanced. No tick on the big keys.' },
  { id: 'rattly', name: 'Rattly', note: 'Dry wires. Ticks on Space, Enter, Shift and Backspace only.' },
];
export const DESKS: Option[] = [
  { id: 'mat', name: 'Desk mat', note: 'Thick cloth mat under the board.' }, { id: 'bare', name: 'Bare desk', note: 'Board on wood. The desk joins in a little.' },
];
export const YES_NO = (yes: string, no: string, a: string, b: string): Option[] => [{ id: '0', name: no, note: b }, { id: '1', name: yes, note: a }];
export const LUBE = YES_NO('Lubed', 'As shipped', 'Smooth travel, spring silenced.', 'Whatever the factory did.');
export const FILMS = YES_NO('Films', 'No films', 'Thin gaskets that stop the housing halves from moving.', 'Bare housings.');
export const FORCE_BREAK = YES_NO('Force break', 'Off', 'Tape between the case halves. Stops metal cases from pinging.', 'Case halves touch.');
