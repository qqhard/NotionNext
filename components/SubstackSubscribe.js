import { siteConfig } from '@/lib/config'
import { useRouter } from 'next/router'

// 日报周报有自己的付费卡，不放订阅卡
const REPORT_TAGS = ['Daily', 'Weekly', '日报', '周报']
const REPORT_CATEGORIES = ['AI Tech Report', 'Rec Tech Report']

/**
 * 英文站原创文章末尾的订阅卡（作者 2026-11-29 确认样式）：跳 Substack 订阅页
 * 只在 /en 下、未锁定的原创文章显示；样式与 SubstackPaywall 统一
 */
export default function SubstackSubscribe({ post }) {
  const en = /^en/i.test(useRouter()?.locale || '')
  if (!en || post?.type !== 'Post' || post?.paywall) return null
  if (REPORT_CATEGORIES.includes(post?.category)) return null
  if (Array.isArray(post?.tags) && post.tags.some(tag => REPORT_TAGS.includes(tag))) return null
  const base = String(siteConfig('PAYWALL_SUBSTACK_URL', 'https://recsysfrontier.substack.com') || '').replace(/\/+$/, '')
  if (!base) return null

  return (
    <section
      id='substack-subscribe'
      className='mt-10 mb-6 overflow-hidden rounded-2xl border border-orange-100 bg-gradient-to-br from-orange-50 via-white to-white px-6 py-8 text-center shadow-sm dark:border-gray-700 dark:from-gray-800 dark:via-gray-800 dark:to-gray-800 md:px-10'>
      <div className='mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#FF6719]/10 text-[#FF6719]'>
        <i className='fas fa-envelope text-lg' />
      </div>
      <h2 className='mb-2 text-xl font-bold text-gray-900 dark:text-gray-100'>
        Get new essays by email
      </h2>
      <p className='mb-6 text-sm text-gray-500 dark:text-gray-400'>
        Recsys Frontier: how recommender systems scale, from models to infra. Written by a 10-year RecSys engineer.
      </p>
      <a
        href={`${base}/subscribe`}
        target='_blank'
        rel='noopener noreferrer'
        className='inline-flex items-center gap-2 rounded-full bg-[#FF6719] px-8 py-3 text-base font-semibold text-white shadow-md shadow-orange-200 transition hover:-translate-y-0.5 hover:bg-[#E85A0C] hover:shadow-lg dark:shadow-none'>
        Subscribe on Substack
        <i className='fas fa-arrow-right text-sm' />
      </a>
      <p className='mt-4 text-xs text-gray-400'>Free. Unsubscribe anytime.</p>
    </section>
  )
}
