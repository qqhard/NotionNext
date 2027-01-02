import { addSubstackUtm, withSubstackUtm } from '@/lib/cf/substackUtm'

test('Substack 链接加 utm_source=blog', () => {
  expect(addSubstackUtm('https://recsysfrontier.substack.com/p/x')).toBe('https://recsysfrontier.substack.com/p/x?utm_source=blog')
  expect(addSubstackUtm('https://recsysfrontier.substack.com/subscribe?a=1#h')).toBe('https://recsysfrontier.substack.com/subscribe?a=1&utm_source=blog#h')
  expect(addSubstackUtm('https://substack.com/@x')).toBe('https://substack.com/@x?utm_source=blog')
})

test('已有 utm 或非 Substack 不动', () => {
  expect(addSubstackUtm('https://recsysfrontier.substack.com/p/x?utm_source=x')).toBe('https://recsysfrontier.substack.com/p/x?utm_source=x')
  expect(addSubstackUtm('https://evilsubstack.com/p')).toBe('https://evilsubstack.com/p')
  expect(addSubstackUtm('https://blog.recsys-frontier.com/a')).toBe('https://blog.recsys-frontier.com/a')
  expect(addSubstackUtm('/article/x')).toBe('/article/x')
})

describe('withSubstackUtm', () => {
  const S = 'https://recsysfrontier.substack.com'
  it.each([
    [`${S}/p/a`, `${S}/p/a?utm_source=blog&utm_medium=nav`],
    [S, `${S}/?utm_source=blog&utm_medium=nav`],
    [`${S}/p/a?x=1#sec`, `${S}/p/a?x=1&utm_source=blog&utm_medium=nav#sec`],
    [`${S}/p/a?utm_source=x`, `${S}/p/a?utm_source=x`],
    ['https://other.substack.com/p/a', 'https://other.substack.com/p/a'],
    [`${S}.evil.com/`, `${S}.evil.com/`],
    ['/article/a', '/article/a'],
    [undefined, undefined]
  ])('%s', (a, b) => expect(withSubstackUtm(a, 'nav')).toBe(b))
})
