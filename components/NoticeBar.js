import { withSubstackUtm } from '@/lib/cf/substackUtm'

/**
 * 手机首页的紧凑公告条（作者 2026-11-29）：📣 + 第一行加粗 + 其余合成一行灰字
 * 内容取自 Notion 公告页的正文段落，桌面端仍用原来的公告卡
 * 2026-12-04：保留段落里的链接（作者：公告要能点到 Substack）
 */
const segmentsOf = block =>
  (block?.properties?.title || []).map(segment => {
    const text = segment?.[0] ?? ''
    const link = (segment?.[1] || []).find(deco => deco?.[0] === 'a')?.[1]
    return { text, link }
  })

const stripEdges = text =>
  text.replace(/^[\p{Extended_Pictographic}\s]+|[\p{Extended_Pictographic}\s]+$/gu, '').replace(/[【】]/g, '')

const Line = ({ segments }) =>
  segments.map((seg, i) =>
    seg.link ? (
      <a key={i} href={withSubstackUtm(seg.link, 'notice')} target='_blank' rel='noopener noreferrer' className='underline decoration-dotted underline-offset-2 hover:text-[#FF6719]'>
        {seg.text}
      </a>
    ) : (
      <span key={i}>{seg.text}</span>
    )
  )

export default function NoticeBar({ notice }) {
  const blocks = notice?.blockMap?.block || {}
  // 公告的 props 里没有 id，按 id 找不到时取 blockMap 里的 page 块
  const rootId =
    Object.keys(blocks).find(
      key => notice?.id && key.replace(/-/g, '') === String(notice.id).replace(/-/g, '')
    ) || Object.keys(blocks).find(key => blocks[key]?.value?.type === 'page')
  const ids = blocks[rootId]?.value?.content || []
  const lines = ids
    .map(id => segmentsOf(blocks[id]?.value))
    .map(segs => {
      if (!segs.length) return segs
      const out = segs.map(s => ({ ...s }))
      out[0].text = out[0].text.replace(/^[\p{Extended_Pictographic}\s]+/u, '').replace(/[【】]/g, '')
      const last = out.length - 1
      out[last].text = out[last].text.replace(/[\p{Extended_Pictographic}\s]+$/u, '')
      return out.filter(s => s.text)
    })
    .filter(segs => segs.some(s => stripEdges(s.text)))
  if (!lines.length) return null
  const [first, ...rest] = lines
  return (
    <div className='my-2 flex items-start gap-3 bg-white px-4 py-3 shadow-sm dark:bg-hexo-black-gray lg:hidden'>
      <span className='text-lg leading-5'>📣</span>
      <div className='min-w-0 flex-1 text-[13px] leading-5'>
        <div className='font-bold text-gray-800 dark:text-gray-100'>
          <Line segments={first} />
        </div>
        {rest.map((segs, i) => (
          <div key={i} className='mt-0.5 text-gray-500 dark:text-gray-400'>
            <Line segments={segs} />
          </div>
        ))}
      </div>
    </div>
  )
}
