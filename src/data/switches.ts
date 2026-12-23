/**
 * Switches. Materials, weights and travel come from published spec sheets (see the credits page).
 * `set` names the recording; switches without one are modeled from the closest recorded switch.
 * bottomOut marked in `est` is our estimate because the maker does not publish one.
 */
export type Plastic = 'nylon' | 'pa12' | 'pc' | 'pom' | 'ink' | 'boba' | 'pok' | 'upe' | 'unknown';
export interface Switch {
  id: string; name: string; type: 'linear' | 'tactile' | 'clicky'; silent: boolean;
  top: Plastic; bottom: Plastic; stem: Plastic;
  act: number; bottomOut: number; pre: number; travel: number;
  longPole: boolean; lubed: number; // factory lube 0..1
  bump: number; // tactile strength 0..1
  click?: 'jacket' | 'bar'; clickSize?: number;
  colors: [top: string, bottom: string, stem: string];
  set?: string; est?: string[]; note: string;
}
export const PLASTIC_NAME: Record<Plastic, string> = { nylon: 'nylon', pa12: 'PA12 nylon', pc: 'polycarbonate', pom: 'POM', ink: 'Gateron “Ink” blend', boba: 'Gazzew blend', pok: 'POK', upe: 'UPE', unknown: 'not published' };

const s = (id: string, name: string, type: Switch['type'], mats: [Plastic, Plastic, Plastic], g: [number, number], mm: [number, number], colors: Switch['colors'], note: string, more: Partial<Switch> = {}): Switch =>
  ({ id, name, type, silent: false, top: mats[0], bottom: mats[1], stem: mats[2], act: g[0], bottomOut: g[1], pre: mm[0], travel: mm[1], longPole: false, lubed: .15, bump: type === 'linear' ? 0 : .5, colors, note, ...more });

export const SWITCHES: Switch[] = [
  // linear
  s('mxred', 'Cherry MX Red', 'linear', ['nylon', 'nylon', 'pom'], [45, 60], [2, 4], ['#1d1e20', '#1d1e20', '#c8333a'], 'The standard light linear. A little scratchy out of the box.', { set: 'mx-red', est: ['bottomOut'], lubed: .05 }),
  s('mxblack', 'Cherry MX Black', 'linear', ['nylon', 'nylon', 'pom'], [60, 80], [2, 4], ['#1d1e20', '#1d1e20', '#2c2d30'], 'Heavy linear with a full nylon housing.', { set: 'mx-black', lubed: .05 }),
  s('gatyellow', 'Gateron Milky Yellow Pro', 'linear', ['nylon', 'nylon', 'pom'], [50, 62], [2, 4], ['#e9e7de', '#e9e7de', '#e8c43a'], 'Budget favorite. Smooth and fairly deep.', { lubed: .6 }),
  s('inkblack', 'Gateron Ink Black V2', 'linear', ['ink', 'ink', 'pom'], [60, 80], [2, 4], ['#33353b', '#33353b', '#1f2023'], 'Smoky housings and a heavy spring. Deep.', { lubed: .3 }),
  s('oilking', 'Gateron Oil King', 'linear', ['nylon', 'ink', 'pom'], [55, 65], [2, 4], ['#202125', '#2a2b30', '#3b3a36'], 'Dark, smooth and low.', { lubed: .75 }),
  s('cream', 'NovelKeys Cream', 'linear', ['pom', 'pom', 'pom'], [55, 70], [2, 4], ['#eee6d3', '#eee6d3', '#e6dcc4'], 'All POM. Dry and scratchy when new, crisp once lubed.', { lubed: 0 }),
  s('alpaca', 'Alpaca V2', 'linear', ['pc', 'nylon', 'pom'], [41, 62], [1.8, 3.9], ['#e7d3d9', '#dfe3ea', '#e9a9bd'], 'Smooth, a touch bright on top.', { lubed: .5 }),
  s('macchiato', 'HMX Macchiato', 'linear', ['pa12', 'nylon', 'pok'], [42, 50], [2, 4], ['#d9c3a5', '#b89572', '#f0e7da'], 'Light, long spring, heavily lubed. Rounded and poppy.', { lubed: .85, longPole: true }),
  s('morandi', 'WS Morandi', 'linear', ['pom', 'pom', 'upe'], [50, 60], [2, 3.5], ['#9fb0a6', '#c9b3a4', '#e8e2d6'], 'POM housing with a slick stem. Quiet travel, firm landing.', { lubed: .8, longPole: true }),
  s('akkoyellow', 'Akko Cream Yellow Pro V3', 'linear', ['pc', 'nylon', 'pom'], [50, 55], [2, 3.3], ['#ece6cf', '#ece6cf', '#f0d46a'], 'Short travel, bright and quick.', { lubed: .6, longPole: true }),
  // tactile
  s('mxbrown', 'Cherry MX Brown', 'tactile', ['nylon', 'nylon', 'pom'], [45, 60], [2, 4], ['#1d1e20', '#1d1e20', '#7a4e30'], 'A small bump, otherwise like Red.', { set: 'mx-brown', bump: .25, lubed: .05 }),
  s('mxclear', 'Cherry MX Clear', 'tactile', ['nylon', 'nylon', 'pom'], [55, 90], [2, 4], ['#1d1e20', '#1d1e20', '#e9ecee'], 'Heavy with a clear bump.', { set: 'mx-clear', bump: .6, lubed: .05 }),
  s('oreo', 'Everglide Oreo', 'tactile', ['unknown', 'unknown', 'unknown'], [45, 55], [2, 4], ['#e8e8e6', '#26272a', '#f2f2f0'], 'Bump right at the top of the press.', { set: 'eg-oreo', bump: .7, lubed: .2, est: ['pre'] }),
  s('purple', 'Everglide Crystal Purple', 'tactile', ['pc', 'pc', 'unknown'], [55, 63.5], [2, 4], ['#e4dfee', '#e4dfee', '#8a5fc0'], 'Clear housings, rounded bump.', { set: 'eg-purple', bump: .65, lubed: .2 }),
  s('holypanda', 'Invyr Holy Panda', 'tactile', ['pc', 'nylon', 'pom'], [55, 67], [2, 4], ['#e9ebec', '#f3f3f1', '#d9703a'], 'The classic big bump with a sharp landing.', { bump: .9, lubed: .1, est: ['act'] }),
  s('u4t', 'Gazzew Boba U4T', 'tactile', ['boba', 'boba', 'pom'], [50, 62], [1.6, 3.6], ['#f0efe9', '#f0efe9', '#d9c7ab'], 'Big round bump, long-pole stem, low landing.', { bump: .95, longPole: true, lubed: .3, est: ['act', 'pre', 'travel'] }),
  s('kangaroo', 'Gateron Baby Kangaroo V2', 'tactile', ['pc', 'nylon', 'pom'], [59, 67], [2, 3.4], ['#e6e0d6', '#d8cbb4', '#c98a4b'], 'Sharp bump and short travel. Loud.', { bump: .85, longPole: true, lubed: .5 }),
  s('akkoblue', 'Akko Cream Blue Pro V3', 'tactile', ['pc', 'nylon', 'pom'], [45, 55], [2.2, 3.3], ['#e4e9ee', '#e4e9ee', '#7fb4d6'], 'Light tactile with a short, bright landing.', { bump: .55, longPole: true, lubed: .6 }),
  // clicky
  s('mxblue', 'Cherry MX Blue', 'clicky', ['nylon', 'nylon', 'pom'], [50, 60], [2.2, 4], ['#1d1e20', '#1d1e20', '#2f6fc0'], 'Click jacket. High, rattly tick.', { set: 'mx-blue', click: 'jacket', clickSize: 1, lubed: 0 }),
  s('boxwhite', 'Kailh Box White', 'clicky', ['pc', 'nylon', 'pom'], [45, 55], [1.8, 3.6], ['#e8ebee', '#2a2c30', '#f1f2f3'], 'Click bar. Light, crisp click both ways.', { click: 'bar', clickSize: .9, lubed: .2 }),
  s('boxjade', 'Kailh Box Jade', 'clicky', ['pc', 'nylon', 'pom'], [50, 60], [1.8, 3.6], ['#e8ebee', '#2a2c30', '#3fa58a'], 'Thick click bar. Loud and sharp.', { click: 'bar', clickSize: 1.5, lubed: .2 }),
  s('boxnavy', 'Kailh Box Navy', 'clicky', ['pc', 'nylon', 'pom'], [75, 90], [1.8, 3.6], ['#e8ebee', '#2a2c30', '#2b3f73'], 'Thick click bar on a heavy spring. The loudest here.', { click: 'bar', clickSize: 1.65, lubed: .2 }),
  // silent
  s('silentred', 'Cherry MX Silent Red', 'linear', ['nylon', 'nylon', 'pom'], [45, 65], [1.9, 3.7], ['#1d1e20', '#1d1e20', '#d98a92'], 'Rubber dampers in the stem. A soft pat.', { silent: true, lubed: .1 }),
  s('milkypink', 'Gateron Milky Pink Pro', 'linear', ['nylon', 'nylon', 'pom'], [45, 52], [2, 3.8], ['#efe6e6', '#efe6e6', '#e7a9b4'], 'Light silent linear, well lubed.', { silent: true, lubed: .7 }),
  s('u4', 'Gazzew Boba U4', 'tactile', ['boba', 'boba', 'pom'], [45, 62], [1.6, 3.6], ['#eceff0', '#eceff0', '#b7c3cc'], 'Silent with a big bump.', { silent: true, bump: .9, lubed: .3, est: ['pre'] }),
  s('shrimp', 'Durock Shrimp', 'tactile', ['pc', 'nylon', 'pom'], [40, 67], [2, 4], ['#f0ded6', '#f0ded6', '#e79a83'], 'Silent T1. Strong bump, quiet landing.', { silent: true, bump: .85, lubed: .3 }),
];
export const SWITCH_BY_ID = new Map(SWITCHES.map(x => [x.id, x]));
export const switchKind = (x: Switch) => (x.silent ? `silent ${x.type}` : x.type);
