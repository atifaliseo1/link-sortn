from datetime import datetime, timedelta
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from database import get_connection, rows_to_list, row_to_dict

router = APIRouter(prefix="/api/followups", tags=["followups"])

DAY_OFFSETS = {"Day 3": 3, "Day 7": 7, "Day 14": 14}


class FollowupIn(BaseModel):
    prospect_id: int
    email_id: Optional[int] = None
    due_date: Optional[str] = None   # ISO date; if omitted and type is Day 3/7/14, auto-computed
    type: str = "Day 3"
    status: str = "Pending"
    notes: str = ""


class AutoScheduleIn(BaseModel):
    prospect_id: int
    email_id: Optional[int] = None
    base_date: Optional[str] = None  # defaults to today
    include: list[str] = ["Day 3", "Day 7", "Day 14"]


@router.get("")
def list_followups(status: Optional[str] = None, prospect_id: Optional[int] = None, due_before: Optional[str] = None):
    conn = get_connection()
    query = """SELECT f.*, p.website FROM followups f
               LEFT JOIN prospects p ON p.id = f.prospect_id WHERE 1=1"""
    params = []
    if status:
        query += " AND f.status = ?"
        params.append(status)
    if prospect_id:
        query += " AND f.prospect_id = ?"
        params.append(prospect_id)
    if due_before:
        query += " AND f.due_date <= ?"
        params.append(due_before)
    query += " ORDER BY f.due_date ASC"
    rows = conn.execute(query, params).fetchall()
    conn.close()
    return rows_to_list(rows)


@router.post("")
def create_followup(f: FollowupIn):
    conn = get_connection()
    due_date = f.due_date
    if not due_date:
        offset = DAY_OFFSETS.get(f.type, 3)
        due_date = (datetime.now() + timedelta(days=offset)).strftime("%Y-%m-%d")
    cur = conn.execute(
        """INSERT INTO followups (prospect_id, email_id, due_date, type, status, notes)
        VALUES (?,?,?,?,?,?)""",
        (f.prospect_id, f.email_id, due_date, f.type, f.status, f.notes),
    )
    conn.commit()
    followup_id = cur.lastrowid
    conn.close()
    return {"id": followup_id, "due_date": due_date, "message": "Follow-up scheduled"}


@router.post("/auto-schedule")
def auto_schedule(a: AutoScheduleIn):
    """Schedule the standard Day 3 / Day 7 / Day 14 sequence for a prospect in one call."""
    base = datetime.strptime(a.base_date, "%Y-%m-%d") if a.base_date else datetime.now()
    conn = get_connection()
    created = []
    for step in a.include:
        offset = DAY_OFFSETS.get(step, 3)
        due_date = (base + timedelta(days=offset)).strftime("%Y-%m-%d")
        cur = conn.execute(
            """INSERT INTO followups (prospect_id, email_id, due_date, type, status)
            VALUES (?,?,?,?, 'Pending')""",
            (a.prospect_id, a.email_id, due_date, step),
        )
        created.append({"id": cur.lastrowid, "type": step, "due_date": due_date})
    conn.commit()
    conn.close()
    return {"created": created}


@router.put("/{followup_id}")
def update_followup(followup_id: int, f: FollowupIn):
    conn = get_connection()
    existing = conn.execute("SELECT id FROM followups WHERE id = ?", (followup_id,)).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Follow-up not found")
    conn.execute(
        """UPDATE followups SET prospect_id=?, email_id=?, due_date=?, type=?, status=?, notes=?
        WHERE id=?""",
        (f.prospect_id, f.email_id, f.due_date, f.type, f.status, f.notes, followup_id),
    )
    conn.commit()
    conn.close()
    return {"message": "Follow-up updated"}


@router.delete("/{followup_id}")
def delete_followup(followup_id: int):
    conn = get_connection()
    existing = conn.execute("SELECT id FROM followups WHERE id = ?", (followup_id,)).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Follow-up not found")
    conn.execute("DELETE FROM followups WHERE id = ?", (followup_id,))
    conn.commit()
    conn.close()
    return {"message": "Follow-up deleted"}
