# Kryptert backup fra VPS1 til VPS2

- **VPS1** kjører `soy-backup-send` kl. 04:20 UTC, etter de andre dumpene. Den sender
  nyeste backup av hver serie til en mappe per dato.
- **VPS2** tar imot med brukeren `soybackup`, som bare kan sende filer til
  `/srv/soybackup/inn`, ikke lese eller slette. `soy-backup-rydd` låser mapper fra tidligere
  dager mot overskriving og sletter dem etter 14 dager.
- `/etc/soy-backup/` på serverne har nøkler og `env` med ntfy-adressen. De er ikke i repoet.
- Den private krypteringsnøkkelen finnes **ikke** på serverne. Uten den er kopiene ubrukelige.

## Gjenopprette

Hent mappen for ønsket dato fra VPS2 med root, og kjør på maskinen med den private nøkkelen:

```sh
gpg --import PRIVAT-NOKKEL.asc
gpg --decrypt soydb-<dato>.sql.gz.gpg | gunzip > soydb.sql
```

`soydb` er den nye databasen, og lastes inn i en tom `shineonyou`-database der rollene fra
`infra/db/init` finnes. `shineonyou` og `tourledger` er dumper fra Supabase; den første
lastes inn med `infra/db/importer-shineonyou.sh`.
