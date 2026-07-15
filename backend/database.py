import sqlite3
import os

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# DMAARK_DATA_DIR lets you point the DB at a mounted persistent disk in
# production (Render/Railway). Defaults to the local ./data folder so nothing
# changes for local development.
DATA_DIR = os.environ.get("DMAARK_DATA_DIR", os.path.join(BASE_DIR, "data"))
DB_PATH = os.path.join(DATA_DIR, "dmaark.db")
SCHEMA_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "schema.sql")

DEFAULT_SETTINGS = {
    "agency_name": "DMAARK Outreach",
    "agency_email": "",
    "agency_website": "",
    "signature": "Best regards,\nDMAARK Outreach Team",
    "max_budget": "150",
    "negotiation_rules": "Always ask for agency/bulk pricing. Never exceed max budget. Max 3 rounds.",
    "smtp_host": "",
    "smtp_port": "587",
    "smtp_user": "",
    "smtp_password": "",
    "smtp_use_tls": "1",
    "imap_host": "",
    "imap_port": "993",
    "imap_user": "",
    "imap_password": "",
    "google_oauth_client_id": "",
    "google_oauth_client_secret": "",
    "anthropic_api_key": "",
    "theme": "dark",
}


def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db():
    os.makedirs(DATA_DIR, exist_ok=True)
    conn = get_connection()
    with open(SCHEMA_PATH, "r") as f:
        conn.executescript(f.read())
    conn.commit()

    cur = conn.cursor()
    for k, v in DEFAULT_SETTINGS.items():
        cur.execute("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)", (k, v))
    conn.commit()

    cur.execute("SELECT COUNT(*) as c FROM templates")
    if cur.fetchone()["c"] == 0:
        seed_templates(conn)

    conn.close()


def seed_templates(conn):
    templates = [
        (
            "Initial Outreach - Guest Post",
            "Outreach",
            "Quick idea for {{website}}",
            "Hi {{first_name}},\n\n"
            "I've been reading {{website}} and really liked your recent piece on {{recent_article}} "
            "- the angle on {{article_detail}} isn't something I usually see covered that well.\n\n"
            "I write for a few publications in the {{niche}} space and had an idea that could fit "
            "naturally alongside that piece: {{pitch_idea}}.\n\n"
            "Happy to send over a short outline first if that's easier than reviewing a full draft. "
            "Do you accept outside contributions on {{website}}?\n\n"
            "{{signature}}",
        ),
        (
            "Follow-up 1 (Day 3)",
            "Follow-up 1",
            "Re: Quick idea for {{website}}",
            "Hi {{first_name}},\n\n"
            "Just floating this back to the top of your inbox in case it got buried. "
            "No worries if now isn't a good time - happy to send the outline whenever works.\n\n"
            "{{signature}}",
        ),
        (
            "Follow-up 2 (Day 7)",
            "Follow-up 2",
            "Following up - {{website}}",
            "Hi {{first_name}},\n\n"
            "One more nudge on this - totally understand inboxes get busy. If a contribution isn't "
            "something {{website}} is doing right now, just let me know and I won't follow up again.\n\n"
            "{{signature}}",
        ),
        (
            "Final Follow-up (Day 14)",
            "Final Follow-up",
            "Last check-in - {{website}}",
            "Hi {{first_name}},\n\n"
            "I'll leave this here as my last note on this - if things open up down the road for "
            "contributions on {{website}}, feel free to reach out anytime.\n\n"
            "{{signature}}",
        ),
        (
            "Negotiation - Ask for Discount",
            "Negotiation",
            "Re: {{website}} placement",
            "Hi {{first_name}},\n\n"
            "Thanks for the quote. Would there be any flexibility on pricing? We're planning "
            "several placements this month, so if we place multiple articles, could you offer "
            "agency pricing on the set?\n\n"
            "{{signature}}",
        ),
    ]
    conn.executemany(
        "INSERT INTO templates (name, category, subject, body) VALUES (?, ?, ?, ?)",
        templates,
    )
    conn.commit()


def row_to_dict(row):
    if row is None:
        return None
    return dict(row)


def rows_to_list(rows):
    return [dict(r) for r in rows]
