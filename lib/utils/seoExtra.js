import { getBlockValue } from 'notion-utils'
import { mapImgUrl } from '@/lib/db/notion/mapImage'

/**
 * 文章页的 SEO 补充（2026-12-19 SEO 复盘）：
 * - 分享图用正文第一张图，没有图退回橙头 /icon-512.png（原来全是 Notion 默认封面）
 * - 没写摘要的文章用正文开头做 description（原来退回站点通用语）
 * - 少数高曝光文章的 description 写进搜索词（只改 meta，不改页面标题和正文）
 */
export const DESC_OVERRIDE = {
  OPSD: 'OPSD（On-Policy Self-Distillation）和 OPD（On-Policy Distillation）是什么：DeepSeek V4 用 OPD 整合多专家，Cursor 大规模使用 OPSD。本文讲清知识蒸馏的三种范式 KD、OPD、OPSD，以及 OPSD 怎样利用隐式文本反馈定向纠错、持续学习。',
  'generative-recommendation-survey': '生成式推荐（Generative Recommendation）综述：覆盖 101 篇核心论文（58 篇工业界 + 43 篇学术），梳理 2022–2026 年生成式推荐模型从 TIGER、HSTU 到 OneRec 的技术演进，涵盖 Semantic ID、模型架构、训练范式、推理增强和长序列建模。',
  'rethink-gr-sampler-tokenizor': '生成式召回怎么做：和双塔召回对比，从负采样到物品编码重新理解生成式召回，说明它为什么在建模和 infra 上比双塔更简单，以及拿不到收益时为什么大概率是做错了。',
  'mid-training': 'Mid-Training（中训练）是什么：LLM 在 Pre-Train 和 Post-Train 之间为什么多了一个 Mid-Train，它是不是换了名字的 CPT（Continue Pre-Train），以及这个概念在 OpenAI 等团队里的起源。',
  'dcgr-cot-ant-multi-task': 'DCGR（Decision Conditioned Generative Retrieval）是 OneTrans-V2 里的生成式召回：展开讲它的“CoT”机制和多目标机制，以及它有没有替代双塔等其他路召回。'
}

const TEXT_TYPES = new Set(['text', 'header', 'sub_header', 'sub_sub_header', 'quote', 'callout', 'bulleted_list', 'numbered_list', 'toggle'])

// 按正文顺序遍历块（深度优先），visit 返回 true 时停止
function walk(post, visit) {
  const B = post?.blockMap?.block
  if (!B) return
  const get = id => {
    try {
      return getBlockValue(B[id])
    } catch {
      return null
    }
  }
  const root = get(post.id) || Object.values(B).map(x => getBlockValue(x)).find(b => b?.type === 'page')
  if (!root) return
  const seen = new Set()
  const go = ids => {
    for (const id of ids || []) {
      if (seen.has(id)) continue
      seen.add(id)
      const b = get(id)
      if (!b) continue
      if (visit(b)) return true
      if (b.type !== 'page' && b.content && go(b.content)) return true
    }
    return false
  }
  go(root.content)
}

export function firstBodyImage(post) {
  let url = null
  walk(post, b => {
    if (b.type !== 'image') return false
    const src = b.properties?.source?.[0]?.[0] || b.format?.display_source
    if (src) url = mapImgUrl(src, b)
    return Boolean(url)
  })
  return url
}

export function postExcerpt(post, max = 150) {
  let s = ''
  walk(post, b => {
    if (!TEXT_TYPES.has(b.type)) return false
    const t = (b.properties?.title || []).map(x => x?.[0] || '').join('').replace(/\s+/g, ' ').trim()
    if (t) s += (s ? ' ' : '') + t
    return s.length >= max
  })
  if (!s) return ''
  return s.length > max ? s.slice(0, max).replace(/\s+\S*$/, '') + '…' : s
}
