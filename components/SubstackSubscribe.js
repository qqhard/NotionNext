import { siteConfig } from '@/lib/config'
import { useRouter } from 'next/router'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

// 日报周报：锁定期间有付费卡，解锁后放订阅卡（文案不同）
const REPORT_TAGS = ['Daily', 'Weekly', '日报', '周报']
const REPORT_CATEGORIES = ['AI Tech Report', 'Rec Tech Report', 'AI技术报告', '推荐技术报告']

const COPY = {
  en: {
    post: ['Get new essays by email', 'How recommender systems scale, from models to infra. Free to subscribe.', 'Subscribe on Substack'],
    report: ['Get every issue by email', 'Daily and weekly briefings on recommender systems and AI. Free to subscribe.', 'Subscribe on Substack']
  },
  zh: {
    post: ['订阅 Recsys Frontier，新文章送到邮箱', '推荐系统怎么 Scale，从模型到 Infra。免费订阅，随时退订。', '在 Substack 订阅'],
    report: ['订阅日报周报，每期送到邮箱', '推荐系统与 AI 的每日动态、每周解读，免费订阅。', '在 Substack 订阅']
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
.ss-cta a.ss-b{display:inline-block;background:#FF6719;color:#fff;font-weight:600;font-size:13px;line-height:1.5;padding:4px 14px;border-radius:999px;text-decoration:none;white-space:nowrap;border:0}
.ss-cta a.ss-b:hover{background:#E85A0C}
.ss-cta a.ss-x{font-size:13px;line-height:1.5;color:#B14B43;text-decoration:none;white-space:nowrap;border:0}
.ss-cta a.ss-x:hover{text-decoration:underline}
.dark .ss-cta{background:#1f2937;border-color:#374151;border-left-color:#FF6719}
.dark .ss-cta .ss-t{color:#f3f4f6}
.dark .ss-cta .ss-d{color:#9ca3af}
.dark .ss-cta a.ss-x{color:#e8a39d}
.ss-cta-end .ss-cta{margin:2rem 0 1.5rem}
@media (max-width:640px){.ss-cta{flex-direction:column;text-align:center;gap:8px;padding:12px 16px}.ss-cta .ss-l{flex:none}.ss-cta .ss-r{justify-content:center}}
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
 * 订阅横条（作者 2026-12-08 确认样式）：放在正文 50% 处，正文太短或找不到正文时放文末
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
  const isReport =
    REPORT_CATEGORIES.includes(post?.category) ||
    (Array.isArray(post?.tags) && post.tags.some(tag => REPORT_TAGS.includes(tag)))
  const [title, desc, button] = COPY[en ? 'en' : 'zh'][isReport ? 'report' : 'post']
  const xiaobotUrl = en ? '' : siteConfig('PAYWALL_XIAOBOT_URL', '')

  const card = (
    <section id='substack-subscribe' className='ss-cta'>
      <style>{CSS}</style>
      <div className='ss-l'>
        <p className='ss-t'>{title}</p>
        <p className='ss-d'>{desc}</p>
      </div>
      <div className='ss-r'>
        <a className='ss-b' href={`${base}/subscribe`} target='_blank' rel='noopener noreferrer'>
          {button} →
        </a>
        {xiaobotUrl && (
          <a className='ss-x' href={xiaobotUrl} target='_blank' rel='noopener noreferrer'>
            国内读者：小报童订阅 →
          </a>
        )}
      </div>
    </section>
  )
  return slot ? createPortal(card, slot) : <div className='ss-cta-end'>{card}</div>
}
