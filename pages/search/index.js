import BLOG from '@/blog.config'
import { siteConfig } from '@/lib/config'
import { fetchGlobalAllData } from '@/lib/db/SiteDataApi'
import { DynamicLayout } from '@/themes/theme'
import { useRouter } from 'next/router'
import { useEffect, useState } from 'react'

/**
 * 搜索路由：只按标题搜，在浏览器端完成（博客是 Cloudflare Pages 静态站，2026-12-15）
 * 标题索引由 cf/incremental.py 每轮构建写到 /_search/<locale>.json（标题、链接、日期，不含正文），
 * 进入搜索页才加载。中文按子串、英文不分大小写，多个词用空格隔开时都要命中；结果按时间倒序。
 * 旧的 /search/<关键词> 地址由 cf/static/_redirects 跳到 /search?s=<关键词>。
 */
const indexCache = {}
function loadIndex(locale) {
  if (!indexCache[locale]) {
    indexCache[locale] = fetch(`/_search/${encodeURIComponent(locale)}.json`, {
      cache: 'no-cache'
    })
      .then(r => (r.ok ? r.json() : []))
      .catch(() => [])
  }
  return indexCache[locale]
}

export function matchTitle(title, keyword) {
  const t = String(title || '').toLowerCase()
  const words = String(keyword || '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
  return words.length > 0 && words.every(w => t.includes(w))
}

const Search = props => {
  const router = useRouter()
  const keyword = router.isReady ? String(router.query?.s || '').trim() : ''
  const [found, setFound] = useState(null)

  useEffect(() => {
    if (!router.isReady) return
    if (!keyword) {
      setFound([])
      return
    }
    let alive = true
    setFound(null)
    loadIndex(router.locale || BLOG.LANG).then(list => {
      if (!alive) return
      setFound(
        list
          .filter(p => matchTitle(p.t, keyword))
          .sort((a, b) => (b.d || '').localeCompare(a.d || ''))
          .map(p => ({
            id: p.h,
            href: p.h,
            title: p.t,
            category: p.c || '',
            publishDate: p.d ? Date.parse(p.d) : null,
            date: { start_date: p.d }
          }))
      )
    })
    return () => {
      alive = false
    }
  }, [router.isReady, router.locale, keyword])

  const posts = found || []
  props = {
    ...props,
    posts,
    postCount: posts.length,
    keyword,
    searchLoading: found === null
  }

  const theme = siteConfig('THEME', BLOG.THEME, props.NOTION_CONFIG)
  return <DynamicLayout theme={theme} layoutName='LayoutSearch' {...props} />
}

/**
 * 页面本身不再带文章列表（以前把全部文章的摘要塞进页面，600 多 KB），结果来自标题索引
 */
export async function getStaticProps({ locale }) {
  const props = await fetchGlobalAllData({
    from: 'search-props',
    locale
  })
  props.posts = []
  delete props.allPages
  return {
    props,
    revalidate: process.env.EXPORT
      ? undefined
      : siteConfig(
          'NEXT_REVALIDATE_SECOND',
          BLOG.NEXT_REVALIDATE_SECOND,
          props.NOTION_CONFIG
        )
  }
}

export default Search
