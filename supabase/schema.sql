-- Paytm Raksha — Supabase PostgreSQL Schema & Storage Policies
-- Run this in your Supabase SQL Editor when connecting a live Supabase project.

create extension if not exists "uuid-ossp";

-- 1. Users (extends Supabase auth.users or standalone app profile)
create table if not exists public.users (
  id uuid primary key default uuid_generate_v4(),
  auth_uid uuid unique,
  email text unique not null,
  full_name text not null,
  phone text,
  role text not null check (role in ('customer', 'merchant', 'admin')) default 'customer',
  preferred_lang text not null check (preferred_lang in ('en', 'hi', 'kn')) default 'en',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2. Shop Profiles
create table if not exists public.shop_profiles (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  shop_name text not null,
  category text not null default 'Kirana & General Store',
  city text not null default 'Mysuru',
  monthly_volume_inr numeric not null default 0,
  posp_certificate_id text,
  posp_verified boolean not null default false,
  posp_valid_until date,
  created_at timestamptz not null default now()
);

-- 3. Insurance Products
create table if not exists public.insurance_products (
  id text primary key,
  track text not null check (track in ('shop', 'family', 'moment')),
  name text not null,
  insurer_name text not null,
  summary text not null,
  base_premium_inr numeric not null,
  coverage_amount_inr numeric not null,
  waiting_period_days integer not null default 0,
  pre_existing_waiting_months integer not null default 0,
  exclusions jsonb not null default '[]'::jsonb,
  required_claim_docs jsonb not null default '[]'::jsonb,
  active boolean not null default true
);

-- 4. Policies
create table if not exists public.policies (
  id uuid primary key default uuid_generate_v4(),
  policy_number text unique not null,
  user_id uuid not null references public.users(id) on delete cascade,
  product_id text not null references public.insurance_products(id),
  track text not null check (track in ('shop', 'family', 'moment')),
  title text not null,
  insurer_name text not null,
  coverage_amount_inr numeric not null,
  premium_amount_inr numeric not null,
  status text not null check (status in ('pending_verification', 'active', 'expired', 'cancelled')) default 'active',
  partner_verification_ref text,
  issued_at timestamptz not null default now(),
  renewal_date date not null,
  metadata jsonb not null default '{}'::jsonb
);

-- 5. Inventory Records
create table if not exists public.inventory_records (
  id uuid primary key default uuid_generate_v4(),
  shop_id uuid references public.shop_profiles(id) on delete set null,
  user_id uuid not null references public.users(id) on delete cascade,
  media_filename text,
  media_type text,
  analysis_mode text not null check (analysis_mode in ('live_ai', 'simulation')) default 'simulation',
  items jsonb not null default '[]'::jsonb,
  total_valuation_inr numeric not null default 0,
  is_user_verified boolean not null default false,
  video_fingerprint text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. Transactions
create table if not exists public.transactions (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  merchant_or_title text not null,
  category text not null,
  amount_inr numeric not null,
  context_tags jsonb not null default '[]'::jsonb,
  occurred_at timestamptz not null default now()
);

-- 7. AI Recommendations
create table if not exists public.ai_recommendations (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  transaction_id uuid references public.transactions(id) on delete set null,
  decision text not null check (decision in ('offered', 'silent', 'suppressed')),
  risk_score integer not null check (risk_score >= 0 and risk_score <= 100),
  relevance_score integer not null check (relevance_score >= 0 and relevance_score <= 100),
  suggested_product_id text references public.insurance_products(id),
  explanation text not null,
  safeguard_triggered text,
  user_action text check (user_action in ('pending', 'accepted', 'dismissed', 'ignored')) default 'pending',
  created_at timestamptz not null default now()
);

-- 8. Claims
create table if not exists public.claims (
  id uuid primary key default uuid_generate_v4(),
  claim_number text unique not null,
  policy_id uuid not null references public.policies(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  incident_date date not null,
  incident_summary text not null,
  claimed_amount_inr numeric not null default 0,
  status text not null check (status in ('reported', 'documents_pending', 'under_insurer_review', 'approved', 'settled', 'rejected')) default 'reported',
  missing_documents jsonb not null default '[]'::jsonb,
  ai_guidance text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 9. Claim Documents
create table if not exists public.claim_documents (
  id uuid primary key default uuid_generate_v4(),
  claim_id uuid not null references public.claims(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  document_type text not null,
  file_name text not null,
  storage_path text not null,
  extracted_fields jsonb not null default '{}'::jsonb,
  extraction_mode text not null check (extraction_mode in ('live_ai', 'simulation', 'pdf_parser')) default 'simulation',
  uploaded_at timestamptz not null default now()
);

-- 10. Consent Records (DPDP & IRDAI Audit Trail)
create table if not exists public.consent_records (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  track text not null,
  consent_type text not null,
  exclusions_acknowledged boolean not null default false,
  data_sharing_agreed boolean not null default false,
  language text not null default 'en',
  ip_address text,
  recorded_at timestamptz not null default now()
);

-- 11. Payment Orders & Audit Logs
create table if not exists public.payment_orders (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  gateway text not null check (gateway in ('razorpay_test', 'simulation')),
  gateway_order_id text not null,
  gateway_payment_id text,
  amount_inr numeric not null,
  product_id text not null,
  status text not null check (status in ('created', 'paid', 'failed', 'verified_with_partner')) default 'created',
  failure_reason text,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default uuid_generate_v4(),
  actor_user_id uuid references public.users(id) on delete set null,
  action text not null,
  resource_type text not null,
  resource_id text,
  severity text not null check (severity in ('info', 'warning', 'alert')) default 'info',
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Row Level Security (enable on all user-scoped tables)
alter table public.users enable row level security;
alter table public.policies enable row level security;
alter table public.inventory_records enable row level security;
alter table public.transactions enable row level security;
alter table public.ai_recommendations enable row level security;
alter table public.claims enable row level security;
alter table public.claim_documents enable row level security;
alter table public.consent_records enable row level security;
alter table public.payment_orders enable row level security;

-- Create private storage bucket for policy & claim documents
insert into storage.buckets (id, name, public)
values ('raksha-documents', 'raksha-documents', false)
on conflict (id) do nothing;
