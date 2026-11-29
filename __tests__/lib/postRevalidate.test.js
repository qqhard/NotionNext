jest.mock('@/lib/config', () => ({ siteConfig: () => 86400 }))
jest.mock('@/blog.config', () => ({
  __esModule: true,
  default: {
    NEXT_REVALIDATE_SECOND: 86400,
    NEXT_REVALIDATE_LIST_SECOND: 604800
  }
}))
import { getListRevalidate, getPostRevalidate } from '@/lib/utils/revalidate'

const DAY = 24 * 60 * 60 * 1000
const now = Date.UTC(2026, 10, 29)
const run = post => getPostRevalidate({ post }, now)
const post = { type: 'Post', publishDate: now - 30 * DAY }

describe('getPostRevalidate', () => {
  test('文章和独立页面不按时间重建', () => {
    expect(run(post)).toBe(false)
    expect(run({ ...post, publishDate: now - DAY })).toBe(false)
    expect(run({ ...post, type: 'Page' })).toBe(false)
    expect(run({ ...post, publishDate: undefined })).toBe(false)
  })
  test('手动锁定的文章不按时间重建', () => {
    expect(run({ ...post, paywall: { freeAt: null } })).toBe(false)
  })
  test('按天数锁定的文章缓存到解锁之后 1 分钟', () => {
    expect(run({ ...post, paywall: { freeAt: now + 2 * DAY } })).toBe(2 * 86400 + 60)
    expect(run({ ...post, paywall: { freeAt: now - 1000 } })).toBe(60)
  })
  test('密码文章沿用默认，404 用列表页兜底时间', () => {
    expect(run({ ...post, password: 'protected' })).toBe(86400)
    expect(run(null)).toBe(604800)
  })
})

describe('getListRevalidate', () => {
  test('列表页 7 天兜底', () => {
    expect(getListRevalidate({})).toBe(604800)
  })
})
