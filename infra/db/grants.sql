-- Dumpen tas med --no-privileges, så tilgangene må settes her etter import.
-- RLS-policyene avgjør fortsatt hvilke rader hver rolle ser.
grant select on all tables in schema public to anon;
revoke all on public.audit_log from anon;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
notify pgrst, 'reload schema';
