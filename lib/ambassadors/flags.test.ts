import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { activeAmbassadorIds, isAmbassadorFlag } from './flags';

describe('ambassador tag flag', () => {
  test('an active ambassador carries the flag', () => {
    const active = activeAmbassadorIds([{ user_id: 'u-active', status: 'active' }]);
    assert.equal(isAmbassadorFlag(active, 'u-active'), true);
  });

  test('an open founding row does not carry the flag yet', () => {
    const active = activeAmbassadorIds([{ user_id: 'u-open', status: 'open' }]);
    assert.equal(isAmbassadorFlag(active, 'u-open'), false);
  });

  test('declined and removed rows never carry the flag', () => {
    const active = activeAmbassadorIds([
      { user_id: 'u-declined', status: 'declined' },
      { user_id: 'u-removed', status: 'removed' },
    ]);
    assert.equal(isAmbassadorFlag(active, 'u-declined'), false);
    assert.equal(isAmbassadorFlag(active, 'u-removed'), false);
  });

  test('a member with no ambassador row is absent from the set', () => {
    const active = activeAmbassadorIds([{ user_id: 'u-active', status: 'active' }]);
    assert.equal(active.has('u-stranger'), false);
    assert.equal(isAmbassadorFlag(active, 'u-stranger'), false);
  });

  test('a later active row wins when a member has more than one row on record', () => {
    const active = activeAmbassadorIds([
      { user_id: 'u-multi', status: 'declined' },
      { user_id: 'u-multi', status: 'active' },
    ]);
    assert.equal(isAmbassadorFlag(active, 'u-multi'), true);
  });

  test('an empty row set flags nobody', () => {
    const active = activeAmbassadorIds([]);
    assert.equal(active.size, 0);
    assert.equal(isAmbassadorFlag(active, 'u-anyone'), false);
  });
});
