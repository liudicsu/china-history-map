# tools/

`mysql2sqlite` is fetched by `scripts/setup-tools.sh` from
[dumblob/mysql2sqlite](https://github.com/dumblob/mysql2sqlite) at a pinned
commit and verified by SHA-256. It is an awk script used to convert the DDBC
MySQL dump to SQLite; license: MIT. The downloaded script is intentionally
gitignored, while this directory and its documentation stay in the repository.
