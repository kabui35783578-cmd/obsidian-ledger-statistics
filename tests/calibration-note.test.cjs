const test = require('node:test');
const assert = require('node:assert/strict');
const { renderSalaryWaterfall } = require('../dist/ui.cjs');

class Element {
  constructor(tag = 'div', options = {}) {
    this.tag = tag;
    this.textContent = options.text ?? '';
    this.children = [];
    this.attributes = {};
    this.listeners = {};
    this.classes = new Set((options.cls ?? '').split(' '));
    this.classList = { add: (...names) => names.forEach(name => this.classes.add(name)) };
  }
  addClass(name) { this.classes.add(name); }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(name, listener) { this.listeners[name] = listener; }
  append(...children) { this.children.push(...children); }
  prepend(child) { this.children.unshift(child); }
  createEl(tag, options) { const child = new Element(tag, options); this.append(child); return child; }
  createDiv(options) { return this.createEl('div', options); }
  createSpan(options) { return this.createEl('span', options); }
  empty() { this.children = []; }
  all() { return [this, ...this.children.flatMap(child => child.all())]; }
  querySelector(selector) { return this.all().find(el => el.classes.has(selector.slice(1))) ?? null; }
}

test('desktop and mobile show spending and open category details without reconciliation', () => {
  global.document = { createElementNS: (_, tag) => new Element(tag) };
  const root = new Element(), range = { start: '2026-09-15', end: '2026-10-01' };
  const steps = require('../dist/chart-data.cjs').salaryWaterfall([{ date: range.start, category: '餐饮', cents: 10000 }],range);
  const opened = [];
  renderSalaryWaterfall(root, steps, range, value => opened.push(value));
  const text = root.all().map(el => el.textContent).join(' ');
  assert.doesNotMatch(text, /余额|校准|剩余|差额/);
  assert.match(text, /累计支出 ¥100.00/);
  const targets = root.all().filter(el => el.attributes.role === 'button');
  assert.equal(targets.length, 2);
  for (const target of targets) {
    target.listeners.click();
    for (const key of ['Enter',' ']) target.listeners.keydown({ key, preventDefault() {} });
  }
  assert.deepEqual(opened,Array(6).fill('餐饮'));
});
