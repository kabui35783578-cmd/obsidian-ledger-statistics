const test = require('node:test');
const assert = require('node:assert/strict');
const { salaryWaterfall, categoryBoxReference } = require('../dist/chart-data.cjs');

function record(date, category, cents, id = `${date}:${category}:${cents}`) {
  return { id, date, category, cents };
}

test('waterfall sums every posted category exactly once, including long tail', () => {
  const records = [
    record('2026-09-15', '餐饮', 3000), record('2026-09-16', '餐饮', 2000),
    record('2026-09-17', '住房', 4000), record('2026-09-18', '购物', 3000),
    record('2026-09-19', '交通', 2000), record('2026-09-20', '零食', 1000),
    record('2026-08-20', '住房', 9000)
  ];
  const steps = salaryWaterfall(records, { start: '2026-09-15', end: '2026-09-23' });
  assert.deepEqual(steps.map(s => s.label), ['餐饮', '住房', '购物', '其余 2 类', '合计支出']);
  assert.deepEqual(steps.map(s => s.fromCents), [0,5000,9000,12000,0]);
  assert.deepEqual(steps.map(s => s.toCents), [5000,9000,12000,15000,15000]);
  assert.deepEqual(salaryWaterfall(records, { start: '2026-09-21', end: '2026-09-23' }), []);
});

test('waterfall works without salary and excludes future spending', () => {
  const range = { start: '2026-09-15', end: '2026-09-23' };
  const steps = salaryWaterfall([record(range.end,'交通',15),record('2026-09-24','交通',90)], range);
  assert.deepEqual(steps.map(s => s.kind), ['expense','total']);
  assert.equal(steps.at(-1).toCents,15);
});

test('box reference uses the two completed salary cycles preceding selected range', () => {
  const amounts = [100, 110, 120, 130, 140, 150, 160, 500];
  const history = amounts.map((cents, index) => record(index < 4 ? '2026-08-20' : '2026-07-20', '餐饮', cents, `h${index}`));
  const current = [record('2026-09-20', '餐饮', 300, 'current'), record('2026-09-21', '餐饮', 80, 'small')];
  const box = categoryBoxReference([...history, ...current, record('2026-08-20', '购物', 9999)], current, '餐饮', '2026-09-15');
  assert.ok(box);
  assert.equal(box.sampleCount, 8);
  assert.equal(box.medianCents, 135);
  assert.equal(box.q1Cents, 115);
  assert.equal(box.q3Cents, 155);
  assert.equal(box.maxCents, 160);
  assert.deepEqual(box.outlierCents, [500]);
  assert.equal(box.largestCurrent.id, 'current');
  assert.equal(box.historyRanges[0].start, '2026-08-15');
  assert.equal(box.historyRanges[1].start, '2026-07-15');
});

test('box reference does not claim a distribution from sparse history', () => {
  const history = Array.from({ length: 7 }, (_, index) => record('2026-08-20', '住房', index + 1, `h${index}`));
  assert.equal(categoryBoxReference(history, [record('2026-09-20', '住房', 100)], '住房', '2026-09-15'), null);
});
