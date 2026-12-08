import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  compareAppVersions,
  isInstalledBelowMin,
  isMinVersionActive,
  storeVersionIsStrictlyNewer,
} from './compareAppVersions'

describe('compareAppVersions', () => {
  it('ordonne les versions marketing', () => {
    assert.ok(compareAppVersions('1.0.26', '1.0.27') < 0)
    assert.ok(compareAppVersions('1.0.27', '1.0.27') === 0)
    assert.ok(compareAppVersions('1.1.0', '1.0.99') > 0)
  })

  it('traite 0 comme min inactive', () => {
    assert.equal(isMinVersionActive('0'), false)
    assert.equal(isMinVersionActive('0.0.0'), false)
    assert.equal(isMinVersionActive('1.0.27'), true)
    assert.equal(isInstalledBelowMin('1.0.26', '0'), false)
    assert.equal(isInstalledBelowMin('1.0.26', '1.0.27'), true)
    assert.equal(isInstalledBelowMin('1.0.27', '1.0.27'), false)
  })

  it('n’invite que si le store est strictement plus récent', () => {
    assert.equal(storeVersionIsStrictlyNewer('1.0.26', '1.0.26'), false)
    assert.equal(storeVersionIsStrictlyNewer('1.0.26', '1.0.27'), true)
    assert.equal(storeVersionIsStrictlyNewer('1.0.27', '1.0.26'), false)
    assert.equal(storeVersionIsStrictlyNewer('', '1.0.27'), false)
  })
})
