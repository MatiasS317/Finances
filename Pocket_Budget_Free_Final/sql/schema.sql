CREATE TABLE IF NOT EXISTS plaid_items (
 item_id text PRIMARY KEY, encrypted_access_token text NOT NULL, cursor text,
 institution_name text, last_sync timestamptz, last_error text, created_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS accounts (
 account_id text PRIMARY KEY,item_id text REFERENCES plaid_items(item_id) ON DELETE CASCADE,
 name text NOT NULL, mask text, type text, subtype text, updated_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS category_budgets (
 category text PRIMARY KEY, amount_cents integer NOT NULL CHECK(amount_cents>=0)
);
CREATE TABLE IF NOT EXISTS category_rules (
 merchant_normalized text PRIMARY KEY, category text NOT NULL,
 updated_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS installment_plans (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), merchant text NOT NULL,
 total_cents integer NOT NULL CHECK(total_cents>0), months integer NOT NULL CHECK(months BETWEEN 1 AND 120),
 first_month date NOT NULL, category text NOT NULL DEFAULT 'Shopping',
 card_payment_included boolean NOT NULL DEFAULT false,
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','cancelled')),
 created_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS transactions (
 id text PRIMARY KEY, item_id text REFERENCES plaid_items(item_id) ON DELETE CASCADE,
 account_id text, date date NOT NULL, merchant text NOT NULL,
 amount_cents integer NOT NULL, pending boolean NOT NULL DEFAULT false,
 bank_category text, category text NOT NULL, category_locked boolean NOT NULL DEFAULT false,
 excluded boolean NOT NULL DEFAULT false, financed_plan_id uuid REFERENCES installment_plans(id),
 pending_transaction_id text, updated_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS transactions_date_idx ON transactions(date DESC);
CREATE INDEX IF NOT EXISTS transactions_account_idx ON transactions(account_id);
CREATE TABLE IF NOT EXISTS push_subscriptions (
 endpoint text PRIMARY KEY, body jsonb NOT NULL, created_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS daily_reports (
 date date PRIMARY KEY, data jsonb NOT NULL, created_at timestamptz DEFAULT now()
);
