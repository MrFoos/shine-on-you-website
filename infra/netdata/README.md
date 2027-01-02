# Måling av Postgres på VPS1

Netdata kjører allerede på serveren og har en innebygd innsamler for Postgres.
`sett-opp-postgres.sh` lager en databasebruker som bare kan lese statistikk
(`pg_monitor`) og skriver `/etc/netdata/go.d/postgres.conf`. Filen har passord og
ligger bare på serveren.

```sh
./sett-opp-postgres.sh soy-db-db-1:postgres:5433:shineonyou umami-db-1:umami:5434:umami
systemctl restart netdata
```

Kjør skriptet på nytt hvis databasevolumet lages på nytt, for brukeren ligger i databasen.

## Trege spørringer

Spørringer over 500 ms havner i loggen, uten parameterverdier:

```sh
docker logs --since 24h soy-db-db-1 2>&1 | grep duration:
```

Spørringene som har brukt mest tid totalt (Netdata sine egne målinger er med):

```sh
docker exec soy-db-db-1 psql -U postgres -c "
  select calls, round(total_exec_time) as ms_totalt, round(mean_exec_time::numeric, 1) as ms_snitt,
         left(query, 100) as sporring
  from pg_stat_statements order by total_exec_time desc limit 15"
```
