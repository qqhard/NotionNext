import SmartLink from '@/components/SmartLink'
import { isEnLocale, memberHref } from '@/lib/utils/member'
import { useRouter } from 'next/router'

/** 首页顶部的会员权益入口（作者 2026-12-27）：电脑一行，手机两行字加按钮；英文站不出 */
export default function MemberCard() {
  if (isEnLocale(useRouter()?.locale)) return null
  return (
    <section
      id='member-card'
      className='my-2 flex w-full items-center gap-3 border-l-4 border-[#FF6719] bg-orange-50 px-3 py-2.5 shadow-sm dark:bg-gray-800 lg:mb-4 lg:mt-0 lg:px-6 lg:py-3 lg:shadow'
      style={{ borderLeftColor: '#FF6719' }}>
      <p className='min-w-0 flex-1 text-[13px] leading-5 text-gray-800 dark:text-gray-100 lg:text-sm'>
        付费会员：日报、周报和长文当天读全文，还能用研究图谱和播客卡片
      </p>
      <SmartLink
        href={memberHref('home')}
        className='shrink-0 whitespace-nowrap rounded-full bg-[#FF6719] px-3.5 py-1.5 text-[13px] font-semibold text-white transition hover:bg-[#E85A0C]'>
        看会员权益
      </SmartLink>
    </section>
  )
}
