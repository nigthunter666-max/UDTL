#!/usr/bin/env bash
set -euo pipefail
root=$(git rev-parse --show-toplevel)
src="$root/tools/ci/local74"
cd "$1"
[[ ! -e supabase && ! -e .git ]]
mkdir -p supabase/functions/{publish-rating,drink-barcode,drink-duplicates,boundary}
cp "$src/config.toml" supabase/config.toml
cp "$src/boundary.ts" supabase/functions/boundary/index.ts
for f in publish-rating/index.ts drink-barcode/{product.mjs,energy.mjs,corrections113.json} drink-duplicates/reports.mjs; do
  cp "$root/supabase/functions/$f" "supabase/functions/$f"
done
echo '229b9b168100c62e55ae202a1670829d86010e9e60a332f63e69bbbeadb41eee  supabase/functions/publish-rating/index.ts' | sha256sum -c -
git apply --unidiff-zero "$src/publisher.patch"
sha256sum -c - <<'SUMS'
b15c0fef83ed3594d8e3675954a9ede7fb1f8b7a4293582aa3501a34cbaff160  supabase/functions/publish-rating/index.ts
8ced66c917fc6c15d92b1462fbad0f890eea38402c5e0e15d3c4a5229c264931  supabase/functions/drink-barcode/energy.mjs
866752f73b285d38d58c428bad6af5975734bca6cfd20ca912003dcd97492f3b  supabase/functions/drink-barcode/product.mjs
4b1c0b275eb334c2f6089038d79d223d8c8344d35a1362da2911b03a78752eb0  supabase/functions/drink-barcode/corrections113.json
6783782fbde1099e443cd4c2314bd2971e30f927e106e54f199874e9ab35945a  supabase/functions/drink-duplicates/reports.mjs
SUMS
grep -Fxq 'Deno.serve(publisher74());' supabase/functions/publish-rating/index.ts
test "$(find supabase -type f |wc -l)" -eq 7
chmod -R a+rX supabase/functions
