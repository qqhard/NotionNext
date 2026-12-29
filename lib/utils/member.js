// 会员权益入口（作者 2026-12-27）：首页卡片、菜单、文章末尾三处都去 /member，用 from 区分来源
// 英文站还没有会员页，三处入口都不出
export const MEMBER_PATH = '/member'
export const memberHref = from => `${MEMBER_PATH}?from=${from}`
export const isEnLocale = locale => /^en/i.test(locale || '')

export const MEMBER_MENU = {
  id: 'member',
  name: '会员权益',
  href: memberHref('menu'),
  icon: 'fas fa-id-card',
  highlight: true,
  show: true
}

/** 把“会员权益”插到“首页”后面；找不到首页就放最前 */
export function withMemberMenu(links, locale) {
  if (!links?.length || isEnLocale(locale)) return links
  const home = links.findIndex(l => l?.href === '/')
  const at = home + 1
  return [...links.slice(0, at), MEMBER_MENU, ...links.slice(at)]
}

/** 记一次点击，写进 /go/subscribe 用的同一张表（functions/go/hit.js），失败不影响页面 */
export function hit(name) {
  try {
    const url = `/go/hit?from=member_${name}`
    if (!navigator.sendBeacon?.(url)) fetch(url, { method: 'POST', keepalive: true }).catch(() => {})
  } catch (e) {}
}
