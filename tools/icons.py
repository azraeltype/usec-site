# USEC icon set: original two-tone icons on a 24×24 grid.
# Main shapes use currentColor; the second tone is currentColor at 45% (class "a").
# Holes are cut with fill-rule="evenodd", so the icons work on any background.
import math

A = 'opacity=".45"'

def star_points(cx, cy, outer, inner, n, rot=-90):
    pts = []
    for i in range(n * 2):
        r = outer if i % 2 == 0 else inner
        ang = math.radians(rot + i * 180 / n)
        pts.append(f"{cx + r * math.cos(ang):.2f} {cy + r * math.sin(ang):.2f}")
    return "M" + " L".join(pts) + "Z"

CHECK_HOLE = "M7.4 12.4 9 10.8l2.1 2.1 4.6-4.6 1.6 1.6-6.2 6.2Z"
X_HOLE = "M8.3 9.9 9.9 8.3 12 10.4l2.1-2.1 1.6 1.6-2.1 2.1 2.1 2.1-1.6 1.6-2.1-2.1-2.1 2.1-1.6-1.6 2.1-2.1Z"
ROUND_SQ = "M7 2.5h10a4.5 4.5 0 0 1 4.5 4.5v10a4.5 4.5 0 0 1-4.5 4.5H7A4.5 4.5 0 0 1 2.5 17V7A4.5 4.5 0 0 1 7 2.5Z"

ICONS = {
    # name: (label, what it's for, svg body)
    "verified": ("Verified", "Linked to Discord, confirmed",
        f'<path fill-rule="evenodd" d="{star_points(12, 12, 10, 8.4, 12)} {CHECK_HOLE}" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>'),
    "approve": ("Approve", "Approve buttons, done",
        f'<path fill-rule="evenodd" d="{ROUND_SQ} {CHECK_HOLE}"/>'),
    "deny": ("Deny", "Deny buttons, removed",
        f'<path fill-rule="evenodd" d="{ROUND_SQ} {X_HOLE}"/>'),
    "help": ("Help", "Questions and tips",
        '<path d="M8.6 8.8a3.6 3.6 0 1 1 5.5 3.1c-1.2.7-2.1 1.4-2.1 2.9v.4" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="20" r="1.9"/>'),
    "star": ("Star", "Priority, featured",
        f'<path d="{star_points(12, 12.6, 9.6, 4.1, 5)}" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>'),
    "territory": ("Territory", "Where a group operates",
        '<path fill-rule="evenodd" d="M12 1.8a7.6 7.6 0 0 0-7.6 7.6c0 5.4 6.3 12.1 7 12.8a.8.8 0 0 0 1.2 0c.7-.7 7-7.4 7-12.8A7.6 7.6 0 0 0 12 1.8Zm0 4.6a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z"/>'),
    "map": ("Map", "Areas and routes",
        f'<path d="M2.5 5.6 8.5 3v16l-6 2.6V5.6Z"/><path {A} d="M8.5 3l7 2.4v16L8.5 19V3Z"/><path d="M15.5 5.4 21.5 3v15.4l-6 3V5.4Z"/>'),
    "link": ("Link", "Copy a link",
        '<g fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><path d="M10.2 13.8a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M13.8 10.2a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></g>'),
    "attach": ("Attach", "Pictures and files",
        '<path d="M16.5 7.2 9.4 14.3a1.7 1.7 0 0 0 2.4 2.4l7.3-7.3a3.6 3.6 0 0 0-5.1-5.1l-7.6 7.6a5.4 5.4 0 0 0 7.6 7.6l6.4-6.4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'),
    "settings": ("Settings", "Site settings, tools",
        '<path fill-rule="evenodd" d="M14.9 2.6a5.6 5.6 0 0 0-5.3 7.3l-6.4 6.4a2.3 2.3 0 0 0 3.2 3.2l6.4-6.4a5.6 5.6 0 0 0 7.2-6.7l-3.3 3.3-2.9-.6-.6-2.9 3.3-3.3a5.6 5.6 0 0 0-1.6-.3ZM5.2 17.7a1 1 0 1 1 1.4 1.4 1 1 0 0 1-1.4-1.4Z"/>'),
    "threat": ("Threat", "Dangerous groups, severe threat",
        '<path fill-rule="evenodd" d="M12 2.6c-4.8 0-8.6 3.4-8.6 7.9 0 2.5 1.2 4.6 3 6v2.7c0 .7.6 1.2 1.2 1.2h8.8c.7 0 1.2-.6 1.2-1.2v-2.7c1.8-1.4 3-3.5 3-6 0-4.5-3.8-7.9-8.6-7.9ZM8.7 9.4a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4Zm6.6 0a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4ZM12 13.6l1.4 2.4h-2.8L12 13.6Zm-2.4 4h1v2h-1v-2Zm1.9 0h1v2h-1v-2Zm1.9 0h1v2h-1v-2Z"/>'),
    "intel": ("Intel", "Groups, informants, watchlist",
        f'<path d="M4.4 21c0-3.9 3.4-6.4 7.6-6.4s7.6 2.5 7.6 6.4H4.4Z"/><path {A} d="M8 11.9h8c0 2.6-1.8 4.2-4 4.2s-4-1.6-4-4.2Z"/><path d="M2.5 10.4c0-1.1 4.2-2.1 9.5-2.1s9.5 1 9.5 2.1-4.2 1.9-9.5 1.9-9.5-.8-9.5-1.9Z"/><path d="M6.6 9.4 8.1 4c.2-.8 1-1.2 1.8-.9l2.1.8 2.1-.8c.8-.3 1.6.1 1.8.9l1.5 5.4H6.6Z"/>'),
    "search": ("Search", "Looking into someone",
        '<circle cx="10.2" cy="10.2" r="6" fill="none" stroke="currentColor" stroke-width="3"/><path d="m14.6 14.6 5.6 5.6" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/>'),
    "bounty": ("Bounty", "Contracts and wanted targets",
        f'<path fill-rule="evenodd" d="M5.8 2.2h12.4c.9 0 1.6.7 1.6 1.6v16.4c0 .9-.7 1.6-1.6 1.6H5.8c-.9 0-1.6-.7-1.6-1.6V3.8c0-.9.7-1.6 1.6-1.6ZM7.2 4.8v2.2h9.6V4.8H7.2Zm4.8 4a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8Zm-4.2 9.6c0-2.3 1.9-3.8 4.2-3.8s4.2 1.5 4.2 3.8H7.8Z"/>'),
    "target": ("Target", "Priority targets",
        '<circle cx="12" cy="12" r="7.2" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M12 1.6v5M12 17.4v5M1.6 12h5M17.4 12h5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><circle cx="12" cy="12" r="2.2"/>'),
    "ticket": ("Ticket", "Requests waiting for review",
        '<path fill-rule="evenodd" d="M4.6 5h14.8c1.1 0 2.1.9 2.1 2.1v2.6a2.4 2.4 0 0 0 0 4.6v2.6c0 1.2-1 2.1-2.1 2.1H4.6c-1.1 0-2.1-.9-2.1-2.1v-2.6a2.4 2.4 0 0 0 0-4.6V7.1C2.5 5.9 3.5 5 4.6 5Zm10 2.2v2.4h1.4V7.2h-1.4Zm0 3.6v2.4h1.4v-2.4h-1.4Zm0 3.6v2.4h1.4v-2.4h-1.4Z"/>'),
    "arrow": ("Arrow", "Go to, next",
        '<path d="M3.5 10h9.2V5.4c0-.6.7-.9 1.1-.5l7.1 6.5c.3.3.3.8 0 1.1l-7.1 6.5c-.4.4-1.1.1-1.1-.5V14H3.5c-.6 0-1-.4-1-1v-2c0-.6.4-1 1-1Z"/>'),
    "hq": ("HQ", "United Security, headquarters",
        f'<path {A} d="M15 9.5h5.3c.7 0 1.2.5 1.2 1.2V21.5H15v-12Z"/><path fill-rule="evenodd" d="M4.2 2.5h9.6c.7 0 1.2.5 1.2 1.2v17.8H3V3.7c0-.7.5-1.2 1.2-1.2ZM5.6 5.2v2.2h2.2V5.2H5.6Zm4.6 0v2.2h2.2V5.2h-2.2Zm-4.6 4.2v2.2h2.2V9.4H5.6Zm4.6 0v2.2h2.2V9.4h-2.2Zm-4.6 4.2v2.2h2.2v-2.2H5.6Zm4.6 0v2.2h2.2v-2.2h-2.2ZM7.8 17.8v3.7h2.4v-3.7H7.8Z"/>'),
    "operator": ("Operator", "Members and their profiles",
        f'<circle cx="9.5" cy="6.3" r="3.8"/><path d="M2.5 20.5c0-4.1 3.1-7 7-7 1.6 0 3 .5 4.2 1.3v5.7H2.5Z"/><path {A} d="M15 13.2v-1.1c0-.6.5-1.1 1.1-1.1h2.6c.6 0 1.1.5 1.1 1.1v1.1h1.1c.6 0 1.1.5 1.1 1.1v5.1c0 .6-.5 1.1-1.1 1.1h-7.4c-.6 0-1.1-.5-1.1-1.1v-5.1c0-.6.5-1.1 1.1-1.1H15Zm1.3 0h2.2v-.9h-2.2v.9Z"/>'),
    "treasury": ("Treasury", "Bank, money, ledger",
        f'<path {A} d="M5 4h15a1.5 1.5 0 0 1 1.5 1.5v9h-2.5V8H5V4Z"/><path fill-rule="evenodd" d="M2.5 8h15A1.5 1.5 0 0 1 19 9.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 1 18.5v-9A1.5 1.5 0 0 1 2.5 8ZM10 11a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"/>'),
    "inventory": ("Inventory", "Items and stock",
        f'<path d="M2.5 7.5 12 3l9.5 4.5L12 12 2.5 7.5Z"/><path d="M2.5 9.3 11.2 13.5V21L3.3 17.2a1.4 1.4 0 0 1-.8-1.3V9.3Z"/><path {A} d="M21.5 9.3 12.8 13.5V21l7.9-3.8c.5-.2.8-.7.8-1.3V9.3Z"/>'),
    "handbook": ("Handbook", "Policies and regulations",
        f'<path {A} d="M12.8 5.2c1.8-1.4 4.6-2 8.2-1.7.3 0 .5.3.5.6V18c0 .3-.3.6-.6.6-3.1-.3-5.8.3-8.1 1.9V5.2Z"/><path d="M11.2 5.2C9.4 3.8 6.6 3.2 3 3.5c-.3 0-.5.3-.5.6V18c0 .3.3.6.6.6 3.1-.3 5.8.3 8.1 1.9V5.2Z"/>'),
    "promote": ("Promote", "Promotions and rank-ups",
        f'<path d="m4.5 12.6 7.5-6.4 7.5 6.4v-4L12 2.2 4.5 8.6v4Z"/><path {A} d="m4.5 21 7.5-6.4 7.5 6.4v-4L12 10.6 4.5 17v4Z"/>'),
    "announce": ("Announce", "Announcements, Discord posts",
        f'<path d="M3.5 9h3.8L16 4.2c.7-.4 1.5.1 1.5.9v13.8c0 .8-.8 1.3-1.5.9L7.3 15H3.5c-.6 0-1-.4-1-1v-4c0-.6.4-1 1-1Z"/><path {A} d="M7.4 15.2 9 20.4c.2.6-.3 1.1-.9 1.1H6.9c-.5 0-.9-.3-1-.7L4.3 15.2h3.1Z"/><path d="M20 9.2a3.6 3.6 0 0 1 0 5.6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'),
    "shield": ("Shield", "USEC, protection, permissions",
        f'<path fill-rule="evenodd" d="M12 1.8 3.8 5v6.1c0 5.2 3.5 9.6 8.2 11.1 4.7-1.5 8.2-5.9 8.2-11.1V5L12 1.8Zm0 4.6-4.8 3.9v3.1L12 9.5l4.8 3.9v-3.1L12 6.4Z"/>'),
    "comment": ("Comment", "Comments and notes",
        f'<path d="M5 3.5h14c1.4 0 2.5 1.1 2.5 2.5v8.5c0 1.4-1.1 2.5-2.5 2.5h-6.8L7 21.1c-.5.4-1.2 0-1.2-.6V17H5c-1.4 0-2.5-1.1-2.5-2.5V6c0-1.4 1.1-2.5 2.5-2.5Z"/>'),
    "image": ("Image", "Pictures and assets",
        '<path fill-rule="evenodd" d="M5 3h14a2.5 2.5 0 0 1 2.5 2.5v13A2.5 2.5 0 0 1 19 21H5a2.5 2.5 0 0 1-2.5-2.5v-13A2.5 2.5 0 0 1 5 3Zm3.5 3.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM5 18.5h14l-4.6-6.3c-.4-.5-1.1-.5-1.5 0l-2.8 3.8-1.6-1.9c-.4-.5-1.1-.4-1.5 0L5 18.5Z"/>'),
    # added Dec 26: pages that had no icon of their own
    "deployment": ("Deployment", "Deployments, live operations",
        f'<rect x="3.6" y="2" width="2.4" height="19.6" rx="1.2"/><path fill-rule="evenodd" d="M7.6 3.2h11.9c.7 0 1.1.8.7 1.4L17.6 8.6l2.6 4c.4.6 0 1.4-.7 1.4H7.6V3.2ZM10.2 11.4 9 10.2l3.8-3.8 3.8 3.8-1.2 1.2-2.6-2.6Z"/><path {A} d="M1.6 22c.9-1.9 2.6-3 4.2-3s3.3 1.1 4.2 3H1.6Z"/>'),
    "logs": ("Logs", "Deployment logs, records to submit",
        f'<path fill-rule="evenodd" d="M6.2 4.4h11.6c1.2 0 2.2 1 2.2 2.2v13.6c0 1.2-1 2.2-2.2 2.2H6.2C5 22.4 4 21.4 4 20.2V6.6c0-1.2 1-2.2 2.2-2.2Zm1.6 5.2v2h8.4v-2H7.8Zm0 4v2h8.4v-2H7.8Zm0 4v2h5.2v-2H7.8Z"/><path {A} d="M9.2 2h5.6c.7 0 1.2.5 1.2 1.2v3.2H8V3.2C8 2.5 8.5 2 9.2 2Z"/>'),
    "events": ("Events", "Events calendar and RSVPs",
        f'<path fill-rule="evenodd" d="M5.2 4.4h13.6c1.2 0 2.2 1 2.2 2.2v13.6c0 1.2-1 2.2-2.2 2.2H5.2C4 22.4 3 21.4 3 20.2V6.6c0-1.2 1-2.2 2.2-2.2Zm.2 5.4v10.2h13.2V9.8H5.4Z"/><rect x="6.6" y="1.6" width="2.4" height="5" rx="1.2"/><rect x="15" y="1.6" width="2.4" height="5" rx="1.2"/><path {A} d="M7.2 11.8h3v3h-3zM13.8 11.8h3v3h-3zM7.2 16h3v3h-3z"/><path d="M13.8 16h3v3h-3z"/>'),
    "training": ("Training", "Trainings and certifications",
        f'<path d="M12 3.2 22.6 8.6 12 14 1.4 8.6 12 3.2Z"/><path {A} d="M5.6 11.6v4.2c0 2 2.9 3.8 6.4 3.8s6.4-1.8 6.4-3.8v-4.2L12 14.9l-6.4-3.3Z"/><path d="M20.2 9.4v6.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="20.2" cy="17.2" r="1.7"/>'),
    "award": ("Award", "Awards and medals",
        f'<path {A} d="M6.2 1.8h4.2l3.2 7.4H9.4L6.2 1.8Z"/><path d="M17.8 1.8h-4.2l-3.2 7.4h4.2l3.2-7.4Z"/><path fill-rule="evenodd" d="M12 8.6a6.8 6.8 0 1 0 0 13.6 6.8 6.8 0 0 0 0-13.6Z{star_points(12, 15.4, 3.9, 1.7, 5)}"/>'),
    "leave": ("Leave", "Leave of absence, time away",
        f'<path {A} d="M8.6 7V4.6c0-1 .8-1.8 1.8-1.8h3.2c1 0 1.8.8 1.8 1.8V7h-2.2V5h-2.4v2H8.6Z"/><path fill-rule="evenodd" d="M5.2 7h13.6c1.2 0 2.2 1 2.2 2.2v10c0 1.2-1 2.2-2.2 2.2H5.2c-1.2 0-2.2-1-2.2-2.2v-10C3 8 4 7 5.2 7Zm1.6 0v14.4h1.6V7H6.8Zm8.8 0v14.4h1.6V7h-1.6Z"/>'),
    "eraser": ("Eraser", "Erase lines and pins on the map",
        f'<path d="M14.6 2.9a2 2 0 0 1 2.8 0l4.7 4.7a2 2 0 0 1 0 2.8L13 19.5H6.8l-3.9-3.9a2 2 0 0 1 0-2.8L14.6 2.9Z"/><path {A} d="M8.2 9.3 15.7 16.8 13 19.5H6.8l-3.9-3.9a2 2 0 0 1 0-2.8l5.3-3.5Z"/><rect x="12" y="19.5" width="10" height="2" rx="1"/>'),
    "activity": ("Activity", "Shifts and activity",
        f'<path fill-rule="evenodd" d="M12 2.2a9.8 9.8 0 1 0 0 19.6 9.8 9.8 0 0 0 0-19.6Zm0 2.4a7.4 7.4 0 1 1 0 14.8 7.4 7.4 0 0 1 0-14.8Z"/><circle {A} cx="12" cy="12" r="7.4"/><path d="M10.8 6.4h2.4v5l3.6 2.3-1.3 2-4.7-3V6.4Z"/>'),
}

# Measured from what each icon paints: moves the drawing so it sits in the middle of its 24×24 square
CENTER_SHIFT = {"help": [-0.2, -0.8], "star": [0, 0.3], "territory": [0, -0.16], "map": [0, -0.3], "attach": [-0.76, 0], "settings": [0.5, 0.76], "threat": [0, 0.5], "search": [-0.34, -0.34], "arrow": [0.16, 0.06], "hq": [-0.24, 0], "operator": [-0.24, 0.5], "treasury": [0.76, 0], "promote": [0, 0.4], "announce": [-0.5, -0.76], "comment": [0, -0.4]}
for _k, (_dx, _dy) in CENTER_SHIFT.items():
    if _k in ICONS:
        _v = list(ICONS[_k]); _v[2] = f'<g transform="translate({_dx} {_dy})">' + _v[2] + '</g>'; ICONS[_k] = tuple(_v) if isinstance(ICONS[_k], tuple) else _v

def symbol_sprite():
    return '<svg aria-hidden="true" style="position: absolute; width: 0; height: 0; overflow: hidden">' + "".join(
        f'<symbol id="ic-{k}" viewBox="0 0 24 24" fill="currentColor">{v[2]}</symbol>' for k, v in ICONS.items()) + "</svg>"

def standalone(k, color):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="128" height="128" fill="{color}" color="{color}">{ICONS[k][2]}</svg>'
