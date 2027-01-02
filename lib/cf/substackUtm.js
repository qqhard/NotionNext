/**
 * 指向 Substack 的站外链接统一带上 utm_source=blog（2026-12-10，流量周报统计「博客引到 Substack 多少」）。
 * - withSubstackUtm：渲染时用，只管本刊链接，按位置带 utm_medium（2027-01-02）：
 *   nav 菜单、notice 首页手机公告条、sidebar 侧栏公告、article 正文、paywall 付费墙按钮、member 会员权益页
 * - useSubstackUtm：兜底，读者按下/聚焦链接的那一刻补 utm_source，覆盖渲染时没处理到的链接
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

/** 本刊链接加 utm_source=blog 和 utm_medium=<位置>；已带 utm_source 的和其他网址原样返回 */
export function withSubstackUtm(href, medium) {
  if (typeof href !== 'string' || !/^https?:\/\/recsysfrontier\.substack\.com(?![\w.-])/i.test(href)) return href
  const tagged = addSubstackUtm(href)
  if (tagged === href || !medium) return tagged
  const u = new URL(tagged)
  if (!u.searchParams.has('utm_medium')) u.searchParams.set('utm_medium', medium)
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
