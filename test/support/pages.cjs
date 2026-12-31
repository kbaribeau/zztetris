// Only shipped labs belong in the navigation inventory. The shared base
// engine has a separate test-only host, not a player-facing HTML route.
const ENGINE = 'base-engine';
const ALL_PAGES = [
  {
    page: 'st-lab.html',
    engine: 'st-rules.js',
    mode: 'st-lab.js',
  },
  {
    page: 'six-three.html',
    engine: 'st-rules.js',
    mode: 'six-three.js',
  },
  {
    page: 'tst-tower-lab.html',
    engine: 'st-rules.js',
    mode: 'infinite-tst.js',
  },
  { page: 'lst-lab.html', engine: 'st-rules.js', mode: 'lst-lab.js' },
  { page: 'pc-lab.html', engine: 'st-rules.js', mode: 'pc-lab.js' },
];
const SEED = 123;
const DEFAULT_CONFIG = [
  'ArrowLeft',
  'ArrowRight',
  'ArrowDown',
  'Space',
  'ShiftLeft',
  'KeyX',
  'KeyZ',
  'KeyC',
  'KeyR',
  'KeyT',
  'KeyY',
  '160',
  '30',
  '15',
  '20',
  '100',
];
function settings(overrides = {}) {
  return {
    config: JSON.stringify(DEFAULT_CONFIG),
    version: '2023-05-02a',
    ...overrides,
  };
}
module.exports = {
  ENGINE,
  ALL_PAGES,
  SEED,
  DEFAULT_CONFIG,
  settings,
};
