import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nativeBuildIsBehind, shouldShowWhatsNew } from './whatsNewRelease'

test('iOS: pas de fenêtre MAJ tant que requiredIosBuild est 0 (rien sur l’App Store)', () => {
  assert.equal(
    nativeBuildIsBehind({
      platform: 'ios',
      build: 19,
      requiredAndroidVersionCode: 26,
      requiredIosBuild: 0,
    }),
    false,
  )
})

test('Android: fenêtre seulement si versionCode < requis', () => {
  assert.equal(
    nativeBuildIsBehind({
      platform: 'android',
      build: 22,
      requiredAndroidVersionCode: 26,
      requiredIosBuild: 0,
    }),
    true,
  )
  assert.equal(
    nativeBuildIsBehind({
      platform: 'android',
      build: 26,
      requiredAndroidVersionCode: 26,
      requiredIosBuild: 0,
    }),
    false,
  )
})

test('shouldShowWhatsNew: Plus tard / snooze et web', () => {
  assert.equal(
    shouldShowWhatsNew({
      force: false,
      native: true,
      updateNeeded: true,
      snoozed: true,
      onboardingOpen: false,
      isHome: true,
      firstVisitHomePending: false,
    }),
    false,
  )
  assert.equal(
    shouldShowWhatsNew({
      force: false,
      native: false,
      updateNeeded: true,
      snoozed: false,
      onboardingOpen: false,
      isHome: true,
      firstVisitHomePending: false,
    }),
    false,
  )
})
