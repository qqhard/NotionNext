import { siteConfig } from '@/lib/config'
import { useRouter } from 'next/router'

// 日报周报：锁定期间有付费卡，解锁后放订阅卡（文案不同）
const REPORT_TAGS = ['Daily', 'Weekly', '日报', '周报']
const REPORT_CATEGORIES = ['AI Tech Report', 'Rec Tech Report', 'AI技术报告', '推荐技术报告']

const COPY = {
  en: {
    post: ['Get new essays by email', 'Recsys Frontier: how recommender systems scale, from models to infra. Written by a 10-year RecSys engineer.', 'Subscribe on Substack', 'Free. Unsubscribe anytime.'],
    report: ['Get every issue by email', 'Recsys Frontier daily and weekly briefings on recommender systems and AI. Paid subscribers read each new issue the day it comes out.', 'Subscribe on Substack', 'Free to subscribe. Unsubscribe anytime.']
  },
  zh: {
    post: ['订阅，新文章第一时间送到邮箱', 'Recsys Frontier：推荐系统怎么 Scale，从模型到 Infra。十年推荐算法工程师九老师主笔。', '在 Substack 订阅', '免费订阅，随时退订'],
    report: ['订阅日报周报，每期送到邮箱', '推荐系统与 AI 的每日动态、每周解读。付费订阅当天就能读到新一期。', '在 Substack 订阅', '免费订阅，随时退订']
  }
}

/**
 * 文章末尾的订阅卡（英文原创版作者 2026-11-29 确认样式；12-08 作者要求中英原创、日报周报解锁后都加）
 * 锁定中的文章由 SubstackPaywall 负责，这里不出；中文站多一个小报童入口
 */
export default function SubstackSubscribe({ post }) {
  const en = /^en/i.test(useRouter()?.locale || '')
  if (post?.type !== 'Post' || post?.paywall) return null
  const isReport =
    REPORT_CATEGORIES.includes(post?.category) ||
    (Array.isArray(post?.tags) && post.tags.some(tag => REPORT_TAGS.includes(tag)))
  const base = String(siteConfig('PAYWALL_SUBSTACK_URL', 'https://recsysfrontier.substack.com') || '').replace(/\/+$/, '')
  if (!base) return null
  const [title, desc, button, note] = COPY[en ? 'en' : 'zh'][isReport ? 'report' : 'post']
  const xiaobotUrl = en ? '' : siteConfig('PAYWALL_XIAOBOT_URL', '')

  return (
    <section
      id='substack-subscribe'
      className='mt-10 mb-6 overflow-hidden rounded-2xl border border-orange-100 bg-gradient-to-br from-orange-50 via-white to-white px-6 py-8 text-center shadow-sm dark:border-gray-700 dark:from-gray-800 dark:via-gray-800 dark:to-gray-800 md:px-10'>
      <div className='mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#FF6719]/10 text-[#FF6719]'>
        <i className='fas fa-envelope text-lg' />
      </div>
      <h2 className='mb-2 text-xl font-bold text-gray-900 dark:text-gray-100'>
        {title}
      </h2>
      <p className='mb-6 text-sm text-gray-500 dark:text-gray-400'>
        {desc}
      </p>
      <a
        href={`${base}/subscribe`}
        target='_blank'
        rel='noopener noreferrer'
        className='inline-flex items-center gap-2 rounded-full bg-[#FF6719] px-8 py-3 text-base font-semibold text-white shadow-md shadow-orange-200 transition hover:-translate-y-0.5 hover:bg-[#E85A0C] hover:shadow-lg dark:shadow-none'>
        {button}
        <i className='fas fa-arrow-right text-sm' />
      </a>
      <p className='mt-3 text-xs text-gray-400'>{note}</p>
      {xiaobotUrl && (
        <div className='mt-4'>
          <p className='mb-2 text-xs text-gray-400'>国内读者打不开 Substack？</p>
          <a
            href={xiaobotUrl}
            // 描边色用内联样式：border-[#…] 任意值类在本主题的 Tailwind 构建里不生效（同 SubstackPaywall）
            style={{ borderColor: '#B14B43' }}
            target='_blank'
            rel='noopener noreferrer'
            className='inline-flex items-center gap-2 rounded-full border border-[#B14B43] bg-white px-8 py-3 text-base font-semibold text-[#B14B43] transition hover:-translate-y-0.5 hover:bg-red-50 dark:bg-transparent dark:hover:bg-gray-700'>
            在小报童订阅
            <i className='fas fa-arrow-right text-sm' />
          </a>
        </div>
      )}
    </section>
  )
}
