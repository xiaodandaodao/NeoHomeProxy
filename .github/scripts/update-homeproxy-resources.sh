#!/usr/bin/env bash
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
HP_DIR="${HP_DIR:-luci-app-homeproxy/root/etc/homeproxy}"
RESOURCES_DIR="$HP_DIR/resources"
TMP_DIR="${RUNNER_TEMP:-${TMPDIR:-/tmp}}"
mkdir -p "$RESOURCES_DIR"

updated=()
failed=()

log() { printf '%s\n' "$*"; }
err() { printf '%s\n' "$*" >&2; }

# commit_info <repo> <ref> <path>
# -> prints "<sha> <version>", where version is the 8+ digit number in the
#    commit message or, if the message has none, the 14-digit UTC commit date.
commit_info() {
	local repo="$1" ref="$2" path="$3"
	local info sha msg ver

	info="$(gh api "repos/$repo/commits?sha=$ref&path=$path&per_page=1")" || return 1
	sha="$(jq -r '.[0].sha // empty' <<<"$info")"
	msg="$(jq -r '.[0].commit.message // empty' <<<"$info" | head -n1)"
	ver="$(grep -Eo '[0-9]{8,}' <<<"$msg" | head -n1 || true)"
	[[ -n "$ver" ]] || ver="$(jq -r '.[0].commit.committer.date // empty' <<<"$info" | tr -cd '0-9' | cut -c1-14)"
	[[ -n "$sha" && -n "$ver" ]] || return 1
	printf '%s %s\n' "$sha" "$ver"
}

# update_china_ip <4|6> <ipcidr-file> <gaoyifan-file>
# China mainland list = union of 1715173329/IPCIDR-CHINA and
# gaoyifan/china-operator-ip (active operator routes), collapsed to the
# minimal CIDR set by merge-china-ip.py.
#
# The version file stores:
#   line 1: displayed version (latest of the two source versions)
#   line 2: ipcidr:<sha>
#   line 3: gaoyifan:<sha>
update_china_ip() {
	local fam="$1" f_ipcidr="$2" f_gf="$3"
	local out="$RESOURCES_DIR/china_ip${fam}.txt"
	local verfile="$RESOURCES_DIR/china_ip${fam}.ver"
	local sha1 ver1 sha2 ver2 cur_sha1 cur_sha2
	local t1="$TMP_DIR/china_ip${fam}.ipcidr" t2="$TMP_DIR/china_ip${fam}.gaoyifan" tnew="$TMP_DIR/china_ip${fam}.merged"

	read -r sha1 ver1 <<<"$(commit_info "1715173329/IPCIDR-CHINA" master "$f_ipcidr")" || {
		err "[china_ip${fam}] failed to get IPCIDR-CHINA version"; return 1;
	}
	read -r sha2 ver2 <<<"$(commit_info "gaoyifan/china-operator-ip" ip-lists "$f_gf")" || {
		err "[china_ip${fam}] failed to get china-operator-ip version"; return 1;
	}
	cur_sha1="$(sed -n 's/^ipcidr://p' "$verfile" 2>/dev/null)"
	cur_sha2="$(sed -n 's/^gaoyifan://p' "$verfile" 2>/dev/null)"
	if [[ -s "$out" && "$cur_sha1" == "$sha1" && "$cur_sha2" == "$sha2" ]]; then
		log "[china_ip${fam}] already up to date: $(sed -n '1p' "$verfile")"
		return 0
	fi
	log "[china_ip${fam}] local: ${cur_sha1:-NOT FOUND}/${cur_sha2:-NOT FOUND}, latest: $sha1/$sha2"

	if ! curl -fL --retry 3 "https://raw.githubusercontent.com/1715173329/IPCIDR-CHINA/$sha1/$f_ipcidr" -o "$t1" || [[ ! -s "$t1" ]]; then
		err "[china_ip${fam}] IPCIDR-CHINA download failed"; return 1
	fi
	if ! curl -fL --retry 3 "https://raw.githubusercontent.com/gaoyifan/china-operator-ip/$sha2/$f_gf" -o "$t2" || [[ ! -s "$t2" ]]; then
		err "[china_ip${fam}] china-operator-ip download failed"; return 1
	fi
	if ! python3 "$SCRIPT_DIR/merge-china-ip.py" "ipv${fam}" "$tnew" "$t1" "$t2"; then
		err "[china_ip${fam}] merge failed"; return 1
	fi
	mv -f "$tnew" "$out" || return 1
	chmod 644 "$out"
	rm -f "$t1" "$t2"

	local ver="$ver1"
	[[ "$ver2" > "$ver" ]] && ver="$ver2"
	printf '%s\nipcidr:%s\ngaoyifan:%s\n' "$ver" "$sha1" "$sha2" > "$verfile" || return 1
	log "[china_ip${fam}] updated successfully"
	updated+=("china_ip${fam}")
}

# Rule set files bundled in the package. The normalised local names are the
# same names generate_client.uc looks for in /etc/homeproxy/resources.
GEODATA_LIST=$(cat <<'LIST'
geo/geoip/cn.srs|geoip_cn.srs
geo/geosite/cn.srs|geosite_cn.srs
geo/geosite/geolocation-!cn.srs|geosite_noncn.srs
geo/geosite/youtube.srs|geosite_youtube.srs
geo/geosite/tiktok.srs|geosite_tiktok.srs
geo/geosite/telegram.srs|geosite_telegram.srs
geo/geoip/telegram.srs|geoip_telegram.srs
geo/geosite/twitter.srs|geosite_twitter.srs
geo/geoip/twitter.srs|geoip_twitter.srs
geo/geosite/google.srs|geosite_google.srs
geo/geoip/google.srs|geoip_google.srs
geo/geosite/cloudflare.srs|geosite_cloudflare.srs
geo/geoip/cloudflare.srs|geoip_cloudflare.srs
geo/geosite/github.srs|geosite_github.srs
geo/geosite/category-ai-!cn.srs|geosite_ai_noncn.srs
LIST
)


# update_geodata: refresh the MetaCubeX MetaCubeX/meta-rules-dat sing branch
# rule sets that are bundled with the package.
update_geodata() {
	local repo="MetaCubeX/meta-rules-dat" branch="sing"
	local info sha date verfile="$RESOURCES_DIR/geodata.ver"
	local local_sha staging src dst line missing=0

	info="$(gh api "repos/$repo/commits?sha=$branch&per_page=1")" || {
		err "[geodata] failed to get latest version"; return 1;
	}
	sha="$(jq -r '.[0].sha // empty' <<<"$info")"
	date="$(jq -r '.[0].commit.committer.date // empty' <<<"$info" | tr -cd '0-9' | cut -c1-14)"
	if [[ -z "$sha" || -z "$date" ]]; then
		err "[geodata] failed to parse latest version"; return 1
	fi
	local_sha="$(sed -n '2p' "$verfile" 2>/dev/null || true)"
	if [[ "$local_sha" == "$sha" ]]; then
		while IFS= read -r line; do
			[[ -n "$line" && -s "$RESOURCES_DIR/${line#*|}" ]] || missing=1
		done <<<"$GEODATA_LIST"
		if [[ "$missing" == "0" ]]; then
			log "[geodata] already up to date: $date ($sha)"
			return 0
		fi
	fi
	log "[geodata] local: ${local_sha:-NOT FOUND}, latest: $sha"

	staging="$TMP_DIR/geodata.$$"
	rm -rf "$staging"
	mkdir -p "$staging" || return 1
	while IFS='|' read -r src dst; do
		[[ -n "$src" ]] || continue
		if ! curl -fL --retry 3 "https://raw.githubusercontent.com/$repo/$sha/$src" -o "$staging/$dst" || [[ ! -s "$staging/$dst" ]]; then
			err "[geodata] download failed: $src"
			rm -rf "$staging"
			return 1
		fi
		if [[ "$(head -c 3 "$staging/$dst")" != "SRS" ]]; then
			err "[geodata] invalid binary rule set: $src"
			rm -rf "$staging"
			return 1
		fi
	done <<<"$GEODATA_LIST"

	while IFS='|' read -r src dst; do
		[[ -n "$dst" ]] || continue
		mv -f "$staging/$dst" "$RESOURCES_DIR/$dst" || { rm -rf "$staging"; return 1; }
	done <<<"$GEODATA_LIST"
	rm -rf "$staging"
	printf '%s\n%s\n' "$date" "$sha" > "$verfile" || return 1
	log "[geodata] updated successfully ($date)"
	updated+=("geodata")
}

[[ $# -gt 0 ]] || { err "Usage: $0 <china_ip4|china_ip6|geodata> [...]"; exit 1; }

for target in "$@"; do
	case "$target" in
	"china_ip4")
		update_china_ip 4 "ipv4.txt" "china.txt" || failed+=("$target")
		;;
	"china_ip6")
		update_china_ip 6 "ipv6.txt" "china6.txt" || failed+=("$target")
		;;
	"geodata")
		update_geodata || failed+=("$target")
		;;
	*)
		err "Usage: $0 <china_ip4|china_ip6|geodata> [...]"
		failed+=("$target")
		;;
	esac
done

[[ -z "${GITHUB_OUTPUT:-}" ]] || echo "updated=${updated[*]:-}" >> "$GITHUB_OUTPUT"

if (( ${#failed[@]} )); then
	err "Failed: ${failed[*]}"
	exit 1
fi
