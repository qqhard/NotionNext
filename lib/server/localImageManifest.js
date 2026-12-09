/**
 * 服务端记录图片本地化清单（见 lib/db/notion/localImage.js）
 * 每行「本站地址<TAB>Notion 原地址」，追加写 .next/nimg-manifest.tsv（编译时的预渲染和 next start 都写同一份，
 * 编译留底 .next 一起缓存）；cf/incremental.py 读它下载图片。
 */
import fs from 'fs'
import path from 'path'

if (process.env.NEXT_PUBLIC_IMAGE_LOCALIZE === 'true' && !globalThis.__recordLocalImage) {
  const file = path.resolve(process.cwd(), '.next', 'nimg-manifest.tsv')
  const seen = new Set()
  globalThis.__recordLocalImage = (local, url) => {
    if (seen.has(local)) return
    seen.add(local)
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.appendFileSync(file, `${local}\t${url}\n`)
    } catch (e) {
      console.error('[nimg] 清单写入失败', e?.message)
    }
  }
}
