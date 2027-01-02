// /go/subscribe：跳到 Substack 订阅页（作者 12-19）
// 付费墙前的引导图在 iOS 的 Substack App 里点开时，指向本刊的链接会被 App 截住，而 iOS App 里没有付费入口；
// 先落到博客域名，再 302 到 Substack 网页，读者就在浏览器里完成付费。中英文共用。
// ?from=<来源> 写进 utm_source 和 utm_medium，只收字母数字和 _ -，其余丢掉
// 12-19 改成 Substack 付费墙自带“开始试用”按钮的格式：只有一个邮箱框、没有“在 App 中订阅”，提交邮箱后出带 7 天试用的付费方案
// 12-19 记点击（评估引导图对付费转化的作用）：D1 绑定 RL 的 go_clicks 表，只记时间、from、客户端粗分、referer 域名，不记 IP 和个人信息；
// 用 waitUntil 异步写，不拖慢跳转。查询：/workspace/mybotmux/blog-cf/go_clicks.py
const TARGET = 'https://recsysfrontier.substack.com/subscribe?simple=true&coupon=59f64c41'

const client = ua =>
  /Substack/i.test(ua) ? (/iPhone|iPad|iOS/i.test(ua) ? 'substack_ios' : 'substack_app')
    : /iPhone|iPad/i.test(ua) ? 'ios_browser'
      : /Android/i.test(ua) ? 'android_browser'
        : /bot|crawl|spider|preview|curl|wget|python|headless/i.test(ua) ? 'bot'
          : 'desktop_browser'

export async function record(env, from, request) {
  if (!env.RL) return
  let ref = ''
  try { ref = new URL(request.headers.get('referer') || '').hostname } catch (e) {}
  await env.RL.prepare('CREATE TABLE IF NOT EXISTS go_clicks (ts INTEGER, src TEXT, client TEXT, ref TEXT)').run()
  await env.RL.prepare('INSERT INTO go_clicks VALUES (?, ?, ?, ?)')
    // 预览站的点击加前缀，不混进正式数
    .bind(Date.now(), (new URL(request.url).hostname.endsWith('.pages.dev') ? 'preview_' : '') + (from || ''), client(request.headers.get('user-agent') || ''), ref.slice(0, 100)).run()
}

export function onRequest({ request, env, waitUntil }) {
  const from = (new URL(request.url).searchParams.get('from') || '').replace(/[^\w-]/g, '').slice(0, 40)
  // 会员权益页的两个按钮（from=member_top / member_how）也算博客引流：utm_source 记 blog，位置留在 utm_medium（2027-01-02）
  const source = /^member(_|$)/.test(from) ? 'blog' : from || 'blog'
  const dest = `${TARGET}&utm_source=${source}&utm_medium=${from || 'go'}`
  waitUntil(record(env, from, request).catch(() => {}))
  return new Response(null, {
    status: 302,
    headers: { Location: dest, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }
  })
}
