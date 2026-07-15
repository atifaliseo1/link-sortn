import smtplib
import imaplib
import email as email_lib
from email.mime.text import MIMEText
from email.header import decode_header
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from database import get_connection, rows_to_list, row_to_dict

router = APIRouter(prefix="/api/emails", tags=["emails"])


class EmailIn(BaseModel):
    prospect_id: Optional[int] = None
    contact_id: Optional[int] = None
    direction: str = "outbound"
    folder: str = "drafts"
    subject: str = ""
    body: str = ""
    to_email: str = ""
    from_email: str = ""
    status: str = "draft"
    thread_id: str = ""
    sequence_step: str = ""
    scheduled_at: Optional[str] = None


def get_setting(conn, key, default=""):
    row = conn.execute("SELECT value FROM settings WHERE key = ?", (key,)).fetchone()
    return row["value"] if row else default


@router.get("")
def list_emails(folder: Optional[str] = None, prospect_id: Optional[int] = None, search: Optional[str] = None):
    conn = get_connection()
    query = "SELECT * FROM emails WHERE 1=1"
    params = []
    if folder:
        query += " AND folder = ?"
        params.append(folder)
    if prospect_id:
        query += " AND prospect_id = ?"
        params.append(prospect_id)
    if search:
        query += " AND (subject LIKE ? OR body LIKE ? OR to_email LIKE ?)"
        like = f"%{search}%"
        params += [like, like, like]
    query += " ORDER BY created_at DESC"
    rows = conn.execute(query, params).fetchall()
    conn.close()
    return rows_to_list(rows)


@router.get("/thread/{prospect_id}")
def get_thread(prospect_id: int):
    """Full conversation timeline for a prospect, ordered chronologically."""
    conn = get_connection()
    rows = conn.execute(
        "SELECT * FROM emails WHERE prospect_id = ? ORDER BY created_at ASC", (prospect_id,)
    ).fetchall()
    conn.close()
    return rows_to_list(rows)


@router.post("")
def create_email(e: EmailIn):
    conn = get_connection()
    cur = conn.execute(
        """INSERT INTO emails (prospect_id, contact_id, direction, folder, subject, body,
        to_email, from_email, status, thread_id, sequence_step, scheduled_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
        (e.prospect_id, e.contact_id, e.direction, e.folder, e.subject, e.body,
         e.to_email, e.from_email, e.status, e.thread_id, e.sequence_step, e.scheduled_at),
    )
    email_id = cur.lastrowid
    if e.prospect_id:
        conn.execute(
            "INSERT INTO activity_log (prospect_id, type, description) VALUES (?, 'note', ?)",
            (e.prospect_id, f"Email drafted: {e.subject}"),
        )
    conn.commit()
    conn.close()
    return {"id": email_id, "message": "Email created"}


@router.put("/{email_id}")
def update_email(email_id: int, e: EmailIn):
    conn = get_connection()
    existing = conn.execute("SELECT id FROM emails WHERE id = ?", (email_id,)).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Email not found")
    conn.execute(
        """UPDATE emails SET prospect_id=?, contact_id=?, direction=?, folder=?, subject=?, body=?,
        to_email=?, from_email=?, status=?, thread_id=?, sequence_step=?, scheduled_at=? WHERE id=?""",
        (e.prospect_id, e.contact_id, e.direction, e.folder, e.subject, e.body,
         e.to_email, e.from_email, e.status, e.thread_id, e.sequence_step, e.scheduled_at, email_id),
    )
    conn.commit()
    conn.close()
    return {"message": "Email updated"}


@router.delete("/{email_id}")
def delete_email(email_id: int):
    conn = get_connection()
    existing = conn.execute("SELECT id FROM emails WHERE id = ?", (email_id,)).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Email not found")
    conn.execute("DELETE FROM emails WHERE id = ?", (email_id,))
    conn.commit()
    conn.close()
    return {"message": "Email deleted"}


@router.post("/{email_id}/send")
def send_email(email_id: int):
    """Send a draft/scheduled email via the SMTP server configured in Settings."""
    conn = get_connection()
    row = conn.execute("SELECT * FROM emails WHERE id = ?", (email_id,)).fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Email not found")

    smtp_host = get_setting(conn, "smtp_host")
    smtp_port = int(get_setting(conn, "smtp_port", "587") or 587)
    smtp_user = get_setting(conn, "smtp_user")
    smtp_password = get_setting(conn, "smtp_password")
    smtp_use_tls = get_setting(conn, "smtp_use_tls", "1") == "1"
    agency_email = get_setting(conn, "agency_email")

    if not smtp_host or not smtp_user or not smtp_password:
        conn.close()
        raise HTTPException(
            status_code=400,
            detail="SMTP is not configured. Add your SMTP host, username and password in Settings first.",
        )
    if not row["to_email"]:
        conn.close()
        raise HTTPException(status_code=400, detail="This email has no recipient address.")

    msg = MIMEText(row["body"], "plain")
    msg["Subject"] = row["subject"]
    msg["From"] = row["from_email"] or agency_email or smtp_user
    msg["To"] = row["to_email"]

    try:
        server = smtplib.SMTP(smtp_host, smtp_port, timeout=20)
        if smtp_use_tls:
            server.starttls()
        server.login(smtp_user, smtp_password)
        server.sendmail(msg["From"], [row["to_email"]], msg.as_string())
        server.quit()
    except Exception as exc:
        conn.execute("UPDATE emails SET status='failed' WHERE id=?", (email_id,))
        conn.commit()
        conn.close()
        raise HTTPException(status_code=502, detail=f"Failed to send email: {exc}")

    conn.execute(
        "UPDATE emails SET status='sent', folder='sent', sent_at=datetime('now') WHERE id=?",
        (email_id,),
    )
    if row["prospect_id"]:
        conn.execute(
            "INSERT INTO activity_log (prospect_id, type, description) VALUES (?, 'email_sent', ?)",
            (row["prospect_id"], f"Email sent: {row['subject']}"),
        )
    conn.commit()
    conn.close()
    return {"message": "Email sent"}


@router.post("/check-inbox")
def check_inbox():
    """Fetch unseen messages via IMAP (as configured in Settings) and store them as inbound emails."""
    conn = get_connection()
    imap_host = get_setting(conn, "imap_host")
    imap_port = int(get_setting(conn, "imap_port", "993") or 993)
    imap_user = get_setting(conn, "imap_user")
    imap_password = get_setting(conn, "imap_password")

    if not imap_host or not imap_user or not imap_password:
        conn.close()
        raise HTTPException(
            status_code=400,
            detail="IMAP is not configured. Add your IMAP host, username and password in Settings first.",
        )

    fetched = []
    try:
        mail = imaplib.IMAP4_SSL(imap_host, imap_port)
        mail.login(imap_user, imap_password)
        mail.select("inbox")
        status, data = mail.search(None, "UNSEEN")
        ids = data[0].split() if data and data[0] else []
        for msg_id in ids:
            status, msg_data = mail.fetch(msg_id, "(RFC822)")
            if not msg_data or not msg_data[0]:
                continue
            raw_email = msg_data[0][1]
            msg = email_lib.message_from_bytes(raw_email)

            subject, encoding = decode_header(msg.get("Subject", ""))[0]
            if isinstance(subject, bytes):
                subject = subject.decode(encoding or "utf-8", errors="ignore")
            from_addr = msg.get("From", "")

            body = ""
            if msg.is_multipart():
                for part in msg.walk():
                    if part.get_content_type() == "text/plain":
                        payload = part.get_payload(decode=True)
                        if payload:
                            body = payload.decode(errors="ignore")
                        break
            else:
                payload = msg.get_payload(decode=True)
                if payload:
                    body = payload.decode(errors="ignore")

            prospect = conn.execute(
                "SELECT id FROM prospects WHERE email LIKE ?", (f"%{from_addr}%",)
            ).fetchone()
            prospect_id = prospect["id"] if prospect else None

            cur = conn.execute(
                """INSERT INTO emails (prospect_id, direction, folder, subject, body, to_email,
                from_email, status) VALUES (?, 'inbound', 'inbox', ?, ?, ?, ?, 'replied')""",
                (prospect_id, subject, body, imap_user, from_addr),
            )
            if prospect_id:
                conn.execute(
                    "UPDATE prospects SET status='Replied' WHERE id=? AND status IN ('Contacted','New')",
                    (prospect_id,),
                )
                conn.execute(
                    "INSERT INTO activity_log (prospect_id, type, description) VALUES (?, 'email_received', ?)",
                    (prospect_id, f"Reply received: {subject}"),
                )
            fetched.append({"id": cur.lastrowid, "subject": subject, "from": from_addr})
        mail.logout()
    except Exception as exc:
        conn.close()
        raise HTTPException(status_code=502, detail=f"Failed to check inbox: {exc}")

    conn.commit()
    conn.close()
    return {"new_messages": len(fetched), "messages": fetched}
