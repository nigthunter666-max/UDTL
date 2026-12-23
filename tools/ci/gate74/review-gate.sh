#!/bin/bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"
[[ $# == 1 && $1 == /* && $EUID -ne 0 ]]
bin=$(realpath "$1")
for tool in initdb pg_ctl psql postgres; do
  "$bin/$tool" --version | grep -E ' 17\.12( |$)'
done
work=$(mktemp -d /tmp/gtin74.XXXXXXXX)
cleanup(){
  if [[ -f $work/db/postmaster.pid ]]; then
    "$bin/pg_ctl" -D "$work/db" -m immediate -w -t 10 stop || return 1
  fi
  [[ $work == /tmp/gtin74.???????? ]] && rm -rf -- "$work"
}
trap cleanup EXIT
export LC_ALL=en_US.UTF-8
"$bin/initdb" -D "$work/db" --locale=en_US.UTF-8 --locale-provider=libc -E UTF8 -U postgres --auth-local=trust --auth-host=reject >/dev/null
"$bin/pg_ctl" -D "$work/db" -l "$work/log" -w -t 20 -o "-c listen_addresses='' -k $work -p 54741 -c unix_socket_permissions=0700 -c statement_timeout=15000 -c lock_timeout=10000 -c idle_in_transaction_session_timeout=15000 -c timezone=UTC" start || { tail -n 10 "$work/log"; exit 1; }
timeout --kill-after=5s 90s python3 -I -B run.py "$bin/psql" "$work" "$work/results.json"
python3 -I -B verify.py "$work/results.json"
