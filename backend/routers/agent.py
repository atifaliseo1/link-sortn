import sys
import os
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "outreach_agent"))

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from database import get_connection

import scraper
import ai_generator

router = APIRouter(prefix="/api/agent", tags=["outreach_agent"])


def get_setting(conn, key, default=""):
    row = conn.execute("SELECT value FROM settings WHERE key = ?", (key,)).fetchone()
    return row["value"] if row else default


class ResearchIn(BaseModel):
    url: str


class DraftIn(BaseModel):
    prospect_id: int
    sequence_step: str = "Email 1"  # Email 1, Follow-up 1, Follow-up 2, Final Follow-up
    research: Optional[dict] = None


class QualityCheckIn(BaseModel):
    dr: int = 0
    traffic: int = 0
    authority: int = 0
    spam_score: int = 0
    outbound_links: int = 0


class NegotiateIn(BaseModel):
    negotiation_id: int
    their_message: str


@router.post("/research")
def research(r: ResearchIn):
    """Step 1-4 of the DMAARK workflow: crawl the site, find contacts, classify opportunity."""
    try:
        result = scraper.research_website(r.url)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Research failed: {exc}")
    return result


@router.post("/quality-check")
def quality_check(q: QualityCheckIn):
    """Step 11: reject poor-quality sites automatically based on standard link-quality thresholds."""
    reasons = []
    if q.dr < 15:
        reasons.append(f"DR too low ({q.dr} < 15)")
    if q.traffic < 500:
        reasons.append(f"Traffic too low ({q.traffic} < 500)")
    if q.spam_score >= 30:
        reasons.append(f"Spam score too high ({q.spam_score} >= 30)")
    if q.outbound_links > 150:
        reasons.append(f"Excessive outbound links ({q.outbound_links} > 150) - possible link farm")

    passed = len(reasons) == 0
    return {
        "passed": passed,
        "recommendation": "Accept" if passed else "Reject",
        "reasons": reasons,
    }


@router.post("/draft-email")
def draft_email(d: DraftIn):
    """Steps 5-7: pick a strategy and write a fully personalized email for this prospect."""
    conn = get_connection()
    prospect = conn.execute("SELECT * FROM prospects WHERE id = ?", (d.prospect_id,)).fetchone()
    if not prospect:
        conn.close()
        raise HTTPException(status_code=404, detail="Prospect not found")

    api_key = get_setting(conn, "anthropic_api_key")
    agency_name = get_setting(conn, "agency_name", "Our Agency")
    signature = get_setting(conn, "signature", "Best regards")
    conn.close()

    prospect_dict = dict(prospect)
    result = ai_generator.draft_personalized_email(
        api_key=api_key,
        prospect=prospect_dict,
        research=d.research,
        sequence_step=d.sequence_step,
        agency_name=agency_name,
        signature=signature,
    )
    return result


@router.post("/negotiate")
def negotiate(n: NegotiateIn):
    """Step 8: suggest a professional counter-offer given the latest message from the publisher."""
    conn = get_connection()
    neg = conn.execute("SELECT * FROM negotiations WHERE id = ?", (n.negotiation_id,)).fetchone()
    if not neg:
        conn.close()
        raise HTTPException(status_code=404, detail="Negotiation not found")
    prospect = conn.execute("SELECT * FROM prospects WHERE id = ?", (neg["prospect_id"],)).fetchone()

    api_key = get_setting(conn, "anthropic_api_key")
    signature = get_setting(conn, "signature", "Best regards")
    max_budget = float(get_setting(conn, "max_budget", "150") or 150)
    conn.close()

    result = ai_generator.suggest_negotiation_reply(
        api_key=api_key,
        prospect=dict(prospect) if prospect else {},
        their_message=n.their_message,
        original_price=neg["original_price"],
        current_offer=neg["current_offer"] or neg["original_price"],
        max_budget=max_budget,
        round_number=neg["rounds"] + 1,
        max_rounds=neg["max_rounds"],
        signature=signature,
    )
    return result
