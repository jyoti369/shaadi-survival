#!/bin/sh
# Usage: ./build.sh https://your-domain/ [outdir]   (trailing slash). Default outdir: dist
set -e
SITE="${1:?site url with trailing slash, e.g. https://jyoti369.github.io/shaadi-survival/}"
OUT="${2:-dist}"
mkdir -p "$OUT"
{ echo '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'; sed "s#__SITE__#$SITE#g" game.html; } > "$OUT/index.html"
[ "$OUT" != "." ] && [ -f og.png ] && cp og.png "$OUT/"
echo "built $OUT/index.html for $SITE"
