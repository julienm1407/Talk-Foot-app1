import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newsFeedTag } from './socialCountDisplay'

test('Breaking disparaît après 24 h', () => {
  const now = Date.parse('2026-11-29T12:00:00.000Z')
  assert.equal(
    newsFeedTag('Breaking', { publishedAt: '2026-11-22T12:00:00.000Z' }, now),
    'Analyse',
  )
  assert.equal(
    newsFeedTag('Breaking', { publishedAt: '2026-11-29T10:00:00.000Z' }, now),
    'Breaking',
  )
  assert.equal(newsFeedTag('Breaking', {}, now), 'Analyse')
})
