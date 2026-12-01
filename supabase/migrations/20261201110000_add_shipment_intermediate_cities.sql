ALTER TABLE public.shipments
ADD COLUMN IF NOT EXISTS intermediate_cities text[] NOT NULL DEFAULT '{}';
