#!/bin/bash
# Tests database.sql on a throwaway local Postgres with stand-ins for Supabase's auth and storage.
set -e; B=/usr/lib/postgresql/16/bin; D=$(mktemp -d /tmp/fi.XXXX); chown postgres "$D"; HERE=$(cd "$(dirname "$0")/.." && pwd); cp "$HERE"/database.sql "$HERE"/test/*.sql "$D"/; chmod a+r "$D"/*
P="psql -h $D -p 5544 -U postgres -v ON_ERROR_STOP=1 -q"
su postgres -c "$B/initdb -D $D/db -A trust >/dev/null && $B/pg_ctl -D $D/db -o '-k $D -p 5544 -c listen_addresses=' -l $D/log -w start >/dev/null"
trap 'su postgres -c "$B/pg_ctl -D $D/db -m immediate stop >/dev/null"' EXIT
su postgres -c "$P -f $D/setup.sql && $P -f $D/database.sql && $P -f $D/database.sql && $P -f $D/check.sql"
