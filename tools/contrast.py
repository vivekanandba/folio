#!/usr/bin/env python3
"""WCAG contrast checker for folio's night-gallery palette.

Verifies every declared (foreground, background) pair meets its target ratio.
Run before any commit that touches color tokens:  python3 tools/contrast.py

Exit code 0 = all pairs pass; 1 = at least one failure (printed).
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

# ---------------------------------------------------------------- palette ---
# The palette is READ FROM src/style.css, never copied into this file.
#
# It used to be a hand-maintained duplicate and had already drifted: this
# checker carried `stage` and `bad-bg`, neither of which is declared anywhere
# in the stylesheet. It was validating two colours the app does not have, and
# passing. Two copies of the same values is the boundary defect CON-COV-003
# warns about, so now there is one copy and this reads it.

CSS = Path(__file__).resolve().parent.parent / "src" / "style.css"
TOKEN_RE = re.compile(r"--([a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{3,8})\s*;")


NIGHT_RE = re.compile(r"(?m)^:root(?:\s*,[^{]*)?\s*\{([^}]*)\}")
DAY_RE = re.compile(r'(?m)^:root\[data-theme="day"\]\s*\{([^}]*)\}')


def load_palettes(css_path: Path) -> dict[str, dict[str, str]]:
    """Night is the `:root` block; day is night overlaid with the day block.

    The overlay is deliberate: a token the day block forgets keeps its night
    value, and is then CHECKED against the day backgrounds, rather than
    passing because nobody looked (specs/016)."""
    css = css_path.read_text(encoding="utf-8")
    night_m, day_m = NIGHT_RE.search(css), DAY_RE.search(css)
    if not night_m:
        sys.exit(f"contrast: no `:root {{` block in {css_path} — has the format changed?")
    night = dict(TOKEN_RE.findall(night_m.group(1)))
    if not night:
        sys.exit(f"contrast: no colour tokens in {css_path}'s :root block — has the format changed?")
    palettes = {"night": night}
    if day_m:
        palettes["day"] = {**night, **dict(TOKEN_RE.findall(day_m.group(1)))}
    elif "data-theme" in css:
        # Fail CLOSED. The stylesheet has a day theme in some form, but not one
        # this reader recognises (quotes changed, a different selector, nested
        # in @media): checking night alone and passing would leave day
        # unchecked with CI green (review of PR #86).
        sys.exit(
            f"contrast: {css_path.name} mentions data-theme, but no `:root[data-theme=\"day\"] {{` "
            "block was found to read the day palette from. Fix the selector or this reader."
        )
    return palettes


PALETTES: dict[str, dict[str, str]] = load_palettes(CSS)
TOKENS: dict[str, str] = PALETTES["night"]


def rgb6(hex_color: str, what: str) -> str:
    """Six hex digits, or a sentence saying why not (#abc expands; alpha refuses)."""
    h = hex_color.lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    if len(h) != 6:
        sys.exit(f"contrast: {what} is {hex_color}; only opaque #rgb/#rrggbb can be mixed or measured.")
    return h


def mix(a: str, pct: float, b: str) -> str:
    """CSS `color-mix(in srgb, a pct%, b)`: a straight per-channel blend in sRGB."""
    ha, hb = rgb6(a, "a mixed colour"), rgb6(b, "a mixed colour")
    ch = [round(int(ha[i:i + 2], 16) * pct / 100 + int(hb[i:i + 2], 16) * (1 - pct / 100)) for i in (0, 2, 4)]
    return "#" + "".join(f"{c:02x}" for c in ch)


def require(name: str) -> str:
    """A pair may only name a token the stylesheet actually declares.

    `mix:<token>:<pct>:<token>` names a colour-mix() background, so a mark drawn
    on a tint (a hall's vitrine) is checked against the tint, not the card."""
    if name.startswith("mix:"):
        parts = name.split(":")
        try:
            _, a, pct, b = parts
            share = float(pct)
        except ValueError:
            sys.exit(f"contrast: '{name}' is not mix:<token>:<percent>:<token>.")
        if not 0 <= share <= 100:
            sys.exit(f"contrast: '{name}' mixes {share}%, outside 0–100.")
        return mix(require(a), share, require(b))
    if name not in TOKENS:
        sys.exit(
            f"contrast: '{name}' is checked here but is not declared in {CSS.name}. "
            "Either the token was renamed or this check is stale — fix one of them."
        )
    return TOKENS[name]


# ------------------------------------------------------------------ pairs ---
# (foreground, background, minimum ratio, note)
# Body text 7:1; secondary/status/interactive text 4.5:1; non-text UI 3:1.
PAIRS: list[tuple[str, str, float, str]] = [
    # body text everywhere it sits
    ("ink", "bg", 7.0, "body on wall"),
    ("ink", "surface", 7.0, "body on card"),
    ("ink", "surface-2", 7.0, "body on raised panel"),
    # secondary text
    ("muted", "bg", 4.5, "muted on wall (target 7)"),
    ("muted", "surface", 4.5, "muted on card (target 7)"),
    ("muted", "surface-2", 4.5, "muted on raised panel"),
    ("lead", "bg", 7.0, "lede on wall"),
    # identity
    ("brass", "bg", 4.5, "plaque text on wall"),
    ("brass", "surface", 4.5, "plaque text on card"),
    ("accent", "bg", 4.5, "link on wall"),
    ("accent", "surface", 4.5, "link on card"),
    ("accent-ink", "accent", 4.5, "label on filled primary button"),
    # status
    ("ok", "surface", 4.5, "ok text on card"),
    ("bad", "surface", 4.5, "error text on card"),
    ("ok", "ok-bg", 4.5, "ok text on ok tint"),
    # non-text UI
    ("line", "bg", 1.2, "hairline vs wall (decorative)"),
    ("brass", "surface-2", 4.5, "plaque on raised panel"),
    ("brass-bright", "surface-2", 4.5, "acquisition plaque title on raised panel"),
    ("muted", "ok-bg", 4.5, "muted on ok tint"),
    # hall faces (specs/016) — marks only, never text, always beside a name
    ("hall-finance", "surface", 3.0, "Finance hall mark on card"),
    ("hall-ai", "surface", 3.0, "AI hall mark on card"),
    ("hall-software", "surface", 3.0, "Software hall mark on card"),
    ("hall-math", "surface", 3.0, "Mathematics hall mark on card"),
    ("hall-other", "surface", 3.0, "unmapped hall mark on card"),
    ("hall-finance", "bg", 3.0, "Finance emblem on wall"),
    ("hall-ai", "bg", 3.0, "AI emblem on wall"),
    ("hall-software", "bg", 3.0, "Software emblem on wall"),
    ("hall-math", "bg", 3.0, "Mathematics emblem on wall"),
    ("hall-other", "bg", 3.0, "unmapped emblem on wall"),
    # the fill sits on its track, not on the card (review of PR #80)
    ("hall-finance", "hall-track", 3.0, "Finance progress fill on track"),
    ("hall-ai", "hall-track", 3.0, "AI progress fill on track"),
    ("hall-software", "hall-track", 3.0, "Software progress fill on track"),
    ("hall-math", "hall-track", 3.0, "Mathematics progress fill on track"),
    ("hall-other", "hall-track", 3.0, "unmapped progress fill on track"),
    # the emblem on a hall tile's vitrine: color-mix(--hall 16%, --surface)
    ("hall-finance", "mix:hall-finance:16:surface", 3.0, "Finance emblem on its vitrine"),
    ("hall-ai", "mix:hall-ai:16:surface", 3.0, "AI emblem on its vitrine"),
    ("hall-software", "mix:hall-software:16:surface", 3.0, "Software emblem on its vitrine"),
    ("hall-math", "mix:hall-math:16:surface", 3.0, "Mathematics emblem on its vitrine"),
    ("hall-other", "mix:hall-other:16:surface", 3.0, "unmapped emblem on its vitrine"),
    ("ink", "mix:hall-finance:16:surface", 7.0, "hall number on Finance vitrine"),
    ("ink", "mix:hall-ai:16:surface", 7.0, "hall number on AI vitrine"),
    ("ink", "mix:hall-software:16:surface", 7.0, "hall number on Software vitrine"),
    ("ink", "mix:hall-math:16:surface", 7.0, "hall number on Mathematics vitrine"),
    ("ink", "mix:hall-other:16:surface", 7.0, "hall number on unmapped vitrine"),
    ("brass-bright", "surface", 4.5, "lit streak heading on Today's card"),
    # card tops and callouts (tokens since specs/016)
    ("ink", "card-top", 7.0, "body on a card's spotlit top"),
    ("muted", "card-top", 4.5, "muted on a card's spotlit top"),
    ("callout-note", "mix:callout-note:10:surface", 4.5, "note label on its tint"),
    ("callout-tip", "mix:callout-tip:9:surface", 4.5, "tip label on its tint"),
    ("callout-warn", "mix:callout-warn:10:surface", 4.5, "warning label on its tint"),
    ("callout-key", "mix:callout-key:10:surface", 4.5, "key-idea label on its tint"),
    ("callout-note", "mix:callout-note:10:bg", 4.5, "note label on its tint, on the wall"),
    ("callout-tip", "mix:callout-tip:9:bg", 4.5, "tip label on its tint, on the wall"),
    ("callout-warn", "mix:callout-warn:10:bg", 4.5, "warning label on its tint, on the wall"),
    ("callout-key", "mix:callout-key:10:bg", 4.5, "key-idea label on its tint, on the wall"),
    # the ⌘K palette's type chips use the callout voices on the code panel
    ("callout-tip", "code-bg", 4.5, "palette: pack chip"),
    ("callout-note", "code-bg", 4.5, "palette: concept chip"),
    ("callout-warn", "code-bg", 4.5, "palette: session chip"),
    ("callout-tip", "accent-soft", 4.5, "palette: pack chip on the active row"),
    ("callout-warn", "accent-soft", 4.5, "palette: session chip on the active row"),
    # visit calendar: each level a meaningful mark on the raised panel
    ("heat-2", "surface", 3.0, "visit calendar, a middling day on the card"),
    ("heat-3", "surface", 3.0, "visit calendar, busiest day on the card"),
    # kind icons and mastery tags (specs/017): the tag is text, so 4.5 for all
    ("tone-blue", "tone-blue-bg", 4.5, "blue kind icon / mastery tag on its tint"),
    ("tone-gold", "tone-gold-bg", 4.5, "gold kind icon / mastery tag on its tint"),
    ("tone-amber", "tone-amber-bg", 4.5, "amber kind icon / mastery tag on its tint"),
    ("tone-violet", "tone-violet-bg", 4.5, "violet kind icon / mastery tag on its tint"),
    ("tone-orchid", "tone-orchid-bg", 4.5, "orchid kind icon / mastery tag on its tint"),
    ("tone-teal", "tone-teal-bg", 4.5, "teal kind icon / mastery tag on its tint"),
    ("tone-orange", "tone-orange-bg", 4.5, "orange kind icon / mastery tag on its tint"),
    ("tone-pink", "tone-pink-bg", 4.5, "pink kind icon / mastery tag on its tint"),
    ("tone-sky", "tone-sky-bg", 4.5, "sky kind icon / mastery tag on its tint"),
]

# aspirational (report, don't fail): muted should ideally hit 7:1 on main surfaces
SOFT_PAIRS: list[tuple[str, str, float, str]] = [
    ("muted", "bg", 7.0, "muted on wall"),
    ("muted", "surface", 7.0, "muted on card"),
]


def srgb_channel(c: float) -> float:
    c /= 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def luminance(hex_color: str) -> float:
    h = rgb6(hex_color, "a measured colour")
    r, g, b = (int(h[i : i + 2], 16) for i in (0, 2, 4))
    return 0.2126 * srgb_channel(r) + 0.7152 * srgb_channel(g) + 0.0722 * srgb_channel(b)


def ratio(fg: str, bg: str) -> float:
    l1, l2 = sorted((luminance(fg), luminance(bg)), reverse=True)
    return (l1 + 0.05) / (l2 + 0.05)


def self_test() -> None:
    """Known WCAG values, so a wrong formula fails the tool instead of
    flattering the palette. Until specs/017 the sRGB threshold here was
    0.04045 * 12.92 (0.52, not 0.04045): every channel below ~133/255 took the
    linear branch, every ratio read high, and the day Finance progress fill
    passed at a reported 4.5:1 while measuring 2.76:1 (review of PR #88)."""
    for fg, bg, want in (("#777777", "#ffffff", 4.48), ("#595959", "#ffffff", 7.0), ("#000000", "#ffffff", 21.0), ("#767676", "#ffffff", 4.54)):
        got = ratio(fg, bg)
        if abs(got - want) > 0.01:
            sys.exit(f"contrast: self-test failed: {fg} on {bg} is {want}:1 by WCAG, this tool says {got:.2f}:1")


def main() -> int:
    global TOKENS
    self_test()
    failures = 0
    for name, palette in PALETTES.items():
        TOKENS = palette
        print(f"\n== {name} ==")
        print(f"{'pair':<44} {'ratio':>7}  {'min':>5}  note")
        print("-" * 88)
        for fg, bg, minimum, note in PAIRS:
            r = ratio(require(fg), require(bg))
            status = "PASS" if r >= minimum else "FAIL"
            if r < minimum:
                failures += 1
            print(f"{fg + ' / ' + bg:<44} {r:>6.2f}:1 {minimum:>4.1f}:1  {status}  {note}")
        print("-" * 88)
        for fg, bg, target, note in SOFT_PAIRS:
            r = ratio(require(fg), require(bg))
            mark = "meets" if r >= target else "below"
            print(f"soft: {fg}/{bg} = {r:.2f}:1 ({mark} {target}:1 target) — {note}")
    if "day" not in PALETTES:
        print("\nnote: no day palette declared; only night was checked.")
    if failures:
        print(f"\n{failures} pair(s) FAILED")
        return 1
    print("\nAll required pairs pass.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
