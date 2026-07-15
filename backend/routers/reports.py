from datetime import datetime, timedelta
from fastapi import APIRouter
from database import get_connection

router = APIRouter(prefix="/api/reports", tags=["reports"])


@router.get("/period")
def period_report(period: str = "monthly"):
    """period = 'weekly' or 'monthly'"""
    days = 7 if period == "weekly" else 30
    since = (datetime.now() - timedelta(days=days)).strftime("%Y-%m-%d")
    conn = get_connection()

    emails_sent = conn.execute(
        "SELECT COUNT(*) c FROM emails WHERE status='sent' AND sent_at >= ?", (since,)
    ).fetchone()["c"]
    replies = conn.execute(
        "SELECT COUNT(*) c FROM emails WHERE direction='inbound' AND created_at >= ?", (since,)
    ).fetchone()["c"]
    new_prospects = conn.execute(
        "SELECT COUNT(*) c FROM prospects WHERE created_at >= ?", (since,)
    ).fetchone()["c"]
    published = conn.execute(
        "SELECT COUNT(*) c FROM guest_posts WHERE status='Published' AND created_at >= ?", (since,)
    ).fetchone()["c"]
    spend = conn.execute(
        "SELECT COALESCE(SUM(accepted_price),0) s FROM negotiations WHERE status='Accepted' AND updated_at >= ?",
        (since,),
    ).fetchone()["s"]
    savings = conn.execute(
        "SELECT COALESCE(SUM(savings),0) s FROM negotiations WHERE status='Accepted' AND updated_at >= ?",
        (since,),
    ).fetchone()["s"]

    conn.close()
    reply_rate = round((replies / emails_sent * 100), 1) if emails_sent else 0
    cost_per_link = round((spend / published), 2) if published else 0

    return {
        "period": period,
        "since": since,
        "emails_sent": emails_sent,
        "replies": replies,
        "reply_rate": reply_rate,
        "new_prospects": new_prospects,
        "links_published": published,
        "total_spend": round(spend, 2),
        "total_savings": round(savings, 2),
        "cost_per_link": cost_per_link,
    }


@router.get("/roi")
def roi_report(revenue_per_link: float = 0):
    conn = get_connection()
    total_spend = conn.execute(
        "SELECT COALESCE(SUM(accepted_price),0) s FROM negotiations WHERE status='Accepted'"
    ).fetchone()["s"]
    links_published = conn.execute(
        "SELECT COUNT(*) c FROM guest_posts WHERE status='Published'"
    ).fetchone()["c"] + conn.execute(
        "SELECT COUNT(*) c FROM link_insertions WHERE status='Live'"
    ).fetchone()["c"]
    conn.close()

    revenue = revenue_per_link * links_published
    roi_pct = round(((revenue - total_spend) / total_spend * 100), 1) if total_spend else 0
    cost_per_link = round((total_spend / links_published), 2) if links_published else 0

    return {
        "total_spend": round(total_spend, 2),
        "links_published": links_published,
        "cost_per_link": cost_per_link,
        "assumed_revenue_per_link": revenue_per_link,
        "estimated_revenue": round(revenue, 2),
        "roi_percent": roi_pct,
    }


@router.get("/publisher-performance")
def publisher_performance():
    conn = get_connection()
    rows = conn.execute(
        """SELECT p.website, p.dr, p.traffic, p.status,
        COUNT(DISTINCT e.id) as emails_sent,
        SUM(CASE WHEN e.direction='inbound' THEN 1 ELSE 0 END) as replies,
        COUNT(DISTINCT g.id) as guest_posts,
        COALESCE(SUM(n.accepted_price), 0) as total_spend
        FROM prospects p
        LEFT JOIN emails e ON e.prospect_id = p.id
        LEFT JOIN guest_posts g ON g.prospect_id = p.id AND g.status='Published'
        LEFT JOIN negotiations n ON n.prospect_id = p.id AND n.status='Accepted'
        GROUP BY p.id
        ORDER BY total_spend DESC"""
    ).fetchall()
    conn.close()
    return [dict(r) for r in rows]


@router.get("/email-performance")
def email_performance():
    conn = get_connection()
    rows = conn.execute(
        """SELECT sequence_step,
        COUNT(*) as sent_count,
        SUM(CASE WHEN status='sent' THEN 1 ELSE 0 END) as delivered
        FROM emails WHERE direction='outbound' GROUP BY sequence_step"""
    ).fetchall()
    conn.close()
    return [dict(r) for r in rows]
