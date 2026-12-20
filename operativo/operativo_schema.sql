CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name TEXT NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin','nancy','planchado','sin_acceso')),
    overrides TEXT NOT NULL DEFAULT '{}',
    notices INTEGER NOT NULL DEFAULT 1 CHECK (notices IN (0,1)),
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    csrf TEXT NOT NULL,
    expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS clients (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    name_normalized TEXT NOT NULL,
    phone TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    source TEXT NOT NULL DEFAULT 'NC OPERATIVO',
    created_by INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS clients_phone ON clients(phone);
CREATE TABLE IF NOT EXISTS locations (
    id INTEGER PRIMARY KEY,
    code TEXT NOT NULL UNIQUE COLLATE NOCASE,
    label TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('pending','ready','other')),
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS catalog (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id INTEGER NOT NULL REFERENCES clients(id),
    created_by INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    due_at TEXT NOT NULL,
    due_local TEXT NOT NULL,
    total_minor INTEGER NOT NULL CHECK (total_minor > 0),
    state TEXT NOT NULL CHECK (state IN ('pending','work','ironing','review','ready','delivered','cancelled')),
    version INTEGER NOT NULL DEFAULT 1,
    notes TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT 'NC OPERATIVO',
    request_key TEXT NOT NULL UNIQUE,
    request_hash TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS orders_due ON orders(state, due_at);
CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES orders(id),
    catalog_id INTEGER REFERENCES catalog(id),
    description TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_minor INTEGER NOT NULL CHECK (unit_minor >= 0),
    notes TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS garments (
    id INTEGER PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES orders(id),
    label TEXT NOT NULL,
    location_id INTEGER REFERENCES locations(id),
    delivered_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS service_units (
    id INTEGER PRIMARY KEY,
    item_id INTEGER NOT NULL REFERENCES order_items(id),
    garment_id INTEGER REFERENCES garments(id),
    assigned_to INTEGER REFERENCES users(id),
    started_at TEXT,
    completed_at TEXT,
    completed_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS units_assignment ON service_units(assigned_to);
CREATE TABLE IF NOT EXISTS movements (
    id INTEGER PRIMARY KEY,
    garment_id INTEGER NOT NULL REFERENCES garments(id),
    from_id INTEGER REFERENCES locations(id),
    to_id INTEGER REFERENCES locations(id),
    event TEXT NOT NULL CHECK (event IN ('receive','move','deliver')),
    occurred_at TEXT NOT NULL,
    actor_id INTEGER NOT NULL REFERENCES users(id),
    reason TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES orders(id),
    amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
    method TEXT NOT NULL CHECK (method IN ('cash','transfer')),
    kind TEXT NOT NULL CHECK (kind IN ('complete','advance','partial','settlement')),
    received_at TEXT NOT NULL,
    received_by INTEGER NOT NULL REFERENCES users(id),
    reference TEXT NOT NULL DEFAULT '',
    reversed_at TEXT,
    reversed_by INTEGER REFERENCES users(id),
    reverse_reason TEXT,
    request_key TEXT NOT NULL UNIQUE,
    request_hash TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS payments_received ON payments(received_at);
CREATE TABLE IF NOT EXISTS deliveries (
    order_id INTEGER PRIMARY KEY REFERENCES orders(id),
    delivered_at TEXT NOT NULL,
    actor_id INTEGER NOT NULL REFERENCES users(id),
    override_reason TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tickets (
    id TEXT PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES orders(id),
    version INTEGER NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('order','payment')),
    issued_at TEXT NOT NULL,
    issued_by INTEGER NOT NULL REFERENCES users(id),
    snapshot TEXT NOT NULL,
    UNIQUE (order_id, version)
);
CREATE TABLE IF NOT EXISTS notices (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    order_id INTEGER NOT NULL REFERENCES orders(id),
    kind TEXT NOT NULL CHECK (kind IN ('late','today','tomorrow')),
    due_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    read_at TEXT,
    resolved_at TEXT,
    UNIQUE(user_id, order_id, kind, due_at)
);
CREATE TABLE IF NOT EXISTS cash_closures (
    business_day TEXT PRIMARY KEY,
    actor_id INTEGER NOT NULL REFERENCES users(id),
    expected_minor INTEGER NOT NULL,
    counted_minor INTEGER NOT NULL,
    transfer_minor INTEGER NOT NULL,
    notes TEXT NOT NULL,
    closed_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY,
    category TEXT NOT NULL,
    expense_date TEXT NOT NULL,
    amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
    created_by INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL,
    request_key TEXT NOT NULL UNIQUE,
    request_hash TEXT NOT NULL,
    -- Libro único de egresos (versión 5). Lo pagado con efectivo de la caja va solo en el corte.
    method TEXT NOT NULL DEFAULT 'unspecified' CHECK(method IN ('transfer','card','external_cash','unspecified')),
    concept TEXT NOT NULL DEFAULT '',
    reversed_at TEXT,
    reversed_by INTEGER REFERENCES users(id),
    reverse_reason TEXT
);
CREATE INDEX IF NOT EXISTS expenses_date ON expenses(expense_date);
CREATE TABLE IF NOT EXISTS audit (
    id INTEGER PRIMARY KEY,
    actor_id INTEGER NOT NULL REFERENCES users(id),
    occurred_at TEXT NOT NULL,
    entity TEXT NOT NULL,
    entity_id INTEGER NOT NULL,
    action TEXT NOT NULL,
    detail TEXT NOT NULL
);

-- Corte ciego: cada envío es una fotografía independiente e inalterada.
CREATE TABLE IF NOT EXISTS cash_days (
    business_day TEXT PRIMARY KEY,
    opening_minor INTEGER NOT NULL DEFAULT 0 CHECK(opening_minor>=0),
    withdrawals_minor INTEGER NOT NULL DEFAULT 0 CHECK(withdrawals_minor>=0),
    configured_by INTEGER REFERENCES users(id),
    approved_attempt INTEGER REFERENCES cash_attempts(id),
    approved_by INTEGER REFERENCES users(id),
    approved_at TEXT,
    approval_reason TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS cash_attempts (
    id INTEGER PRIMARY KEY,
    business_day TEXT NOT NULL REFERENCES cash_days(business_day),
    actor_id INTEGER NOT NULL REFERENCES users(id),
    counted_minor INTEGER NOT NULL CHECK(counted_minor>=0),
    expected_minor INTEGER NOT NULL,
    expenses_minor INTEGER NOT NULL CHECK(expenses_minor>=0),
    transfer_minor INTEGER NOT NULL,
    expenses TEXT NOT NULL,
    notes TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('review','mismatch')),
    sent_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS cash_attempts_day ON cash_attempts(business_day,id);

-- Avisos por WhatsApp que una persona envió a la clienta (pedido listo o saldo pendiente).
CREATE TABLE IF NOT EXISTS client_messages (
    id INTEGER PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES orders(id),
    kind TEXT NOT NULL CHECK(kind IN ('ready','balance')),
    balance_minor INTEGER NOT NULL CHECK(balance_minor>=0),
    sent_at TEXT NOT NULL,
    actor_id INTEGER NOT NULL REFERENCES users(id),
    request_key TEXT NOT NULL UNIQUE,
    request_hash TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS client_messages_order ON client_messages(order_id,sent_at);

-- Precio sugerido vigente; los pedidos conservan su propio unit_minor.
CREATE TABLE IF NOT EXISTS catalog_prices (
    catalog_id INTEGER PRIMARY KEY REFERENCES catalog(id),
    unit_minor INTEGER NOT NULL CHECK(unit_minor>=0)
);

-- Presupuestos mensuales administrativos, separados de los movimientos reales.
CREATE TABLE IF NOT EXISTS monthly_budgets (
    month TEXT PRIMARY KEY,
    sales_minor INTEGER NOT NULL CHECK(sales_minor>=0),
    cash_expenses_minor INTEGER NOT NULL CHECK(cash_expenses_minor>=0),
    book_categories TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    actor_id INTEGER NOT NULL REFERENCES users(id),
    version INTEGER NOT NULL CHECK(version>=1)
);

-- Encuesta a clientas nuevas: una por clienta, contestada o declinada en su primer pedido.
CREATE TABLE IF NOT EXISTS client_surveys (
    client_id INTEGER PRIMARY KEY REFERENCES clients(id),
    order_id INTEGER NOT NULL REFERENCES orders(id),
    status TEXT NOT NULL CHECK(status IN ('answered','declined')),
    channel TEXT CHECK(channel IN ('facebook','instagram','google','referral','walk_in','other')),
    reason TEXT CHECK(reason IN ('proximity','price','quality','speed','other')),
    promotions INTEGER CHECK(promotions IN (0,1)),
    actor_id INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL,
    request_key TEXT NOT NULL UNIQUE,
    request_hash TEXT NOT NULL,
    CHECK((status='declined' AND channel IS NULL AND reason IS NULL AND promotions IS NULL) OR
          (status='answered' AND channel IS NOT NULL AND reason IS NOT NULL AND promotions IS NOT NULL))
);

-- Ajustes sencillos del taller (por ahora, solo el enlace para reseñas en Google).
CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY CHECK(key IN ('google_review_url')),
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    actor_id INTEGER NOT NULL REFERENCES users(id)
);

-- Reseñas pedidas por WhatsApp: una por clienta, después de una entrega.
CREATE TABLE IF NOT EXISTS review_requests (
    order_id INTEGER PRIMARY KEY REFERENCES orders(id),
    sent_at TEXT NOT NULL,
    actor_id INTEGER NOT NULL REFERENCES users(id),
    request_key TEXT NOT NULL UNIQUE,
    request_hash TEXT NOT NULL
);

-- Índices para que las pantallas no recorran toda la base al crecer.
CREATE INDEX IF NOT EXISTS payments_order ON payments(order_id);
CREATE INDEX IF NOT EXISTS order_items_order ON order_items(order_id);
CREATE INDEX IF NOT EXISTS garments_order ON garments(order_id);
CREATE INDEX IF NOT EXISTS service_units_item ON service_units(item_id);
CREATE INDEX IF NOT EXISTS orders_created ON orders(created_at);
CREATE INDEX IF NOT EXISTS orders_client ON orders(client_id);
CREATE INDEX IF NOT EXISTS audit_entity ON audit(entity, action, entity_id);
CREATE INDEX IF NOT EXISTS payments_reversed ON payments(reversed_at) WHERE reversed_at IS NOT NULL;
