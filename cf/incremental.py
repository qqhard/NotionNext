#!/usr/bin/env python3
"""博客静态站更新（GitHub Actions 里跑，作者 2026-12-06 定：博客迁 Cloudflare Pages，增量静态）。

前提：本机已 `next start` 起好博客（--base），REVALIDATION_TOKEN 环境变量与服务端一致。
- 全量（--full，或留底缺失/编译换了）：整站重抓
- 增量：比对留底里的归档数据和 Notion 最新数据（文章 lastEditedDate），只重抓改动的文章、
  首页/分页/归档、改动文章所在的分类和标签页；北京时间跨天后的第一轮重抓近 14 天文章（日报周报到点解锁）；
  菜单/公告/站点信息变了就整站重抓
页面先调本机 /api/revalidate 重新生成（编译时预渲染的列表页是旧的），再抓成静态文件。
有改动时向 $GITHUB_OUTPUT 写 changed=true；日志只打路径，不打正文。
"""
import argparse, datetime, hashlib, json, math, os, re, shutil, sys, time, urllib.parse, urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import snapshot as S  # noqa: E402

BJT = datetime.timezone(datetime.timedelta(hours=8))
LOCS = (("zh-CN", ""), ("en", "/en"))


def post_json(url, body, token):
    req = urllib.request.Request(url, data=json.dumps(body).encode(), method="POST",
                                 headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"})
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        try:
            return json.load(e)
        except Exception:
            return {"ok": False, "status": e.code}


def revalidate(base, paths, invalidate=False):
    """分批调 /api/revalidate；单次接口 45 秒预算，没做完的 remainingPaths 接着发。"""
    token = os.environ["REVALIDATION_TOKEN"]
    pending, first, failed = list(dict.fromkeys(paths)), True, []
    while pending:
        body = {"paths": pending[:500], "batchSize": 50}
        if first and invalidate:
            body["invalidateData"] = True
        try:
            r = post_json(base + "/api/revalidate", body, token)
        except (TimeoutError, urllib.error.URLError) as e:
            # 接口卡住（某页渲染不回来）时不让整轮失败：没刷新的页面照常抓，最多是旧一点
            print(f"revalidate 超时，跳过这批 {len(pending[:500])} 个：{e}", flush=True)
            pending = pending[500:]
            first = False
            continue
        if "results" not in r:
            raise SystemExit(f"revalidate 失败：{r.get('message') or r}")
        failed += [x["path"] for x in r["results"] if not x.get("revalidated")]
        pending = r.get("remainingPaths", []) + pending[500:]
        first = False
    if failed:
        print(f"revalidate 未成功 {len(failed)} 个（多为已删除页面）：{failed[:10]}", flush=True)


def load_archive(src):
    return json.loads(src)["pageProps"]


def site_sig(d):
    # 菜单、公告不在这里：它们走 /_global/<locale>.json（write_global），改了不用整站重抓
    # allLinkPages（全站文章列表，只在浏览器端换 Notion 内链用）也走 /_global：每发一篇新文都会变，放在这里会整站重抓（12-19）
    keep = {k: d.get(k) for k in ("siteInfo", "NOTION_CONFIG")}
    return hashlib.sha256(json.dumps(keep, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def posts_of(d, pre):
    out = {}
    for p in d.get("posts") or []:
        h = (p.get("href") or "").rstrip("/")
        if not h.startswith("/") or h.startswith("http"):
            continue
        h = h if not pre or h.startswith(pre + "/") else pre + h
        out[p["id"]] = {"href": h, "edited": p.get("lastEditedDate"), "date": p.get("publishDate"),
                        "category": p.get("category") or "",
                        "tags": [t.get("name") for t in p.get("tagItems") or [] if t.get("name")]}
    return out


def nav_of(d, pre):
    """每篇文章页里嵌的上一篇/下一篇/推荐文章，算法同 lib/utils/post.js（allPosts 顺序即归档数据的 posts 顺序）。
    发新文、删文、改标签/标题都会让别的文章页的这几项变，增量时把变了的页一起重抓（12-19）。"""
    ps = [p for p in d.get("posts") or [] if p.get("type") == "Post" and p.get("status") == "Published"]
    n = int((d.get("NOTION_CONFIG") or {}).get("POST_RECOMMEND_COUNT") or 6)
    key = lambda p: (p.get("href"), p.get("title"))
    out = {}
    for i, p in enumerate(ps):
        h = (p.get("href") or "").rstrip("/")
        if not h.startswith("/"):
            continue
        h = h if not pre or h.startswith(pre + "/") else pre + h
        tags = p.get("tags") or []
        rec = [key(q) for q in ps if q["id"] != p["id"] and "Post" in (q.get("type") or "")
               and any(t in (q.get("tags") or []) for t in tags)][:n]
        out[h] = (key(ps[i - 1] if i > 0 else ps[-1]), key(ps[i + 1] if i + 1 < len(ps) else ps[0]), rec)
    return out


def list_paths(d, pre, cats, tags, all_lists=False):
    """首页、归档、全部 /page/N；只含指定分类和标签（all_lists 时全部）的分类页、标签页及其分页。"""
    per = int((d.get("NOTION_CONFIG") or {}).get("POST_LIST_PER_PAGE") or 12)
    paths = [pre or "/", f"{pre}/archive", f"{pre}/category", f"{pre}/tag"]
    paths += [f"{pre}/page/{i}" for i in range(2, math.ceil(len(d.get("posts") or []) / per) + 2)]
    for key, base, want in (("categoryOptions", "category", cats), ("tagOptions", "tag", tags)):
        for o in d.get(key) or []:
            if all_lists or o["name"] in want:
                paths.append(f"{pre}/{base}/{o['name']}")
                paths += [f"{pre}/{base}/{o['name']}/page/{i}" for i in range(1, math.ceil(int(o.get("count") or 0) / per) + 2)]
    return paths


def remove_page(out, build_id, path):
    for f in (S.html_file(out, path), out / S.data_url(build_id, path).lstrip("/")):
        if f.exists():
            f.unlink()


def crawl(base, out, build_id, paths, workers):
    from concurrent.futures import ThreadPoolExecutor
    ok, bad = 0, []
    with ThreadPoolExecutor(workers) as ex:
        for path, st, _ in ex.map(lambda p: S.fetch_page(base, out, build_id, p), paths):
            if st == 200:
                ok += 1
            else:
                bad.append((st, path))
                if st == 404:  # 分页多给的页、已删除的文章：去掉旧文件
                    remove_page(out, build_id, path)
    retry = [p for st, p in bad if st == 0 or st >= 500]
    if retry:  # 超时或服务端出错的，少开几路再试两遍
        bad = [(st, p) for st, p in bad if not (st == 0 or st >= 500)]
        for attempt in range(2):
            again = []
            with ThreadPoolExecutor(2) as ex:
                for path, st, _ in ex.map(lambda p: S.fetch_page(base, out, build_id, p), retry):
                    if st == 200:
                        ok += 1
                    else:
                        again.append((st, path))
            retry = [p for _, p in again]
            if not retry:
                break
        bad += again if retry else []
    print(f"抓取 {ok} 页成功，{len(bad)} 页非 200：{[f'{s} {p}' for s, p in bad[:15]]}", flush=True)
    return ok


REPORT = re.compile(r"daily|weekly|report")


def keep_old_reports(prev, out, new, now):
    """全量时 30 天前的日报周报不重抓，沿用上一版的页面和数据（内容不会再变；改过的看编辑时间，照样重抓）。"""
    old_bid = (prev / "_build_id").read_text().strip() if (prev / "_build_id").exists() else ""
    if not old_bid:
        return set()
    kept = set()
    for loc, pre in LOCS:
        f = prev / S.data_url(old_bid, f"{pre}/archive").lstrip("/")
        if not f.exists():
            continue
        before = posts_of(load_archive(f.read_text()), pre)
        for pid, p in posts_of(new[loc], pre).items():
            b = before.get(pid)
            if not (REPORT.search(p["href"]) and p["date"] and p["date"] / 1000 < now - 30 * 86400):
                continue
            if not b or b["edited"] != p["edited"] or b["href"] != p["href"]:
                continue
            html = S.html_file(prev, p["href"])
            if not html.exists():
                continue
            # 上一轮沿用下来的页面，数据文件还在更早那次编译的 buildId 目录里：按页面自己引用的 buildId 找（12-19 修）
            m = re.search(rb'"buildId":"([^"]+)"', html.read_bytes())
            files = [html, prev / S.data_url(m.group(1).decode() if m else old_bid, p["href"]).lstrip("/")]
            if not files[1].exists():
                continue
            if b"notion.so/image/" in files[0].read_bytes():  # 图片本地化之前的旧页面，重抓
                continue
            for x in files:
                dst = out / x.relative_to(prev)
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(x, dst)
            kept.add(p["href"])
    print(f"沿用上一版的旧日报周报 {len(kept)} 页", flush=True)
    return kept


GLOBAL_KEYS = ("customMenu", "customNav", "notice", "latestPosts", "categoryOptions", "tagOptions", "allLinkPages")


def write_global(out, new):
    """全站公共部分写到 /_global/<locale>.json，页面挂载后读它换成最新版（lib/cf/useFreshGlobalProps.js）。
    返回内容有没有变。"""
    changed = False
    for loc, _ in LOCS:
        d = new[loc]
        g = {k: d.get(k) for k in GLOBAL_KEYS}
        g["sitePostCount"] = d.get("postCount")
        body = json.dumps(g, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
        f = out / "_global" / f"{loc}.json"
        if f.exists() and f.read_text() == body:
            continue
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(body)
        changed = True
    return changed


def write_search(out, new):
    """标题索引写到 /_search/<locale>.json，搜索页（pages/search/index.js）进入时才加载，只按标题搜。
    每篇只放标题、链接、日期、分类，不含正文和摘要；中英各一份，按日期倒序。返回内容有没有变。"""
    def day(p):  # publishDay 不补零（2026-9-27），按 publishDate 毫秒数重写成 YYYY-MM-DD，排序才对
        ms = p.get("publishDate")
        return datetime.datetime.fromtimestamp(ms / 1000, BJT).strftime("%Y-%m-%d") if ms else (p.get("publishDay") or "")
    changed = False
    for loc, _ in LOCS:
        rows = [{"t": p.get("title") or "", "h": p.get("href") or "", "d": day(p), "c": p.get("category") or ""}
                for p in new[loc].get("posts") or [] if p.get("title") and (p.get("href") or "").startswith("/")]
        rows.sort(key=lambda r: r["d"], reverse=True)
        body = json.dumps(rows, ensure_ascii=False, separators=(",", ":"))
        f = out / "_search" / f"{loc}.json"
        if f.exists() and f.read_text() == body:
            continue
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(body)
        changed = True
    return changed


def check_complete(out, new):
    """Notion 限流（429）时 NotionNext 会拿不全数据照样出页面：文章少一大截、菜单缺项。
    这样的数据一旦发布，增量会把「消失」的文章删掉，/_global 也会让全站侧边栏跟着错。文章数比留底少 10% 以上就中止，下一轮再试。"""
    for loc, _ in LOCS:
        olds = sorted(out.glob(f"_next/data/*/{loc}/archive.json"), key=lambda f: f.stat().st_mtime)
        if not olds:
            continue
        before = len(load_archive(olds[-1].read_text()).get("posts") or [])
        now_n = len(new[loc].get("posts") or [])
        if before >= 20 and now_n < before * 0.9:
            raise SystemExit(f"{loc} 文章数 {now_n}，留底里是 {before}：Notion 数据不全（多半是限流），本轮不更新")


def deployed(live, out):
    f = out / "_snapshot.json"
    if not f.exists():
        return True
    try:
        with urllib.request.urlopen(urllib.request.Request(live.rstrip("/") + "/_snapshot.json", headers={"User-Agent": "Mozilla/5.0 blog-snapshot"}), timeout=30) as r:
            return json.load(r) == json.loads(f.read_text())
    except Exception:
        return False


def bjt_day(v):
    """最后编辑时间（ISO 字符串或毫秒时间戳）→ 东八区日期 YYYY-MM-DD；认不出返回 None。"""
    try:
        if isinstance(v, (int, float)):
            t = datetime.datetime.fromtimestamp(v / 1000, BJT)
        else:
            t = datetime.datetime.fromisoformat(str(v).replace("Z", "+00:00"))
            if t.tzinfo is None:
                return str(v)[:10] if re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(v)[:10]) else None
            t = t.astimezone(BJT)
        return t.date().isoformat()
    except (ValueError, TypeError, OverflowError):
        return None


def write_sitemap(out, new):
    """站点地图按中英文归档数据生成。NotionNext 自己写的 public/sitemap.xml 被最后渲染的英文首页覆盖，
    只剩英文文章且少了 /en 前缀（全是 404），中文文章一篇没有，所以不用它。"""
    from xml.sax.saxutils import escape
    urls = {}
    for loc, pre in LOCS:
        d = new[loc]
        link = ((d.get("siteInfo") or {}).get("link") or "https://blog.recsys-frontier.com").rstrip("/")
        today = datetime.datetime.now(BJT).date().isoformat()
        for path in (pre or "/", f"{pre}/archive", f"{pre}/category", f"{pre}/tag", *([] if pre else ["/member"])):
            urls[link + (path if path != "/" else "")] = today
        for p in posts_of(d, pre).values():
            day = bjt_day(p["edited"]) or today
            urls[link + urllib.parse.quote(p["href"])] = day
    body = "".join(f"<url><loc>{escape(u)}</loc><lastmod>{m}</lastmod></url>\n" for u, m in urls.items())
    xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + body + "</urlset>\n"
    f = out / "sitemap.xml"
    if f.exists() and f.read_text() == xml:
        return False
    f.write_text(xml)
    print(f"站点地图更新，{len(urls)} 条", flush=True)
    return True


def write_redirects(out, new):
    """_redirects = cf/static/_redirects + 下线页面跳转（cf/static/gone-redirects.tsv：Google 收录过、现在 404 的地址，
    旧日报跳当周周报、旧分类跳新分类）+ 英文文章少了 /en 的地址。来源地址如今又有页面就不跳，目标没了就不要这条。"""
    here = Path(__file__).parent
    live = set()
    for loc, pre in LOCS:
        live.update(urllib.parse.quote(p["href"]) for p in posts_of(new[loc], pre).values())
    lines = [l for l in (here / "static" / "_redirects").read_text().splitlines() if l.strip()]
    srcs = {l.split()[0] for l in lines}
    def ok_target(t):
        return t in live or not t.split("?")[0].removeprefix("/en").startswith("/article/")
    for l in (here / "static" / "gone-redirects.tsv").read_text().splitlines():
        a, b = l.split("\t")
        # 列表翻页会随文章增多又有内容（如 /page/29），已抓到页面的地址也不跳（12-28）
        if a not in live and a not in srcs and ok_target(b) and not S.html_file(out, urllib.parse.unquote(a)).exists():
            lines.append(f"{a} {b} 301"); srcs.add(a)
    for h in sorted(live):
        if h.startswith("/en/article/"):
            a = h[3:]
            if a not in live and a not in srcs:
                lines.append(f"{a} {h} 301"); srcs.add(a)
    # Cloudflare 从第一条带 * 的规则起，后面全按通配规则算，只认 100 条：通配规则放最后，前面的普通规则上限 2000 条（12-28）
    lines.sort(key=lambda l: "*" in l.split()[0])
    txt = "\n".join(lines) + "\n"
    # 旧 /search/<关键词> 地址的跳转页（_redirects 里 200 改写到它，页内脚本跳到 /search?s=<关键词>）
    go, go_out = here / "static" / "search-go.html", out / "search-go.html"
    go_changed = not go_out.exists() or go_out.read_bytes() != go.read_bytes()
    if go_changed:
        shutil.copy2(go, go_out)
    f = out / "_redirects"
    if f.exists() and f.read_text() == txt:
        return go_changed
    f.write_text(txt)
    print(f"跳转规则更新，{len(lines)} 条", flush=True)
    return True


NIMG = re.compile(rb"/nimg/[0-9a-f]{14}(?:\.[a-z]{2,4})?")

# 已换掉、要从站上撤下的旧图。编译留底的清单里还记着编译当时的图片，光靠 prune 清不掉；
# 只有页面文件里也没有引用时才删。加之前先确认没有页面在用（正文图片地址是浏览器里算的，搜 HTML 不够）
DROP_IMAGES = {
    "/nimg/00a4f982c18371.png",  # 2026-12-17 vLLM-GR 转载文换图
}


def notion_image_pages(out):
    """留底里还直接引用 notion.so/image 的页面（图片本地化之前抓的）：Notion 库不公开后这些图读者打不开，要重抓。"""
    res = []
    for f in out.rglob("*.html"):
        rel = f.relative_to(out).as_posix()
        if rel.startswith("_next/") or rel == "404.html":
            continue
        if b"notion.so/image/" in f.read_bytes():
            p = "/" + rel[:-5]
            res.append("/" if p == "/index" else ("/en" if p == "/en/index" else p))
    return res


# 主题布局加载时的占位（themes/theme.js 的 LayoutLoading / IndexLayoutLoading）
SHELL_MARK = b"bg-[#f6f6f1] dark:bg-black"
FALLBACK_MARK = b'"isFallback":true'  # 编译时没预生成的页（英文分类、标签、翻页），第一次访问拿到的是没数据的占位页，标题是 undefined


def shell_pages(out):
    """留底里只有加载占位、没有正文的页面。布局是渲染时才动态加载的，next start 之后每种布局渲染的第一页
    赶不上加载，静态 HTML 里就是空壳（浏览器里会补上，搜索引擎看不到正文）。"""
    res = []
    for f in out.rglob("*.html"):
        rel = f.relative_to(out).as_posix()
        if rel.startswith("_next/") or rel == "404.html":
            continue
        b = f.read_bytes()
        if FALLBACK_MARK in b or SHELL_MARK in re.sub(rb"<script.*?</script>", b"", b, flags=re.S):
            p = "/" + rel[:-5]
            res.append("/" if p == "/index" else p)
    return sorted(res)


def refill_shells(base, out, build_id, workers):
    """空壳页趁布局已经加载好再渲染一遍；返回两遍后仍是空壳的页面（下一轮不再为它们触发重抓）。"""
    shells = shell_pages(out)
    for _ in range(2):
        if not shells:
            break
        print(f"没有正文的空壳页 {len(shells)} 个，重新渲染：{shells[:10]}", flush=True)
        revalidate(base, shells)
        crawl(base, out, build_id, shells, workers)
        shells = shell_pages(out)
    if shells:
        print(f"::warning::重试后仍没有正文的页面 {len(shells)} 个：{shells[:10]}", flush=True)
    return shells


def localize_images(nxt, out, prune=False):
    """页面里的 /nimg/<哈希> 图片（lib/db/notion/localImage.js 生成）按清单带访客 token 从 Notion 下载到本站。
    博客 Notion 库不公开后，notion.so/image 要登录才能读，读者只能看本站这份。prune：删掉没有页面再引用的图片。"""
    man = {}
    f = nxt / "nimg-manifest.tsv"
    if f.exists():
        for line in f.read_text().splitlines():
            k, _, u = line.partition("\t")
            if u:
                man[k] = u
    refs = set()
    for p in list(out.rglob("*.html")) + list((out / "_next/data").rglob("*.json")):
        refs.update(m.decode() for m in NIMG.findall(p.read_bytes()))
    # 正文图片的本站地址多在浏览器端才算出来，页面文件里不一定有：清单里的全部下载
    drop = DROP_IMAGES - refs
    if DROP_IMAGES & refs:
        print(f"::warning::要撤下的图片还有页面在用，保留：{sorted(DROP_IMAGES & refs)}", flush=True)
    refs |= set(man) - drop
    d = out / "nimg"
    d.mkdir(exist_ok=True)
    for r in drop:
        (out / r.lstrip("/")).unlink(missing_ok=True)
    todo = [r for r in refs if not (out / r.lstrip("/")).exists()]
    token, user = os.environ.get("NOTION_TOKEN_V2", ""), os.environ.get("NOTION_ACTIVE_USER", "")
    hdr = {"User-Agent": "Mozilla/5.0 blog-snapshot"}
    if token:
        hdr["Cookie"] = f"token_v2={token}" + (f"; notion_user_id={user}" if user else "")
    if user:
        hdr["x-notion-active-user-header"] = user

    def fetch(r):
        u = man.get(r)
        if not u:
            return r, "清单里没有"
        for _ in range(3):
            try:
                with urllib.request.urlopen(urllib.request.Request(u, headers=hdr), timeout=60) as resp:
                    body = resp.read()
                ct = resp.headers.get("content-type", "")
                if not (ct.startswith("image/") or ct.startswith("application/octet-stream")) or not body:
                    return r, f"不是图片 {ct}"
                tmp = out / (r.lstrip("/") + ".part")
                tmp.write_bytes(body)
                tmp.rename(out / r.lstrip("/"))
                return r, None
            except urllib.error.HTTPError as e:
                if e.code < 500:
                    return r, f"HTTP {e.code}"
            except Exception as e:  # noqa: BLE001
                err = type(e).__name__
            time.sleep(2)
        return r, "重试三次失败"

    from concurrent.futures import ThreadPoolExecutor
    bad = []
    with ThreadPoolExecutor(6) as ex:
        for r, err in ex.map(fetch, todo):
            if err:
                bad.append((r, err))
    removed = 0
    if prune:
        for x in d.iterdir():
            if "/nimg/" + x.name not in refs:
                x.unlink(); removed += 1
    print(f"图片：页面引用和清单共 {len(refs)} 张，新下载 {len(todo) - len(bad)} 张，失败 {len(bad)} 张"
          f"{'，清掉不再引用的 ' + str(removed) + ' 张' if prune else ''}：{bad[:10]}", flush=True)
    if bad and os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as g:
            g.write(f"图片下载失败 {len(bad)} 张：{bad[:20]}\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", required=True); ap.add_argument("--next", required=True)
    ap.add_argument("--public", required=True); ap.add_argument("--out", required=True)
    ap.add_argument("--state", required=True); ap.add_argument("--full", action="store_true")
    ap.add_argument("--fresh-build", action="store_true", help="刚编译完，预渲染页就是最新的，全量时不用先 revalidate")
    ap.add_argument("--live", help="线上站点地址；上次没部署成功（线上 _snapshot.json 和留底不一致）时补部署")
    ap.add_argument("--all", action="store_true", help="全量时连 30 天前的日报周报也重抓（改了样式时用）")
    ap.add_argument("--allow-shrink", action="store_true", help="文章数比留底少一成以上也继续（有意批量下线时）")
    ap.add_argument("--workers", type=int, default=6)
    a = ap.parse_args()
    out, nxt, state_f = Path(a.out), Path(a.next), Path(a.state)
    build_id = (nxt / "BUILD_ID").read_text().strip()
    state = json.loads(state_f.read_text()) if state_f.exists() else {}
    now = time.time()

    full = a.full or not (out / "_build_id").exists() or (out / "_build_id").read_text().strip() != build_id
    # 拿最新数据：先让归档页用 Notion 最新数据重新生成。
    # 刚编译完（--fresh-build）时归档页和缓存里的整库数据就是本次编译刚拉的，不再清缓存重拉（12-19：整库每次构建只拉一次）
    if not a.fresh_build:
        revalidate(a.base, ["/archive", "/en/archive"], invalidate=True)
    new, old = {}, {}
    for loc, pre in LOCS:
        st, body, _ = S.get(a.base + S.data_url(build_id, f"{pre}/archive"), data_req=True)
        if st != 200:
            raise SystemExit(f"取不到 {loc} 归档数据：{st}")
        new[loc] = load_archive(body)
        f = out / S.data_url(build_id, f"{pre}/archive").lstrip("/")
        if not full and f.exists():
            old[loc] = load_archive(f.read_text())
    if not a.allow_shrink:
        check_complete(out, new)
    if not full and (len(old) < 2 or any(site_sig(old[l]) != site_sig(new[l]) for l, _ in LOCS)):
        print("菜单/公告/站点信息有改动（或留底不全），整站重抓", flush=True)
        full = True

    if full:
        print(f"全量：buildId {build_id}", flush=True)
        prev = out.with_name(out.name + ".prev")
        if prev.exists():
            shutil.rmtree(prev)
        if out.exists():
            out.rename(prev)
        out.mkdir(parents=True)
        if prev.exists() and not a.all and (prev / "_next/static").exists():
            # 沿用的旧页面引用旧编译的 JS，旧静态文件一起留着（文件名带哈希，不会冲突）
            shutil.copytree(prev / "_next/static", out / "_next/static")
        shutil.copytree(nxt / "static", out / "_next/static", dirs_exist_ok=True)
        if prev.exists() and (prev / "nimg").exists():  # 已下载的图片沿用（文件名是地址哈希），最后清掉不再引用的
            shutil.copytree(prev / "nimg", out / "nimg")
        shutil.copytree(Path(a.public), out, dirs_exist_ok=True)
        st, body, _ = S.get(a.base + "/__snapshot_404__")
        (out / "404.html").write_bytes(body)
        paths = ["/", "/en", "/search", "/en/search", "/member"]
        for loc, pre in LOCS:
            paths += list_paths(new[loc], pre, set(), set(), all_lists=True)
            paths += [p["href"] for p in posts_of(new[loc], pre).values()]
            for it in (new[loc].get("allNavPages") or []) + (new[loc].get("customMenu") or []):
                h = (it.get("href") or "") if isinstance(it, dict) else ""
                if h.startswith("/") and not S.SKIP.match(h):
                    h = h.rstrip("/") or "/"
                    paths.append(h if not pre or h.startswith(pre + "/") else pre + h)
        paths = list(dict.fromkeys(paths))
        kept = keep_old_reports(prev, out, new, now) if prev.exists() and not a.all else set()
        paths = [p for p in paths if p not in kept]
        if prev.exists():
            shutil.rmtree(prev)
        if not a.fresh_build:
            revalidate(a.base, paths, invalidate=False)
        crawl(a.base, out, build_id, paths, a.workers)
        # 枚举漏掉的页面（菜单里的独立页面等）从已抓页面的链接补
        seen = set(paths) | kept; extra = []  # 沿用的旧页面不算「漏掉」
        for f in out.rglob("*.html"):
            for l in S.links(f.read_bytes(), urllib.parse.urlsplit(a.base).netloc):
                if l not in seen:
                    seen.add(l); extra.append(l)
        if extra:
            print(f"从链接补抓 {len(extra)} 页", flush=True)
            if not a.fresh_build:
                revalidate(a.base, extra)
            crawl(a.base, out, build_id, extra, a.workers)
        write_global(out, new)
        write_search(out, new)
        changed = True
    else:
        paths, removed = [], []
        last = state.get("last_time", now)
        crossed = datetime.datetime.fromtimestamp(last, BJT).date() != datetime.datetime.fromtimestamp(now, BJT).date()
        for loc, pre in LOCS:
            o, n = posts_of(old[loc], pre), posts_of(new[loc], pre)
            cats, tags, hit = set(), set(), []
            for pid in set(o) | set(n):
                a_, b_ = o.get(pid), n.get(pid)
                if a_ == b_:
                    continue
                if b_ and a_ and a_["edited"] == b_["edited"] and a_["href"] == b_["href"] and a_["category"] == b_["category"] and a_["tags"] == b_["tags"]:
                    continue
                for x in (a_, b_):
                    if x:
                        cats.add(x["category"]); tags.update(x["tags"])
                if a_ and (not b_ or a_["href"] != b_["href"]):
                    removed.append(a_["href"])
                if b_:
                    hit.append(b_["href"])
            if crossed:  # 跨天：近 14 天的文章重抓（解锁、同系列免费往期列表会变）
                for p in n.values():
                    if p["date"] and p["date"] / 1000 > now - 14 * 86400:
                        hit.append(p["href"]); cats.add(p["category"]); tags.update(p["tags"])
            # 上一篇/下一篇/推荐文章变了的页（30 天前的日报周报除外，和全量时沿用旧页一致）
            no, nn_ = nav_of(old[loc], pre), nav_of(new[loc], pre)
            old_rep = {p["href"] for p in n.values() if REPORT.search(p["href"]) and p["date"] and p["date"] / 1000 < now - 30 * 86400}
            nav_hit = [h for h in nn_ if h in no and no[h] != nn_[h] and h not in old_rep]
            if nav_hit:
                hit += nav_hit
            if hit or removed:
                paths += list_paths(new[loc], pre, cats, tags) + hit
            print(f"{loc}：上一篇/下一篇/推荐变了 {len(nav_hit)} 篇", flush=True)
            print(f"{loc}：改动/新增 {len(set(hit))} 篇，删除/改名 {len([r for r in removed if r.startswith(pre + '/') or not pre])} 篇，跨天={crossed}", flush=True)
        stale = notion_image_pages(out)
        if stale:
            print(f"还引用 Notion 图片代理的旧页面 {len(stale)} 页，重抓", flush=True)
            paths += stale
        stuck = set(state.get("shells") or [])
        shells = [p for p in shell_pages(out) if p not in stuck]
        if shells:
            print(f"以前抓成空壳的页面 {len(shells)} 页，重抓", flush=True)
            paths += shells
        paths = [p for p in dict.fromkeys(paths) if p not in set(removed)]
        for p in removed:
            remove_page(out, build_id, p)
        g_changed = write_global(out, new)
        if g_changed:
            print("菜单/公告/最新发布/分类标签有变化，更新 /_global", flush=True)
        if write_search(out, new):
            print("文章标题有变化，更新 /_search", flush=True)
            g_changed = True
        changed = bool(paths or removed or g_changed)
        if write_sitemap(out, new):
            changed = True
        if write_redirects(out, new):
            changed = True
        if not changed and a.live and not deployed(a.live, out):
            print("线上版本和留底不一致（上次部署没成功），补部署", flush=True)
            changed = True
        if paths:
            revalidate(a.base, paths)
            crawl(a.base, out, build_id, paths, a.workers)
    if changed:
        shells = refill_shells(a.base, out, build_id, a.workers)
        localize_images(nxt, out, prune=full)
        write_sitemap(out, new)
        write_redirects(out, new)
        (out / "_snapshot.json").write_text(json.dumps({"version": int(now), "build": build_id}))
        (out / "_build_id").write_text(build_id)
        state_f.parent.mkdir(parents=True, exist_ok=True)
        state_f.write_text(json.dumps({"last_time": now, "shells": shells}))
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a") as g:
            g.write(f"changed={'true' if changed else 'false'}\n")
    print("有改动，需要部署" if changed else "没有改动", flush=True)


if __name__ == "__main__":
    main()
