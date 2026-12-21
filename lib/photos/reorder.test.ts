import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planReorder } from './reorder';

test('identity order moves nothing', () => {
  const plan = planReorder([0, 1, 2], [0, 1, 2]);
  assert.equal(plan.ok, true);
  if (plan.ok) assert.deepEqual(plan.moved, []);
});

test('swap of main and album photo maps both ways', () => {
  const plan = planReorder([0, 1, 2], [1, 0, 2]);
  assert.equal(plan.ok, true);
  if (plan.ok) {
    assert.equal(plan.targets.get(1), 0);
    assert.equal(plan.targets.get(0), 1);
    assert.equal(plan.targets.get(2), 2);
    assert.deepEqual(plan.moved.sort(), [0, 1]);
  }
});

test('rotation maps every slot', () => {
  const plan = planReorder([0, 1, 2], [2, 0, 1]);
  assert.equal(plan.ok, true);
  if (plan.ok) {
    assert.equal(plan.targets.get(2), 0);
    assert.equal(plan.targets.get(0), 1);
    assert.equal(plan.targets.get(1), 2);
  }
});

test('non contiguous slots are supported', () => {
  const plan = planReorder([0, 2], [2, 0]);
  assert.equal(plan.ok, true);
  if (plan.ok) assert.equal(plan.targets.get(2), 0);
});

test('rejects a slot with no photo', () => {
  const plan = planReorder([0, 1], [0, 2]);
  assert.equal(plan.ok, false);
});

test('rejects repeats and wrong lengths', () => {
  assert.equal(planReorder([0, 1], [1, 1]).ok, false);
  assert.equal(planReorder([0, 1], [1]).ok, false);
  assert.equal(planReorder([0, 1], 'nope').ok, false);
  assert.equal(planReorder([0, 1], [0, 7]).ok, false);
});
