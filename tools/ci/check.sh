#!/usr/bin/env bash
set -euo pipefail
export NODE_PATH="$PWD/tools/ci/node_modules${NODE_PATH:+:$NODE_PATH}"
case "$1" in
  app) tests=(staging.cjs response1112.cjs home1111.cjs media.cjs photo-light.cjs photo-style.cjs studio.cjs catalogue-cover.cjs catalogue-ui.cjs catalogue-return.cjs scanner-codes.mjs barcode.cjs classic-rescan.cjs product-review.cjs launch.cjs review-keyboard.cjs ideal-rating.cjs header.cjs theme.cjs ratings.cjs publishing.cjs soda.cjs discovery.cjs fair-ranking.cjs live-reviews.cjs card113.cjs atmosphere.cjs scoring.cjs transitions.cjs liquid.cjs club160.cjs cards-removed.cjs navigation171.cjs navUX.cjs dock-zoom.cjs) ;;
  community) tests=(rivals.cjs competitions.cjs discovery95.cjs taste140.cjs activity.cjs medals.cjs default-medals.cjs community.cjs public-profiles.cjs profile-revoke.cjs tastes.cjs friend-activity.cjs library.cjs duplicates.cjs screens.cjs tier-layout.cjs author-profiles.cjs feed.cjs delete-review.cjs taste-rating.cjs posts.cjs) ;;
  levels)
    node tools/ci/build-three.cjs --check
    node tests/workshop.cjs --renderer
    tests=(experience.cjs fair-progress.mjs experience-db.cjs xp-bonus.cjs level-sync.cjs review-install.cjs optional-review.cjs experience-ui.cjs levels.cjs styles.cjs profiles98.cjs profile190.cjs individual1100.cjs cup-finish.cjs profile-flow.cjs games99.cjs passport.cjs gallery102.cjs collector110.cjs drink120.cjs series121.cjs brands130.cjs) ;;
  services)
    node tools/catalogue/series.mjs --check
    node tools/catalogue/audit.mjs
    node tools/catalogue/labels112.mjs --check
    node tools/catalogue/card113.mjs --check
    node tests/card113.mjs
    tests=(fast-start.cjs energy-series.mjs release.cjs rivals-worker.cjs community-edge.mjs reports-edge.mjs style-edge.mjs collector-db.cjs club160-db.cjs health141.cjs drink-data.mjs barcode-edge.mjs notification-auth.cjs moderation-alerts.mjs proposal-bot.mjs barcode-misses.mjs barcode-registry.mjs classic-codes.mjs catalogue-sources.mjs catalogue-sync.mjs catalogue-worker.mjs catalogue.mjs publish-edge.mjs) ;;
  database)
    # Private Unix socket, no TCP listener or remote database credentials.
    pgtools=${PG_BINDIR:-$(pg_config --bindir)}
    temp=$(mktemp -d)
    export PGHOST="$temp/socket" PGDATA="$temp/db" PGUSER=udtl_test
    mkdir -m700 "$PGHOST"
    "$pgtools/initdb" -A trust -U "$PGUSER" -D "$PGDATA" --locale=C -E UTF8 >/dev/null
    "$pgtools/pg_ctl" -o "-h '' -k $PGHOST" -l "$temp/postgres.log" -D "$PGDATA" start
    trap '"$pgtools/pg_ctl" -D "$PGDATA" stop' EXIT
    tests=(social-db.cjs social.cjs)
    ;;
  *) echo 'Unknown test suite' >&2; exit 2 ;;
esac
for test_file in "${tests[@]}"; do
  echo "Testing $test_file"
  node "tests/$test_file"
done
