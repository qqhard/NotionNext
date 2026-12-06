// 博客评论接口（Cloudflare Pages Function，替代 NotionNext 的 pages/api/notion-comments.js）
// 作者 2026-12-06 定：免登录，填名字就能发；先发后审（直接显示，作者在 Notion 删 / 改 Status=Spam）；
// 防刷：隐藏字段 website + D1 按 IP 限频（每分钟 3 条、每天 20 条，全站每天 300 条）。
// 12-07 作者定：读者可选填邮箱（存 Author 列，只在 Notion 里看得到，接口不返回），有人回复时由 NAS n8n「博客评论通知」发邮件；
// 作者在名字栏填「九老师#口令」发言，显示为「九老师」并带「作者」标识（IsAuthor 列），作者名字别人不能用。
// 环境：NOTION_TOKEN、COMMENTS_DB（Notion 数据库 id）、AUTHOR_KEY（作者口令）、绑定 D1 → env.RL
const NOTION = 'https://api.notion.com/v1'
const MAX_CONTENT = 2000, MAX_NICK = 40
const AUTHOR_NAME = '九老师'
// 作者专用的名字（去空格、小写后比较）：不带口令时拒绝
const RESERVED = new Set(['九老师', '作者', '博主', '站长', 'shawn', 'shawnliu', 'recsysfrontier', 'admin', '管理员'])
const norm = s => s.replace(/\s+/g, '').toLowerCase()

const notion = (env, path, body, method = 'POST') =>
  fetch(NOTION + path, {
    method,
    headers: { Authorization: `Bearer ${env.NOTION_TOKEN}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  }).then(async r => { if (!r.ok) throw new Error(`notion ${r.status}`); return r.json() })

const text = p => (p?.title || p?.rich_text || []).map(x => x.plain_text || '').join('')
const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...extra } })

const format = page => {
  const p = page.properties || {}
  return {
    id: page.id,
    postId: text(p.PostId),
    parentId: text(p.ParentId) || null,
    content: text(p.Content),
    author: text(p.Nickname) || 'anonymous',
    emailHash: '',
    level: p.Level?.number || 1,
    isAuthor: !!p.IsAuthor?.checkbox,
    status: p.Status?.select?.name || '',
    createdTime: p.CreatedAt?.date?.start || page.created_time
  }
}

async function list(env, postId) {
  const out = []
  let cursor
  do {
    const r = await notion(env, `/databases/${env.COMMENTS_DB}/query`, {
      page_size: 100, ...(cursor ? { start_cursor: cursor } : {}),
      filter: { and: [{ property: 'PostId', title: { equals: postId } }, { property: 'Status', select: { equals: 'Approved' } }] },
      sorts: [{ property: 'CreatedAt', direction: 'ascending' }]
    })
    out.push(...r.results.map(format))
    cursor = r.has_more ? r.next_cursor : null
  } while (cursor)
  return out
}

async function sha(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 24)
}

async function limited(env, ipHash) {
  const now = Date.now()
  await env.RL.prepare('CREATE TABLE IF NOT EXISTS hits (ip TEXT, ts INTEGER)').run()
  await env.RL.prepare('DELETE FROM hits WHERE ts < ?').bind(now - 86400e3).run()
  const q = (sql, ...a) => env.RL.prepare(sql).bind(...a).first('n')
  const [m, d, all] = await Promise.all([
    q('SELECT COUNT(*) n FROM hits WHERE ip = ? AND ts > ?', ipHash, now - 60e3),
    q('SELECT COUNT(*) n FROM hits WHERE ip = ? AND ts > ?', ipHash, now - 86400e3),
    q('SELECT COUNT(*) n FROM hits WHERE ts > ?', now - 86400e3)
  ])
  if (m >= 3 || d >= 20 || all >= 300) return true
  await env.RL.prepare('INSERT INTO hits VALUES (?, ?)').bind(ipHash, now).run()
  return false
}

export async function onRequestGet({ request, env }) {
  const postId = new URL(request.url).searchParams.get('postId')?.trim()
  if (!postId || postId.length > 200) return json({ error: 'Missing postId' }, 400)
  try {
    return json(await list(env, postId), 200, { 'cache-control': 'no-store' })
  } catch (e) {
    return json({ error: 'Failed to fetch comments' }, 500)
  }
}

export async function onRequestPost({ request, env }) {
  let body
  try { body = await request.json() } catch { return json({ error: 'Bad JSON' }, 400) }
  const postId = String(body?.postId || '').trim()
  const content = String(body?.content || '').trim()
  let nickname = String(body?.nickname || '').trim()
  const author = String(body?.author || '').trim().toLowerCase()
  const parentId = String(body?.parentId || '').trim()
  if (String(body?.website || '').trim()) return json({ ok: true }) // 隐藏字段被填 = 机器人，假装成功
  if (!postId || postId.length > 200) return json({ error: 'Invalid postId' }, 400)
  if (!content || content.length > MAX_CONTENT) return json({ error: 'Invalid content' }, 400)
  if (!nickname || nickname.length > MAX_NICK) return json({ error: 'Invalid nickname' }, 400)
  if (author && (author.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(author))) return json({ error: 'Invalid email' }, 400)
  if (parentId.length > 100) return json({ error: 'Invalid parentId' }, 400)
  const ref = request.headers.get('origin') || request.headers.get('referer') || ''
  if (ref && !/^https:\/\/([a-z0-9-]+\.)*(recsys-frontier\.com|recsys-blog\.pages\.dev)(\/|$)/.test(ref)) return json({ error: 'Forbidden' }, 403)
  // 作者口令：「名字#口令」，口令对上就是作者；名字是作者专用的而口令不对，拒绝；其他带 # 的名字原样保留
  let isAuthor = false
  const at = nickname.lastIndexOf('#')
  if (at >= 0 && env.AUTHOR_KEY && nickname.slice(at + 1).trim() === env.AUTHOR_KEY) {
    nickname = nickname.slice(0, at).trim() || AUTHOR_NAME
    isAuthor = true
  } else if (RESERVED.has(norm(at >= 0 ? nickname.slice(0, at) : nickname))) {
    return json({ error: 'Reserved nickname' }, 403)
  }
  const ipHash = await sha((request.headers.get('cf-connecting-ip') || 'unknown') + (env.COMMENTS_DB || ''))
  try {
    if (!isAuthor && (await limited(env, ipHash))) return json({ error: 'Too many comments' }, 429)
    let level = 1
    if (parentId) {
      const parent = await notion(env, `/pages/${parentId}`, null, 'GET')
      if (text(parent.properties?.PostId) !== postId) return json({ error: 'Invalid parent' }, 400)
      level = (parent.properties?.Level?.number || 1) + 1
    }
    // 文章地址取 Referer 的路径（Origin 不带路径）；没有就留空
    const referer = request.headers.get('referer') || ''
    const article = (referer.match(/^https:\/\/[^/]+(\/[^?#]*)/) || [])[1] || ''
    const page = await notion(env, '/pages', {
      parent: { database_id: env.COMMENTS_DB },
      properties: {
        PostId: { title: [{ text: { content: postId } }] },
        Content: { rich_text: [{ text: { content } }] },
        Nickname: { rich_text: [{ text: { content: nickname } }] },
        ...(article ? { Article: { url: 'https://blog.recsys-frontier.com' + article } } : {}),
        Status: { select: { name: 'Approved' } },
        ParentId: { rich_text: parentId ? [{ text: { content: parentId } }] : [] },
        Level: { number: level },
        CreatedAt: { date: { start: new Date().toISOString() } },
        ...(author ? { Author: { email: author } } : {}),
        IpHash: { rich_text: [{ text: { content: ipHash } }] },
        Source: { select: { name: 'blog' } },
        IsAuthor: { checkbox: isAuthor }
      }
    })
    return json({ comment: format(page), pending: false })
  } catch (e) {
    return json({ error: 'Failed to create comment' }, 500)
  }
}
