create table if not exists restaurants(id text primary key,name text,city text,cuisine text,lat float8,lng float8,rating float8,open_hours text,is_open bool,price_band int);
create table if not exists dishes(id text primary key,restaurant_id text references restaurants,name text,veg_type text,jain_friendly bool,spice_level int,allergens text[],price int,prep_minutes int,rating float8);
create table if not exists users(id uuid primary key default gen_random_uuid(),email text unique,password_hash text,token_hash text unique,address text not null,lat float8,lng float8,city text,diet text,allergens text[],budget int);
create table if not exists cart_items(user_id uuid references users,dish_id text references dishes,qty int check(qty>0),primary key(user_id,dish_id));
create table if not exists confirmations(id uuid primary key default gen_random_uuid(),user_id uuid references users,cart_hash text,total int,expires_at bigint,used_at bigint);
create table if not exists orders(id uuid primary key default gen_random_uuid(),user_id uuid references users,restaurant_id text,items jsonb,total int,address text,placed_at timestamptz default now(),cancelled_at timestamptz);
create table if not exists sessions(token_hash text primary key,user_id uuid not null references users(id) on delete cascade,expires_at timestamptz not null,created_at timestamptz default now());
