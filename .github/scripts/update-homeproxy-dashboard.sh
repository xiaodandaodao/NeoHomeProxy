#!/usr/bin/env bash
set -uo pipefail

repo="SagerNet/sing-box-dashboard"
branch="gh-pages"

HP_DIR="${HP_DIR:-luci-app-homeproxy/root/etc/homeproxy}"
DASHBOARD_DIR="$HP_DIR/dashboard"
TMP_DIR="${RUNNER_TEMP:-${TMPDIR:-/tmp}}"
mkdir -p "$DASHBOARD_DIR"

err() { printf '%s\n' "$*" >&2; }
set_output() { [[ -z "${GITHUB_OUTPUT:-}" ]] || echo "changed=$1" >> "$GITHUB_OUTPUT"; }

commit_info="$(gh api "repos/$repo/commits?sha=$branch&per_page=1")" || { err "[DASHBOARD] failed to get latest version"; exit 1; }
commit_sha="$(jq -r '.[0].sha // empty' <<<"$commit_info")"
commit_date="$(jq -r '.[0].commit.committer.date // empty' <<<"$commit_info" | tr -cd '0-9')"
if [[ -z "$commit_sha" ]]; then
	err "[DASHBOARD] failed to get latest version"
	exit 1
fi

local_ver="$(sed -n '2p' "$DASHBOARD_DIR/dashboard.ver" 2>/dev/null || true)"
if [[ "$local_ver" == "$commit_sha" && -s "$DASHBOARD_DIR/index.html" ]]; then
	echo "[DASHBOARD] already up to date: $commit_sha"
	exit 0
fi
echo "[DASHBOARD] local: ${local_ver:-NOT FOUND}, latest: $commit_sha"

tmp_zip="$TMP_DIR/dashboard.zip"
tmp_dir="$TMP_DIR/dashboard-extract"
rm -rf "$tmp_zip" "$tmp_dir"
trap 'rm -rf "$tmp_zip" "$tmp_dir"' EXIT

if ! curl -fL --retry 3 "https://codeload.github.com/$repo/zip/$commit_sha" -o "$tmp_zip" || [[ ! -s "$tmp_zip" ]]; then
	err "[DASHBOARD] download failed"
	exit 1
fi

mkdir -p "$tmp_dir"
if ! unzip -q -o "$tmp_zip" -d "$tmp_dir"; then
	err "[DASHBOARD] extraction failed"
	exit 1
fi

index_file="$(find "$tmp_dir" -maxdepth 2 -name index.html | head -n1)"
if [[ -z "$index_file" ]]; then
	err "[DASHBOARD] invalid archive: index.html not found"
	exit 1
fi

if ! rsync -a --delete --exclude='dashboard.ver' --exclude='hp-node-groups.js' "$(dirname "$index_file")"/ "$DASHBOARD_DIR"/; then
	err "[DASHBOARD] sync failed"
	exit 1
fi

printf '%s\n%s\n' "$commit_date" "$commit_sha" > "$DASHBOARD_DIR/dashboard.ver"

# NeoHomeProxy add-on: load the custom node group module and refresh the
# service worker precache revisions for the patched index.html and the module.
if ! python3 - "$DASHBOARD_DIR" <<'PY'
import hashlib
import pathlib
import re
import sys

dash = pathlib.Path(sys.argv[1])
index = dash / 'index.html'
html = index.read_text(encoding='utf-8')
tag = '<script type="module" src="./hp-node-groups.js"></script>'
if 'hp-node-groups.js' not in html:
    html = html.replace('  </body>', '    ' + tag + '\n  </body>', 1)
    index.write_text(html, encoding='utf-8')

addon = dash / 'hp-node-groups.js'
if not addon.exists():
    sys.exit('hp-node-groups.js is missing from the dashboard directory')

index_md5 = hashlib.md5(html.encode('utf-8')).hexdigest()
addon_md5 = hashlib.md5(addon.read_bytes()).hexdigest()

sw = dash / 'sw.js'
swjs = sw.read_text(encoding='utf-8')
swjs = re.sub(
    r'(\{url:"index\.html",revision:")([0-9a-f]+)(")',
    lambda m: m.group(1) + index_md5 + m.group(3),
    swjs,
    count=1,
)
entry = '{url:"hp-node-groups.js",revision:"' + addon_md5 + '"}'
if 'url:"hp-node-groups.js"' in swjs:
    swjs = re.sub(r'\{url:"hp-node-groups\.js",revision:"[^"]*"\}', entry, swjs, count=1)
else:
    swjs = re.sub(
        r'(\{url:"index\.html",revision:"[0-9a-f]+"\})',
        lambda m: m.group(1) + ',' + entry,
        swjs,
        count=1,
    )
sw.write_text(swjs, encoding='utf-8')
PY
then
	err "[DASHBOARD] failed to inject NeoHomeProxy add-on"
	exit 1
fi

echo "[DASHBOARD] updated successfully"
set_output true
