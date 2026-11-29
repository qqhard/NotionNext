/**
 * 手机首页的紧凑公告条（作者 2026-11-29）：📣 + 第一行加粗 + 其余合成一行灰字
 * 内容取自 Notion 公告页的正文段落，桌面端仍用原来的公告卡
 */
const blockText = block =>
  (block?.properties?.title || []).map(segment => segment?.[0] ?? '').join('').trim()

export default function NoticeBar({ notice }) {
  const blocks = notice?.blockMap?.block || {}
  // 公告的 props 里没有 id，按 id 找不到时取 blockMap 里的 page 块
  const rootId =
    Object.keys(blocks).find(
      key => notice?.id && key.replace(/-/g, '') === String(notice.id).replace(/-/g, '')
    ) || Object.keys(blocks).find(key => blocks[key]?.value?.type === 'page')
  const ids = blocks[rootId]?.value?.content || []
  const lines = ids.map(id => blockText(blocks[id]?.value)).filter(Boolean)
  if (!lines.length) return null
  const strip = text => text.replace(/^[\p{Extended_Pictographic}\s]+|[\p{Extended_Pictographic}\s]+$/gu, '').replace(/[【】]/g, '')
  const [first, second, ...rest] = lines.map(strip).filter(Boolean)
  const headline = [first, second].filter(Boolean).join(' · ')
  return (
    <div className='my-2 flex items-center gap-3 bg-white px-4 py-3 shadow-sm dark:bg-hexo-black-gray lg:hidden'>
      <span className='text-lg'>📣</span>
      <div className='min-w-0 flex-1 text-[13px] leading-5'>
        <div className='font-bold text-gray-800 dark:text-gray-100'>{headline}</div>
        {rest.length > 0 && <div className='text-gray-500 dark:text-gray-400'>{rest.join(/[\u4e00-\u9fff]/.test(rest.join('')) ? '，' : '. ')}</div>}
      </div>
    </div>
  )
}
