#!/usr/bin/env python3
"""Builds the link-preview images (og:image) for the homepage and every app.

Each card is a small HTML page drawn in the app's own look, rendered at
1200x630 by headless Chrome and saved as og/<slug>.jpg. Run it from anywhere:

    python3 og/build.py            # all cards
    python3 og/build.py praggle    # just one

Needs Google Chrome (macOS path below) and `sips` (built into macOS). Fonts come
from Google Fonts, so it needs the network. After changing a card, bump nothing:
the pages point at og/<slug>.jpg, but Facebook caches previews, so re-scrape the
URL in the Sharing Debugger (developers.facebook.com/tools/debug) to refresh it.
"""
import json
import pathlib
import re
import subprocess
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "og"
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
W, H = 1200, 630


def fonts(spec):
    return f'<link rel="stylesheet" href="https://fonts.googleapis.com/css2?{spec}&display=block">'


def asset(path):
    return (ROOT / path).as_uri()


def clustra_logo():
    html = (ROOT / "clustra/index.html").read_text()
    m = re.search(r'id="brand"[^>]*>\s*<img[^>]*?src="(data:image/[a-z]+;base64,[^"]+)"', html)
    return m.group(1)


BASE_CSS = """
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 1200px; height: 630px; overflow: hidden; }
body { position: relative; -webkit-font-smoothing: antialiased; }
.site { position: absolute; bottom: 34px; right: 48px; font: 500 20px/1 "JetBrains Mono", ui-monospace, monospace; letter-spacing: .04em; }
p, h1 { text-wrap: balance; }
.center { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
"""
MONO = fonts("family=JetBrains+Mono:wght@500")


# ---------------------------------------------------------------- the cards

def home():
    return fonts("family=Abril+Fatface&family=Hanken+Grotesk:wght@400;500") + MONO, """
body { background: #F2ECE0; color: #1B1916; }
body::before { content: ""; position: absolute; inset: 0; opacity: .6; mix-blend-mode: multiply;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.06'/%3E%3C/svg%3E"); }
.wrap { position: absolute; inset: 64px 80px; display: flex; flex-direction: column; justify-content: space-between; }
.top { display: flex; justify-content: space-between; align-items: baseline; }
.brand { font: 36px "Abril Fatface"; }
.dot, em { color: #C04A24; }
.label { font: 500 17px "JetBrains Mono"; letter-spacing: .18em; text-transform: uppercase; color: #8C8475; }
h1 { font: 400 124px/0.95 "Abril Fatface"; letter-spacing: -0.01em; }
em { font-style: italic; }
.bottom { display: flex; justify-content: space-between; align-items: baseline; border-top: 2px solid rgba(27,25,22,.14); padding-top: 22px;
  font: 500 19px "JetBrains Mono"; letter-spacing: .06em; text-transform: uppercase; color: #5B544A; }
""", """
<div class="wrap">
  <div class="top"><span class="brand">Šimon Šťastný<span class="dot">.</span></span><span class="label">Portfolio — 2026</span></div>
  <h1>Simon builds <em>playful</em> things.</h1>
  <div class="bottom"><span>Games · Map puzzles · Tools</span><span>simonstastny.cz</span></div>
</div>
"""


def podvodnik():
    eye = ('<svg viewBox="350 60 960 730" width="78" height="60"><g fill="#c04a24" stroke="#c04a24" stroke-width="16" stroke-linejoin="round">'
           '<path d="M782 72H886L864 286H806Z"/><path d="M572 174L650 134L728 294L676 316Z"/><path d="M1100 174L1022 134L944 294L996 316Z"/></g>'
           '<path fill="#111111" fill-rule="evenodd" d="M355 555C520 380 680 328 830 328C980 328 1140 380 1303 550C1140 720 980 785 825 785C670 785 520 720 355 555ZM448 553C580 430 700 400 830 400C960 400 1080 430 1210 550C1080 670 960 712 828 712C700 712 580 670 448 553Z"/>'
           '<circle cx="830" cy="528" r="152" fill="#111111"/><circle cx="899" cy="471" r="38" fill="#efe9da"/></svg>')
    return fonts("family=Archivo:wght@700;800;900&family=Space+Mono:wght@400;700") + MONO, """
body { background: #efe9da; color: #111; }
.wrap { position: absolute; left: 90px; right: 90px; top: 70px; }
.mark { display: flex; align-items: center; gap: 18px; font: 900 30px "Archivo"; letter-spacing: .06em; text-transform: uppercase; }
h1 { margin-top: 34px; font: 900 112px/0.92 "Archivo"; text-transform: uppercase; letter-spacing: -0.01em; }
p { margin-top: 30px; font: 400 27px/1.45 "Space Mono"; color: #4a463e; max-width: 900px; }
.chips { position: absolute; left: 90px; bottom: 52px; display: flex; gap: 16px; }
.chip { font: 700 22px "Archivo"; padding: 14px 24px; border: 3px solid #111; background: #fffdf6; box-shadow: 6px 6px 0 #111; }
.chip.on { background: #c04a24; color: #fff; }
.site { color: #6b665b; }
""", f"""
<div class="wrap">
  <div class="mark">{eye} Podvodník</div>
  <h1>Odhalíte<br>podvodníka?</h1>
  <p>Každý dostane tajné slovo — kromě podvodníků, kteří znají jen téma.</p>
</div>
<div class="chips"><span class="chip on">Náhodně</span><span class="chip">Jídlo</span><span class="chip">Zvířata</span><span class="chip">Místa</span></div>
<span class="site">simonstastny.cz</span>
"""


def secret_hitler():
    return fonts("family=Grenze+Gotisch:wght@700&family=Oswald:wght@500;600") + MONO, """
body { background: #1A1511; }
.stamp { position: absolute; inset: 40px; border: 4px solid #F2E6CE; background: #EFE0C2; box-shadow: 14px 14px 0 rgba(0,0,0,.45);
  display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; color: #26201A; }
.label { font: 600 26px "Oswald"; letter-spacing: .32em; text-transform: uppercase; color: #C0502A; }
h1 { margin: 6px 0 14px; font: 700 168px/1 "Grenze Gotisch"; }
p { font: 500 31px/1.4 "Oswald"; color: #5a4a3a; max-width: 880px; }
.roles { margin-top: 28px; font: 600 24px "Oswald"; letter-spacing: .2em; text-transform: uppercase; color: #DD5126; }
.site { color: #8a7a66; bottom: 62px; right: 70px; font-size: 18px; }
""", """
<div class="stamp">
  <div class="label">Pass-and-play companion</div>
  <h1>Secret Hitler</h1>
  <p>One phone deals the roles, shuffles the deck and keeps the score.</p>
  <div class="roles">Liberals · Fascists · Hitler</div>
  <span class="site">simonstastny.cz</span>
</div>
"""


def today():
    # The board as in the app: months, days 1-31, weekdays. Coloured cells are
    # pieces already placed; the three plain ones are the date left uncovered.
    months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", None, "JUL", "AUG", "SEP", "OCT", "NOV", "DEC", None]
    days = [str(d) for d in range(1, 32)] + ["Mon", "Tue", "Wed", "Thu"]
    cells = months + days + [None, None, None, None, "Fri", "Sat", "Sun"]
    # seven of the nine pieces placed (cell index = row * 7 + column)
    paint = {}
    for color, idxs in [
        ("#e86fa0", [0, 1, 2, 7, 8]), ("#b07ad0", [3, 4, 5, 10, 11]), ("#34ad9a", [9, 14, 15, 16, 21]),
        ("#6f74d6", [18, 19, 20, 26, 27]), ("#ee8a4a", [22, 23, 24, 25, 31]), ("#f2b13c", [28, 29, 30, 35, 36]),
        ("#e8615a", [32, 33, 34, 40, 41]), ("#86b95b", [37, 38, 39, 45, 46]),
    ]:
        for i in idxs:
            paint[i] = color
    keep = {cells.index("DEC"), cells.index("4"), cells.index("Fri")}
    html = []
    for i, c in enumerate(cells):
        if c is None:
            html.append('<i class="void"></i>')
        elif i in keep:
            html.append(f'<i class="free">{c}</i>')
        elif i in paint:
            html.append(f'<i style="background:{paint[i]}"></i>')
        else:
            html.append(f'<i>{c}</i>')
    return fonts("family=Space+Grotesk:wght@700&family=Hanken+Grotesk:wght@400;600") + MONO, """
body { background: #f3f0ea; color: #1f1d19; }
.text { position: absolute; left: 84px; top: 0; bottom: 0; width: 500px; display: flex; flex-direction: column; justify-content: center; }
h1 { font: 700 150px/0.9 "Space Grotesk"; letter-spacing: -0.03em; }
p { margin-top: 26px; font: 400 30px/1.4 "Hanken Grotesk"; color: #4b473f; }
p b { font-weight: 600; color: #1f1d19; }
.board { position: absolute; right: 90px; top: 50%; transform: translateY(-50%); display: grid; grid-template-columns: repeat(7, 58px); gap: 7px;
  padding: 14px; background: #e7e2d8; border-radius: 18px; box-shadow: 0 10px 30px rgba(31,29,25,.12); }
.board i { width: 58px; height: 58px; border-radius: 9px; background: #faf8f3; font: 600 18px/58px "Hanken Grotesk"; font-style: normal;
  text-align: center; color: #6f6a5e; box-shadow: inset 0 0 0 1px rgba(0,0,0,.05); }
.board i.void { background: transparent; box-shadow: none; }
.board i.free { background: #fff; color: #1f1d19; font-weight: 600; box-shadow: 0 0 0 3px #1f1d19; }
.site { left: 84px; right: auto; color: #8f8a7e; }
""", f"""
<div class="text">
  <h1>TODAY</h1>
  <p>A daily calendar puzzle. Cover the whole board except <b>today’s date</b> — a new one every day.</p>
</div>
<div class="board">{''.join(html)}</div>
<span class="site">simonstastny.cz</span>
"""


def logo_card(logo_src, logo_w, tagline, bg="#F7F6F2", ink="#2b2c31", accent="#e4572e", extra_css=""):
    return MONO + fonts("family=Hanken+Grotesk:wght@400;500"), f"""
body {{ background: {bg}; color: {ink}; }}
.center {{ padding-bottom: 36px; }}
.center img {{ width: {logo_w}px; height: auto; }}
p {{ margin-top: 34px; font: 400 34px/1.38 "Hanken Grotesk"; max-width: 940px; color: {ink}; }}
p b {{ font-weight: 500; color: {accent}; }}
.site {{ color: #8b8a85; }}
{extra_css}
""", f"""
<div class="center"><img src="{logo_src}" alt=""><p>{tagline}</p></div>
<span class="site">simonstastny.cz</span>
"""


def praggle():
    return logo_card(asset("praggle/assets/logo.webp"), 840,
                     "Spojte dvě náhodné pražské čtvrti přes co nejméně sousedních — <b>proti času</b>.")


def okreska():
    return logo_card(asset("okreska/assets/logo.webp"), 620,
                     "Spojte dva české okresy přes co nejméně sousedních — <b>proti času</b>.",
                     extra_css=".center p { margin-top: 18px; }")


def horni_dolni():
    return logo_card(asset("horni-dolni/assets/logo.webp"), 560,
                     "Kterých obcí nebo ulic je v Česku víc? <b>Hádejte</b>, pak je uvidíte na mapě.")


def souboj_rodu():
    return MONO + fonts("family=Hanken+Grotesk:wght@400;500"), """
body { background: #f7f6f3; color: #303A43; }
.center { padding-bottom: 36px; }
.logo { display: flex; align-items: center; gap: 26px; font: 800 118px/1 Georgia, serif; letter-spacing: -0.02em; }
.logo img { width: 150px; height: 150px; }
.names { margin-top: 44px; display: flex; gap: 20px; }
.names span { font: 700 40px/1 Georgia, serif; padding: 20px 34px; border-radius: 16px; background: #fff; border: 2px solid #d9d8d4; }
p { margin-top: 40px; font: 400 34px/1.38 "Hanken Grotesk"; max-width: 960px; }
p b { font-weight: 500; color: #e4572e; }
.site { color: #8b8a85; }
""", f"""
<div class="center">
  <div class="logo"><img src="{asset('souboj-rodu/assets/favicon.svg')}" alt=""><span>Souboj rodů</span></div>
  <div class="names"><span>Nový</span><span>Novák</span><span>Novotný</span></div>
  <p>Kterých je v Česku víc? <b>Hádejte</b>, pak na mapě uvidíte, kde má který rod převahu.</p>
</div>
<span class="site">simonstastny.cz</span>
"""


def velky_technicak():
    return MONO + fonts("family=Hanken+Grotesk:wght@400;500"), """
body { background: #f7f6f3; color: #303A43; }
.center { padding-bottom: 150px; }
.logo { display: flex; align-items: center; gap: 26px; font: 800 108px/1 Georgia, serif; letter-spacing: -0.02em; }
.logo img { width: 140px; height: 140px; }
p { margin-top: 34px; font: 400 34px/1.38 "Hanken Grotesk"; max-width: 980px; }
p b { font-weight: 500; color: #e4572e; }
svg { position: absolute; left: 0; bottom: 0; }
svg text { font: 700 28px Georgia, serif; fill: #303A43; }
.site { left: 0; right: 0; text-align: center; color: #8b8a85; }
""", f"""
<svg width="1200" height="210" viewBox="0 0 1200 210">{trabant_tesla(1200, 210)}</svg>
<div class="center">
  <div class="logo"><img src="{asset('velky-technicak/assets/favicon.svg')}" alt=""><span>Velký techničák</span></div>
  <p>Je v českém registru vozidel víc trabantů, nebo tesel? <b>Hádejte</b>, pak v grafu uvidíte, ze kterých let jsou.</p>
</div>
<span class="site">simonstastny.cz</span>
"""


def trabant_tesla(w, h):
    # the game's own chart: Trabants and Teslas by year of first registration
    data = json.loads((ROOT / "velky-technicak/data/vehicles.json").read_text())
    start = 1960 - data["from"]
    rows = [(data["items"][k]["y"][start:], c) for k, c in (("trabant", "#e4572e"), ("tesla", "#00b8d9"))]
    top = max(max(v) for v, _ in rows)
    out = ""
    for v, c in rows:
        line = " L".join(f"{w * i / (len(v) - 1):.1f} {h - (h - 12) * n / top:.1f}" for i, n in enumerate(v))
        out += f'<path d="M{line} L{w} {h} L0 {h}Z" fill="{c}" opacity=".18"/><path d="M{line}" fill="none" stroke="{c}" stroke-width="5"/>'
    return out


def pragrep():
    return logo_card(asset("pragrep/assets/logo.png"), 760,
                     "Napište jméno nebo <b>regulární výraz</b> a všechny odpovídající pražské ulice se rozsvítí na mapě.")


def czech_grepublic():
    return MONO + fonts("family=Hanken+Grotesk:wght@400;500"), """
body { background: #f7f6f3; color: #2b2c31; }
.center { padding-bottom: 36px; }
.logo { display: flex; align-items: center; gap: 34px; font: 500 92px "JetBrains Mono"; letter-spacing: -0.02em; color: #222; }
.logo img { width: 150px; height: 150px; }
.logo b { font-weight: 500; color: #e4572e; }
p { margin-top: 44px; font: 400 34px/1.38 "Hanken Grotesk"; max-width: 960px; }
p b { font-weight: 500; color: #e4572e; }
.site { color: #8b8a85; }
""", f"""
<div class="center">
  <div class="logo"><img src="{asset('czech-grepublic/assets/favicon-192.png')}" alt=""><span>/czech <b>g</b>republic/</span></div>
  <p>Regulární výrazy nad <b>92 000 ulicemi</b> a <b>6 258 obcemi</b> Česka — každá shoda se rozsvítí na mapě.</p>
</div>
<span class="site">simonstastny.cz</span>
"""


def waffles():
    rows = [("Plain flour", "", "225", "g"), ("Baking powder", "About 2 ½ tsp", "10", "g"),
            ("Large egg", "About 50 g beaten", "1", ""), ("Milk", "", "250", "ml")]
    items = "".join(
        f'<li><span class="box"></span><span class="n">{n}<small>{s}</small></span><span class="q">{q}<small>{u}</small></span></li>'
        for n, s, q, u in rows)
    return fonts("family=Montserrat:wght@500;600;800") + MONO, """
body { background: #FFF8EA; color: #1B1A17; }
.head { position: absolute; left: 0; right: 0; top: 0; height: 250px; background-color: #F5C443;
  background-image: linear-gradient(rgba(120,80,0,.16) 2px, transparent 2px), linear-gradient(90deg, rgba(120,80,0,.16) 2px, transparent 2px);
  background-size: 30px 30px; display: flex; align-items: center; gap: 30px; padding: 0 80px; }
.head svg { flex: none; }
h1 { font: 800 76px/1 "Montserrat"; letter-spacing: -0.02em; }
.serv { position: absolute; left: 80px; top: 300px; width: 380px; background: #fff; border-radius: 30px; padding: 30px 28px;
  box-shadow: 0 14px 34px rgba(80,60,10,.1); text-align: center; }
.serv .k { font: 600 24px "Montserrat"; letter-spacing: .1em; color: #55503f; }
.serv .ctl { margin-top: 16px; display: flex; align-items: center; justify-content: space-between; }
.serv .b { width: 62px; height: 62px; border-radius: 50%; background: #FDEDC0; font: 800 34px/62px "Montserrat"; color: #6b4a0c; }
.serv .v { font: 800 54px "Montserrat"; }
ul { position: absolute; left: 530px; right: 80px; top: 286px; list-style: none; }
li { display: flex; align-items: center; gap: 22px; padding: 13px 0; border-bottom: 2px solid #eee3c8; }
.box { width: 30px; height: 30px; border: 2px solid #8b8574; border-radius: 6px; flex: none; }
.n { flex: 1; font: 600 26px/1.15 "Montserrat"; }
.n small { display: block; font: 500 18px "Montserrat"; color: #6d675a; }
.q { font: 800 40px "Montserrat"; }
.q small { font: 600 20px "Montserrat"; margin-left: 4px; }
.site { left: 80px; right: auto; color: #a39a83; }
""", f"""
<div class="head">
  <svg width="92" height="92" viewBox="0 0 24 24" fill="none" stroke="#1B1A17" stroke-width="2.2"><rect x="2.5" y="2.5" width="19" height="19" rx="5"/><path d="M8.8 2.5v19M15.2 2.5v19M2.5 8.8h19M2.5 15.2h19"/></svg>
  <h1>Waffle Batter Calculator</h1>
</div>
<div class="serv"><div class="k">SERVINGS</div><div class="ctl"><span class="b">−</span><span class="v">3</span><span class="b">+</span></div></div>
<ul>{items}</ul>
<span class="site">simonstastny.cz</span>
"""


def canvas_card(logo_html, tagline, accent):
    return fonts("family=Inter:wght@400;500;800") + MONO, f"""
body {{ background-color: #f4f5f7; background-image: radial-gradient(#cfd4db 2px, transparent 2px); background-size: 30px 30px; color: #1c2024; }}
.center {{ padding-bottom: 30px; }}
.panel {{ background: #fff; border: 1px solid #e2e5e9; border-radius: 28px; padding: 56px 76px 60px; box-shadow: 0 18px 50px rgba(28,32,36,.10);
  display: flex; flex-direction: column; align-items: center; }}
p {{ margin-top: 34px; font: 400 31px/1.42 "Inter"; color: #4b5563; max-width: 820px; }}
p b {{ font-weight: 500; color: {accent}; }}
.site {{ color: #8a919c; }}
""", f"""
<div class="center"><div class="panel">{logo_html}<p>{tagline}</p></div></div>
<span class="site">simonstastny.cz</span>
"""


def clustra():
    return canvas_card(f'<img src="{clustra_logo()}" alt="" style="width:520px;height:auto">',
                       "A free-form canvas for mapping anything — <b>nested, overlapping groups</b>, named connections and weak ties.",
                       "#3b5bdb")


def rodokmen():
    logo = """
<div style="display:flex;align-items:center;gap:26px">
  <svg width="116" height="116" viewBox="0 0 36 36">
    <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e04bd0"/><stop offset=".5" stop-color="#8b45f0"/><stop offset="1" stop-color="#3f7cf2"/></linearGradient></defs>
    <path d="M18 13v5M8 26v-8h20v8" fill="none" stroke="url(#lg)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="11" y="2" width="14" height="11" rx="4" fill="#d94bd6" opacity=".9"/>
    <rect x="1" y="24" width="14" height="11" rx="4" fill="#8b45f0" opacity=".9"/>
    <rect x="21" y="24" width="14" height="11" rx="4" fill="#3f86f2" opacity=".9"/>
  </svg>
  <span style="font:800 104px/1 Inter;letter-spacing:-.04em;background:linear-gradient(90deg,#d94bd6,#8b45f0 50%,#3f86f2);-webkit-background-clip:text;background-clip:text;color:transparent;padding-bottom:8px">Rodokmen</span>
</div>"""
    return canvas_card(logo,
                       "A family tree on an endless canvas — parents above, partners beside, children below, <b>laid out automatically</b>.",
                       "#8b45f0")


def trondheim_port():
    # a picture from the game itself: Celebrity Apex off the Turistkai in the evening
    return fonts("family=Barlow+Condensed:wght@700&family=Barlow:wght@500") + MONO, f"""
body {{ background: #17242a url("{asset('og/trondheim-port-scene.jpg')}") center / cover; color: #fff; }}
body::before {{ content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, #17242af0, #17242ac0 38%, #17242a00 68%); }}
.text {{ position: absolute; left: 76px; top: 0; bottom: 30px; width: 470px; display: flex; flex-direction: column; justify-content: center; }}
h1 {{ font: 700 136px/0.88 "Barlow Condensed"; letter-spacing: -0.01em; }}
p {{ margin-top: 28px; font: 500 30px/1.35 "Barlow"; text-wrap: pretty; }}
.site {{ left: 76px; right: auto; color: #d5dcdc; }}
""", """
<div class="text">
  <h1>Trondheim port</h1>
  <p>Bring big ships in from the fjord and lay them alongside, in the real harbour of Trondheim.</p>
</div>
<span class="site">simonstastny.cz</span>
"""


CARDS = {
    "home": home, "podvodnik": podvodnik, "secret-hitler": secret_hitler, "today": today,
    "praggle": praggle, "okreska": okreska, "horni-dolni": horni_dolni, "souboj-rodu": souboj_rodu,
    "velky-technicak": velky_technicak, "pragrep": pragrep,
    "czech-grepublic": czech_grepublic, "waffles": waffles, "clustra": clustra, "rodokmen": rodokmen,
    "trondheim-port": trondheim_port,
}


def render(slug):
    head, css, body = CARDS[slug]()
    page = f'<!doctype html><html><head><meta charset="utf-8">{head}<style>{BASE_CSS}{css}</style></head><body>{body}</body></html>'
    with tempfile.TemporaryDirectory() as tmp:
        src = pathlib.Path(tmp) / f"{slug}.html"
        png = pathlib.Path(tmp) / f"{slug}.png"
        src.write_text(page)
        subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files",
                        "--force-device-scale-factor=1", f"--window-size={W},{H}", "--virtual-time-budget=8000",
                        f"--screenshot={png}", src.as_uri()], capture_output=True, text=True)
        if not png.exists():  # Chrome's exit code is unreliable; the file is what counts
            sys.exit(f"{slug}: Chrome made no screenshot")
        out = OUT / f"{slug}.jpg"
        subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "88", str(png), "--out", str(out)],
                       check=True, capture_output=True)
    print(f"{out.relative_to(ROOT)}  {out.stat().st_size // 1024} KB")


if __name__ == "__main__":
    for slug in sys.argv[1:] or CARDS:
        render(slug)
