-- Full public schema as exported from the original project on 2026-12-07 (pg_dump --schema-only).
-- Source of truth for building a new database. Apply before any later migration.
--
-- PostgreSQL database dump
--

\restrict gxS7GeiH57z4ZR1nNTsmCHGryN2OfzDqzPG22y1uWf6qsPKdV0xWL8b65y29ST2

-- Dumped from database version 17.11
-- Dumped by pg_dump version 17.12 (Debian 17.12-1.pgdg13+1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--



--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--



--
-- Name: allocate_item_batches(text, text, text, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.allocate_item_batches(p_order_id text, p_order_item_id text, p_variant_id text, p_quantity integer) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  need int := p_quantity - coalesce((select sum(quantity) from order_item_batches where order_item_id = p_order_item_id), 0);
  b record;
  take int;
begin
  if need <= 0 then return 0; end if;
  for b in
    select id, quantity_remaining from stock_batches
     where variant_id = p_variant_id and is_active and quantity_remaining > 0
       and (best_before is null or best_before >= current_date)
     order by best_before nulls last, created_at
     for update
  loop
    exit when need <= 0;
    take := least(need, b.quantity_remaining);
    update stock_batches set quantity_remaining = quantity_remaining - take, updated_at = now() where id = b.id;
    insert into order_item_batches (id, order_id, order_item_id, batch_id, quantity)
      values ('oib_' || md5(random()::text || clock_timestamp()::text), p_order_id, p_order_item_id, b.id, take)
      on conflict (order_item_id, batch_id) do update set quantity = order_item_batches.quantity + excluded.quantity;
    need := need - take;
  end loop;
  return need;
end $$;


--
-- Name: broadcast_order_change(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.broadcast_order_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  perform realtime.send(
    jsonb_build_object('op', tg_op, 'at', now()),
    'order_changed',
    'store-orders',
    false
  );
  return null;
end $$;


--
-- Name: create_order_with_reservation(jsonb, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.create_order_with_reservation(p_order jsonb, p_items jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare it jsonb;
begin
  for it in select * from jsonb_array_elements(p_items) loop
    update product_variants
       set stock_quantity = stock_quantity - (it->>'quantity')::int, updated_at = now()
     where id = it->>'variant_id' and stock_quantity >= (it->>'quantity')::int;
    if not found then
      raise exception 'Item % became out of stock during checkout', it->>'variant_name';
    end if;
  end loop;

  insert into orders select * from jsonb_populate_record(null::orders, p_order);
  insert into order_items select * from jsonb_populate_recordset(null::order_items, p_items);
end $$;


--
-- Name: next_invoice_number(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.next_invoice_number() RETURNS bigint
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$ select nextval('invoice_number_seq') $$;


--
-- Name: pincode_coverage(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.pincode_coverage() RETURNS TABLE(state text, district text, total integer, serviceable integer)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select state, district, count(*)::int, count(*) filter (where is_serviceable)::int
  from pincodes group by state, district order by state, district
$$;


--
-- Name: release_order_batches(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.release_order_batches(p_order_id text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  update stock_batches sb set quantity_remaining = sb.quantity_remaining + x.q, updated_at = now()
    from (select batch_id, sum(quantity) q from order_item_batches where order_id = p_order_id group by batch_id) x
   where sb.id = x.batch_id;
  delete from order_item_batches where order_id = p_order_id;
end $$;


--
-- Name: restock_order(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.restock_order(p_order_id text) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  update orders set stock_restored = true, updated_at = now()
   where id = p_order_id and stock_restored = false;
  if not found then return false; end if;
  update product_variants v
     set stock_quantity = v.stock_quantity + oi.quantity, updated_at = now()
    from order_items oi
   where oi.order_id = p_order_id and v.id = oi.variant_id;
  return true;
end $$;


--
-- Name: set_item_batches(text, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_item_batches(p_order_item_id text, p_allocations jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  a jsonb;
  v_order_id text;
  v_variant text;
  v_qty int;
  v_total int := 0;
begin
  select order_id, variant_id, quantity into v_order_id, v_variant, v_qty from order_items where id = p_order_item_id for update;
  if v_order_id is null then raise exception 'Order line not found'; end if;

  -- return the current allocation
  update stock_batches sb set quantity_remaining = sb.quantity_remaining + oib.quantity, updated_at = now()
    from order_item_batches oib where oib.order_item_id = p_order_item_id and sb.id = oib.batch_id;
  delete from order_item_batches where order_item_id = p_order_item_id;

  for a in select * from jsonb_array_elements(p_allocations) loop
    continue when coalesce((a->>'quantity')::int, 0) <= 0;
    if not exists (select 1 from stock_batches where id = a->>'batch_id' and variant_id = v_variant) then
      raise exception 'Batch does not belong to this product';
    end if;
    update stock_batches set quantity_remaining = quantity_remaining - (a->>'quantity')::int, updated_at = now()
     where id = a->>'batch_id' and quantity_remaining >= (a->>'quantity')::int;
    if not found then raise exception 'Not enough units left in batch %', (select batch_code from stock_batches where id = a->>'batch_id'); end if;
    insert into order_item_batches (id, order_id, order_item_id, batch_id, quantity)
      values ('oib_' || md5(random()::text || clock_timestamp()::text), v_order_id, p_order_item_id, a->>'batch_id', (a->>'quantity')::int);
    v_total := v_total + (a->>'quantity')::int;
  end loop;
  if v_total > v_qty then raise exception 'Allocated % units but the line only has %', v_total, v_qty; end if;
end $$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: admin_users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.admin_users (
    id text NOT NULL,
    email text NOT NULL,
    password_hash text NOT NULL,
    password_salt text NOT NULL,
    role text DEFAULT 'admin'::text NOT NULL,
    name text NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    last_login_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: audit_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audit_logs (
    id text NOT NULL,
    actor_type text NOT NULL,
    actor_id text,
    action text NOT NULL,
    entity_type text NOT NULL,
    entity_id text,
    details_json jsonb,
    ip_address text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: customer_addresses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customer_addresses (
    id text NOT NULL,
    customer_id text NOT NULL,
    label text DEFAULT 'Home'::text NOT NULL,
    name text NOT NULL,
    phone text NOT NULL,
    address_line1 text NOT NULL,
    address_line2 text,
    city text NOT NULL,
    state text NOT NULL,
    postal_code text NOT NULL,
    is_default boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT customer_addresses_postal_code_check CHECK ((postal_code ~ '^[0-9]{6}$'::text))
);


--
-- Name: customers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customers (
    id text NOT NULL,
    email text NOT NULL,
    password_hash text,
    password_salt text,
    name text NOT NULL,
    phone text,
    address_line1 text,
    address_line2 text,
    city text,
    state text,
    postal_code text,
    country text DEFAULT 'India'::text NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    password_changed_at timestamp with time zone
);


--
-- Name: invoice_number_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.invoice_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: invoices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.invoices (
    id text NOT NULL,
    order_id text NOT NULL,
    invoice_number text NOT NULL,
    invoice_date date DEFAULT CURRENT_DATE NOT NULL,
    company_name text NOT NULL,
    company_address text NOT NULL,
    gstin text,
    customer_name text NOT NULL,
    customer_email text NOT NULL,
    customer_address text NOT NULL,
    subtotal_paise bigint NOT NULL,
    tax_paise bigint NOT NULL,
    shipping_paise bigint NOT NULL,
    total_paise bigint NOT NULL,
    pdf_path text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: location_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.location_requests (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    email text NOT NULL,
    phone text,
    pin_code text NOT NULL,
    comments text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT location_requests_comments_check CHECK (((comments IS NULL) OR (char_length(comments) <= 2000))),
    CONSTRAINT location_requests_email_check CHECK (((char_length(email) >= 3) AND (char_length(email) <= 200))),
    CONSTRAINT location_requests_name_check CHECK (((char_length(name) >= 1) AND (char_length(name) <= 120))),
    CONSTRAINT location_requests_phone_check CHECK (((phone IS NULL) OR (char_length(phone) <= 30))),
    CONSTRAINT location_requests_pin_code_check CHECK ((pin_code ~ '^[0-9]{6}$'::text))
);


--
-- Name: order_address_changes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.order_address_changes (
    id text NOT NULL,
    order_id text NOT NULL,
    changed_by text NOT NULL,
    old_address jsonb NOT NULL,
    new_address jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: order_item_batches; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.order_item_batches (
    id text NOT NULL,
    order_id text NOT NULL,
    order_item_id text NOT NULL,
    batch_id text NOT NULL,
    quantity integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT order_item_batches_quantity_check CHECK ((quantity > 0))
);


--
-- Name: order_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.order_items (
    id text NOT NULL,
    order_id text NOT NULL,
    product_id text NOT NULL,
    variant_id text NOT NULL,
    product_name text NOT NULL,
    variant_name text NOT NULL,
    sku text NOT NULL,
    quantity integer NOT NULL,
    unit_price_paise bigint NOT NULL,
    total_price_paise bigint NOT NULL,
    image_url text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT order_items_quantity_check CHECK ((quantity > 0)),
    CONSTRAINT order_items_total_price_paise_check CHECK ((total_price_paise >= 0)),
    CONSTRAINT order_items_unit_price_paise_check CHECK ((unit_price_paise >= 0))
);


--
-- Name: orders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.orders (
    id text NOT NULL,
    order_reference text NOT NULL,
    customer_id text,
    customer_name text NOT NULL,
    customer_email text NOT NULL,
    customer_phone text NOT NULL,
    shipping_address_line1 text NOT NULL,
    shipping_address_line2 text,
    shipping_city text NOT NULL,
    shipping_state text NOT NULL,
    shipping_postal_code text NOT NULL,
    shipping_country text DEFAULT 'India'::text NOT NULL,
    subtotal_paise bigint NOT NULL,
    discount_paise bigint DEFAULT 0 NOT NULL,
    tax_paise bigint DEFAULT 0 NOT NULL,
    shipping_paise bigint DEFAULT 0 NOT NULL,
    total_paise bigint NOT NULL,
    currency text DEFAULT 'INR'::text NOT NULL,
    payment_status text DEFAULT 'pending'::text NOT NULL,
    fulfilment_status text DEFAULT 'pending'::text NOT NULL,
    razorpay_order_id text,
    razorpay_payment_id text,
    razorpay_signature text,
    notes text,
    tracking_carrier text,
    tracking_number text,
    cancellation_status text,
    cancellation_reason text,
    cancellation_requested_at timestamp with time zone,
    cancellation_admin_notes text,
    stock_restored boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    order_type text DEFAULT 'one_time'::text NOT NULL,
    subscription_id text,
    CONSTRAINT orders_discount_paise_check CHECK ((discount_paise >= 0)),
    CONSTRAINT orders_order_type_check CHECK ((order_type = ANY (ARRAY['one_time'::text, 'trial'::text, 'subscription'::text]))),
    CONSTRAINT orders_shipping_paise_check CHECK ((shipping_paise >= 0)),
    CONSTRAINT orders_subtotal_paise_check CHECK ((subtotal_paise >= 0)),
    CONSTRAINT orders_tax_paise_check CHECK ((tax_paise >= 0)),
    CONSTRAINT orders_total_paise_check CHECK ((total_paise >= 0))
);


--
-- Name: password_resets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.password_resets (
    token_hash text NOT NULL,
    customer_id text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    used_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: payment_attempts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.payment_attempts (
    id text NOT NULL,
    order_id text NOT NULL,
    razorpay_order_id text NOT NULL,
    razorpay_payment_id text,
    amount_paise bigint NOT NULL,
    currency text DEFAULT 'INR'::text NOT NULL,
    status text NOT NULL,
    error_code text,
    error_description text,
    raw_response_json jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: pincodes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pincodes (
    pincode text NOT NULL,
    state text NOT NULL,
    district text NOT NULL,
    office_names text,
    is_serviceable boolean DEFAULT false NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT pincodes_pincode_check CHECK ((pincode ~ '^[0-9]{6}$'::text))
);


--
-- Name: product_variants; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_variants (
    id text NOT NULL,
    product_id text NOT NULL,
    name text NOT NULL,
    sku text NOT NULL,
    pack_size integer DEFAULT 6 NOT NULL,
    price_paise bigint NOT NULL,
    compare_at_price_paise bigint,
    stock_quantity integer DEFAULT 0 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT product_variants_check CHECK ((compare_at_price_paise >= price_paise)),
    CONSTRAINT product_variants_price_paise_check CHECK ((price_paise > 0)),
    CONSTRAINT product_variants_stock_quantity_check CHECK ((stock_quantity >= 0))
);


--
-- Name: products; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.products (
    id text NOT NULL,
    name text NOT NULL,
    slug text NOT NULL,
    tagline text,
    description text NOT NULL,
    flavor text NOT NULL,
    category text DEFAULT 'Gut Shot'::text NOT NULL,
    image_url text NOT NULL,
    gallery_json jsonb DEFAULT '[]'::jsonb,
    ingredients text NOT NULL,
    nutrition_json jsonb DEFAULT '{}'::jsonb,
    usage_instructions text NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    is_verified_price boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: refunds; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.refunds (
    id text NOT NULL,
    order_id text NOT NULL,
    razorpay_refund_id text,
    razorpay_payment_id text,
    amount_paise bigint NOT NULL,
    currency text DEFAULT 'INR'::text NOT NULL,
    reason text,
    status text DEFAULT 'processed'::text NOT NULL,
    restocked boolean DEFAULT true NOT NULL,
    initiated_by text NOT NULL,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: stock_batches; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stock_batches (
    id text NOT NULL,
    variant_id text NOT NULL,
    batch_code text NOT NULL,
    manufactured_on date,
    best_before date,
    quantity_received integer NOT NULL,
    quantity_remaining integer NOT NULL,
    notes text,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT stock_batches_quantity_received_check CHECK ((quantity_received >= 0)),
    CONSTRAINT stock_batches_quantity_remaining_check CHECK ((quantity_remaining >= 0))
);


--
-- Name: subscription_plans; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.subscription_plans (
    id text NOT NULL,
    name text NOT NULL,
    description text,
    interval_weeks integer NOT NULL,
    variant_id text NOT NULL,
    packs_per_cycle integer NOT NULL,
    price_paise integer NOT NULL,
    shipping_paise integer DEFAULT 0 NOT NULL,
    total_cycles integer DEFAULT 52 NOT NULL,
    razorpay_plan_id text,
    razorpay_plan_amount_paise integer,
    is_active boolean DEFAULT true NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT subscription_plans_interval_weeks_check CHECK ((interval_weeks > 0)),
    CONSTRAINT subscription_plans_packs_per_cycle_check CHECK ((packs_per_cycle > 0)),
    CONSTRAINT subscription_plans_price_paise_check CHECK ((price_paise > 0)),
    CONSTRAINT subscription_plans_shipping_paise_check CHECK ((shipping_paise >= 0))
);


--
-- Name: subscriptions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.subscriptions (
    id text NOT NULL,
    customer_id text NOT NULL,
    plan_id text NOT NULL,
    razorpay_subscription_id text,
    status text DEFAULT 'created'::text NOT NULL,
    customer_name text NOT NULL,
    customer_email text NOT NULL,
    customer_phone text NOT NULL,
    shipping_address_line1 text NOT NULL,
    shipping_address_line2 text,
    shipping_city text NOT NULL,
    shipping_state text NOT NULL,
    shipping_postal_code text NOT NULL,
    shipping_country text DEFAULT 'India'::text NOT NULL,
    paid_count integer DEFAULT 0 NOT NULL,
    current_start timestamp with time zone,
    current_end timestamp with time zone,
    next_charge_at timestamp with time zone,
    last_payment_failed_at timestamp with time zone,
    last_failure_reason text,
    cancel_at_cycle_end boolean DEFAULT false NOT NULL,
    cancelled_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT subscriptions_status_check CHECK ((status = ANY (ARRAY['created'::text, 'authenticated'::text, 'active'::text, 'pending'::text, 'halted'::text, 'paused'::text, 'cancelled'::text, 'completed'::text, 'expired'::text])))
);


--
-- Name: waitlist_signups; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.waitlist_signups (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    email text NOT NULL,
    phone text NOT NULL,
    address text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT waitlist_signups_address_check CHECK (((char_length(address) >= 1) AND (char_length(address) <= 1000))),
    CONSTRAINT waitlist_signups_email_check CHECK (((char_length(email) >= 3) AND (char_length(email) <= 200))),
    CONSTRAINT waitlist_signups_name_check CHECK (((char_length(name) >= 1) AND (char_length(name) <= 120))),
    CONSTRAINT waitlist_signups_phone_check CHECK (((char_length(phone) >= 6) AND (char_length(phone) <= 30)))
);


--
-- Name: webhook_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.webhook_events (
    id text NOT NULL,
    event_type text NOT NULL,
    payload_json jsonb NOT NULL,
    status text DEFAULT 'received'::text NOT NULL,
    processed_at timestamp with time zone,
    error_message text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: admin_users admin_users_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_users
    ADD CONSTRAINT admin_users_email_key UNIQUE (email);


--
-- Name: admin_users admin_users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_users
    ADD CONSTRAINT admin_users_pkey PRIMARY KEY (id);


--
-- Name: audit_logs audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_pkey PRIMARY KEY (id);


--
-- Name: customer_addresses customer_addresses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_addresses
    ADD CONSTRAINT customer_addresses_pkey PRIMARY KEY (id);


--
-- Name: customers customers_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_email_key UNIQUE (email);


--
-- Name: customers customers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_pkey PRIMARY KEY (id);


--
-- Name: invoices invoices_invoice_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_invoice_number_key UNIQUE (invoice_number);


--
-- Name: invoices invoices_order_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_order_id_key UNIQUE (order_id);


--
-- Name: invoices invoices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_pkey PRIMARY KEY (id);


--
-- Name: location_requests location_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.location_requests
    ADD CONSTRAINT location_requests_pkey PRIMARY KEY (id);


--
-- Name: order_address_changes order_address_changes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_address_changes
    ADD CONSTRAINT order_address_changes_pkey PRIMARY KEY (id);


--
-- Name: order_item_batches order_item_batches_order_item_id_batch_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_item_batches
    ADD CONSTRAINT order_item_batches_order_item_id_batch_id_key UNIQUE (order_item_id, batch_id);


--
-- Name: order_item_batches order_item_batches_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_item_batches
    ADD CONSTRAINT order_item_batches_pkey PRIMARY KEY (id);


--
-- Name: order_items order_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_pkey PRIMARY KEY (id);


--
-- Name: orders orders_order_reference_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_order_reference_key UNIQUE (order_reference);


--
-- Name: orders orders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_pkey PRIMARY KEY (id);


--
-- Name: password_resets password_resets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.password_resets
    ADD CONSTRAINT password_resets_pkey PRIMARY KEY (token_hash);


--
-- Name: payment_attempts payment_attempts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payment_attempts
    ADD CONSTRAINT payment_attempts_pkey PRIMARY KEY (id);


--
-- Name: pincodes pincodes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pincodes
    ADD CONSTRAINT pincodes_pkey PRIMARY KEY (pincode);


--
-- Name: product_variants product_variants_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_variants
    ADD CONSTRAINT product_variants_pkey PRIMARY KEY (id);


--
-- Name: product_variants product_variants_sku_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_variants
    ADD CONSTRAINT product_variants_sku_key UNIQUE (sku);


--
-- Name: products products_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_pkey PRIMARY KEY (id);


--
-- Name: products products_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_slug_key UNIQUE (slug);


--
-- Name: refunds refunds_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refunds
    ADD CONSTRAINT refunds_pkey PRIMARY KEY (id);


--
-- Name: stock_batches stock_batches_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_batches
    ADD CONSTRAINT stock_batches_pkey PRIMARY KEY (id);


--
-- Name: stock_batches stock_batches_variant_id_batch_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_batches
    ADD CONSTRAINT stock_batches_variant_id_batch_code_key UNIQUE (variant_id, batch_code);


--
-- Name: subscription_plans subscription_plans_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscription_plans
    ADD CONSTRAINT subscription_plans_pkey PRIMARY KEY (id);


--
-- Name: subscriptions subscriptions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_pkey PRIMARY KEY (id);


--
-- Name: subscriptions subscriptions_razorpay_subscription_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_razorpay_subscription_id_key UNIQUE (razorpay_subscription_id);


--
-- Name: waitlist_signups waitlist_signups_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.waitlist_signups
    ADD CONSTRAINT waitlist_signups_pkey PRIMARY KEY (id);


--
-- Name: webhook_events webhook_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.webhook_events
    ADD CONSTRAINT webhook_events_pkey PRIMARY KEY (id);


--
-- Name: customer_addresses_customer_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX customer_addresses_customer_idx ON public.customer_addresses USING btree (customer_id);


--
-- Name: customer_addresses_one_default; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX customer_addresses_one_default ON public.customer_addresses USING btree (customer_id) WHERE is_default;


--
-- Name: idx_customers_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_customers_email ON public.customers USING btree (email);


--
-- Name: idx_customers_phone; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_customers_phone ON public.customers USING btree (phone);


--
-- Name: idx_order_items_order; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_order_items_order ON public.order_items USING btree (order_id);


--
-- Name: idx_orders_customer; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_orders_customer ON public.orders USING btree (customer_id);


--
-- Name: idx_orders_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_orders_email ON public.orders USING btree (customer_email);


--
-- Name: idx_orders_payment_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_orders_payment_status ON public.orders USING btree (payment_status);


--
-- Name: idx_orders_ref; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_orders_ref ON public.orders USING btree (order_reference);


--
-- Name: idx_orders_rp_order; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_orders_rp_order ON public.orders USING btree (razorpay_order_id);


--
-- Name: idx_product_variants_product_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_product_variants_product_id ON public.product_variants USING btree (product_id);


--
-- Name: idx_products_slug; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_products_slug ON public.products USING btree (slug);


--
-- Name: idx_refunds_order; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_refunds_order ON public.refunds USING btree (order_id);


--
-- Name: idx_webhook_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_webhook_status ON public.webhook_events USING btree (status);


--
-- Name: order_address_changes_order_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX order_address_changes_order_idx ON public.order_address_changes USING btree (order_id);


--
-- Name: order_item_batches_order_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX order_item_batches_order_idx ON public.order_item_batches USING btree (order_id);


--
-- Name: orders_razorpay_payment_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX orders_razorpay_payment_id_key ON public.orders USING btree (razorpay_payment_id) WHERE (razorpay_payment_id IS NOT NULL);


--
-- Name: orders_subscription_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX orders_subscription_idx ON public.orders USING btree (subscription_id);


--
-- Name: password_resets_customer_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX password_resets_customer_idx ON public.password_resets USING btree (customer_id);


--
-- Name: pincodes_serviceable_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX pincodes_serviceable_idx ON public.pincodes USING btree (is_serviceable) WHERE is_serviceable;


--
-- Name: pincodes_state_district_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX pincodes_state_district_idx ON public.pincodes USING btree (state, district);


--
-- Name: stock_batches_variant_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX stock_batches_variant_idx ON public.stock_batches USING btree (variant_id, best_before);


--
-- Name: subscriptions_customer_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX subscriptions_customer_idx ON public.subscriptions USING btree (customer_id);


--
-- Name: subscriptions_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX subscriptions_status_idx ON public.subscriptions USING btree (status);


--
-- Name: waitlist_signups_email_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX waitlist_signups_email_key ON public.waitlist_signups USING btree (lower(email));


--
-- Name: orders orders_broadcast_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER orders_broadcast_change AFTER INSERT OR DELETE OR UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.broadcast_order_change();


--
-- Name: customer_addresses customer_addresses_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_addresses
    ADD CONSTRAINT customer_addresses_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: invoices invoices_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;


--
-- Name: order_address_changes order_address_changes_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_address_changes
    ADD CONSTRAINT order_address_changes_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;


--
-- Name: order_item_batches order_item_batches_batch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_item_batches
    ADD CONSTRAINT order_item_batches_batch_id_fkey FOREIGN KEY (batch_id) REFERENCES public.stock_batches(id);


--
-- Name: order_item_batches order_item_batches_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_item_batches
    ADD CONSTRAINT order_item_batches_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;


--
-- Name: order_item_batches order_item_batches_order_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_item_batches
    ADD CONSTRAINT order_item_batches_order_item_id_fkey FOREIGN KEY (order_item_id) REFERENCES public.order_items(id) ON DELETE CASCADE;


--
-- Name: order_items order_items_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;


--
-- Name: orders orders_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id);


--
-- Name: orders orders_subscription_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_subscription_id_fkey FOREIGN KEY (subscription_id) REFERENCES public.subscriptions(id);


--
-- Name: password_resets password_resets_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.password_resets
    ADD CONSTRAINT password_resets_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: payment_attempts payment_attempts_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payment_attempts
    ADD CONSTRAINT payment_attempts_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;


--
-- Name: product_variants product_variants_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_variants
    ADD CONSTRAINT product_variants_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: refunds refunds_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refunds
    ADD CONSTRAINT refunds_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;


--
-- Name: stock_batches stock_batches_variant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_batches
    ADD CONSTRAINT stock_batches_variant_id_fkey FOREIGN KEY (variant_id) REFERENCES public.product_variants(id);


--
-- Name: subscription_plans subscription_plans_variant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscription_plans
    ADD CONSTRAINT subscription_plans_variant_id_fkey FOREIGN KEY (variant_id) REFERENCES public.product_variants(id);


--
-- Name: subscriptions subscriptions_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id);


--
-- Name: subscriptions subscriptions_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.subscription_plans(id);


--
-- Name: admin_users; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

--
-- Name: audit_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: customer_addresses; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;

--
-- Name: customers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;

--
-- Name: invoices; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;

--
-- Name: location_requests; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.location_requests ENABLE ROW LEVEL SECURITY;

--
-- Name: order_address_changes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.order_address_changes ENABLE ROW LEVEL SECURITY;

--
-- Name: order_item_batches; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.order_item_batches ENABLE ROW LEVEL SECURITY;

--
-- Name: order_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

--
-- Name: orders; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

--
-- Name: password_resets; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.password_resets ENABLE ROW LEVEL SECURITY;

--
-- Name: payment_attempts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.payment_attempts ENABLE ROW LEVEL SECURITY;

--
-- Name: pincodes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.pincodes ENABLE ROW LEVEL SECURITY;

--
-- Name: product_variants; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;

--
-- Name: products; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

--
-- Name: refunds; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;

--
-- Name: stock_batches; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.stock_batches ENABLE ROW LEVEL SECURITY;

--
-- Name: subscription_plans; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;

--
-- Name: subscriptions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

--
-- Name: waitlist_signups; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.waitlist_signups ENABLE ROW LEVEL SECURITY;

--
-- Name: webhook_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;

--
-- Name: SCHEMA public; Type: ACL; Schema: -; Owner: -
--

GRANT USAGE ON SCHEMA public TO postgres;
GRANT USAGE ON SCHEMA public TO anon;
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA public TO service_role;


--
-- Name: FUNCTION allocate_item_batches(p_order_id text, p_order_item_id text, p_variant_id text, p_quantity integer); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.allocate_item_batches(p_order_id text, p_order_item_id text, p_variant_id text, p_quantity integer) TO service_role;


--
-- Name: FUNCTION broadcast_order_change(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.broadcast_order_change() FROM PUBLIC;
GRANT ALL ON FUNCTION public.broadcast_order_change() TO service_role;


--
-- Name: FUNCTION create_order_with_reservation(p_order jsonb, p_items jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.create_order_with_reservation(p_order jsonb, p_items jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.create_order_with_reservation(p_order jsonb, p_items jsonb) TO service_role;


--
-- Name: FUNCTION next_invoice_number(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.next_invoice_number() FROM PUBLIC;
GRANT ALL ON FUNCTION public.next_invoice_number() TO service_role;


--
-- Name: FUNCTION pincode_coverage(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.pincode_coverage() TO service_role;


--
-- Name: FUNCTION release_order_batches(p_order_id text); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.release_order_batches(p_order_id text) TO service_role;


--
-- Name: FUNCTION restock_order(p_order_id text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.restock_order(p_order_id text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.restock_order(p_order_id text) TO service_role;


--
-- Name: FUNCTION set_item_batches(p_order_item_id text, p_allocations jsonb); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.set_item_batches(p_order_item_id text, p_allocations jsonb) TO service_role;


--
-- Name: TABLE admin_users; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.admin_users TO anon;
GRANT ALL ON TABLE public.admin_users TO authenticated;
GRANT ALL ON TABLE public.admin_users TO service_role;


--
-- Name: TABLE audit_logs; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.audit_logs TO anon;
GRANT ALL ON TABLE public.audit_logs TO authenticated;
GRANT ALL ON TABLE public.audit_logs TO service_role;


--
-- Name: TABLE customer_addresses; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.customer_addresses TO service_role;


--
-- Name: TABLE customers; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.customers TO anon;
GRANT ALL ON TABLE public.customers TO authenticated;
GRANT ALL ON TABLE public.customers TO service_role;


--
-- Name: SEQUENCE invoice_number_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.invoice_number_seq TO anon;
GRANT ALL ON SEQUENCE public.invoice_number_seq TO authenticated;
GRANT ALL ON SEQUENCE public.invoice_number_seq TO service_role;


--
-- Name: TABLE invoices; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.invoices TO anon;
GRANT ALL ON TABLE public.invoices TO authenticated;
GRANT ALL ON TABLE public.invoices TO service_role;


--
-- Name: TABLE location_requests; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.location_requests TO service_role;


--
-- Name: TABLE order_address_changes; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.order_address_changes TO service_role;


--
-- Name: TABLE order_item_batches; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.order_item_batches TO service_role;


--
-- Name: TABLE order_items; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.order_items TO anon;
GRANT ALL ON TABLE public.order_items TO authenticated;
GRANT ALL ON TABLE public.order_items TO service_role;


--
-- Name: TABLE orders; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.orders TO anon;
GRANT ALL ON TABLE public.orders TO authenticated;
GRANT ALL ON TABLE public.orders TO service_role;


--
-- Name: TABLE password_resets; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.password_resets TO anon;
GRANT ALL ON TABLE public.password_resets TO authenticated;
GRANT ALL ON TABLE public.password_resets TO service_role;


--
-- Name: TABLE payment_attempts; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.payment_attempts TO anon;
GRANT ALL ON TABLE public.payment_attempts TO authenticated;
GRANT ALL ON TABLE public.payment_attempts TO service_role;


--
-- Name: TABLE pincodes; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.pincodes TO service_role;


--
-- Name: TABLE product_variants; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.product_variants TO anon;
GRANT ALL ON TABLE public.product_variants TO authenticated;
GRANT ALL ON TABLE public.product_variants TO service_role;


--
-- Name: TABLE products; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.products TO anon;
GRANT ALL ON TABLE public.products TO authenticated;
GRANT ALL ON TABLE public.products TO service_role;


--
-- Name: TABLE refunds; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.refunds TO anon;
GRANT ALL ON TABLE public.refunds TO authenticated;
GRANT ALL ON TABLE public.refunds TO service_role;


--
-- Name: TABLE stock_batches; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.stock_batches TO service_role;


--
-- Name: TABLE subscription_plans; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.subscription_plans TO service_role;


--
-- Name: TABLE subscriptions; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.subscriptions TO service_role;


--
-- Name: TABLE waitlist_signups; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.waitlist_signups TO service_role;


--
-- Name: TABLE webhook_events; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.webhook_events TO anon;
GRANT ALL ON TABLE public.webhook_events TO authenticated;
GRANT ALL ON TABLE public.webhook_events TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: -
--



--
-- Name: DEFAULT PRIVILEGES FOR FUNCTIONS; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR FUNCTIONS; Type: DEFAULT ACL; Schema: public; Owner: -
--



--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: -
--



--
-- PostgreSQL database dump complete
--

\unrestrict gxS7GeiH57z4ZR1nNTsmCHGryN2OfzDqzPG22y1uWf6qsPKdV0xWL8b65y29ST2

revoke references, trigger, truncate on public.customer_addresses, public.location_requests, public.order_address_changes, public.order_item_batches, public.pincodes, public.stock_batches, public.subscription_plans, public.subscriptions, public.waitlist_signups from anon, authenticated;
