#!/bin/sh
# Pin the API contract to an alfred-protocol release tag.
#   scripts/contract.sh 0.1.0   download openapi.yaml of tag v0.1.0 into api/openapi.yaml
#   scripts/contract.sh --check check that api/openapi.yaml is identical to the tag it claims
set -eu

url=https://raw.githubusercontent.com/platteXDlol/alfred-protocol
file=api/openapi.yaml

if [ "${1:-}" = "--check" ]; then
	version=$(sed -n 's/^  version: //p' "$file")
	if curl -sSfL "$url/v$version/openapi.yaml" | cmp -s - "$file"; then
		echo "$file matches alfred-protocol v$version"
	else
		echo "$file differs from alfred-protocol v$version – run pnpm contract $version" >&2
		exit 1
	fi
	exit 0
fi

version=${1:-}
if ! echo "$version" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$'; then
	echo "usage: pnpm contract x.y.z" >&2
	exit 1
fi
curl -sSfL -o "$file" "$url/v$version/openapi.yaml"
echo "Pinned $file to alfred-protocol v$version. Now run pnpm api:gen and pnpm check."
