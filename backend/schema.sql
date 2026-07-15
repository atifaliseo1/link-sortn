-- DMAARK CRM Database Schema
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS prospects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    website TEXT NOT NULL,
    dr INTEGER DEFAULT 0,
    traffic INTEGER DEFAULT 0,
    authority INTEGER DEFAULT 0,
    country TEXT DEFAULT '',
    language TEXT DEFAULT 'English',
    niche TEXT DEFAULT '',
    owner TEXT DEFAULT '',
    editor TEXT DEFAULT '',
    email TEXT DEFAULT '',
    socials TEXT DEFAULT '{}',
    write_for_us INTEGER DEFAULT 0,
    sponsored INTEGER DEFAULT 0,
    guest_post INTEGER DEFAULT 0,
    status TEXT DEFAULT 'New',
    notes TEXT DEFAULT '',
    spam_score INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS contacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    prospect_id INTEGER,
    name TEXT DEFAULT '',
    position TEXT DEFAULT '',
    company TEXT DEFAULT '',
    email TEXT DEFAULT '',
    phone TEXT DEFAULT '',
    linkedin TEXT DEFAULT '',
    twitter TEXT DEFAULT '',
    facebook TEXT DEFAULT '',
    instagram TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    relationship_score INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (prospect_id) REFERENCES prospects(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS emails (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    prospect_id INTEGER,
    contact_id INTEGER,
    direction TEXT DEFAULT 'outbound',
    folder TEXT DEFAULT 'sent',
    subject TEXT DEFAULT '',
    body TEXT DEFAULT '',
    to_email TEXT DEFAULT '',
    from_email TEXT DEFAULT '',
    status TEXT DEFAULT 'draft',
    thread_id TEXT DEFAULT '',
    sequence_step TEXT DEFAULT '',
    scheduled_at TEXT,
    sent_at TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (prospect_id) REFERENCES prospects(id) ON DELETE CASCADE,
    FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS negotiations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    prospect_id INTEGER,
    original_price REAL DEFAULT 0,
    counter_offer REAL DEFAULT 0,
    current_offer REAL DEFAULT 0,
    accepted_price REAL,
    savings REAL DEFAULT 0,
    rounds INTEGER DEFAULT 0,
    max_rounds INTEGER DEFAULT 3,
    status TEXT DEFAULT 'Open',
    conversation TEXT DEFAULT '[]',
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (prospect_id) REFERENCES prospects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS followups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    prospect_id INTEGER,
    email_id INTEGER,
    due_date TEXT NOT NULL,
    type TEXT DEFAULT 'Day 3',
    status TEXT DEFAULT 'Pending',
    notes TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (prospect_id) REFERENCES prospects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS guest_posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    prospect_id INTEGER,
    title TEXT DEFAULT '',
    article_url TEXT DEFAULT '',
    anchor TEXT DEFAULT '',
    target_url TEXT DEFAULT '',
    price REAL DEFAULT 0,
    publish_date TEXT,
    status TEXT DEFAULT 'Pitched',
    invoice_status TEXT DEFAULT 'Not Sent',
    payment_status TEXT DEFAULT 'Unpaid',
    notes TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (prospect_id) REFERENCES prospects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS link_insertions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    prospect_id INTEGER,
    page_url TEXT DEFAULT '',
    anchor TEXT DEFAULT '',
    target_url TEXT DEFAULT '',
    price REAL DEFAULT 0,
    date_inserted TEXT,
    status TEXT DEFAULT 'Requested',
    notes TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (prospect_id) REFERENCES prospects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT DEFAULT 'Outreach',
    subject TEXT DEFAULT '',
    body TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS activity_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    prospect_id INTEGER,
    type TEXT DEFAULT 'note',
    description TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (prospect_id) REFERENCES prospects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_prospects_status ON prospects(status);
CREATE INDEX IF NOT EXISTS idx_prospects_website ON prospects(website);
CREATE INDEX IF NOT EXISTS idx_emails_prospect ON emails(prospect_id);
CREATE INDEX IF NOT EXISTS idx_followups_due ON followups(due_date);
CREATE INDEX IF NOT EXISTS idx_activity_prospect ON activity_log(prospect_id);
