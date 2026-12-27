import BLOG from '@/blog.config'
import { siteConfig } from '@/lib/config'
import { fetchGlobalAllData } from '@/lib/db/SiteDataApi'
import { isExport } from '@/lib/utils/buildMode'
import { isEnLocale } from '@/lib/utils/member'
import { getListRevalidate } from '@/lib/utils/revalidate'
import { DynamicLayout } from '@/themes/theme'

/** 会员权益页 /member（作者 2026-12-27，只有中文；/en/member 是 404） */
const Member = props => {
  const theme = siteConfig('THEME', BLOG.THEME, props.NOTION_CONFIG)
  return <DynamicLayout theme={theme} layoutName='LayoutMember' {...props} />
}

export async function getStaticProps({ locale }) {
  if (isEnLocale(locale)) return { notFound: true }
  const props = await fetchGlobalAllData({ from: 'member', locale })
  delete props.allPages
  return { props, revalidate: isExport() ? undefined : getListRevalidate(props) }
}

export default Member
