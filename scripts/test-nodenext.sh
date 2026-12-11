#!/usr/bin/env bash
set -euo pipefail

consumer_dir="$(mktemp -d)"
trap 'rm -rf -- "$consumer_dir"' EXIT

pnpm pack --pack-destination "$consumer_dir"

# Unpack the published SDK into a separate consumer with lockfile-pinned peers.
modules="$consumer_dir/node_modules"
sdk="$modules/@startale-scs/aa-sdk"
mkdir -p "$sdk" "$modules/@rhinestone"
tar -xzf "$consumer_dir"/startale-scs-aa-sdk-*.tgz -C "$sdk" --strip-components=1
ln -s "$PWD/node_modules/viem" "$modules/viem"
ln -s "$PWD/node_modules/@rhinestone/module-sdk" "$modules/@rhinestone/module-sdk"
cp scripts/fixtures/nodenext-consumer.mts "$consumer_dir/consumer.mts"

# Catch consumer-visible type regressions even with skipLibCheck enabled.
tsc="$PWD/node_modules/.bin/tsc"
cd "$consumer_dir"
"$tsc" --module NodeNext --target ES2022 --strict --skipLibCheck --noEmit consumer.mts
