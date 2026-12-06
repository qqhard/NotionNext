#!/usr/bin/env python3
"""把正在运行的 NotionNext（next start）抓成静态站，供 Cloudflare Pages 托管（作者 2026-12-06 定：博客迁 CF、增量静态）。

全量：python3 snapshot.py --base http://127.0.0.1:3100 --next ~/blog/.next --public ~/blog/public --out out --full
增量：python3 snapshot.py --base ... --out out --paths /article/x /page/2 ...（只重抓这些页面及其数据 JSON）
页面存成 <path>.html（Pages 会把 /a/b 映射到 /a/b.html），首页 index.html；数据存 _next/data/<buildId>/<locale>/<path>.json。
"""
import argparse, collections, html, re, shutil, sys, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

SKIP = re.compile(r"^/(api|_next|dashboard|sign-in|sign-up|auth|search/.+|rss|feed|sitemap|robots)(/|$|\.)")
LOCALES = ("en",)  # 非默认语言前缀；默认 zh-CN 无前缀
DEFAULT = "zh-CN"


def get(url, data_req=False):
    req = urllib.request.Request(url, headers={"User-Agent": "blog-snapshot", **({"x-nextjs-data": "1"} if data_req else {})})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return r.status, r.read(), r.headers.get("content-type", "")
    except urllib.error.HTTPError as e:
        return e.code, e.read(), e.headers.get("content-type", "")
    except (urllib.error.URLError, TimeoutError, ConnectionError, OSError):
        return 0, b"", ""  # 超时 / 连接断开：调用方重试


def split_locale(path):
    parts = path.strip("/").split("/", 1)
    if parts[0] in LOCALES:
        return parts[0], "/" + (parts[1] if len(parts) > 1 else "")
    return DEFAULT, path


def html_file(out, path):
    p = path.strip("/")
    return out / (p + ".html" if p else "index.html")


def data_url(build_id, path):
    loc, rest = split_locale(path)
    rest = rest.strip("/")
    return f"/_next/data/{build_id}/{loc}{'/' + rest if rest else ''}.json"


def links(body, base_host):
    for m in re.finditer(rb'href="([^"#]+)', body):
        u = html.unescape(m.group(1).decode("utf-8", "ignore"))
        pu = urllib.parse.urlsplit(u)
        if pu.netloc and pu.netloc != base_host:
            continue
        p = urllib.parse.unquote(pu.path)
        if not p.startswith("/") or "." in p.rsplit("/", 1)[-1] or SKIP.match(p):
            continue
        yield p.rstrip("/") or "/"


def enumerate_paths(out, build_id):
    """首页/归档的文章列表在浏览器端渲染，HTML 里没有链接：从归档页数据 JSON 读全站清单。
    分页（/page/N、分类/标签的 /page/N）先多给几页，抓到 404 的会被丢掉。"""
    import json, math
    paths = []
    for loc, pre in ((DEFAULT, ""), ("en", "/en")):
        f = out / f"_next/data/{build_id}/{loc}/archive.json"
        if not f.exists():
            continue
        d = json.loads(f.read_text())["pageProps"]
        for k in ("allNavPages", "allLinkPages", "posts", "customMenu", "customNav"):
            for it in d.get(k) or []:
                h = (it.get("href") or "") if isinstance(it, dict) else ""
                if h.startswith("http"):
                    continue
                if h.startswith("/"):
                    h = h.rstrip("/") or "/"
                    paths.append(h if h.startswith(pre + "/") or not pre else pre + h)
        per = int((d.get("NOTION_CONFIG") or {}).get("POST_LIST_PER_PAGE") or 12)
        n = len(d.get("posts") or [])
        for i in range(2, math.ceil(n / per) + 2):
            paths.append(f"{pre}/page/{i}")
        for key, base in (("categoryOptions", "category"), ("tagOptions", "tag")):
            for o in d.get(key) or []:
                name = o["name"]; c = int(o.get("count") or 0)
                paths.append(f"{pre}/{base}/{name}")
                for i in range(1, math.ceil(c / per) + 2):
                    paths.append(f"{pre}/{base}/{name}/page/{i}")
    return list(dict.fromkeys(paths))


def fetch_page(base, out, build_id, path):
    q = urllib.parse.quote(path)
    st, body, ct = get(base + q)
    if st != 200 or "text/html" not in ct:
        return path, st, b""
    f = html_file(out, path); f.parent.mkdir(parents=True, exist_ok=True); f.write_bytes(body)
    du = data_url(build_id, path)
    st2, data, _ = get(base + urllib.parse.quote(du), data_req=True)
    if st2 == 200:
        df = out / du.lstrip("/"); df.parent.mkdir(parents=True, exist_ok=True); df.write_bytes(data)
    return path, st, body


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", required=True); ap.add_argument("--next", required=True); ap.add_argument("--public")
    ap.add_argument("--out", required=True); ap.add_argument("--full", action="store_true"); ap.add_argument("--paths", nargs="*", default=[])
    ap.add_argument("--workers", type=int, default=4)
    a = ap.parse_args()
    out, nxt = Path(a.out), Path(a.next).expanduser()
    build_id = (nxt / "BUILD_ID").read_text().strip()
    host = urllib.parse.urlsplit(a.base).netloc
    if a.full:
        if out.exists(): shutil.rmtree(out)
        out.mkdir(parents=True)
        shutil.copytree(nxt / "static", out / "_next/static")
        if a.public: shutil.copytree(Path(a.public).expanduser(), out, dirs_exist_ok=True)
        st, body, _ = get(a.base + "/__snapshot_404__")
        (out / "404.html").write_bytes(body)
        seen, queue = set(), collections.deque(["/", "/en", "/archive", "/en/archive", "/category", "/tag", "/search"])
        ok = bad = 0
        enumerated = False
        with ThreadPoolExecutor(a.workers) as ex:
            while queue:
                batch = []
                while queue and len(batch) < 32:
                    p = queue.popleft()
                    if p not in seen: seen.add(p); batch.append(p)
                for path, st, body in ex.map(lambda p: fetch_page(a.base, out, build_id, p), batch):
                    if st == 200:
                        ok += 1
                        for l in links(body, host):
                            if l not in seen: queue.append(l)
                    else:
                        bad += 1; print(f"  {st} {path}", file=sys.stderr)
                print(f"done {ok} ok / {bad} fail, queue {len(queue)}", flush=True)
                if not queue and not enumerated:
                    enumerated = True
                    for p in enumerate_paths(out, build_id):
                        if p not in seen: queue.append(p)
    else:
        with ThreadPoolExecutor(a.workers) as ex:
            for path, st, _ in ex.map(lambda p: fetch_page(a.base, out, build_id, p), a.paths):
                print(st, path)
    (out / "_build_id").write_text(build_id)


if __name__ == "__main__":
    main()
