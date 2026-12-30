"""Build the public topic feed. No browser or account data is used."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_to_datetime
from html import unescape
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
import itertools
import json
import re
import sys
import xml.etree.ElementTree as ET

FEEDS = {
    "IT之家": "https://www.ithome.com/rss/",
    "少数派": "https://sspai.com/feed",
    "极客公园": "https://www.geekpark.net/rss",
    "Hacker News": "https://hn.algolia.com/api/v1/search?tags=front_page",
}
ANGLES = [
    (r"专利|法律|法庭|法院|版权", "科技",
     "这项决定具体限制了什么？找一个常见做法，核对它是否在适用范围内。"),
    (r"实测|定价|涨价|降价|价格|收费|免费", "消费",
     "按自己的使用频率算一笔账，花这笔钱值吗？"),
    (r"安全|被盗|泄露|攻击|sabotag|security", "科技",
     "原文确认了什么，哪些还只是推测？你会调整自己的使用习惯吗？"),
    (r"预测|有望|预计", "科技",
     "记下预测的时间和数字。你会看哪个变化来判断它靠不靠谱？"),
    (r"本地运行|本地部署", "AI",
     "你手上有哪些工作需要留在本机做？对照原文看看，现在能完成哪一步。"),
    (r"年度|回顾|最佳", "生活",
     "挑一个你今年反复用过或看过的例子。哪处细节让你愿意再来一次？"),
    (r"不向公众开放|暂未开放|公测", "AI",
     "普通用户今天能实际用到什么？哪些还只能看演示？"),
    (r"智能体|模型|AI\b|GPT|Claude|Gemini|DeepSeek|Agent|人工智能", "AI",
     "挑一件你每天重复做的事。它能替你做哪一步，哪一步还得自己来？"),
    (r"手机|耳机|处理器|屏幕|电脑|笔记本|相机|芯片|显卡", "数码",
     "拿你手里的设备比一比，哪项变化值得花钱换新？"),
    (r"开源|开发|GitHub|Linux|代码|编程", "开发",
     "找一个你遇到过的具体问题，用这个方案会少走哪一步？"),
    (r"更新|版本|上线|应用|软件|工具|App\b", "工具",
     "回想上一次用它时最费劲的地方，这次解决了吗？"),
    (r"播客|订阅", "生活",
     "你通常在什么时候听或看这类内容？哪一期让你决定留下来？"),
]


def clean(value):
    value = re.sub(r"<[^>]*>", " ", value or "")
    return re.sub(r"\s+", " ", unescape(value)).replace("查看全文", "").strip()


def stories(source, data):
    if source == "Hacker News":
        for hit in json.loads(data)["hits"]:
            if not str(hit["objectID"]).isdigit():
                continue
            url = "https://news.ycombinator.com/item?id=" + hit["objectID"]
            summary = f"进入 Hacker News 首页，采集时有 {hit['points']} 票、{hit['num_comments'] or 0} 条评论。"
            yield hit["title"], url, summary, datetime.fromisoformat(hit["created_at"])
        return
    if b"<!DOCTYPE" in data.upper():
        raise ValueError("Unexpected document type")
    for story in ET.fromstring(data).iter("item"):
        try:
            date = parsedate_to_datetime(story.findtext("pubDate") or "")
        except (TypeError, ValueError):
            continue
        url = (story.findtext("link") or "").strip()
        if url.startswith("http://www.geekpark.net/"):
            url = url.replace("http:", "https:", 1)
        yield story.findtext("title"), url, story.findtext("description"), date


def collect(source, now):
    request = Request(FEEDS[source], headers={"User-Agent": "DreamweaverWorkbench/1.0 (daily RSS reader)"})
    result = []
    try:
        with urlopen(request, timeout=15) as response:
            data = response.read(3_000_000)
        for raw, url, description, date in stories(source, data):
            if not date.tzinfo or not timedelta(0) <= now - date <= timedelta(hours=24):
                continue
            title = clean(raw)
            summary = re.sub(r"^IT之家 \d+ 月 \d+ 日消息，", "", clean(description))
            summary = re.sub(r"^头图来源[：:]\S+\s*", "", summary)
            if len(summary) > 82 and "。" in summary[:82]:
                summary = summary[:82].rsplit("。", 1)[0] + "。"
            if (not 6 <= len(title) <= 180 or len(summary) < 6 or "Matrix首页推荐" in summary
                    or re.search(r"优惠券|领券|京东自营|天猫精选|限时补贴", title + summary[:80])):
                continue
            link = urlsplit(url)
            if link.scheme != "https" or link.netloc not in (
                    "www.ithome.com", "sspai.com", "www.geekpark.net", "news.ycombinator.com"):
                continue
            category, angle = next(((c, a) for pattern, c, a in ANGLES if re.search(pattern, title, re.I)),
                                   ("生活" if source == "少数派" else "科技",
                                    "这件事最先影响谁？从一个你熟悉的使用场景写起。"))
            result.append(dict(title=title, url=url, source=source, category=category, angle=angle,
                               summary=summary[:82].rstrip("，。 ") + "…" if len(summary) > 82 else summary,
                               publishedAt=date.astimezone(timezone.utc).isoformat()))
    except Exception as exc:
        print(source, type(exc).__name__, file=sys.stderr)
    print(source, len(result), flush=True)
    return sorted(result, key=lambda r: (r["category"] == "AI", r["publishedAt"]), reverse=True)


def main(path):
    now = datetime.now(timezone.utc)
    with ThreadPoolExecutor(max_workers=4) as pool:
        groups = list(pool.map(lambda source: collect(source, now), FEEDS))
    items, seen = [], set()
    for group in itertools.zip_longest(*groups):
        for row in group:
            if row and row["url"] not in seen and row["title"] not in seen:
                seen.update([row["url"], row["title"]])
                items.append(row)
        if len(items) >= 12:
            break
    if not items:
        raise SystemExit("No fresh items. Skipping deployment to retain the last good site.")
    path.parent.mkdir(exist_ok=True, parents=True)
    path.write_text(json.dumps({"updatedAt": now.isoformat(), "items": items[:12]},
                               ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main(Path(sys.argv[1] if len(sys.argv) > 1 else "dist/lite/hot.json"))
