-- 第 2 次更新：商品標籤、衣架去背圖、導覽列名稱、新的主色、網站流量
-- 用法：Supabase → SQL Editor → 新查詢 → 整段貼上 → Run（只要跑一次）
alter table public.products add column if not exists badge text;
alter table public.products add column if not exists cutout text;
grant select (cutout, badge) on public.products to anon;
alter table public.settings add column if not exists nav_name text;
update public.settings set nav_name = coalesce(nav_name, '雙星'), accent = '#A51C24' where id = 1;

-- 網站流量（工作階段、瀏覽頁數、從哪裡來）。只記數字，不記任何個人資料。
create table if not exists public.visits (
  day date not null,
  source text not null,
  sessions integer not null default 0,
  pageviews integer not null default 0,
  primary key (day, source)
);
alter table public.visits enable row level security;
drop policy if exists "admin reads visits" on public.visits;
create policy "admin reads visits" on public.visits for select using (public.is_admin());
grant select on public.visits to authenticated;

create or replace function public.add_visit(src text, is_new boolean) returns void
language sql security definer set search_path = public as $$
  insert into public.visits (day, source, sessions, pageviews)
  values ((now() at time zone 'Asia/Taipei')::date,
          case when src in ('Instagram','Facebook','Threads','LINE','Google','直接造訪','其他') then src else '其他' end,
          case when is_new then 1 else 0 end, 1)
  on conflict (day, source) do update
    set sessions = public.visits.sessions + excluded.sessions,
        pageviews = public.visits.pageviews + 1;
$$;
grant execute on function public.add_visit(text, boolean) to anon, authenticated;
