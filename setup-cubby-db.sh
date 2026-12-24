#!/usr/bin/env bash
# Create the cubby PostgreSQL role and database on the existing Postgres host.
# Run with sudo on that host. The password is read from a file and never printed.
#
#   umask 077
#   openssl rand -hex 24 > /root/cubby-db.password
#   sudo ./setup-cubby-db.sh /root/cubby-db.password
#
# Then put the same password into the cluster Secret as DATABASE_URL:
#   postgres://cubby:PASSWORD@192.168.4.132:5432/cubby?sslmode=require

set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run this script with sudo on the PostgreSQL host." >&2
  exit 1
fi

PASSWORD_FILE="${1:-}"
if [[ -z "${PASSWORD_FILE}" ]]; then
  echo "Usage: sudo $0 /path/to/password-file" >&2
  exit 1
fi
if [[ ! -f "${PASSWORD_FILE}" ]]; then
  echo "Password file not found: ${PASSWORD_FILE}" >&2
  exit 1
fi

PASSWORD="$(tr -d '\r\n' < "${PASSWORD_FILE}")"
if [[ -z "${PASSWORD}" ]]; then
  echo "Password file is empty." >&2
  exit 1
fi

if ! command -v psql >/dev/null 2>&1; then
  echo "psql is not installed on this host." >&2
  exit 1
fi

sql_literal() {
  local value=$1
  value=${value//\'/\'\'}
  printf "'%s'" "${value}"
}

PW_SQL="$(sql_literal "${PASSWORD}")"
unset PASSWORD

# Feed SQL on stdin so the password is not printed by this script.
sudo -u postgres psql -v ON_ERROR_STOP=1 <<SQL
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cubby') THEN
    CREATE ROLE cubby LOGIN PASSWORD ${PW_SQL};
  ELSE
    ALTER ROLE cubby WITH LOGIN PASSWORD ${PW_SQL};
  END IF;
END
\$\$;
SQL

if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname = 'cubby'" | grep -qx 1; then
  sudo -u postgres psql -v ON_ERROR_STOP=1 -c "CREATE DATABASE cubby OWNER cubby"
fi

sudo -u postgres psql -v ON_ERROR_STOP=1 -d cubby <<'SQL'
GRANT ALL ON DATABASE cubby TO cubby;
GRANT ALL ON SCHEMA public TO cubby;
ALTER SCHEMA public OWNER TO cubby;
SQL

unset PW_SQL
echo "PostgreSQL role and database cubby are ready. The password was not printed."
echo "Use sslmode=require in DATABASE_URL. The Go server creates its tables on boot."
