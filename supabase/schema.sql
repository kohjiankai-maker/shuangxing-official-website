-- 雙星 Vintage & OUTLET 資料庫
-- 用法：Supabase 專案 → SQL Editor → New query → 整段貼上 → Run（只要跑一次）

-- 1. 管理員名單：只有在這張表裡的帳號可以上架、改設定
create table if not exists public.admins (
  user_id uuid primary key references auth.users on delete cascade
);
alter table public.admins enable row level security;
drop policy if exists "admin reads self" on public.admins;
create policy "admin reads self" on public.admins for select using (user_id = auth.uid());

create or replace function public.is_admin() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- 2. 商品
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  no bigint generated always as identity,          -- 商品編號，客人私訊時方便對
  title text not null,
  type text not null default '二手',                -- 二手 / 過季新品
  category text not null default '其他',            -- 外套 / 上衣 / 褲裙 / 鞋 / 包與配件 / 其他
  price integer,
  original_price integer,
  size text,                                        -- 例：M、30、41
  measurements text,                                -- 例：肩寬 46、衣長 108 cm
  condition text,                                   -- 例：九成新，袖口輕微起毛
  material text,
  description text,
  images text[] not null default '{}',
  status text not null default 'available'
    check (status in ('available', 'reserved', 'sold', 'hidden')),
  featured boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.products enable row level security;
drop policy if exists "anyone reads visible products" on public.products;
create policy "anyone reads visible products" on public.products
  for select using (status <> 'hidden' or public.is_admin());
drop policy if exists "admin writes products" on public.products;
create policy "admin writes products" on public.products
  for all using (public.is_admin()) with check (public.is_admin());

-- 商品的成交記錄和瀏覽數（後台「總覽」的業績用）
alter table public.products add column if not exists sold_price integer;
alter table public.products add column if not exists sold_at timestamptz;
alter table public.products add column if not exists views integer not null default 0;
alter table public.products add column if not exists badge text;
alter table public.products add column if not exists cutout text;

-- 改成「已售出」時自動記下成交日期；成交價沒填就用售價。改回其他狀態就清掉。
create or replace function public.track_sale() returns trigger
language plpgsql as $$
begin
  if new.status = 'sold' then
    new.sold_at := coalesce(new.sold_at, now());
    new.sold_price := coalesce(new.sold_price, new.price);
  else
    new.sold_at := null;
    new.sold_price := null;
  end if;
  return new;
end $$;
drop trigger if exists track_sale on public.products;
create trigger track_sale before insert or update of status, sold_price on public.products
  for each row execute function public.track_sale();

-- 客人打開商品頁時 +1（只能加瀏覽數，不能改其他東西）
create or replace function public.add_view(pid uuid) returns void
language sql security definer set search_path = public as $$
  update public.products set views = views + 1 where id = pid and status <> 'hidden';
$$;
grant execute on function public.add_view(uuid) to anon, authenticated;

-- 成交價、成交日期、瀏覽數不給一般訪客看（業績只有你在後台看得到）
revoke select on public.products from anon;
grant select (id, no, title, type, category, price, original_price, size, measurements,
  condition, material, description, images, cutout, badge, status, featured, created_at) on public.products to anon;

-- 3. 網站設定（只有一列）
create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  store_name text not null default '雙星 Vintage & OUTLET',
  logo_url text,
  logo_invert boolean not null default false,
  marquee text[] not null default '{}',
  ig_url text,
  line_url text,
  tawk_src text,
  accent text not null default '#A51C24',
  nav_name text,
  updated_at timestamptz not null default now()
);
alter table public.settings add column if not exists nav_name text;
insert into public.settings (id, marquee)
values (1, array['每週五更新商品', '滿 NT$2,000 免運'])
on conflict (id) do nothing;
alter table public.settings enable row level security;
drop policy if exists "anyone reads settings" on public.settings;
create policy "anyone reads settings" on public.settings for select using (true);
drop policy if exists "admin updates settings" on public.settings;
create policy "admin updates settings" on public.settings
  for update using (public.is_admin()) with check (public.is_admin());

-- 4. 新品通知訂閱（客人只能新增自己的 email，看不到名單；只有管理員能看和刪）
create table if not exists public.subscribers (
  id bigint generated always as identity primary key,
  email text not null unique check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  name text check (char_length(name) <= 30),
  birth_month smallint check (birth_month between 1 and 12),
  consent_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
alter table public.subscribers add column if not exists name text;
alter table public.subscribers add column if not exists birth_month smallint;
alter table public.subscribers add column if not exists consent_at timestamptz not null default now();
alter table public.subscribers enable row level security;
drop policy if exists "anyone subscribes" on public.subscribers;
create policy "anyone subscribes" on public.subscribers for insert with check (true);
drop policy if exists "admin reads subscribers" on public.subscribers;
create policy "admin reads subscribers" on public.subscribers for select using (public.is_admin());
drop policy if exists "admin deletes subscribers" on public.subscribers;
create policy "admin deletes subscribers" on public.subscribers for delete using (public.is_admin());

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

-- 5. 照片空間（公開讀取，只有管理員能上傳和刪除）
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 5242880, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;
drop policy if exists "admin uploads media" on storage.objects;
create policy "admin uploads media" on storage.objects
  for insert with check (bucket_id = 'media' and public.is_admin());
drop policy if exists "admin updates media" on storage.objects;
create policy "admin updates media" on storage.objects
  for update using (bucket_id = 'media' and public.is_admin());
drop policy if exists "admin deletes media" on storage.objects;
create policy "admin deletes media" on storage.objects
  for delete using (bucket_id = 'media' and public.is_admin());

-- 5b. 權限（明確給好，網站和後台才讀寫得到；實際能做什麼仍由上面的規則把關）
grant usage on schema public to anon, authenticated;
grant select on public.settings to anon, authenticated;
grant update on public.settings to authenticated;
grant select, insert, update, delete on public.products to authenticated;
grant select on public.admins to authenticated;
grant insert on public.subscribers to anon, authenticated;
grant select, delete on public.subscribers to authenticated;

-- 6. 建好後台帳號後（Authentication → Users → Add user），把下面的 email 改成你的，再單獨跑這一行：
-- insert into public.admins (user_id) select id from auth.users where email = '你的email@gmail.com';
