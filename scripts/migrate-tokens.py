#!/usr/bin/env python3
"""One-shot migration: move :root tokens out of app.css and replace
hard-coded light-dark() colours/shadows with var() references."""
import re
import sys

PATH = "web/src/app.css"
src = open(PATH, encoding="utf-8").read()

# 1. Drop the leading :root block (now owned by styles/tokens.css).
m = re.match(r"\s*:root\s*\{", src)
if not m:
    sys.exit("no leading :root block found")
depth = 0
i = src.index("{")
for j in range(i, len(src)):
    if src[j] == "{":
        depth += 1
    elif src[j] == "}":
        depth -= 1
        if depth == 0:
            break
block = src[: j + 1]
if "--on-accent" not in block:
    sys.exit("leading :root block does not look like the token block")
src = src[j + 1 :]

# 2. Drop the dark colour-scheme override (owned by tokens.css too).
src = src.replace(
    '\n:root[data-theme="dark"] {\n  color-scheme: dark;\n}\n', "\n", 1
)

# 3. Shadows: whole declaration -> token.
shadows = {
    "box-shadow: 0 3px 8px light-dark(#40614b24, #0004);": "box-shadow: var(--shadow-sm);",
    "box-shadow: 0 4px 20px light-dark(#334c3808, #0004);": "box-shadow: var(--shadow-lg);",
    "box-shadow: 0 8px 20px light-dark(#3b514219, #0004);": "box-shadow: var(--shadow-xl);",
    "box-shadow: 0 6px 30px light-dark(#0002, #0004);": "box-shadow: var(--shadow-modal);",
    "box-shadow: 0 2px 5px light-dark(#0001, #0004);": "box-shadow: var(--shadow-xs);",
}
for old, new in shadows.items():
    src = src.replace(old, new)

# 4. Colours: literal -> token. Exact values are preserved by construction.
colors = {
    "light-dark(#626c7a, #bac3d0)": "var(--muted-strong)",
    "light-dark(#edf0f4, #2b3038)": "var(--soft)",
    "light-dark(white, #202329)": "var(--paper)",
    "light-dark(#fff, #202329)": "var(--paper)",
    "light-dark(#d7dde6, #444c58)": "var(--line-strong)",
    "light-dark(#577bb8, #aac4ff)": "var(--focus)",
    "light-dark(#365fa6, #b8ceff)": "var(--accent-text)",
    "light-dark(#f7f8fa, #13151a)": "var(--cream)",
    "light-dark(white, #f0f2f6)": "var(--toast-ink)",
    "light-dark(#fff2ed, #3a2822)": "var(--danger-surface)",
    "light-dark(#fff0ad, #51482a)": "var(--warning-surface)",
    "light-dark(#fdf9ef, #342e20)": "var(--notice-surface)",
    "light-dark(#fafbfc, #191c22)": "var(--surface-subtle)",
    "light-dark(#f8f9fb, #20252e)": "var(--surface-raised)",
    "light-dark(#f8d787, #6a5730)": "var(--warning-strong)",
    "light-dark(#f0f2f5, #191d24)": "var(--surface-sunken)",
    "light-dark(#e0e5ee, #e0e5ee)": "var(--code-ink)",
    "light-dark(#c69a61, #dfb477)": "var(--gold-text)",
    "light-dark(#a7554f, #efb0a1)": "var(--danger-text-strong)",
    "light-dark(#965c44, #efb0a1)": "var(--danger-text)",
    "light-dark(#8c7651, #e4c48d)": "var(--notice-text)",
    "light-dark(#7c8796, #e0e5ee)": "var(--icon-muted)",
    "light-dark(#293445, #293445)": "var(--toast-bg)",
    "light-dark(#242832, #101216)": "var(--code-bg)",
}
for old, new in colors.items():
    src = src.replace(old, new)

leftover = re.findall(r"light-dark\([^)]*\)", src)
open(PATH, "w", encoding="utf-8").write(src)
print("remaining light-dark() in app.css:", len(leftover))
for v in sorted(set(leftover)):
    print("   ", v)
