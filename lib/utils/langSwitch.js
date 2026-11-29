/**
 * 中英文站按系统语言自动切换（作者 2026-11-29 定）
 * - 文章：Notion 两个库的 lang_alt 列写着另一语言版本的路径（/article/xxx 或 /en/article/xxx-en）
 * - 首页、归档、关于：固定对应
 * - 没有对应版本的页面不跳
 * 跳转在 <head> 里的内联脚本完成（页面渲染前），爬虫不跳；
 * 菜单里的「English / 中文」带 ?setlang=en|zh，记 cookie lang_pref，之后按读者的选择
 */

const FIXED = { '/': '/en', '/archive': '/en/archive', '/about': '/en/about' }

/** @returns {{cur:'zh'|'en', zhPath:string, enPath:string}|null} */
export function getLangAlternate(router, post) {
  const isEn = /^en/i.test(router?.locale || '') && router?.locale !== router?.defaultLocale
  const path = String(router?.asPath || '/').split(/[?#]/)[0] || '/'
  const cur = isEn ? 'en' : 'zh'
  const self = isEn ? (path === '/' ? '/en' : `/en${path}`) : path
  let alt = String(post?.lang_alt || '').trim()
  if (alt && !alt.startsWith('/')) alt = ''
  if (!alt) {
    if (isEn) {
      const zh = Object.keys(FIXED).find(k => FIXED[k] === self)
      alt = zh || ''
    } else {
      alt = FIXED[path] || ''
    }
  }
  if (!alt) return null
  return isEn ? { cur, zhPath: alt, enPath: self } : { cur, zhPath: self, enPath: alt }
}

/** 内联脚本：参数是当前语言和另一语言的路径 */
export function langSwitchScript(cur, altPath) {
  const args = JSON.stringify([cur, altPath || ''])
  return `(function(c,a){try{
var q=new URLSearchParams(location.search).get('setlang');
if(q==='zh'||q==='en'){document.cookie='lang_pref='+q+';path=/;max-age=31536000;samesite=lax';if(q!==c&&a)location.replace(a);return}
if(!a)return;
if(/bot|crawl|spider|slurp|google|bing|baidu|yandex|duckduck|sogou|360spider|facebookexternalhit|twitterbot|linkedinbot|slackbot|telegram|whatsapp|discord|embedly|preview|lighthouse|headless/i.test(navigator.userAgent))return;
var m=document.cookie.match(/(?:^|; )lang_pref=(zh|en)/);
var l=((navigator.languages&&navigator.languages[0])||navigator.language||'').toLowerCase();
var p=m?m[1]:(l.indexOf('zh')===0?'zh':'en');
if(p!==c)location.replace(a+location.hash)
}catch(e){}}).apply(null,${args})`
}
