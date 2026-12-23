"""Generate a fictional catalogue for local development. Never read user files."""
from pathlib import Path
import json

site = Path(__file__).resolve().parents[1] / "dist"
halls = ["东1", "东2", "东3", "东7", "西1", "西2", "南1", "南2"]
company_halls = ["西3", "西4", "南3", "南4"]
# Percentages relative to the schematic, not real venue coordinates.
coords = {
    "ア01": ["东1", 20, 30], "ア02": ["东1", 40, 30],
    "ア03": ["东1", 60, 30], "ア04": ["东1", 80, 30],
    "ア05": ["东1", 20, 70], "ア16": ["东1", 40, 70],
    "ア31": ["东1", 60, 70], "あ01": ["西1", 20, 30],
    "A12": ["东7", 40, 30], "a12": ["南2", 60, 70],
}
# Keys combine day, block, table number and side. The last four are
# intentionally missing from the initial list to exercise the order picker.
catalogue = {
    "1ア01a": [1011, "DEMOONE", "示例一", "@DemoOne"],
    "1ア02ab": [1020, "海边印社", "示例二", "@DemoTwo"],
    "1ア03ab": [1030, "方格画集", "示例三", "@DemoThree"],
    "1ア04ab": [1040, "银色铅笔", "示例四", "@DemoFour"],
    "1ア31ab": [1310, "空中花园", "そらね", "@DemoFive"],
    "1あ01ab": [1510, "绘本工作室", "示例六", "@DemoSix"],
    "2ア16ab": [2160, "冬日插画", "示例七", "@DemoSeven"],
    "2あ01ab": [2510, "小小文具店", "示例八", "@DemoEight"],
    "3ア05ab": [3050, "海港图鉴", "示例九", "@DemoNine"],
    "1ア01b": [1012, "相邻摊位", "示例十", "@DemoTen"],
    "1ア05ab": [1050, "アトリエ示例", "示例十一", "@DemoEleven"],
    "2ア05a": [2051, "示例みな", "みな", "@DemoDesk05"],
    "2ア05b": [2052, "蓝色画室", "みな", "@DemoBlue"],
}
companies = {
    "1271": dict(hall="西4", x=20, y=30, name="星光印刷", alias="Demo Print", handle="@DemoPrint"),
    "2221": dict(hall="南3", x=40, y=30, name="アオソラ"),
    "2242": dict(hall="南3", x=60, y=70, name="纸品工房"),
    "2243": dict(hall="南4", x=80, y=70, name="道具屋"),
}


def booth(key):
    day, code = int(key[0]), key[1:]
    hall, x, y = coords[code[:3]]
    _, circle, name, handle = catalogue[key]
    artist = dict(name=name, handle=handle, genre="示例", source="", catalog="")
    return dict(id=f"{day}-{hall}-{code}", day=day, hall=hall, code=code,
                name=name, circle=circle, mode="社团摊位", hint="",
                artists=[artist], x=x, y=y)


def schematic(hall):
    cells = "".join(
        f'<rect x="{x-66}" y="{y-40}" width="132" height="80" rx="6" fill="#cfddf4"/>'
        for x in [200, 400, 600, 800] for y in [180, 420]
    )
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="600">
<rect width="100%" height="100%" fill="#f0f5fa"/>
{cells}
<g fill="#536883" font-family="sans-serif" text-anchor="middle">
<text x="500" y="80" font-size="32">{hall} · 示例地图</text>
<text x="500" y="310" font-size="22">DEMO · 仅供功能演示</text>
</g></svg>"""


def js(name, data):
    return f"const {name}=" + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n"


def main():
    files = {}
    maps = {}
    for i, hall in enumerate(halls + company_halls):
        path = f"maps/hall-{i}.svg"
        files[path] = schematic(hall)
        maps[hall] = dict(src=path, ratio=1000 / 600)
    rows = [booth(key) for key in list(catalogue)[:9]]
    files["data.js"] = js("GUIDE", dict(demo=True, booths=rows[:8], maps={h: maps[h] for h in halls}))
    files["updates.js"] = js("UPDATE", dict(added=rows[8:], coords=coords))
    files["company.js"] = js("CORPORATE", dict(entries=companies, maps={h: maps[h] for h in company_halls}))
    files["circles.js"] = js("C109_CIRCLES", catalogue)
    news = [dict(handle="DemoSeven", name="示例七", origin="like", desks=["2ア16ab"],
                 type="抽选", title="示例色纸抽选", note="演示活动，时间和价格均为虚构。",
                 time="14:00", when="14:00 抽选", yen=500)]
    files["shikishi-data.js"] = js("shikishiAsOf", "示例") + js("shikishiNews", news)
    files["shikishi-photos.js"] = js("shikishiPhotos", {}) + js("paperEmbedded", {})
    # Check the entire set before writing. Existing custom datasets take precedence.
    for name, text in files.items():
        target = site / name
        if target.exists() and target.read_text(encoding="utf-8") != text:
            raise SystemExit(f"Refusing to overwrite {target}. Use a clean checkout for the demo.")
    for name, text in files.items():
        target = site / name
        if not target.exists():
            target.parent.mkdir(parents=True, exist_ok=True)
            with target.open("x", encoding="utf-8") as output:
                output.write(text)
    print("Demo ready in dist/.")


if __name__ == "__main__":
    main()
