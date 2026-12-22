-- Ubicación del vuelo (punto donde se tomó la vista 360°).
-- Opcional: sin coordenadas, el portal usa la ubicación del puesto como aproximada.
-- Requiere haber ejecutado antes dron_360.sql.
alter table public.dron_360
  add column if not exists latitud  double precision,
  add column if not exists longitud double precision;

alter table public.dron_360 drop constraint if exists dron_360_ubicacion_check;
alter table public.dron_360 add constraint dron_360_ubicacion_check check (
  (latitud is null and longitud is null)
  or (latitud is not null and longitud is not null and latitud between -90 and 90 and longitud between -180 and 180)
);
