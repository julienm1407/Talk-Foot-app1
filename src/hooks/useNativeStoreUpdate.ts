import { useCallback, useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import {
  AppUpdate,
  AppUpdateAvailability,
  FlexibleUpdateInstallStatus,
} from '@capawesome/capacitor-app-update'
import { getSupabaseBrowserClient } from '../lib/supabase/client'
import { fetchAppUpdateConfig, type AppUpdateConfig } from '../lib/supabase/appUpdateConfig'
import { compareAppVersions, isInstalledBelowMin } from '../utils/compareAppVersions'
import { fetchLiveAppStoreVersion, TALKFOOT_APPLE_ID } from '../utils/itunesAppStoreVersion'
import { useMatches } from '../contexts/MatchesContext'
import {
  hasSeenWhatsNewFor,
  isUpdateBannerSnoozed,
  markWhatsNewSeen,
  readLastInstalledVersion,
  snoozeUpdateBanner,
  writeLastInstalledVersion,
} from '../utils/updatePromptStorage'

export type StoreUpdateUi =
  | { kind: 'none' }
  | { kind: 'optional'; versionLabel: string }
  | { kind: 'downloading' }
  | { kind: 'ready' }
  | { kind: 'critical'; versionLabel: string }
  | { kind: 'whatsNew'; title: string; items: string[] }

const emptyConfig: AppUpdateConfig = {
  minVersionAndroid: '0',
  minVersionIos: '0',
  whatsNewTitle: 'Nouveautés',
  whatsNewItems: [],
}

function useInLiveTribune(): boolean {
  const { pathname } = useLocation()
  const { matches } = useMatches()
  const id = pathname.match(/^\/channel\/([^/]+)/)?.[1]
  if (!id) return false
  return matches.some((m) => m.id === id && m.status === 'live')
}

export function useNativeStoreUpdate() {
  const native = Capacitor.isNativePlatform()
  const platform = Capacitor.getPlatform()
  const inLiveTribune = useInLiveTribune()
  const [ui, setUi] = useState<StoreUpdateUi>({ kind: 'none' })
  const [availableVersion, setAvailableVersion] = useState('')

  const refresh = useCallback(async () => {
    if (!native) {
      setUi({ kind: 'none' })
      return
    }
    let info: Awaited<ReturnType<typeof App.getInfo>>
    try {
      info = await App.getInfo()
    } catch {
      setUi({ kind: 'none' })
      return
    }
    const installedName = String(info.version || '').trim()
    const prevInstalled = readLastInstalledVersion()

    let config = emptyConfig
    const sb = getSupabaseBrowserClient()
    if (sb) {
      const remote = await fetchAppUpdateConfig(sb)
      if (remote) config = remote
    }

    if (
      prevInstalled &&
      installedName &&
      compareAppVersions(installedName, prevInstalled) > 0 &&
      config.whatsNewItems.length > 0 &&
      !hasSeenWhatsNewFor(installedName) &&
      !inLiveTribune
    ) {
      writeLastInstalledVersion(installedName)
      setUi({
        kind: 'whatsNew',
        title: config.whatsNewTitle,
        items: config.whatsNewItems,
      })
      return
    }
    if (installedName) writeLastInstalledVersion(installedName)

    if (platform === 'android') {
      try {
        const play = await AppUpdate.getAppUpdateInfo()
        if (play.installStatus === FlexibleUpdateInstallStatus.DOWNLOADED) {
          setUi({ kind: 'ready' })
          return
        }
        if (play.installStatus === FlexibleUpdateInstallStatus.DOWNLOADING) {
          setUi({ kind: 'downloading' })
          return
        }
        const storeHasUpdate = play.updateAvailability === AppUpdateAvailability.UPDATE_AVAILABLE
        if (!storeHasUpdate) {
          setUi({ kind: 'none' })
          return
        }
        const label = play.availableVersionCode || play.availableVersionName || installedName
        setAvailableVersion(String(label))
        const critical = isInstalledBelowMin(installedName, config.minVersionAndroid)
        if (critical) {
          setUi({ kind: 'critical', versionLabel: String(label) })
          return
        }
        if (inLiveTribune || isUpdateBannerSnoozed(String(label))) {
          setUi({ kind: 'none' })
          return
        }
        setUi({ kind: 'optional', versionLabel: String(label) })
      } catch {
        setUi({ kind: 'none' })
      }
      return
    }

    if (platform === 'ios') {
      let storeVersion: string | null = null
      try {
        storeVersion = await fetchLiveAppStoreVersion()
      } catch {
        storeVersion = null
      }
      if (!storeVersion) {
        try {
          const nativeLookup = await AppUpdate.getAppUpdateInfo({ country: 'fr' })
          if (nativeLookup.updateAvailability === AppUpdateAvailability.UPDATE_AVAILABLE) {
            storeVersion = nativeLookup.availableVersionName || null
          }
        } catch {
          storeVersion = null
        }
      }
      if (!storeVersion || !installedName || compareAppVersions(installedName, storeVersion) >= 0) {
        setUi({ kind: 'none' })
        return
      }
      setAvailableVersion(storeVersion)
      const minIos = config.minVersionIos
      const storeSatisfiesMin =
        !isInstalledBelowMin(storeVersion, minIos)
      if (isInstalledBelowMin(installedName, minIos) && storeSatisfiesMin) {
        setUi({ kind: 'critical', versionLabel: storeVersion })
        return
      }
      if (inLiveTribune || isUpdateBannerSnoozed(storeVersion)) {
        setUi({ kind: 'none' })
        return
      }
      setUi({ kind: 'optional', versionLabel: storeVersion })
      return
    }

    setUi({ kind: 'none' })
  }, [inLiveTribune, native, platform])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (!native || platform !== 'android') return
    let handle: { remove: () => Promise<void> } | null = null
    void AppUpdate.addListener('onFlexibleUpdateStateChange', (state) => {
      if (state.installStatus === FlexibleUpdateInstallStatus.DOWNLOADED) {
        setUi({ kind: 'ready' })
      } else if (state.installStatus === FlexibleUpdateInstallStatus.DOWNLOADING) {
        setUi({ kind: 'downloading' })
      } else if (
        state.installStatus === FlexibleUpdateInstallStatus.CANCELED ||
        state.installStatus === FlexibleUpdateInstallStatus.FAILED
      ) {
        void refresh()
      }
    }).then((h) => {
      handle = h
    })
    return () => {
      void handle?.remove()
    }
  }, [native, platform, refresh])

  const dismissOptional = useCallback(() => {
    if (availableVersion) snoozeUpdateBanner(availableVersion)
    setUi({ kind: 'none' })
  }, [availableVersion])

  const startOptional = useCallback(async () => {
    if (platform === 'android') {
      try {
        const play = await AppUpdate.getAppUpdateInfo()
        if (play.updateAvailability !== AppUpdateAvailability.UPDATE_AVAILABLE) return
        if (play.flexibleUpdateAllowed) {
          setUi({ kind: 'downloading' })
          await AppUpdate.startFlexibleUpdate()
          return
        }
        await AppUpdate.openAppStore()
      } catch {
        /* Play Core indisponible */
      }
      return
    }
    try {
      await AppUpdate.openAppStore({ appId: TALKFOOT_APPLE_ID })
    } catch {
      window.open(`https://apps.apple.com/fr/app/id${TALKFOOT_APPLE_ID}`, '_blank')
    }
  }, [platform])

  const startCritical = useCallback(async () => {
    if (platform === 'android') {
      try {
        const play = await AppUpdate.getAppUpdateInfo()
        if (play.immediateUpdateAllowed) {
          await AppUpdate.performImmediateUpdate()
          return
        }
        await AppUpdate.openAppStore()
      } catch {
        /* ignore */
      }
      return
    }
    try {
      await AppUpdate.openAppStore({ appId: TALKFOOT_APPLE_ID })
    } catch {
      window.open(`https://apps.apple.com/fr/app/id${TALKFOOT_APPLE_ID}`, '_blank')
    }
  }, [platform])

  const completeReady = useCallback(async () => {
    try {
      await AppUpdate.completeFlexibleUpdate()
    } catch {
      /* stockage insuffisant, etc. */
    }
  }, [])

  const dismissWhatsNew = useCallback(async () => {
    try {
      const info = await App.getInfo()
      markWhatsNewSeen(info.version)
    } catch {
      /* ignore */
    }
    setUi({ kind: 'none' })
  }, [])

  return {
    ui,
    dismissOptional,
    startOptional,
    startCritical,
    completeReady,
    dismissWhatsNew,
  }
}
