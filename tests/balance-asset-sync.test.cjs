const test = require('node:test');
const assert = require('node:assert/strict');
const Plugin = require('../dist/main.cjs').default;
const a = require('../dist/assets.cjs');
const b = require('../dist/balance.cjs');
const core = require('../dist/core.cjs');
const now = hour => new Date(2026, 9, 10, hour);
const copy = value => JSON.parse(JSON.stringify(value));

function plugin() {
  const p = Object.create(Plugin.prototype);
  p.settings = { assets: a.emptyAssets(), balanceCalibration: null, salaryCents: 600000, salaryCycleStart: '', salaryCycles: [], balanceCalibrationNote: '' };
  p.settings.assets.accounts = [
    { id: 'wechat', name: '微信', kind: 'cash', balanceCents: -23000, baselineAt: now(9).toISOString(), includedEventIds: [], includedRecordIds: [] },
    { id: 'loan', name: '贷款', kind: 'liability', balanceCents: 50000, baselineAt: now(9).toISOString(), includedEventIds: [], includedRecordIds: [] }
  ];
  a.setDefaultCash(p.settings.assets, 'wechat', [], now(9));
  p.repository = { files: new Map() };
  p.assetQueue = Promise.resolve(); p.assetsStopped = false;
  p.saveSettings = async () => { p.saved = copy(p.settings); };
  p.refreshViews = () => {};
  return p;
}

test('cash corrections preserve legacy data without double counting debt', async () => {
  const p = plugin();
  const legacy = b.createBalanceCalibration([],now(10),12345);
  p.settings.balanceCalibration = copy(legacy);
  await p.updateAssets(s => a.calibrateAccount(s,'wechat',-10000,[],now(12)),now(12));
  assert.deepEqual(p.saved.balanceCalibration,legacy);
  assert.equal(a.assetTotals(a.buildAssetSnapshot(p.saved.assets,[],now(12))).liabilitiesCents,60000);
  assert.equal(p.saved.assets.accounts.length,2);
});


test('debt increases persist cash, debt and no salary calibration together and roll back on failure', async () => {
  const p = plugin();
  await p.updateAssets(s => a.calibrateAccount(s,'wechat',100000,[],now(12)),now(12));
  const before = copy(p.settings), save = p.saveSettings;
  p.saveSettings = async () => { throw new Error('磁盘错误'); };
  await assert.rejects(p.updateAssets(s => a.calibrateAccount(s, 'loan', 60000, [], now(13)), now(13)), /磁盘错误/);
  assert.deepEqual(p.settings, before);
  p.saveSettings = save;
  await p.updateAssets(s => a.calibrateAccount(s, 'loan', 60000, [], now(13)), now(13));
  const snap = a.buildAssetSnapshot(a.normalizeAssets(p.saved.assets), [], now(14));
  assert.equal(snap.accounts.find(x => x.id === 'wechat').cents, 90000);
  assert.equal(p.saved.balanceCalibration,null);
});

test('backdated default cash corrections use the current value and new spending is deducted only once', async () => {
  const p = plugin();
  const file = core.parseLedgerFile('2026-10-10.md', '---\ndate: 2026-10-10\n---\n# 今日消费记录\n- 11:00 | 餐饮 | Y50.00\n- 13:00 | 餐饮 | Y10.00');
  p.repository.files.set('2026-10-10.md', { ...file, records: file.records.slice(0, 1) });
  await p.updateAssets(s => a.calibrateAccount(s, 'wechat', 250000, file.records.slice(0, 1), now(10)), now(12));
  assert.equal(p.saved.balanceCalibration,null);
  p.repository.files.set('2026-10-10.md', file);
  const current = a.buildAssetSnapshot(p.settings.assets, file.records, now(14)).accounts[0].cents;
  assert.equal(current, 244000);
  assert.equal(p.settings.balanceCalibration,null);
});

test('queued edits to default cash never write a salary calibration', async () => {
  const p = plugin();
  await Promise.all([10000, 0, -500].map((amount,i) =>
    p.updateAssets(s => a.calibrateAccount(s,'wechat',amount,[],now(12+i)),now(12+i))));
  assert.equal(p.saved.assets.accounts[0].balanceCents,-500);
  assert.equal(p.saved.balanceCalibration,null);
});
