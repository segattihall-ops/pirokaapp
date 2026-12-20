import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { activationBlock, ID_VERIFICATION_REQUIRED_ERROR } from './gate';

describe('ambassador activation gate', () => {
  test('refuses activation when ID verification is missing, naming it in the error', () => {
    assert.equal(activationBlock('active', false), ID_VERIFICATION_REQUIRED_ERROR);
    assert.match(ID_VERIFICATION_REQUIRED_ERROR, /ID verification required/);
    assert.match(ID_VERIFICATION_REQUIRED_ERROR, /Didit/);
  });

  test('allows activation once ID verification is complete', () => {
    assert.equal(activationBlock('active', true), null);
  });

  test('never gates decline or remove', () => {
    assert.equal(activationBlock('declined', false), null);
    assert.equal(activationBlock('removed', false), null);
    assert.equal(activationBlock('declined', true), null);
    assert.equal(activationBlock('removed', true), null);
  });
});
