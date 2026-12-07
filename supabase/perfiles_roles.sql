-- =========================================================================
-- Perfiles: nombre visible, cargo y roles unificados (admin / lector)
-- En la web se muestran como "Administrador" y "Lector".
-- Ejecutar en Supabase > SQL Editor > Run (es seguro ejecutarlo más de una vez).
-- =========================================================================

-- 1. Nuevas columnas
alter table public.perfiles add column if not exists nombre_completo text not null default '';
alter table public.perfiles add column if not exists cargo text not null default '';

-- 2. Roles unificados: solo 'admin' o 'lector'
update public.perfiles set rol = 'lector' where rol is null or rol not in ('admin', 'lector');
alter table public.perfiles alter column rol set default 'lector';
alter table public.perfiles alter column rol set not null;
alter table public.perfiles drop constraint if exists perfiles_rol_valido;
alter table public.perfiles add constraint perfiles_rol_valido check (rol in ('admin', 'lector'));

-- 3. ¿El usuario actual es admin? (SECURITY DEFINER evita recursión en las políticas de perfiles)
create or replace function public.es_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.perfiles where id = auth.uid() and rol = 'admin');
$$;

-- 4. Políticas: cada usuario ve su perfil; el admin ve y edita todos
drop policy if exists "Admin ve todos los perfiles" on public.perfiles;
create policy "Admin ve todos los perfiles"
on public.perfiles for select to authenticated
using (public.es_admin());

drop policy if exists "Admin actualiza perfiles" on public.perfiles;
create policy "Admin actualiza perfiles"
on public.perfiles for update to authenticated
using (public.es_admin())
with check (public.es_admin());

-- 5. Al crear un usuario en Supabase Auth se crea su perfil como 'lector'.
--    Si al crearlo se envía el metadato nombre_completo (o full_name / name), se copia.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.perfiles (id, email, rol, nombre_completo)
  values (
    new.id,
    new.email,
    'lector',
    coalesce(
      nullif(new.raw_user_meta_data ->> 'nombre_completo', ''),
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.raw_user_meta_data ->> 'name', ''),
      ''
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
