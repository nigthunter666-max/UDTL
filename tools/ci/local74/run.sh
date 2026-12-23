#!/usr/bin/env bash
set -euo pipefail
umask 077
src="$(git rev-parse --show-toplevel)/tools/ci/local74"
[[ "$CI" = true && -d "$RUNNER_TEMP" && "$(uname -m)" = x86_64 ]]
for tool in curl git docker python3 sha256sum tar timeout; do command -v "$tool" >/dev/null; done
[[ -S /var/run/docker.sock ]]
docker version --format 'Docker {{.Server.Version}}'
[[ -z "$(docker ps -aq)" ]]
[[ -z "$(docker volume ls -q --filter name=_localgate74)" ]]
[[ $(df -Pk "$RUNNER_TEMP" | awk 'END{print $4}') -gt 6000000 ]]
work=$(mktemp -d "$RUNNER_TEMP/local74.XXXXXXXX")
export HOME="$work/home"
mkdir "$HOME" "$work/stack"
net="only74-${work##*.}"
cli="$work/supabase"
started=0
cleanup(){
  rc=$?
  trap - EXIT INT TERM
  set +e
  cd "$work/stack" || exit 1
  if [[ $started = 1 ]]; then
    timeout 100 "$cli" stop --no-backup --network-id "$net" >/dev/null 2>&1 || rc=1
    if docker network inspect "$net" >/dev/null 2>&1; then docker network rm "$net" >/dev/null || rc=1; fi
    [[ -z "$(docker ps -aq --filter name=_localgate74)" ]] || rc=1
    [[ -z "$(docker volume ls -q --filter name=_localgate74)" ]] || rc=1
  fi
  cd "$RUNNER_TEMP" && [[ $work == "$RUNNER_TEMP"/local74.* ]] && rm -rf -- "$work"
  echo "Local gate exit $rc"
  exit "$rc"
}
trap cleanup EXIT
trap 'exit 1' TERM INT
bash "$src/prepare.sh" "$work/stack"
cd "$work"
curl --proto '=https' --proto-redir '=https' -fsSL --retry 2 --max-time 90 https://github.com/supabase/cli/releases/download/v2.75.0/supabase_linux_amd64.tar.gz -o cli.gz
echo 'e5597462f865d5ac72af0453358e37ecb0d85962ad6914a114a53de847303bde  cli.gz' | sha256sum -c -
tar --no-same-owner -xzf cli.gz supabase
test "$("$cli" --version 2>/dev/null)" = 2.75.0
cd stack
docker network create --driver bridge --opt com.docker.network.bridge.host_binding_ipv4=127.0.0.1 "$net" >/dev/null
started=1
echo 'Starting isolated CLI 2.75.0 stack'
timeout 900 "$cli" start --network-id "$net" >/dev/null 2>&1 || { echo 'Local start failed. Raw CLI output suppressed.'; exit 1; }
timeout 480 python3 -IB "$src/smoke.py" "$cli" "$net"
