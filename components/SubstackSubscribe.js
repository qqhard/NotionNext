import SmartLink from '@/components/SmartLink'
import { siteConfig } from '@/lib/config'
import { memberHref } from '@/lib/utils/member'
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
/* 国内入口：作者 12-19 嫌不明显，粗体 + 和订阅按钮同系的橙色 */
.ss-cta .ss-n a.ss-x{text-decoration:none;font-weight:700;color:#ea580c;font-size:13px}
.ss-cta .ss-n a.ss-x:hover{color:#c2410c}
.dark .ss-cta .ss-n a.ss-x{color:#fb923c}
.dark .ss-cta{background:#1f2937;border-color:#374151}
.dark .ss-cta .ss-t{color:#f3f4f6}
.dark .ss-cta .ss-d{color:#9ca3af}
.ss-cta-end .ss-cta{margin:2rem 0 1.5rem}
.ss-cta .ss-n.ss-a{color:#6b7280;margin-top:6px}
/* 文末卡片底部的会员权益入口（作者 2026-12-27）：和订阅卡合在一起，不另起一张 */
.ss-cta .ss-m{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:12px -18px -12px;padding:10px 18px;border-top:1px solid #ffedd5;background:#fff7ed;border-radius:0 0 12px 12px;font-size:13px;line-height:1.55;color:#374151}
.ss-cta .ss-m a{flex:none;font-weight:700;color:#ea580c;text-decoration:none;border:0}
.dark .ss-cta .ss-m{background:#374151;border-color:#4b5563;color:#e5e7eb}
.dark .ss-cta .ss-m a{color:#fb923c}
.ss-cta .ss-ifw{height:44px;overflow:hidden;border-radius:8px}
.ss-cta .ss-if{display:block;width:100%;height:150px;margin-top:-22px;border:0;background:#fff;color-scheme:light}
`

const isHeading = el => /^H[1-4]$/.test(el.tagName) || el.classList.contains('notion-h')
const isList = el => el && /^(UL|OL)$/.test(el.tagName)
const isBlank = el => el && el.classList.contains('notion-blank')

// 一个块的正文字数：含表格、列表、引用里的字，不含代码块、公式；空白不算
function textLen(el) {
  if (el.matches('pre, .notion-code, .notion-equation-block')) return 0
  const c = el.cloneNode(true)
  c.querySelectorAll('pre, .notion-code, .notion-equation').forEach(x => x.remove())
  return (c.textContent || '').replace(/\s+/g, '').length
}

/**
 * 找文中框的插入点（作者 12-19 19:0x 定，最简单的做法）：遍历正文顶层块累加字数，插在累计过半的那个块之后（这个块很长时取前后离一半近的一边）；
 * 落在连续列表中间就挪到列表后面；正好落在小标题后就放到小标题前。返回要插在它前面的块；正文太短或插不进中间返回 null
 */
function findAnchor(main) {
  const kids = [...main.children].filter(e => !e.classList.contains('notion-viewport') && !e.classList.contains('ss-cta-slot'))
  if (kids.length < MIN_BLOCKS) return null
  const lens = kids.map(textLen)
  const half = lens.reduce((x, y) => x + y, 0) / 2
  let sum = 0
  let i = 0
  while (i < kids.length && (sum += lens[i]) < half) i++
  // 过半的那个块很长时，插在它前面还是后面，取离一半近的一边
  if (i > 0 && sum - half > half - (sum - lens[i])) i--
  i++
  while (i < kids.length && isList(kids[i - 1]) && isList(kids[i])) i++
  // 过半的块正好是小标题时，框放到小标题前面，不把标题和它的正文隔开
  if (i < kids.length && isHeading(kids[i - 1])) i--
  return kids[i] || null
}

/**
 * 订阅横条（作者 2026-12-08 确认样式；12-19 加邮箱框、文末再放一个）：文中放在正文字数过半处，文末再放一个；正文太短时只出文末
 * 锁定中的文章由 SubstackPaywall 负责，这里不出；中文站多一个墨栈入口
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
  const inkstackUrl = en ? '' : siteConfig('PAYWALL_INKSTACK_SUBSCRIBE_URL', '')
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
          {inkstackUrl && (
            <>
              {' · '}
              <a className='ss-x' href={inkstackUrl} target='_blank' rel='noopener noreferrer'>国内读者：墨栈订阅 →</a>
            </>
          )}
        </p>
        {pos === 'end' && !en && (
          <div className='ss-m'>
            <span>付费会员当天读全文，还能用研究图谱和播客卡片</span>
            <SmartLink href={memberHref('article')}>看会员权益 →</SmartLink>
          </div>
        )}
    </section>
  )
  // 文中一个（正文字数过半处）+ 文末一个（正文结束后、评论区之前）；正文太短插不进中间时只出文末那个
  return (
    <>
      {slot && createPortal(card('mid', true), slot)}
      <div className='ss-cta-end'>{card('end', !slot)}</div>
    </>
  )
}
