import json
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from database import get_connection, rows_to_list, row_to_dict

router = APIRouter(prefix="/api/negotiations", tags=["negotiations"])


class NegotiationIn(BaseModel):
    prospect_id: int
    original_price: float = 0
    counter_offer: float = 0
    current_offer: float = 0
    accepted_price: Optional[float] = None
    max_rounds: int = 3
    status: str = "Open"


class NegotiationMessage(BaseModel):
    sender: str  # "us" or "them"
    message: str
    price: Optional[float] = None


def parse_row(row):
    d = row_to_dict(row)
    try:
        d["conversation"] = json.loads(d["conversation"] or "[]")
    except Exception:
        d["conversation"] = []
    return d


@router.get("")
def list_negotiations(status: Optional[str] = None):
    conn = get_connection()
    query = "SELECT * FROM negotiations WHERE 1=1"
    params = []
    if status:
        query += " AND status = ?"
        params.append(status)
    query += " ORDER BY updated_at DESC"
    rows = conn.execute(query, params).fetchall()
    conn.close()
    return [parse_row(r) for r in rows]


@router.get("/{neg_id}")
def get_negotiation(neg_id: int):
    conn = get_connection()
    row = conn.execute("SELECT * FROM negotiations WHERE id = ?", (neg_id,)).fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Negotiation not found")
    return parse_row(row)


@router.post("")
def create_negotiation(n: NegotiationIn):
    conn = get_connection()
    cur = conn.execute(
        """INSERT INTO negotiations (prospect_id, original_price, counter_offer, current_offer,
        accepted_price, max_rounds, status, conversation) VALUES (?,?,?,?,?,?,?,?)""",
        (n.prospect_id, n.original_price, n.counter_offer, n.current_offer,
         n.accepted_price, n.max_rounds, n.status, "[]"),
    )
    neg_id = cur.lastrowid
    conn.execute(
        "INSERT INTO activity_log (prospect_id, type, description) VALUES (?, 'negotiation', ?)",
        (n.prospect_id, f"Negotiation opened at ${n.original_price}"),
    )
    conn.commit()
    conn.close()
    return {"id": neg_id, "message": "Negotiation created"}


@router.post("/{neg_id}/message")
def add_message(neg_id: int, m: NegotiationMessage):
    """Add a message to the negotiation conversation, advance rounds, and recompute savings."""
    conn = get_connection()
    row = conn.execute("SELECT * FROM negotiations WHERE id = ?", (neg_id,)).fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Negotiation not found")

    conversation = json.loads(row["conversation"] or "[]")
    conversation.append({
        "sender": m.sender,
        "message": m.message,
        "price": m.price,
    })

    rounds = row["rounds"]
    current_offer = row["current_offer"]
    if m.sender == "us":
        rounds += 1
    if m.price is not None:
        current_offer = m.price

    status = row["status"]
    if rounds >= row["max_rounds"] and status == "Open":
        status = "Stalled"

    conn.execute(
        """UPDATE negotiations SET conversation=?, rounds=?, current_offer=?, status=?,
        updated_at=datetime('now') WHERE id=?""",
        (json.dumps(conversation), rounds, current_offer, status, neg_id),
    )
    conn.commit()
    conn.close()
    return {"message": "Message added", "rounds": rounds, "status": status}


@router.put("/{neg_id}/accept")
def accept_negotiation(neg_id: int, accepted_price: float):
    conn = get_connection()
    row = conn.execute("SELECT * FROM negotiations WHERE id = ?", (neg_id,)).fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Negotiation not found")
    savings = max(row["original_price"] - accepted_price, 0)
    conn.execute(
        """UPDATE negotiations SET accepted_price=?, savings=?, status='Accepted',
        updated_at=datetime('now') WHERE id=?""",
        (accepted_price, savings, neg_id),
    )
    conn.execute(
        "INSERT INTO activity_log (prospect_id, type, description) VALUES (?, 'negotiation', ?)",
        (row["prospect_id"], f"Negotiation accepted at ${accepted_price} (saved ${savings})"),
    )
    conn.commit()
    conn.close()
    return {"message": "Negotiation accepted", "savings": savings}


@router.put("/{neg_id}/decline")
def decline_negotiation(neg_id: int):
    conn = get_connection()
    row = conn.execute("SELECT * FROM negotiations WHERE id = ?", (neg_id,)).fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Negotiation not found")
    conn.execute(
        "UPDATE negotiations SET status='Declined', updated_at=datetime('now') WHERE id=?",
        (neg_id,),
    )
    conn.execute(
        "INSERT INTO activity_log (prospect_id, type, description) VALUES (?, 'negotiation', ?)",
        (row["prospect_id"], "Negotiation declined - price exceeded budget"),
    )
    conn.commit()
    conn.close()
    return {"message": "Negotiation declined"}


@router.delete("/{neg_id}")
def delete_negotiation(neg_id: int):
    conn = get_connection()
    existing = conn.execute("SELECT id FROM negotiations WHERE id = ?", (neg_id,)).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Negotiation not found")
    conn.execute("DELETE FROM negotiations WHERE id = ?", (neg_id,))
    conn.commit()
    conn.close()
    return {"message": "Negotiation deleted"}
