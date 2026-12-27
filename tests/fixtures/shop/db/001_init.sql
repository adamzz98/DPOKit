-- Users of the shop
CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY,
  full_name text NOT NULL,
  email text UNIQUE,
  phone varchar(20),
  password_hash text,
  date_of_birth date,
  religion text,
  created_at timestamptz DEFAULT now(),
  CONSTRAINT users_email_check CHECK (email <> '')
);

CREATE TABLE products (
  id serial PRIMARY KEY,
  name text NOT NULL,
  price numeric(10, 2)
);

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS national_id text;
ALTER TABLE products ADD CONSTRAINT products_price_check CHECK (price >= 0);
