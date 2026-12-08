import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parseItunesLookupVersion } from './itunesAppStoreVersion'

describe('parseItunesLookupVersion', () => {
  it('lit le JSON relais { version }', () => {
    assert.equal(parseItunesLookupVersion({ version: '1.0.26' }), '1.0.26')
  })

  it('lit le lookup iTunes brut', () => {
    assert.equal(
      parseItunesLookupVersion({ resultCount: 1, results: [{ version: '1.0.26', trackId: 6825731470 }] }),
      '1.0.26',
    )
  })

  it('ignore un lookup vide', () => {
    assert.equal(parseItunesLookupVersion({ resultCount: 0, results: [] }), null)
  })
})
