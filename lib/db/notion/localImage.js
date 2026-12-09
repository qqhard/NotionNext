/**
 * 图片本地化（2026-12 博客迁 Cloudflare 静态站后启用，NEXT_PUBLIC_IMAGE_LOCALIZE=true）
 *
 * 博客 Notion 库取消「发布到网页」后，notion.so/image 代理要登录才能读，读者打不开。
 * 这里把要走 Notion 图片代理的地址换成本站 /nimg/<哈希>.<扩展名>：
 * - 服务端和浏览器算出同一个地址（纯函数），不会有 hydration 差异
 * - 服务端把「本站地址 → Notion 原地址」记进清单（lib/server/localImageManifest.js 注册记录函数），
 *   抓静态页时 cf/incremental.py 按清单带访客 token 下载图片到 /nimg/
 */
const ENABLED = process.env.NEXT_PUBLIC_IMAGE_LOCALIZE === 'true'

// cyrb53：53 位字符串哈希，服务端和浏览器结果一致
function cyrb53(str, seed = 0) {
  let h1 = 0xdeadbeef ^ seed
  let h2 = 0x41c6ce57 ^ seed
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507)
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507)
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0')
}

const EXTS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif', 'bmp', 'ico']

function guessExt(url) {
  let s = url
  try {
    s = decodeURIComponent(url.split('?')[0])
  } catch {}
  const m = s.toLowerCase().match(/\.([a-z0-9]{2,5})(?:$|[?#:])/g)
  const last = m && m[m.length - 1].replace(/[^a-z0-9]/g, '')
  return last && EXTS.includes(last) ? '.' + (last === 'jpeg' ? 'jpg' : last) : ''
}

/**
 * Notion 图片代理地址 → 本站地址；不是代理地址的原样返回
 * @param {string} url
 * @param {string} notionHost
 */
export function localizeImage(url, notionHost) {
  if (!ENABLED || !url || typeof url !== 'string') return url
  const isProxy =
    /^https:\/\/(www\.)?notion\.so\/image\//.test(url) ||
    (notionHost && url.startsWith(notionHost + '/image/'))
  if (!isProxy) return url
  const local = '/nimg/' + cyrb53(url) + guessExt(url)
  if (typeof window === 'undefined' && globalThis.__recordLocalImage) {
    globalThis.__recordLocalImage(local, url)
  }
  return local
}
