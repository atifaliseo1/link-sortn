from fastapi import APIRouter
from database import get_connection

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


def scalar(conn, query, params=()):
    row = conn.execute(query, params).fetchone()
    val = row[0] if row else 0
    return val if val is not None else 0


@router.get("/stats")
def get_stats():
    conn = get_connection()

    total_prospects = scalar(conn, "SELECT COUNT(*) FROM prospects")
    emails_sent = scalar(conn, "SELECT COUNT(*) FROM emails WHERE status='sent'")
    replies = scalar(conn, "SELECT COUNT(*) FROM emails WHERE direction='inbound'")

    positive_statuses = ("Accepted", "Published", "Negotiating", "Replied")
    negative_statuses = ("Rejected", "Dead")

    positive_replies = scalar(
        conn,
        f"SELECT COUNT(*) FROM prospects WHERE status IN ({','.join('?'*len(positive_statuses))})",
        positive_statuses,
    )
    negative_replies = scalar(
        conn,
        f"SELECT COUNT(*) FROM prospects WHERE status IN ({','.join('?'*len(negative_statuses))})",
        negative_statuses,
    )
    pending_replies = scalar(
        conn, "SELECT COUNT(*) FROM prospects WHERE status IN ('Contacted','New')"
    )

    followups_due = scalar(
        conn, "SELECT COUNT(*) FROM followups WHERE status='Pending' AND due_date <= date('now')"
    )

    avg_price = scalar(conn, "SELECT AVG(accepted_price) FROM negotiations WHERE accepted_price IS NOT NULL") or 0
    money_saved = scalar(conn, "SELECT SUM(savings) FROM negotiations WHERE status='Accepted'") or 0
    negotiated_savings = scalar(
        conn,
        "SELECT AVG(CASE WHEN original_price > 0 THEN (savings * 100.0 / original_price) ELSE 0 END) "
        "FROM negotiations WHERE status='Accepted'",
    ) or 0

    links_published = scalar(conn, "SELECT COUNT(*) FROM guest_posts WHERE status='Published'") + \
        scalar(conn, "SELECT COUNT(*) FROM link_insertions WHERE status='Live'")
    pending_publications = scalar(
        conn, "SELECT COUNT(*) FROM guest_posts WHERE status IN ('Pitched','Writing','Submitted')"
    ) + scalar(conn, "SELECT COUNT(*) FROM link_insertions WHERE status='Requested'")

    avg_dr = scalar(conn, "SELECT AVG(dr) FROM prospects") or 0
    avg_traffic = scalar(conn, "SELECT AVG(traffic) FROM prospects") or 0

    contacted_count = scalar(
        conn, "SELECT COUNT(*) FROM prospects WHERE status != 'New'"
    )
    accepted_count = scalar(conn, "SELECT COUNT(*) FROM prospects WHERE status IN ('Accepted','Published')")

    reply_rate = round((replies / emails_sent * 100), 1) if emails_sent else 0
    acceptance_rate = round((accepted_count / contacted_count * 100), 1) if contacted_count else 0
    success_rate = round((links_published / total_prospects * 100), 1) if total_prospects else 0

    conn.close()

    return {
        "total_prospects": total_prospects,
        "emails_sent": emails_sent,
        "replies": replies,
        "positive_replies": positive_replies,
        "negative_replies": negative_replies,
        "pending_replies": pending_replies,
        "followups_due": followups_due,
        "average_price": round(avg_price, 2),
        "money_saved": round(money_saved, 2),
        "negotiated_savings_pct": round(negotiated_savings, 1),
        "links_published": links_published,
        "pending_publications": pending_publications,
        "average_dr": round(avg_dr, 1),
        "average_traffic": round(avg_traffic, 0),
        "success_rate": success_rate,
        "reply_rate": reply_rate,
        "acceptance_rate": acceptance_rate,
    }


@router.get("/status-breakdown")
def status_breakdown():
    conn = get_connection()
    rows = conn.execute(
        "SELECT status, COUNT(*) as count FROM prospects GROUP BY status ORDER BY count DESC"
    ).fetchall()
    conn.close()
    return [dict(r) for r in rows]


@router.get("/recent-activity")
def recent_activity(limit: int = 15):
    conn = get_connection()
    rows = conn.execute(
        """SELECT a.*, p.website FROM activity_log a
        LEFT JOIN prospects p ON p.id = a.prospect_id
        ORDER BY a.created_at DESC LIMIT ?""",
        (limit,),
    ).fetchall()
    conn.close()
    return [dict(r) for r in rows]
