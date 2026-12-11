/**
 * 指向 Substack 的站外链接统一带上 utm_source=blog（2026-12-10，流量周报统计「博客引到 Substack 多少」）。
 * 不改渲染结果（避免水合差异、无视觉变化）：用户按下/聚焦链接的那一刻才改 href，
 * 覆盖 Notion 正文里的链接、付费锁卡片、订阅横条、公告栏等全部来源。
 */
import { useEffect } from 'react'

export function addSubstackUtm(href) {
  if (!href) return href
  let u
  try {
    u = new URL(href)
  } catch (e) {
    return href
  }
  if (!/(^|\.)substack\.com$/i.test(u.hostname)) return href
  if (u.searchParams.has('utm_source')) return href
  u.searchParams.set('utm_source', 'blog')
  return u.toString()
}

function tag(e) {
  const a = e.target && e.target.closest ? e.target.closest('a[href]') : null
  if (!a) return
  const next = addSubstackUtm(a.href)
  if (next !== a.href) a.setAttribute('href', next)
}

export function useSubstackUtm() {
  useEffect(() => {
    const evs = ['pointerdown', 'focusin', 'click']
    evs.forEach(t => document.addEventListener(t, tag, true))
    return () => evs.forEach(t => document.removeEventListener(t, tag, true))
  }, [])
}
