/**
 * 付费锁定（本 fork 新增）
 * 带指定标签的文章发布后各自的天数内（日报 2 天、周报 3 天，英文版标签 Daily / Weekly 同样，与 Substack 解锁一致），博客只显示标题、开头一部分正文和 Substack 引流卡片，
 * 第 N+1 天北京时间 0 点起自动免费。手动勾选 need_pay 的文章一直锁定。其余正文不会出现在页面、接口中，RSS 和搜索只有摘要。
 */
module.exports = {
  // 总开关，Substack 同步上线后再打开
  PAYWALL_ENABLE: process.env.NEXT_PUBLIC_PAYWALL_ENABLE || false,
  // 需要锁定的标签和各自的锁定天数，「标签:天数」逗号分隔，天数从 Notion date 当天（北京时间）算起
  PAYWALL_TAGS: process.env.NEXT_PUBLIC_PAYWALL_TAGS || '日报:2,周报:3,Daily:2,Weekly:3',
  // 改天数之前发布的文章沿用旧天数（Substack 上它们的解锁定时也没改）。2026-11-28 之后全部到期，可以删掉这两项
  PAYWALL_LEGACY_BEFORE: '2026-11-25',
  PAYWALL_LEGACY_TAGS: '日报:3,周报:7,Daily:3,Weekly:7',
  // 标签没写天数时的锁定天数
  PAYWALL_DAYS: process.env.NEXT_PUBLIC_PAYWALL_DAYS || 7,
  // Substack 刊物地址；文章还没有对应的 Substack 链接时，按钮跳到它的订阅页
  PAYWALL_SUBSTACK_URL:
    process.env.NEXT_PUBLIC_PAYWALL_SUBSTACK_URL ||
    'https://recsysfrontier.substack.com',
  // Notion 数据库里记录 Substack 文章链接的列名（URL 类型）
  PAYWALL_SUBSTACK_PROPERTY:
    process.env.NEXT_PUBLIC_PAYWALL_SUBSTACK_PROPERTY || 'substack',

  // Notion 数据库里手动锁定的复选框列名，勾选后一直锁定直到取消勾选
  PAYWALL_MANUAL_PROPERTY:
    process.env.NEXT_PUBLIC_PAYWALL_MANUAL_PROPERTY || 'need_pay',
  // 锁定文章放出的正文：在 Notion 里单独写一行分隔符，它之前的内容公开、之后的锁定
  PAYWALL_MARKER: process.env.NEXT_PUBLIC_PAYWALL_MARKER || '[paywall]',
  // 没有分隔符时放出的顶层段落比例（向上取整，至少 1 段，不放出全文）
  PAYWALL_PREVIEW_RATIO: process.env.NEXT_PUBLIC_PAYWALL_PREVIEW_RATIO || 0.2,
  // 卡片下方展示的同系列已免费往期条数，0 表示不展示
  PAYWALL_FREE_ISSUES: process.env.NEXT_PUBLIC_PAYWALL_FREE_ISSUES || 3,

  // 卡片文案
  PAYWALL_TITLE: '本期为订阅内容',
  PAYWALL_MANUAL_TITLE: '本文为订阅内容',
  // 与 Substack 付费权益（publication.paid_subscription_benefits）对齐；作者 2026-11-22 定：不提「九老师」；
  // 2026-12-15 作者定：加研究图谱、归并成 3 条。等待天数按本站实际解锁规则写（日报 2 天、周报 3 天，见上面 PAYWALL_TAGS）
  PAYWALL_BENEFITS: [
    '长文、日报、周报发布当天读全文，历史文章随时可读，包括付费长文与连载（免费读者日报要等约 2 天、周报约 3 天）',
    '会员专享的研究图谱（kg.recsys-frontier.com）：推荐和大模型论文按话题理成脉络，一线播客访谈拆成卡片',
    '付费读者技术与职业咨询：在付费读者群讨论技术问题，也可以私信咨询职业发展'
  ],
  PAYWALL_BUTTON_TEXT: '去 Substack 阅读全文',
  PAYWALL_SUBSCRIBE_TEXT: '去 Substack 订阅',
  // 国内读者打不开 Substack：下方再放墨栈的同一篇（2026-12-23 换下小报童）。Notion 数据库的 inkstack 列（URL）由墨栈发布流程回填；
  // 这一列没填的文章退回小报童按钮，不跳墨栈首页
  PAYWALL_INKSTACK_PROPERTY:
    process.env.NEXT_PUBLIC_PAYWALL_INKSTACK_PROPERTY || 'inkstack',
  // 免费文章订阅卡里“国内读者”的入口：墨栈专栏订阅页，留空则不显示
  PAYWALL_INKSTACK_SUBSCRIBE_URL:
    process.env.NEXT_PUBLIC_PAYWALL_INKSTACK_SUBSCRIBE_URL ||
    'https://theinkstack.com/@recsys-frontier/subscribe?utm_source=blog',
  PAYWALL_INKSTACK_TEXT: '去墨栈阅读全文',
  PAYWALL_XIAOBOT_LEGACY_TEXT: '小报童老订户：继续在小报童阅读',
  // 小报童专栏（内容与 Substack 同步），留空则不显示
  PAYWALL_XIAOBOT_URL:
    process.env.NEXT_PUBLIC_PAYWALL_XIAOBOT_URL || 'https://xiaobot.net/p/aisignal',
  // Notion 数据库里记录小报童文章链接的列名（URL 类型）；有链接时按钮直接跳到那一篇，没有才跳专栏
  PAYWALL_XIAOBOT_PROPERTY:
    process.env.NEXT_PUBLIC_PAYWALL_XIAOBOT_PROPERTY || 'xiaobot',
  PAYWALL_XIAOBOT_TEXT: '去小报童阅读全文',
  PAYWALL_XIAOBOT_HINT: '国内读者打不开 Substack？',

  // 英文站（locale 以 en 开头）的卡片文案，与上面中文一一对应；英文站不放墨栈和小报童入口
  PAYWALL_TITLE_EN: 'This issue is for paid subscribers',
  PAYWALL_MANUAL_TITLE_EN: 'This article is for paid subscribers',
  PAYWALL_BENEFITS_EN: [
    'Full access to essays, daily and weekly reports on publication day, plus the complete archive including paid essays and series (free readers wait about 2 days for daily reports and 3 for weekly ones)',
    'Members-only research graph (kg.recsys-frontier.com): papers organized by topic, plus cards distilled from practitioner podcasts',
    "Tech and career advice for paid readers: discuss technical questions in the paid readers' chat, or message me for career advice"
  ],
  PAYWALL_BUTTON_TEXT_EN: 'Read the full issue on Substack',
  PAYWALL_SUBSCRIBE_TEXT_EN: 'Subscribe on Substack'
}
