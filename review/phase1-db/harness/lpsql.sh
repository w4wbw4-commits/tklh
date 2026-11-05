#!/usr/bin/env bash
# psql against the ISOLATED local test DB only. Strips every production connection variable.
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGSSLMODE PGSSLROOTCERT PGSSLCERT PGSSLKEY PGOPTIONS SUPABASE_DB_URL DATABASE_URL
exec psql -X "postgres://review@127.0.0.1:54331/postgres?sslmode=disable" "$@"
