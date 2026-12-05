import { describe, expect, it } from 'vitest'
import { parseAppVersionManifest } from './fetchRemoteAppVersion'

describe('parseAppVersionManifest', () => {
  it('lit le JSON store', () => {
    expect(
      parseAppVersionManifest({
        id: '1.0.25-update-prompt',
        versionLabel: '1.0.25',
        androidVersionCode: 26,
        iosBuild: 0,
      }),
    ).toEqual({
      id: '1.0.25-update-prompt',
      versionLabel: '1.0.25',
      androidVersionCode: 26,
      iosBuild: 0,
    })
  })

  it('refuse un objet vide', () => {
    expect(parseAppVersionManifest({})).toBeNull()
  })
})
