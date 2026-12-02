-- 第四次更新：彈窗可以設定「隔多久再跳一次」
alter table public.settings add column if not exists popup_every_min integer;
