/**
 * 全站公共部分（菜单、公告、最新发布、分类标签、文章总数）读最新版（2026-12-08 作者定「做 3」）
 *
 * 静态站每页 HTML 里都嵌着一份这些数据，改菜单、发新文章本来要整站重抓。
 * 现在 cf/incremental.py 每轮把最新的一份写到 /_global/<locale>.json；页面先按自带的数据渲染
 * （和服务端一致，不会 hydration 出错），挂载后读这个文件，有新内容就替换。
 * 开关：NEXT_PUBLIC_FRESH_GLOBAL=true（cf/build.env）
 */
import { useRouter } from 'next/router'
import { useEffect, useMemo, useState } from 'react'

const ENABLED = process.env.NEXT_PUBLIC_FRESH_GLOBAL === 'true'
// 替换的字段；postCount 在分类/标签/搜索页是该列表的篇数，不能替换，总数另放 sitePostCount
export const FRESH_GLOBAL_KEYS = [
  'customMenu',
  'customNav',
  'notice',
  'latestPosts',
  'categoryOptions',
  'tagOptions',
  'sitePostCount',
  // 全站文章列表，浏览器端把 Notion 内链换成站内地址用（components/ExternalPlugins.js）；发新文后老页面也能换对（12-19）
  'allLinkPages'
]

const cache = {}

function load(locale) {
  if (!cache[locale]) {
    cache[locale] = fetch(`/_global/${encodeURIComponent(locale)}.json`, {
      cache: 'no-cache'
    })
      .then(r => (r.ok ? r.json() : null))
      .catch(() => null)
  }
  return cache[locale]
}

export function useFreshGlobalProps(pageProps) {
  const { locale = 'zh-CN' } = useRouter()
  const [fresh, setFresh] = useState(null)

  useEffect(() => {
    if (!ENABLED) return
    let alive = true
    load(locale).then(d => {
      if (alive && d && typeof d === 'object') setFresh({ locale, d })
    })
    return () => {
      alive = false
    }
  }, [locale])

  return useMemo(() => {
    if (!fresh || fresh.locale !== locale || !pageProps) return pageProps
    const merged = { ...pageProps }
    for (const k of FRESH_GLOBAL_KEYS) {
      if (fresh.d[k] !== undefined && fresh.d[k] !== null) merged[k] = fresh.d[k]
    }
    return merged
  }, [fresh, locale, pageProps])
}
