#!/usr/bin/env bash
set -euo pipefail

version=0.77.0
sha256=c9504e6ff8184b91e8e7266c84ad8538f76347f1e5488e07cb083855883cd9a6
archive="$RUNNER_TEMP/trivy.tar.gz"

curl -fsSL -o "$archive" "https://github.com/aquasecurity/trivy/releases/download/v${version}/trivy_${version}_Linux-64bit.tar.gz"
echo "$sha256  $archive" | sha256sum --check
tar -xzf "$archive" -C "$RUNNER_TEMP" trivy
