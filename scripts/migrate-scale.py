#!/usr/bin/env python3
"""Phase 1B, part 2: move font-size, border-radius and spacing off literals.

Every value is mapped to a token; values already on the scale are replaced
1:1 (no visual change), off-scale values snap to the nearest step (max +/-2px).
Run with --dry to print the plan without writing.
"""
import re
import sys

PATH = "web/src/app.css"
DRY = "--dry" in sys.argv
# --normalize additionally snaps off-scale values to the nearest step.
# Without it, only values already on the scale are replaced (zero visual change).
NORMALIZE = "--normalize" in sys.argv

FONT = {
    8: "micro", 9: "micro",
    10: "2xs", 11: "xs", 12: "sm",
    13: "base", 14: "base",
    15: "md", 16: "md",
    17: "lg", 18: "lg", 19: "lg",
    20: "xl", 21: "xl", 22: "xl",
    26: "2xl", 28: "2xl",
}
RADIUS = {
    4: "xs", 5: "sm", 6: "sm",
    7: "md", 8: "md",
    9: "lg", 10: "lg",
    12: "xl",
    14: "2xl", 16: "2xl",
}
# 4px grid: exact matches keep their value, everything else snaps to the
# nearest step (ties go up for padding/gap so text never touches an edge).
SPACING = {
    2: "sp-1", 3: "sp-1", 4: "sp-1", 5: "sp-1",
    6: "sp-2", 7: "sp-2", 8: "sp-2", 9: "sp-2",
    10: "sp-3", 11: "sp-3", 12: "sp-3",
    13: "sp-4", 14: "sp-4", 15: "sp-4", 16: "sp-4",
    17: "sp-5", 18: "sp-5", 19: "sp-5", 20: "sp-5",
    21: "sp-6", 22: "sp-6", 23: "sp-6", 24: "sp-6",
    25: "sp-7", 26: "sp-7", 27: "sp-7", 28: "sp-7",
    29: "sp-8", 30: "sp-8", 31: "sp-8", 32: "sp-8",
}
ON_SCALE = {
    "font-size": {9, 10, 11, 12, 14, 16, 18, 22, 28},
    "border-radius": {4, 6, 8, 10, 12, 16},
}
# Spacing is on the 4px grid; anything else is off-scale (see SPACING table).


def on_scale_values(prop, n):
    if prop in ON_SCALE:
        return n in ON_SCALE[prop]
    return n % 4 == 0

SPACING_PROPS = re.compile(
    r"^(gap|row-gap|column-gap|padding[\w-]*|margin[\w-]*)$"
)
DECL = re.compile(r"(?P<prop>[a-z-]+)\s*:\s*(?P<val>[^;{}]+)(?P<semi>;)")

src = open(PATH, encoding="utf-8").read()
counts = {"font-size": 0, "border-radius": 0, "spacing": 0, "snap": 0}


def px_tokens(value, table, prop):
    """Replace <n>px in value with var(--token).

    Values already on the scale are always replaced (identical rendering).
    Off-scale values are only replaced when --normalize is passed.
    """
    def one(m):
        sign, n = m.group(1), int(m.group(2))
        if n not in table:
            return m.group(0)
        if not on_scale_values(prop, n):
            if not NORMALIZE:
                return m.group(0)
            counts["snap"] += 1
        var = f"var(--{table_prop(prop, table, n)})"
        # A bare "-var(...)" is invalid CSS; negatives need calc().
        return f"calc(-1 * {var})" if sign == "-" else var

    return re.sub(r"(-?)(\d+)px", one, value)


def table_prop(prop, table, n):
    if prop == "font-size":
        return f"fs-{table[n]}"
    if prop == "border-radius":
        return f"radius-{table[n]}"
    return table[n]


def repl(m):
    prop, val, semi = m.group("prop"), m.group("val"), m.group("semi")
    if prop == "font-size":
        counts["font-size"] += 1
        return f"{prop}: {px_tokens(val, FONT, prop)}{semi}"
    if prop == "border-radius":
        counts["border-radius"] += 1
        return f"{prop}: {px_tokens(val, RADIUS, prop)}{semi}"
    if SPACING_PROPS.match(prop) and re.search(r"\d+px", val):
        counts["spacing"] += 1
        return f"{prop}: {px_tokens(val, SPACING, prop)}{semi}"
    return m.group(0)


out = DECL.sub(repl, src)
print("replaced:", counts)
if DRY:
    sys.exit(0)
open(PATH, "w", encoding="utf-8").write(out)

left = re.findall(r"font-size:\s*\d+px", out) + re.findall(r"border-radius:\s*\d+px", out)
print("literals left:", len(left), left[:10])
