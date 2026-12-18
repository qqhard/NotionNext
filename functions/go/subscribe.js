// /go/subscribe：跳到 Substack 订阅页（作者 12-19）
// 付费墙前的引导图在 iOS 的 Substack App 里点开时，指向本刊的链接会被 App 截住，而 iOS App 里没有付费入口；
// 先落到博客域名，再 302 到 Substack 网页，读者就在浏览器里完成付费。中英文共用。
// ?from=<来源> 写进 utm_medium，只收字母数字和 _ -，其余丢掉
const TARGET = 'https://recsysfrontier.substack.com/subscribe'

export function onRequest({ request }) {
  const from = (new URL(request.url).searchParams.get('from') || '').replace(/[^\w-]/g, '').slice(0, 40)
  const dest = `${TARGET}?utm_source=${from.startsWith('paywall_img') ? 'paywall_img' : 'blog'}&utm_medium=${from || 'go'}`
  return new Response(null, {
    status: 302,
    headers: { Location: dest, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }
  })
}
