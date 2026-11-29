/**
 * 首页「日报 · 周报」卡片的数据（作者 2026-11-29 选方案 B）
 * 推荐、AI 两组，各取最新一期周报和最近 4 期日报；只留卡片要用的字段，避免首页 props 变大
 */
const DAILY_TAGS = ['日报', 'Daily']
const WEEKLY_TAGS = ['周报', 'Weekly']
const isRec = page => /推荐|rec/i.test(String(page?.category || ''))
const isAI = page => /^ai|ai技术|ai tech/i.test(String(page?.category || '').replace(/\s+/g, ' '))
const hasTag = (page, tags) => Array.isArray(page?.tags) && page.tags.some(tag => tags.includes(tag))

const pick = page => ({
  title: page.title || '',
  href: page.href || `/article/${page.slug}`,
  day: page.publishDay || page.date?.start_date || '',
  summary: String(page.summary || '').slice(0, 90)
})

const time = page => Number(new Date(page.publishDate || page.publishDay || 0)) || 0

function group(pages, match) {
  const list = pages.filter(match).sort((a, b) => time(b) - time(a))
  const weekly = list.find(page => hasTag(page, WEEKLY_TAGS))
  const dailies = list.filter(page => hasTag(page, DAILY_TAGS) && !hasTag(page, WEEKLY_TAGS)).slice(0, 4)
  return { weekly: weekly ? pick(weekly) : null, dailies: dailies.map(pick) }
}

export function buildReportCards(allPages) {
  const pages = (allPages || []).filter(
    page => page?.type === 'Post' && page?.status === 'Published' && (hasTag(page, DAILY_TAGS) || hasTag(page, WEEKLY_TAGS))
  )
  if (!pages.length) return null
  return { rec: group(pages, isRec), ai: group(pages, isAI) }
}
