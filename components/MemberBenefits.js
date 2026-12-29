import SmartLink from '@/components/SmartLink'
import { siteConfig } from '@/lib/config'
import { hit, MEMBER_PATH } from '@/lib/utils/member'
import { useRouter } from 'next/router'
import { useEffect } from 'react'

const KG = 'https://kg.recsys-frontier.com'
const SHIYIN = 'https://podtok.recsys-frontier.com'
const KG_INTRO = '/article/research-graph-podcasts'
// 播客卡片介绍文发布到博客后填站内地址；没填时介绍文章里那一行直接去播客卡片网站
const SHIYIN_INTRO = ''

const BENEFITS = [
  {
    img: '/images/member/reports.webp',
    title: '日报、周报和长文',
    text: '发布当天就能读全文，历史文章随时可读，包括付费长文与连载。日报还有卡片版，一条一张，可以看，也可以听。',
    intro: '/article/all-posts',
    open: `${SHIYIN}/daily`,
    openText: '看日报卡片'
  },
  {
    img: '/images/member/kg.webp',
    title: '研究图谱',
    text: '推荐和大模型的论文，按话题理成脉络；一线从业者的播客访谈，拆成卡片放在同一个话题下。',
    intro: KG_INTRO,
    open: KG
  },
  {
    img: '/images/member/shiyin.webp',
    title: '播客卡片',
    text: '行业播客拆成一张张卡片，可以看，也可以连着听。卡片、节目和朗读都不限量，问 AI 每天 30 次。',
    intro: SHIYIN_INTRO,
    open: SHIYIN
  },
  {
    icon: 'fas fa-comments',
    title: '私信交流',
    text: '在 Substack 付费订阅后，可以私信我交流技术问题。',
    intro: 'https://recsysfrontier.substack.com/about',
    open: 'https://substack.com/@nineisit'
  }
]

const ARTICLES = [
  {
    title: '付费订阅附赠的研究图谱：播客访谈和论文脉络放在一起看',
    href: KG_INTRO
  },
  SHIYIN_INTRO
    ? { title: '播客卡片：行业播客拆成卡片，可以看，也可以连着听', href: SHIYIN_INTRO }
    : { title: '播客卡片：行业播客拆成卡片，可以看，也可以连着听', href: SHIYIN, note: '打开网站' }
]

const TRIAL = [
  ['播客卡片，不登录', '每天看 10 张播客卡、3 张日报卡，搜 2 次，每月打开 3 期节目'],
  ['播客卡片，免费订阅', '每天看 30 张播客卡、10 张日报卡，搜 10 次，每月打开 3 期节目。填邮箱、过验证码就是免费订阅，会收到新文章'],
  ['日报和周报', '往期可以在博客免费读全文'],
  ['研究图谱', '会员专享，可以先看上面的介绍文章']
]

const H2 = ({ children }) => (
  <h2 className='mb-4 mt-10 text-xl font-bold text-gray-900 dark:text-gray-100'>{children}</h2>
)

const TextLink = ({ href, children }) => (
  <SmartLink
    href={href}
    {...(href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
    className='font-semibold text-[#ea580c] hover:underline dark:text-orange-400'>
    {children} <span aria-hidden='true'>→</span>
  </SmartLink>
)

/** 两个订阅按钮；pos 区分页面顶部和“怎么订阅”那一节 */
function SubscribeButtons({ pos }) {
  const inkstack = siteConfig('PAYWALL_INKSTACK_SUBSCRIBE_URL', '')
  const base = 'inline-flex items-center justify-center rounded-full border px-6 py-2.5 text-[15px] font-semibold transition'
  return (
    <div className='flex flex-col gap-3 sm:flex-row'>
      <a
        href={`/go/subscribe?from=member_${pos}`}
        target='_blank'
        rel='noopener noreferrer nofollow'
        style={{ borderColor: '#FF6719' }}
        className={`${base} bg-[#FF6719] text-white hover:bg-[#E85A0C]`}>
        去 Substack 订阅
      </a>
      {inkstack && (
        <a
          href={inkstack}
          target='_blank'
          rel='noopener noreferrer'
          onClick={() => hit(`inkstack_${pos}`)}
          style={{ borderColor: '#FF6719' }}
          className={`${base} bg-white text-[#ea580c] hover:bg-orange-50 dark:bg-transparent dark:text-orange-400 dark:hover:bg-gray-700`}>
          国内读者：去墨栈订阅
        </a>
      )}
    </div>
  )
}

/** 会员权益页正文（作者 2026-12-27，只有中文） */
export default function MemberBenefits() {
  const router = useRouter()

  // 记一次来源，再把 from 从地址栏去掉：刷新不重复记，转发出去的链接也干净
  useEffect(() => {
    if (!router.isReady) return
    const from = router.query.from
    if (from === undefined) return
    hit(String(from))
    router.replace(MEMBER_PATH, undefined, { shallow: true, scroll: false })
  }, [router.isReady, router.query.from])

  return (
    <div id='member-page' className='w-full bg-white px-5 py-8 shadow dark:bg-hexo-black-gray md:px-12 md:py-12'>
      <h1 className='text-2xl font-bold text-gray-900 dark:text-gray-100 md:text-3xl'>会员权益</h1>
      <p className='mb-6 mt-3 text-base leading-7 text-gray-700 dark:text-gray-300'>
        付费会员在发布当天读日报、周报和长文的全文，还能用研究图谱和播客卡片。
      </p>
      <SubscribeButtons pos='top' />

      <H2>会员有什么</H2>
      <ul className='flex flex-col gap-4'>
        {BENEFITS.map(b => (
          <li key={b.title} className='flex gap-4 rounded-xl border border-gray-100 p-4 dark:border-gray-700 md:gap-6 md:p-5'>
            <div className='flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-orange-100 bg-orange-50 dark:border-gray-600 dark:bg-gray-700 md:h-32 md:w-48'>
              {b.img ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={b.img} alt={`${b.title}页面截图`} width='384' height='256' loading='lazy' className='h-full w-full object-cover object-left-top' />
              ) : (
                <i className={`${b.icon} text-3xl text-[#FF6719]`} />
              )}
            </div>
            <div className='min-w-0 flex-1'>
              <h3 className='text-base font-bold text-gray-900 dark:text-gray-100 md:text-lg'>{b.title}</h3>
              <p className='mt-1 text-sm leading-6 text-gray-600 dark:text-gray-300'>{b.text}</p>
              <p className='mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm'>
                {b.intro && <TextLink href={b.intro}>看介绍</TextLink>}
                {b.open && <TextLink href={b.open}>{b.openText || '直接打开'}</TextLink>}
              </p>
            </div>
          </li>
        ))}
      </ul>

      <H2>介绍文章</H2>
      <ul className='flex flex-col gap-3 text-[15px] leading-7'>
        {ARTICLES.map(a => (
          <li key={a.href}>
            <TextLink href={a.href}>{a.title}</TextLink>
            {a.note && <span className='ml-2 whitespace-nowrap text-xs text-gray-400'>{a.note}</span>}
          </li>
        ))}
      </ul>

      <H2>怎么订阅</H2>
      <p className='mb-4 text-[15px] leading-7 text-gray-700 dark:text-gray-300'>
        Substack 和墨栈都可以订阅。国内读者用墨栈，支持微信、支付宝和银行卡。价格以两边页面当天显示的为准。
      </p>
      <SubscribeButtons pos='how' />

      <H2>怎么登录图谱和播客卡片</H2>
      <p className='text-[15px] leading-7 text-gray-700 dark:text-gray-300'>
        填你付费订阅用的邮箱，收一个 6 位验证码，填进去就行。登录一次 7 天有效，手机和电脑都能用。
      </p>
      <p className='mt-2 text-[15px] leading-7 text-gray-700 dark:text-gray-300'>
        小报童订户怎么开通，看小报童里的说明。
      </p>

      <H2>没有订阅能看什么</H2>
      <dl className='divide-y divide-gray-100 border-y border-gray-100 text-sm leading-6 dark:divide-gray-700 dark:border-gray-700'>
        {TRIAL.map(([k, v]) => (
          <div key={k} className='py-3 md:flex'>
            <dt className='font-semibold text-gray-900 dark:text-gray-100 md:w-52 md:shrink-0'>{k}</dt>
            <dd className='text-gray-600 dark:text-gray-300'>{v}</dd>
          </div>
        ))}
      </dl>
      <p className='mt-4 text-sm'>
        <TextLink href={SHIYIN}>打开播客卡片试试</TextLink>
      </p>
    </div>
  )
}
