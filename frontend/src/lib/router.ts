import { useEffect, useState } from 'react'

/**
 * react-router-dom を入れない前提での最小ルーター。
 * - history API (pushState) を使って /setup /buy /result の画面切替を行う
 * - popstate を監視して再描画
 */

export type AppPath = '/' | '/setup' | '/buy' | '/result'

function normalizePath(p: string): AppPath {
  const path = (p || '/').split('?')[0].split('#')[0]
  if (path === '/') return '/'
  if (path === '/setup') return '/setup'
  if (path === '/buy') return '/buy'
  if (path === '/result') return '/result'
  // 未知パスは /setup に寄せる
  return '/setup'
}

export function getPath(): AppPath {
  return normalizePath(window.location.pathname)
}

export function navigate(
  path: AppPath,
  replaceOrOpts?: boolean | { replace?: boolean }
) {
  const next = normalizePath(path)
  const replace =
    typeof replaceOrOpts === 'boolean'
      ? replaceOrOpts
      : replaceOrOpts?.replace ?? false
  if (replace) history.replaceState({}, '', next)
  else history.pushState({}, '', next)
  // popstate は pushState では発火しないため手動で通知
  window.dispatchEvent(new PopStateEvent('popstate'))
}

export function usePath(): AppPath {
  const [path, setPath] = useState<AppPath>(() => getPath())

  useEffect(() => {
    const onPop = () => setPath(getPath())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  return path
}
