// POST /go/hit?from=member_<来源>：会员权益页的来源计数（作者 2026-12-27），和 /go/subscribe 记在同一张表，查询用同一个 go_clicks.py
// 只收 member_ 开头的来源
import { record } from './subscribe.js'

export function onRequestPost({ request, env, waitUntil }) {
  const from = (new URL(request.url).searchParams.get('from') || '').replace(/[^\w-]/g, '').slice(0, 40)
  if (from.startsWith('member_')) {
    waitUntil(record(env, from, request).catch(() => {}))
  }
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })
}
