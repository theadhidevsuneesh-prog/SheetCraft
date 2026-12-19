import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sheet } from '../src/sheet.js';

const make = cells => {
  const s = new Sheet();
  for (const [k, v] of Object.entries(cells)) s.set(k, v);
  return s;
};
const show = (s, ref) => String(s.value(ref));

test('arithmetic, precedence, functions and ranges', () => {
  const s = make({ A1: '2', A2: '3', A3: 'text', B1: '=A1+A2*2^2', B2: '=SUM(A1:A3, 10)', B3: '=AVG(A1:A2)',
    B4: '=IF(B1>5,"big","small")', B5: '="n=" & B1', B6: '=-A1+MAX(A1:A2)' });
  assert.deepEqual(['B1', 'B2', 'B3', 'B4', 'B5', 'B6'].map(r => s.value(r)), [14, 15, 2.5, 'big', 'n=14', 1]);
});

test('changes flow through dependants', () => {
  const s = make({ A1: '1', B1: '=A1*10', C1: '=B1+1' });
  assert.equal(s.value('C1'), 11);
  s.set('A1', '5');
  assert.equal(s.value('C1'), 51);
});

test('errors propagate', () => {
  const s = make({ A1: '=B1', B1: '=A1', C1: '=1/0', D1: '=C1+1', E1: '=NOPE(1)', F1: '=1+', G1: '=A1', H1: '="a"*2',
    A2: `=${'('.repeat(500)}1` });
  assert.deepEqual(['A1', 'C1', 'D1', 'E1', 'F1', 'G1', 'H1', 'A2'].map(r => show(s, r)),
    ['#CYCLE!', '#DIV/0!', '#DIV/0!', '#NAME?', '#ERROR!', '#CYCLE!', '#VALUE!', '#ERROR!']);
  s.set('B1', '7');
  assert.equal(s.value('A1'), 7);
});

test('a long chain of shared references is computed once per cell', () => {
  const cells = { A1: '1', B1: '1' };
  for (let r = 2; r <= 99; r++) Object.assign(cells, { [`A${r}`]: `=A${r - 1}+B${r - 1}`, [`B${r}`]: `=A${r - 1}` });
  assert.ok(make(cells).value('A99') > 1e19);
});
