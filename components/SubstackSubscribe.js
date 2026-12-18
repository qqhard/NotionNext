import { siteConfig } from '@/lib/config'
import { useRouter } from 'next/router'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

// 订阅框文案（作者 12-19 定稿）：只引导免费订阅，不提付费；日报周报页和长文用同一套
const COPY = {
  en: {
    title: 'Subscribe to Recsys Frontier',
    desc: 'Daily and weekly briefings, essays and series on recommender systems and LLMs, delivered to your inbox. Every paper explained: the method and its online gains. Unsubscribe anytime.',
    placeholder: 'Your email',
    button: 'Subscribe'
  },
  zh: {
    title: '订阅 Recsys Frontier',
    desc: '推荐系统和大模型的日报、周报、长文与连载送到邮箱，每篇论文讲清做法和线上收益。随时退订。',
    placeholder: '输入邮箱',
    button: '订阅'
  }
}

// 正文顶层块少于这个数就不往中间插，放文末
const MIN_BLOCKS = 8

const CSS = `
.ss-cta{display:flex;flex-wrap:wrap;align-items:center;gap:10px 20px;width:100%;box-sizing:border-box;margin:.75rem 0;padding:14px 18px;border:1px solid #fed7aa;border-left:4px solid #FF6719;border-radius:10px;background:#fff7ed;text-align:left}
.ss-cta .ss-l{flex:1 1 260px;min-width:0}
.ss-cta .ss-t{font-weight:700;font-size:15px;color:#111827;line-height:1.5;margin:0}
.ss-cta .ss-d{font-size:13px;color:#6b7280;line-height:1.5;margin:2px 0 0}
.ss-cta .ss-r{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px}
.ss-cta form.ss-f{display:flex;align-items:stretch;margin:0;border:1px solid #fdba74;border-radius:999px;background:#fff;overflow:hidden;max-width:100%}
.ss-cta form.ss-f input{flex:1 1 auto;min-width:0;width:190px;border:0;outline:0;background:transparent;padding:4px 12px;font-size:13px;line-height:1.5;color:#111827}
.ss-cta form.ss-f button{flex:none;border:0;background:#FF6719;color:#fff;font-weight:600;font-size:13px;line-height:1.5;padding:4px 14px;cursor:pointer;white-space:nowrap}
.ss-cta form.ss-f button:hover{background:#E85A0C}
.dark .ss-cta form.ss-f{background:#111827;border-color:#4b5563}
.dark .ss-cta form.ss-f input{color:#f3f4f6}
.ss-cta a.ss-b{display:inline-block;background:#FF6719;color:#fff;font-weight:600;font-size:13px;line-height:1.5;padding:4px 14px;border-radius:999px;text-decoration:none;white-space:nowrap;border:0}
.ss-cta a.ss-b:hover{background:#E85A0C}
.ss-cta a.ss-x{font-size:13px;line-height:1.5;color:#B14B43;text-decoration:none;white-space:nowrap;border:0}
.ss-cta a.ss-x:hover{text-decoration:underline}
.dark .ss-cta{background:#1f2937;border-color:#374151;border-left-color:#FF6719}
.dark .ss-cta .ss-t{color:#f3f4f6}
.dark .ss-cta .ss-d{color:#9ca3af}
.dark .ss-cta a.ss-x{color:#e8a39d}
.ss-cta-end .ss-cta{margin:2rem 0 1.5rem}
@media (max-width:640px){.ss-cta{flex-direction:column;text-align:center;gap:8px;padding:12px 16px}.ss-cta .ss-l{flex:none}.ss-cta .ss-r{justify-content:center;width:100%}.ss-cta form.ss-f{width:100%}.ss-cta form.ss-f input{width:auto}}
`

const isHeading = el => /^H[1-4]$/.test(el.tagName) || el.classList.contains('notion-h')
const headingLevel = el => Number((el.className.match(/(?:^|\s)notion-h([1-4])(?:\s|$)/) || [])[1]) || Number(el.tagName[1]) || 9
const isBlank = el => el && el.classList.contains('notion-blank')

/**
 * 在正文顶层块里找插入点：50% 处；±15% 内有小标题就放在小标题前；否则放在 50% 处，避免紧跟小标题
 * 小标题前面紧挨着上一级标题时，移到上一级标题之前，不把连续标题隔开
 * 返回要插在它前面的块，找不到（正文太短）返回 null
 */
function findAnchor(main) {
  const kids = [...main.children].filter(e => !e.classList.contains('notion-viewport') && !e.classList.contains('ss-cta-slot'))
  const n = kids.length
  if (n < MIN_BLOCKS) return null
  const mid = Math.ceil(n * 0.5)
  const win = Math.max(2, Math.round(n * 0.15))
  for (let d = 0; d <= win; d++) {
    for (const i of [mid + d, mid - d]) {
      if (i > 0 && i < n && isHeading(kids[i])) {
        let at = i
        while (at > 1 && isHeading(kids[at - 1]) && headingLevel(kids[at - 1]) < headingLevel(kids[at])) at--
        return kids[at]
      }
    }
  }
  let at = mid
  while (at > 1 && isHeading(kids[at - 1])) at--
  return kids[at]
}

/**
 * 订阅横条（作者 2026-12-08 确认样式；12-19 加邮箱框、文末再放一个）：文中放在正文 50% 处，文末再放一个；正文太短时只出文末
 * 锁定中的文章由 SubstackPaywall 负责，这里不出；中文站多一个小报童入口
 */
export default function SubstackSubscribe({ post }) {
  const en = /^en/i.test(useRouter()?.locale || '')
  const [slot, setSlot] = useState(null)
  const [ready, setReady] = useState(false)
  const enabled = post?.type === 'Post' && !post?.paywall

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    let tries = 0
    let holder = null
    const hidden = []
    const mount = () => {
      if (cancelled) return
      const main = document.querySelector('#notion-article main.notion-page')
      if (!main && tries++ < 20) return setTimeout(mount, 150)
      const anchor = main && findAnchor(main)
      if (anchor) {
        holder = document.createElement('div')
        holder.className = 'ss-cta-slot'
        holder.style.width = '100%'
        main.insertBefore(holder, anchor)
        // 作者用空行分节，卡片顶替相邻空行，免得上下留白过大
        for (const el of [holder.previousElementSibling, holder.nextElementSibling]) {
          if (isBlank(el)) { el.style.display = 'none'; hidden.push(el) }
        }
        setSlot(holder)
      }
      setReady(true)
    }
    mount()
    return () => {
      cancelled = true
      hidden.forEach(el => { el.style.display = '' })
      if (holder) holder.remove()
      setSlot(null)
      setReady(false)
    }
  }, [enabled, post?.id])

  if (!enabled || !ready) return null
  const base = String(siteConfig('PAYWALL_SUBSTACK_URL', 'https://recsysfrontier.substack.com') || '').replace(/\/+$/, '')
  if (!base) return null
  const C = COPY[en ? 'en' : 'zh']
  const xiaobotUrl = en ? '' : siteConfig('PAYWALL_XIAOBOT_URL', '')
  const slug = String(post?.slug || '').split('/').pop()

  // 填邮箱后打开 Substack 订阅页并预填邮箱，读者在那边点一下确认。
  // 官方 iframe 嵌入框直接提交会被 Substack 的风控拦（12-19 实测 403），所以走预填跳转；utm_medium 区分文中 / 文末
  const subUrl = (pos, email) =>
    `${base}/subscribe?${email ? 'email=' + encodeURIComponent(email) + '&' : ''}utm_source=blog&utm_medium=${pos}&utm_campaign=${encodeURIComponent(slug)}`
  const onSubmit = pos => e => {
    e.preventDefault()
    const email = String(e.currentTarget.elements.email?.value || '').trim()
    window.open(subUrl(pos, email), '_blank', 'noopener')
  }
  const card = (pos, withStyle) => (
    <section id={pos === 'mid' ? 'substack-subscribe' : 'substack-subscribe-end'} className='ss-cta' data-pos={pos}>
      {withStyle && <style>{CSS}</style>}
      <div className='ss-l'>
        <p className='ss-t'>{C.title}</p>
        <p className='ss-d'>{C.desc}</p>
      </div>
      <div className='ss-r'>
        <form className='ss-f' onSubmit={onSubmit(pos)}>
          <input type='email' name='email' placeholder={C.placeholder} aria-label={C.placeholder} autoComplete='email' />
          <button type='submit'>{C.button} →</button>
        </form>
        {xiaobotUrl && (
          <a className='ss-x' href={xiaobotUrl} target='_blank' rel='noopener noreferrer'>
            国内读者：小报童订阅 →
          </a>
        )}
      </div>
    </section>
  )
  // 文中一个（正文 50% 处）+ 文末一个（正文结束后、评论区之前）；正文太短插不进中间时只出文末那个
  return (
    <>
      {slot && createPortal(card('mid', true), slot)}
      <div className='ss-cta-end'>{card('end', !slot)}</div>
    </>
  )
}
