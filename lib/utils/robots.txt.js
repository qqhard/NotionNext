import fs from 'fs'

export function generateRobotsTxt(props) {
  const { siteInfo } = props
  // 去掉末尾斜杠，免得写成 //sitemap.xml；Host 不是 Google 认的字段，不写（2026-12-19）
  const LINK = String(siteInfo?.link || '').replace(/\/+$/, '')
  const content = `User-agent: *
Allow: /

Sitemap: ${LINK}/sitemap.xml
`
  try {
    fs.mkdirSync('./public', { recursive: true })
    fs.writeFileSync('./public/robots.txt', content)
  } catch (error) {
    // 在vercel运行环境是只读的，这里会报错；
    // 但在vercel编译阶段、或VPS等其他平台这行代码会成功执行
  }
}
