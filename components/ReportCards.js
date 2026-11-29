import SmartLink from '@/components/SmartLink'
import { useRouter } from 'next/router'

/**
 * 首页「日报 · 周报」入口（作者 2026-11-29 选方案 B）
 * 桌面：主列表顶部一张卡片，推荐 / AI 左右两栏，本周周报带摘要 + 最近 4 期日报
 * 手机：2×2 小方块，四类各放最新一期
 */
const TEXT = {
  zh: {
    title: '日报 · 周报',
    note: '日报 2 天、周报 3 天后免费',
    rec: '推荐技术报告',
    ai: 'AI 技术报告',
    all: '全部 ›',
    weekly: '本周周报',
    recDaily: '推荐日报',
    recWeekly: '推荐周报',
    aiDaily: 'AI 日报',
    aiWeekly: 'AI 周报',
    recLink: '/category/推荐技术报告',
    aiLink: '/category/AI技术报告'
  },
  en: {
    title: 'Daily & Weekly Reports',
    note: 'Free 2 days (daily) / 3 days (weekly) after release',
    rec: 'RecSys Reports',
    ai: 'AI Reports',
    all: 'All ›',
    weekly: 'This week',
    recDaily: 'RecSys Daily',
    recWeekly: 'RecSys Weekly',
    aiDaily: 'AI Daily',
    aiWeekly: 'AI Weekly',
    recLink: '/category/Rec Tech Report',
    aiLink: '/category/AI Tech Report'
  }
}

const shortDay = day => String(day || '').slice(5, 10).replace('-', '.')
const weekOf = title => (String(title).match(/W\d{2}/) || [''])[0]

function Column({ label, link, data, t }) {
  if (!data) return null
  return (
    <div className='min-w-0 flex-1'>
      <div className='flex items-center text-[15px] font-semibold text-gray-900 dark:text-gray-100'>
        {label}
        <SmartLink href={link} className='ml-auto text-xs font-normal text-gray-400 hover:text-[#FF6719]'>
          {t.all}
        </SmartLink>
      </div>
      {data.weekly && (
        <SmartLink
          href={data.weekly.href}
          className='my-2.5 block rounded-lg border border-orange-100 bg-orange-50 px-3 py-2.5 transition hover:border-orange-200 dark:border-gray-600 dark:bg-gray-700'>
          <div className='text-[11px] font-semibold text-[#FF6719]'>{t.weekly}</div>
          <div className='mt-0.5 text-sm font-semibold text-gray-900 dark:text-gray-100'>{data.weekly.title}</div>
          {data.weekly.summary && (
            <div className='mt-1 line-clamp-2 text-xs leading-5 text-gray-500 dark:text-gray-300'>{data.weekly.summary}</div>
          )}
        </SmartLink>
      )}
      {data.dailies.map(item => (
        <SmartLink
          key={item.href}
          href={item.href}
          className='flex border-b border-dashed border-gray-100 py-1.5 text-[13px] text-gray-700 hover:text-[#FF6719] dark:border-gray-700 dark:text-gray-300'>
          <span className='w-12 shrink-0 text-gray-400'>{shortDay(item.day)}</span>
          <span className='flex-1 truncate'>{item.summary || item.title}</span>
        </SmartLink>
      ))}
    </div>
  )
}

function Tile({ label, item, weekly }) {
  if (!item) return null
  return (
    <SmartLink
      href={item.href}
      className={`block rounded-[10px] border px-3 py-2.5 ${
        weekly ? 'border-orange-100 bg-orange-50 dark:border-gray-600 dark:bg-gray-700' : 'border-gray-100 bg-white dark:border-gray-700 dark:bg-gray-800'
      }`}>
      <div className={`flex items-center text-xs font-semibold ${weekly ? 'text-[#FF6719]' : 'text-gray-500'}`}>
        {label}
        <span className='ml-auto font-normal text-gray-400'>{weekly ? weekOf(item.title) : shortDay(item.day)}</span>
      </div>
      <div className='mt-1 line-clamp-2 text-[13px] leading-5 text-gray-800 dark:text-gray-200'>
        {item.summary || item.title}
      </div>
    </SmartLink>
  )
}

export default function ReportCards({ cards }) {
  const locale = useRouter()?.locale || ''
  const t = /^en/i.test(locale) ? TEXT.en : TEXT.zh
  if (!cards || (!cards.rec?.dailies?.length && !cards.ai?.dailies?.length)) return null
  return (
    <>
      {/* 桌面 */}
      <section className='mb-4 hidden w-full bg-white px-6 py-5 shadow dark:bg-hexo-black-gray lg:block'>
        <div className='mb-3 flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300'>
          <i className='fas fa-newspaper' />
          <span>{t.title}</span>
          <span className='ml-auto text-[11px] text-gray-400'>{t.note}</span>
        </div>
        <div className='flex gap-7'>
          <Column label={t.rec} link={t.recLink} data={cards.rec} t={t} />
          <Column label={t.ai} link={t.aiLink} data={cards.ai} t={t} />
        </div>
      </section>
      {/* 手机 */}
      <section className='w-full px-3 pb-1 pt-3 lg:hidden'>
        <div className='mx-0.5 mb-2 flex items-center text-[13px] text-gray-600 dark:text-gray-300'>
          <i className='fas fa-newspaper mr-1.5' />
          {t.title}
        </div>
        <div className='grid grid-cols-2 gap-2'>
          <Tile label={t.recDaily} item={cards.rec?.dailies?.[0]} />
          <Tile label={t.recWeekly} item={cards.rec?.weekly} weekly />
          <Tile label={t.aiDaily} item={cards.ai?.dailies?.[0]} />
          <Tile label={t.aiWeekly} item={cards.ai?.weekly} weekly />
        </div>
      </section>
    </>
  )
}
