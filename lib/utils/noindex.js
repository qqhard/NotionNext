import { siteConfig } from '@/lib/config'

/**
 * 日报、周报这类自动汇总的文章不加载广告。
 * 2026-12-19 作者定：恢复 Google 收录（去掉 noindex、加回 sitemap），这里只剩广告判断在用。
 */
const getNoindexTags = () =>
  String(siteConfig('NOINDEX_TAGS', '日报,周报,Daily,Weekly') || '')
    .split(',')
    .map(tag => tag.trim())
    .filter(Boolean)

export function isNoindexPost(post) {
  const tags = post?.tags
  if (!Array.isArray(tags) || tags.length === 0) return false
  const noindexTags = getNoindexTags()
  return tags.some(tag => noindexTags.includes(tag))
}
