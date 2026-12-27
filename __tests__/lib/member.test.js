import { memberHref, withMemberMenu } from '@/lib/utils/member'

const links = [{ href: '/', name: '首页' }, { href: '/archive', name: '历史归档' }]

describe('会员权益入口', () => {
  test('中文菜单里排在首页后面，不改原数组', () => {
    expect(withMemberMenu(links, 'zh-CN').map(l => l.name)).toEqual(['首页', '会员权益', '历史归档'])
    expect(links).toHaveLength(2)
  })
  test('英文站菜单不变', () => {
    expect(withMemberMenu(links, 'en')).toBe(links)
  })
  test('菜单没有首页时放最前；空菜单不处理', () => {
    expect(withMemberMenu([links[1]], 'zh-CN')[0].name).toBe('会员权益')
    expect(withMemberMenu([], 'zh-CN')).toEqual([])
  })
  test('来源参数', () => {
    expect(memberHref('home')).toBe('/member?from=home')
  })
})
