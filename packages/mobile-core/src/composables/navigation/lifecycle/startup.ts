import { onLaunch, onShow } from '@dcloudio/uni-app'
// #ifdef H5
import { hasMobileOAuthCallback } from '../../../api/auth/mobile-oauth'
// #endif

interface StartupSession {
  ensureValidSession(): Promise<boolean>
}

export function useStartupData<Session extends StartupSession>(
  getSession: () => Session,
  load: (session: Session) => Promise<void>
) {
  let pending: Promise<void> | null = null

  function loadStartupData() {
    if (pending) return
    // #ifdef H5
    // The login page must consume this tab's grant before restoring any saved account.
    if (hasMobileOAuthCallback()) return
    // #endif

    pending = (async () => {
      const session = getSession()
      if (await session.ensureValidSession()) await load(session)
    })()
      .catch(() => {
        console.warn('启动数据暂未加载，下次显示时重试')
      })
      .finally(() => {
        pending = null
      })
  }

  onLaunch(loadStartupData)
  onShow(loadStartupData)
}
