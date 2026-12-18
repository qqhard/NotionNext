// /go/subscribe：跳到 Substack 订阅页（作者 12-19）
// 付费墙前的引导图在 iOS 的 Substack App 里点开时，指向本刊的链接会被 App 截住，而 iOS App 里没有付费入口；
// 先落到博客域名，再 302 到 Substack 网页，读者就在浏览器里完成付费。中英文共用。
// ?from=<来源> 写进 utm_source 和 utm_medium，只收字母数字和 _ -，其余丢掉
// 12-19 改成 Substack 付费墙自带“开始试用”按钮的格式：只有一个邮箱框、没有“在 App 中订阅”，提交邮箱后出带 7 天试用的付费方案
const TARGET = 'https://recsysfrontier.substack.com/subscribe?simple=true&coupon=59f64c41'

export function onRequest({ request }) {
  const from = (new URL(request.url).searchParams.get('from') || '').replace(/[^\w-]/g, '').slice(0, 40)
  const dest = `${TARGET}&utm_source=${from || 'blog'}&utm_medium=${from || 'go'}`
  return new Response(null, {
    status: 302,
    headers: { Location: dest, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }
  })
}
