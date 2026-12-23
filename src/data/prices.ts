/**
 * Rough US prices for a TKL, looked up on 23 December 2026, before tax and shipping. All from shop pages, except MT3 and POM keycaps (search listings).
 * "looked up" means a shop listed that part, or its closest equal, at about this price that day, in stock or not.
 * "estimate" means nobody I checked sells it as such, and the comment says what the number was worked out from.
 * Prices drift, so treat them as a guide and refresh this file now and then. The interface only ever shows "~$".
 */
import { FIELDS, type Build, type Field } from '../build.ts';

/** One switch, in dollars. The picker shows the cost of all 87. */
const EACH: Record<string, number> = {
  mxred: .40, //      looked up: Milktooth .40, NovelKeys .38
  mxblack: .38, //    looked up: Milktooth .40, Divinikey .35
  gatyellow: .23, //  looked up: Divinikey 4.14 for 18, MechanicalKeyboards .20
  inkblack: .75, //   looked up: Divinikey, CannonKeys and KBDfans .75
  oilking: .65, //    looked up: Divinikey, Milktooth and MechanicalKeyboards .65
  cream: .65, //      looked up: NovelKeys 23.40 for 36, Divinikey .65
  alpaca: .55, //     looked up: Daily Clack 8.49 Australian dollars for 10, converted
  macchiato: .35, //  looked up: MechanicalKeyboards .35, Divinikey .32
  morandi: .41, //    looked up: Milktooth .39, Divinikey .43
  akkoyellow: .20, // looked up: Akko and MechanicalKeyboards 8.99 for 45
  mxbrown: .38, //    looked up: Milktooth .40, Divinikey .35
  mxclear: .40, //    looked up: MechanicalKeyboards .32 to .40
  oreo: .42, //       looked up: Milktooth 4.19 for 10
  purple: .42, //     looked up: Milktooth, sold there as Crystal Violet, 4.19 for 10
  holypanda: .72, //  looked up: Milktooth 7.17 for 10
  u4t: .65, //        looked up: Milktooth and Ringer Keys .65
  kangaroo: .55, //   looked up: Milktooth and Divinikey .55
  akkoblue: .20, //   looked up: Akko 8.99 for 45
  mxblue: .36, //     looked up: Keychron 39.19 for 110, older version 35.19
  boxwhite: .28, //   looked up: Milktooth .28, Keychron 31.99 for 110
  boxjade: .35, //    looked up: Divinikey .35, NovelKeys .34
  boxnavy: .35, //    looked up: Divinikey .35, NovelKeys .34
  silentred: .42, //  looked up: Milktooth 4.15 for 10
  milkypink: .37, //  looked up: Divinikey 6.66 for 18, MechanicalKeyboards .38
  u4: .65, //         looked up: Milktooth and Ringer Keys .65
  shrimp: .55, //     looked up: Divinikey 9.90 for 18
};

/** A full set by plastic and profile: [thin, thick]. */
const CAPS: Record<string, Record<string, [number, number]>> = {
  abs: {
    cherry: [25, 90], //  thick looked up: JTK 80 to 97, GMK TKL 115. Thin is an estimate from Epomaker sets at 20 to 25
    oem: [16, 50], //     looked up: Keychron 15.99, Taihao 43 to 55
    sa: [110, 110], //    looked up: Domikey 96 to 126, NovelKeys 139. Not sold thin
    mt3: [99, 99], //     looked up: Drop MT3 base kits 90 to 99, PBT or ABS. Not sold thin
    xda: [35, 35], //     estimate: XDA is nearly always PBT, so this is the PBT price
  },
  pbt: {
    cherry: [32, 69], //  looked up: Keychron 31.99, PBTfans 69
    oem: [32, 55], //     looked up: Keychron 31.99, Taihao 54.67
    sa: [28, 28], //      looked up: Keychron's own tall profile, KSA, 27.99
    mt3: [100, 100], //   looked up: Drop base kits 90 and 119
    xda: [33, 33], //     looked up: KPrepublic 32.90
  },
  pom: { //               estimate from the one Cherry set found, about 53 converted from pounds. Other profiles are hardly sold
    cherry: [55, 55], oem: [55, 55], sa: [55, 55], mt3: [55, 55], xda: [55, 55],
  },
};

/** Everything else, for one keyboard. */
const PART: Partial<Record<Field, Record<string, number>>> = {
  case: {
    alu: 108, //      looked up: KBDfans Tofu TKL, top 59 and bottom 49
    pc: 115, //       KBDfans asks 63 for the polycarbonate top against 59 in aluminum. The bottom is an estimate
    acrylic: 110, //  estimate: KBDfans sells its acrylic and aluminum 60% cases at the same price
    abs: 40, //       estimate: a plastic TKL kit at 110 (CannonKeys) less its 70 dollar circuit board
    mahogany: 175, // estimate: no TKL found. Null Design charges the same for every hardwood
    walnut: 175, //   estimate: Null Design's 65% walnut kit at 289 less its circuit board, plate, foam and trim
  },
  weight: { none: 0, brass: 35, steel: 25 }, //           looked up: 22 to 45 and 19 to 55 at KBDfans, Divinikey, CannonKeys, Null Design
  mount: { gasket: 6, top: 0, tray: 0, oring: 9 }, //     looked up: CannonKeys gaskets and O-ring. The other two only need the case's screws
  plate: {
    alu: 15, fr4: 15, pc: 15, cf: 23, // looked up: KBDfans Tofu TKL
    pom: 20, //    looked up: 19 to 25 at CannonKeys and Divinikey
    brass: 35, //  looked up: 35 at Divinikey, 36 at CannonKeys, 17.50 at Keychron
    steel: 20, //  estimate: no TKL plate found, set between aluminum and brass
    none: 0,
  },
  caseFoam: { none: 0, poron: 8, eva: 8, silicone: 18 }, // looked up: Divinikey 7, CannonKeys 8, silicone 15 to 22.50
  plateFoam: { none: 0, poron: 9, eva: 6 }, //              looked up: Divinikey 8.50 and 6
  peFoam: { none: 0, pe: 8 }, //                            looked up: CannonKeys 5 to 10
  pads: { none: 0, poron: 7, pe: 5 }, //                    looked up: Divinikey TKL sets
  tape: { 0: 0, 1: 2, 2: 4, 3: 6 }, //                      looked up: KBDfans 2 a layer
  lube: { 0: 0, 1: 13 }, //                                 looked up: Krytox 205g0 at CannonKeys and Ringer Keys
  films: { 0: 0, 1: 7 }, //                                 looked up: 5.50 to 7.50 at Divinikey, CannonKeys, KBDfans
  stabs: { tuned: 15, rattly: 5 }, //                       looked up: Durock V3 at 14 to 15, basic sets from 5
  forceBreak: { 0: 0, 1: 2 }, //                            a few strips of the same tape
  desk: { mat: 20, bare: 0 }, //                            looked up: 19 to 25 nearly everywhere
};
/** The circuit board has no options, but it does cost money. Looked up: KBDfans Tofu TKL, wired hot-swap. */
export const PCB = 35;

/** What choosing this option would cost. Null where price does not depend on it, as with colors. */
export function price(b: Build, f: Field, id: string): number | null {
  if (f === 'switch') return Math.round(EACH[id] * 87);
  if (f === 'capMat' || f === 'profile' || f === 'thick') { const c = { ...b, [f]: id }; return CAPS[c.capMat][c.profile][c.thick === 'thick' ? 1 : 0]; }
  return PART[f]?.[id] ?? null;
}
/** The whole build. Keycaps are one purchase, so they count once. */
export const total = (b: Build) => PCB + FIELDS.reduce((s, { key: f }) => s + (f === 'profile' || f === 'thick' ? 0 : price(b, f, b[f]) ?? 0), 0);
export const usd = (n: number) => (n ? `~$${n}` : '$0');
