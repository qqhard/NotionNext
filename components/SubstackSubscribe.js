import { siteConfig } from '@/lib/config'
import { useRouter } from 'next/router'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

// 订阅框文案（作者 12-19 换成订阅页新文案）：只引导免费订阅，不提付费；日报周报页和长文用同一套
const COPY = {
  en: {
    title: 'Subscribe to Recsys Frontier',
    desc: 'Tracking the frontier of recommender systems and AI. Daily and weekly briefings: new papers and industry news every day and every week, each explaining the method and its online gains. Essays and series: one topic explained in depth. New posts arrive in your inbox as soon as they are published.',
    placeholder: 'Your email',
    button: 'Subscribe',
    note: 'Unsubscribe anytime',
    after: 'Submitting your email subscribes you right away. You can close the plan page that opens next.',
    terms: 'By subscribing you agree to Substack\'s',
    tos: 'Terms',
    privacy: 'Privacy Policy'
  },
  zh: {
    title: '订阅 Recsys Frontier',
    desc: '追踪推荐系统及 AI 领域前沿。日报周报：每天、每周的新论文和业界动态，每篇讲清做法和线上收益。长文与连载：一个专题讲透，新文章第一时间送到邮箱。',
    placeholder: '输入邮箱',
    button: '订阅',
    note: '随时退订',
    after: '提交邮箱即已订阅，之后弹出的付费方案页可直接关掉',
    terms: '订阅即表示同意 Substack 的',
    tos: '使用条款',
    privacy: '隐私政策'
  }
}

// 正文顶层块少于这个数就不往中间插，放文末
const MIN_BLOCKS = 8

const CSS = `
.ss-cta{display:block;width:100%;box-sizing:border-box;margin:1rem 0;padding:16px 18px 12px;border:1px solid #ececec;border-radius:12px;background:#fff;text-align:left}
.ss-cta .ss-t{font-weight:700;font-size:16px;color:#111827;line-height:1.5;margin:0}
.ss-cta .ss-d{font-size:13.5px;color:#6b7280;line-height:1.65;margin:4px 0 12px}
.ss-cta .ss-n{font-size:12px;color:#9ca3af;line-height:1.5;margin:8px 0 0}
.ss-cta .ss-n a{color:#9ca3af;text-decoration:underline;text-underline-offset:2px;border:0}
/* 小报童引导：作者 12-19 嫌不明显，粗体 + 和订阅按钮同系的橙色 */
.ss-cta .ss-n a.ss-x{text-decoration:none;font-weight:700;color:#ea580c;font-size:13px}
.ss-cta .ss-n a.ss-x:hover{color:#c2410c}
.dark .ss-cta .ss-n a.ss-x{color:#fb923c}
.dark .ss-cta{background:#1f2937;border-color:#374151}
.dark .ss-cta .ss-t{color:#f3f4f6}
.dark .ss-cta .ss-d{color:#9ca3af}
.ss-cta-end .ss-cta{margin:2rem 0 1.5rem}
.ss-cta .ss-n.ss-a{color:#6b7280;margin-top:6px}
.ss-cta .ss-ifw{height:44px;overflow:hidden;border-radius:8px}
.ss-cta .ss-if{display:block;width:100%;height:150px;margin-top:-22px;border:0;background:#fff;color-scheme:light}
`

const isHeading = el => /^H[1-4]$/.test(el.tagName) || el.classList.contains('notion-h')
const headingLevel = el => Number((el.className.match(/(?:^|\s)notion-h([1-4])(?:\s|$)/) || [])[1]) || Number(el.tagName[1]) || 9
const isList = el => el && /^(UL|OL)$/.test(el.tagName)
const isBlank = el => el && el.classList.contains('notion-blank')

// 文中框放在正文字数的这个位置（作者 12-19 19:0x 定：按正文字数算，不按高度、不按块数；
// 原按块数取一半，日报周报前面表格图片多，框落到 70% 处，看着像在末尾）
const TARGET = 0.5
// 目标位置上下这个范围（按字数比例）内有小标题就放在小标题前
const WINDOW = 0.1

// 一个块的正文可见字数：含表格、列表、引用里的字，不含图片、代码块、公式；空白不算
function textLen(el) {
  if (el.matches('pre, .notion-code, .notion-equation-block')) return 0
  const c = el.cloneNode(true)
  c.querySelectorAll('pre, .notion-code, .notion-equation, script, style').forEach(x => x.remove())
  return (c.textContent || '').replace(/\s+/g, '').length
}

/**
 * 在正文顶层块里找插入点：累计正文字数到一半处；±10% 字数内有小标题就放在离目标最近的小标题前；
 * 否则放在离目标最近的块边界，避免紧跟小标题、不切断连续列表（表格、代码块本身是整块）
 * 小标题前面紧挨着上一级标题时，移到上一级标题之前，不把连续标题隔开
 * 返回要插在它前面的块，找不到（正文太短）返回 null
 */
function findAnchor(main) {
  const kids = [...main.children].filter(e => !e.classList.contains('notion-viewport') && !e.classList.contains('ss-cta-slot'))
  const n = kids.length
  if (n < MIN_BLOCKS) return null
  const lens = kids.map(textLen)
  const total = lens.reduce((x, y) => x + y, 0) || 1
  const before = [0]
  for (let i = 0; i < n; i++) before.push(before[i] + lens[i])
  const at0 = i => before[i] / total
  let best = -1
  let bestD = 9
  for (let i = 1; i < n; i++) {
    const d = Math.abs(at0(i) - TARGET)
    if (isHeading(kids[i]) && d <= WINDOW && d < bestD) { best = i; bestD = d }
  }
  if (best < 0) {
    for (let i = 1; i < n; i++) {
      const d = Math.abs(at0(i) - TARGET)
      if (!isHeading(kids[i - 1]) && !(isList(kids[i - 1]) && isList(kids[i])) && d < bestD) { best = i; bestD = d }
    }
  }
  if (best < 0) best = Math.ceil(n * TARGET)
  let at = best
  while (at > 1 && isHeading(kids[at - 1]) && (!isHeading(kids[at]) || headingLevel(kids[at - 1]) < headingLevel(kids[at]))) at--
  return kids[at]
}

/**
 * 订阅横条（作者 2026-12-08 确认样式；12-19 加邮箱框、文末再放一个）：文中放在正文字数 50% 处，文末再放一个；正文太短时只出文末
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

  // B 版：官方嵌入框（12-19 真机实测可订阅），只露出邮箱框和按钮那一行；
  // 官方条款被裁掉，在下面用自己的小字补上条款和隐私政策链接；utm_medium 区分文中 / 文末
  const embedUrl = pos =>
    `${base}/embed?utm_source=blog&utm_medium=${pos}&utm_campaign=${encodeURIComponent(slug)}`
  const card = (pos, withStyle) => (
    <section id={pos === 'mid' ? 'substack-subscribe' : 'substack-subscribe-end'} className='ss-cta' data-pos={pos}>
      {withStyle && <style>{CSS}</style>}
      <p className='ss-t'>{C.title}</p>
      <p className='ss-d'>{C.desc}</p>
        <div className='ss-ifw'>
          <iframe className='ss-if' src={embedUrl(pos)} title={C.title} loading='lazy' scrolling='no' />
        </div>
        <p className='ss-n ss-a'>{C.after}</p>
        <p className='ss-n'>
          {C.note} · {C.terms}{' '}
          <a href='https://substack.com/tos' target='_blank' rel='noopener noreferrer'>{C.tos}</a>
          {en ? ' and ' : '和'}
          <a href='https://substack.com/privacy' target='_blank' rel='noopener noreferrer'>{C.privacy}</a>
          {xiaobotUrl && (
            <>
              {' · '}
              <a className='ss-x' href={xiaobotUrl} target='_blank' rel='noopener noreferrer'>国内读者：小报童订阅 →</a>
            </>
          )}
        </p>
    </section>
  )
  // 文中一个（正文字数 50% 处）+ 文末一个（正文结束后、评论区之前）；正文太短插不进中间时只出文末那个
  return (
    <>
      {slot && createPortal(card('mid', true), slot)}
      <div className='ss-cta-end'>{card('end', !slot)}</div>
    </>
  )
}
