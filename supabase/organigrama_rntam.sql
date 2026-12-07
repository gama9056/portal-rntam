-- =========================================================================
-- Organigrama RNTAM: diagrama libre (cuadros + conectores) guardado como JSON
-- Ejecutar en Supabase > SQL Editor > Run (es seguro ejecutarlo más de una vez).
-- =========================================================================

-- 1. Un único documento con todo el diagrama
create table if not exists public.org_diagrama (
  id              smallint primary key default 1 check (id = 1),
  datos           jsonb not null default '{"version": 1, "nodos": [], "lineas": []}'::jsonb,
  actualizado_en  timestamptz not null default now(),
  actualizado_por uuid references auth.users (id) on delete set null
);

-- 2. Seguridad (RLS): lectura para autenticados, escritura solo admin
alter table public.org_diagrama enable row level security;

drop policy if exists "Autenticados ven org_diagrama" on public.org_diagrama;
create policy "Autenticados ven org_diagrama" on public.org_diagrama
  for select to authenticated using (true);

drop policy if exists "Solo admin inserta org_diagrama" on public.org_diagrama;
create policy "Solo admin inserta org_diagrama" on public.org_diagrama
  for insert to authenticated
  with check (exists (select 1 from public.perfiles where id = (select auth.uid()) and rol = 'admin'));

drop policy if exists "Solo admin actualiza org_diagrama" on public.org_diagrama;
create policy "Solo admin actualiza org_diagrama" on public.org_diagrama
  for update to authenticated
  using (exists (select 1 from public.perfiles where id = (select auth.uid()) and rol = 'admin'))
  with check (exists (select 1 from public.perfiles where id = (select auth.uid()) and rol = 'admin'));

-- =========================================================================
-- 3. OPCIONAL — Borrar las tablas del organigrama anterior (árbol, matriz de
--    procesos, entregables, tipos de línea y relaciones). Revisa antes que ya
--    no necesitas esos datos: esta acción NO se puede deshacer.
--    Para ejecutarlo, quita los "--" del inicio de cada línea.
-- =========================================================================
-- drop table if exists public.org_relaciones;
-- drop table if exists public.org_entregables;
-- drop table if exists public.org_participacion;
-- drop table if exists public.org_procesos;
-- drop table if exists public.org_nodos;
-- drop table if exists public.org_tipos_vinculo;
