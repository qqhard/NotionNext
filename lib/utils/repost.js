/**
 * 转载文：Notion 的 original_author 列填了原作者就算转载（没填的文章不受影响）
 * - 文末不显示版权声明（署名和 CC 协议都不是本站的）
 * - meta / 结构化数据里的作者写原作者
 */
export function getOriginalAuthor(post) {
  const value = post?.original_author
  return typeof value === 'string' ? value.trim() : ''
}
