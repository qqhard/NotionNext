import BLOG from '@/blog.config'
import { siteConfig } from '@/lib/config'

/**
 * ISR 缓存时间（2026-11-29 作者定：文章几乎不改，页面不再按时间重建，省 Vercel ISR / CPU 费用）
 *
 * - 文章页、独立页面：false，生成一次后一直用缓存；内容有改动时由 n8n「博客列表页刷新」
 *   查 Notion last_edited_time，主动 POST /api/revalidate 刷那一篇（手动刷同样可以）
 * - 按天数锁定的付费文：缓存到解锁时刻，解锁后第一次访问自动重建
 * - 手动锁定（need_pay）的文章：false，放开时脚本会主动刷新
 * - 列表页（首页、归档、分类、标签、分页）和 404：NEXT_REVALIDATE_LIST_SECOND（默认 7 天）兜底，
 *   新文章由 n8n 在 Notion 有改动时主动刷新
 * - 设了密码的文章沿用 NEXT_REVALIDATE_SECOND
 */
export function getListRevalidate(props) {
  const list = Number(BLOG.NEXT_REVALIDATE_LIST_SECOND)
  if (list > 0) return list
  return siteConfig('NEXT_REVALIDATE_SECOND', BLOG.NEXT_REVALIDATE_SECOND, props?.NOTION_CONFIG)
}

export function getPostRevalidate(props, now = Date.now()) {
  const post = props?.post
  // 404：缓存久一点，爬虫乱扫的地址不用每天重建；新文章发布前被访问过的，n8n 会检查并刷新
  if (!post) return getListRevalidate(props)
  if (post.password) {
    return siteConfig('NEXT_REVALIDATE_SECOND', BLOG.NEXT_REVALIDATE_SECOND, props?.NOTION_CONFIG)
  }
  const freeAt = post.paywall?.freeAt
  if (Number.isFinite(freeAt)) {
    // 解锁后 1 分钟过期；至少 60 秒，避免时钟误差导致刚解锁又立刻重建
    return Math.max(60, Math.ceil((freeAt - now) / 1000) + 60)
  }
  return false
}
