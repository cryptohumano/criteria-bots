#!/usr/bin/env python3
"""Formatea un ítem de la cola (JSON por stdin) para revisión manual."""
import json
import sys

item = json.loads(sys.stdin.read())
sep = "=" * 72
print(sep)
print(f"{item['id']}  [{item['type']}]  {item['status']}")
print(f"Título: {item['title']}")
meta = item.get("meta") or {}
if meta.get("ghost_tag"):
    print(f"Ghost tag: {meta['ghost_tag']}")
if meta.get("learn_tag_url"):
    print(f"Learn: {meta['learn_tag_url']}")
if meta.get("ghost_cta"):
    print(f"CTA: {meta['ghost_cta']}")
if meta.get("excerpt"):
    print(f"Excerpt: {meta['excerpt']}")
print(f"Creado: {item['createdAt']}")
print(sep)

body = item.get("body", "")
t = item["type"]

if t == "x_thread":
    tweets = [p.strip() for p in body.split("\n---\n") if p.strip()]
    for i, tweet in enumerate(tweets, 1):
        print(f"\n--- Tweet {i}/{len(tweets)} ({len(tweet)} chars) ---")
        print(tweet)
elif t == "ig_carousel":
    for line in body.splitlines():
        print(line)
elif t == "ghost_draft":
    preview = body[:1200] + ("…" if len(body) > 1200 else "")
    print("\n[HTML — primeros 1200 chars; usa export para el archivo completo]\n")
    print(preview)
elif t == "tiktok_script":
    try:
        data = json.loads(body)
        print(json.dumps(data, indent=2, ensure_ascii=False))
    except json.JSONDecodeError:
        print(body)
elif t == "linkedin_post":
    if item.get("meta", {}).get("audience"):
        print(f"Audiencia: {item['meta']['audience']}\n")
    print(body)
else:
    print(body)

print(sep)
if item["status"] == "pending":
    iid = item["id"]
    print("Siguiente:")
    print(f"  ./scripts/approval.sh approve {iid}")
    if t == "ghost_draft":
        print(f"  ./scripts/approval.sh push-ghost {iid}")
    print(f"  ./scripts/approval.sh reject {iid}")
    print(f"  ./scripts/approval.sh export {iid}")
