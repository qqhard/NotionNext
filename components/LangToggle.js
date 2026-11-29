import { getLangAlternate } from '@/lib/utils/langSwitch'
import { useRouter } from 'next/router'

/**
 * 左下角「中文 | EN」切换按钮（作者 2026-11-29 定，替代菜单里的 English / 中文）
 * 切到另一语言的对应页面（没有对应版本就去对方首页），带 ?setlang= 记住读者选择
 * 用普通 <a>：跨语言要整页跳转，让 head 里的脚本写 cookie
 */
export default function LangToggle({ post }) {
  const router = useRouter()
  if (!router) return null
  const isEn = /^en/i.test(router.locale || '') && router.locale !== router.defaultLocale
  const alt = getLangAlternate(router, post)
  const zhHref = (isEn ? alt?.zhPath || '/' : null)
  const enHref = (!isEn ? alt?.enPath || '/en' : null)
  const on = 'rounded-full bg-gray-800 px-3 py-1 text-white dark:bg-gray-200 dark:text-gray-900'
  const off = 'rounded-full px-3 py-1 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white'
  const withParam = (href, lang) => `${href}${href.includes('?') ? '&' : '?'}setlang=${lang}`
  const target = isEn ? withParam(zhHref, 'zh') : withParam(enHref, 'en')
  return (
    <>
    {/* 手机：小圆钮，只显示要切过去的语言 */}
    <a
      href={target}
      aria-label={isEn ? '切换到中文' : 'Switch to English'}
      className='fixed bottom-5 left-3.5 z-40 flex h-10 w-10 items-center justify-center rounded-full border border-gray-200 bg-white text-[13px] font-semibold text-gray-700 shadow-md dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 lg:hidden'>
      {isEn ? '中' : 'EN'}
    </a>
    <div
      id='lang-toggle'
      className='fixed bottom-5 left-4 z-40 hidden lg:flex items-center gap-0.5 rounded-full border border-gray-200 bg-white p-1 text-[13px] shadow-md dark:border-gray-600 dark:bg-gray-800'>
      <i className='fas fa-globe mx-1.5 text-gray-400' />
      {isEn ? (
        <a href={withParam(zhHref, 'zh')} className={off}>中文</a>
      ) : (
        <span className={on}>中文</span>
      )}
      {isEn ? (
        <span className={on}>EN</span>
      ) : (
        <a href={withParam(enHref, 'en')} className={off}>EN</a>
      )}
    </div>
    </>
  )
}
