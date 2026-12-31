# Kryptert backup fra VPS1 til VPS2

- **VPS1** kjører `soy-backup-send` kl. 04:20 UTC, etter de andre dumpene. Den sender
  nyeste backup av hver serie til en mappe per dato.
- **VPS2** tar imot med brukeren `soybackup`, som bare kan sende filer til
  `/srv/soybackup/inn`, ikke lese eller slette. `soy-backup-rydd` låser mapper fra tidligere
  dager mot overskriving og sletter dem etter 14 dager.
- `/etc/soy-backup/` på serverne har nøkler og `env` med ntfy-adressen. De er ikke i repoet.
- Den private krypteringsnøkkelen finnes **ikke** på serverne. Uten den er kopiene ubrukelige.

Hver mappe får filen `KOMPLETT` til slutt, når alle kopiene er kontrollert og sendt.
Mapper uten den er ufullstendige. De sju nyeste komplette slettes aldri.

Filarkivene (`soyfiler` og `shineonyou-storage`) sendes bare når de er endret, eller når
kopien på VPS2 er en uke gammel. Ellers står det i `KOMPLETT` hvilken mappe de ligger i, for
eksempel `../2027-01-03/soyfiler-….tar.gz.gpg`. Det arkivet slettes ikke så lenge noen viser til
det, men resten av mappen ryddes som vanlig. Må et arkiv sendes på nytt, slett `/var/lib/soy-backup/<serie>` på VPS1.

## Gjenopprette

Hent mappen for ønsket dato fra VPS2 med root, og mappene `KOMPLETT` viser til. Legg dem
ved siden av hverandre. På maskinen med den private nøkkelen:

```sh
gpg --import PRIVAT-NOKKEL.asc
sha256sum -c KOMPLETT
gpg --output soydb.sql.gz --decrypt soydb-<dato>.sql.gz.gpg
```

**`soydb` (den nye databasen):** kopier filen til VPS1 og kjør i `/opt/soy-db`:

```sh
./gjenopprett-shineonyou.sh soydb.sql.gz        # lager shineonyou_gjenopprettet
```

Se over innholdet, og bytt så om:

```sh
docker compose stop soy-rest soy-auth
docker compose exec db psql -U postgres -c 'alter database shineonyou rename to shineonyou_gammel'
docker compose exec db psql -U postgres -c 'alter database shineonyou_gjenopprettet rename to shineonyou'
docker compose start soy-rest soy-auth
```

På en helt ny server: kopier `infra/db`, kjør `lag-env.sh` og `docker compose up -d db` først.
Init lager da en tom `shineonyou`, som byttes ut på samme måte.

**`shineonyou` (dump fra Supabase):** lastes inn i en ny, tom base med
`infra/db/importer-shineonyou.sh`.

**`tourledger` (dump fra Supabase):** gjenopprettes til et nytt Supabase-prosjekt med `psql`.
Dette er ikke prøvd ennå.
