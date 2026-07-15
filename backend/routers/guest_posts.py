from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from database import get_connection, rows_to_list, row_to_dict

router = APIRouter(prefix="/api/guest-posts", tags=["guest_posts"])


class GuestPostIn(BaseModel):
    prospect_id: int
    title: str = ""
    article_url: str = ""
    anchor: str = ""
    target_url: str = ""
    price: float = 0
    publish_date: Optional[str] = None
    status: str = "Pitched"
    invoice_status: str = "Not Sent"
    payment_status: str = "Unpaid"
    notes: str = ""


@router.get("")
def list_guest_posts(status: Optional[str] = None, prospect_id: Optional[int] = None):
    conn = get_connection()
    query = """SELECT g.*, p.website FROM guest_posts g
               LEFT JOIN prospects p ON p.id = g.prospect_id WHERE 1=1"""
    params = []
    if status:
        query += " AND g.status = ?"
        params.append(status)
    if prospect_id:
        query += " AND g.prospect_id = ?"
        params.append(prospect_id)
    query += " ORDER BY g.created_at DESC"
    rows = conn.execute(query, params).fetchall()
    conn.close()
    return rows_to_list(rows)


@router.post("")
def create_guest_post(g: GuestPostIn):
    conn = get_connection()
    cur = conn.execute(
        """INSERT INTO guest_posts (prospect_id, title, article_url, anchor, target_url, price,
        publish_date, status, invoice_status, payment_status, notes) VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
        (g.prospect_id, g.title, g.article_url, g.anchor, g.target_url, g.price,
         g.publish_date, g.status, g.invoice_status, g.payment_status, g.notes),
    )
    gp_id = cur.lastrowid
    conn.execute(
        "INSERT INTO activity_log (prospect_id, type, description) VALUES (?, 'publication', ?)",
        (g.prospect_id, f"Guest post pitched: {g.title or g.target_url}"),
    )
    conn.commit()
    conn.close()
    return {"id": gp_id, "message": "Guest post created"}


@router.put("/{gp_id}")
def update_guest_post(gp_id: int, g: GuestPostIn):
    conn = get_connection()
    existing = conn.execute("SELECT * FROM guest_posts WHERE id = ?", (gp_id,)).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Guest post not found")
    conn.execute(
        """UPDATE guest_posts SET prospect_id=?, title=?, article_url=?, anchor=?, target_url=?,
        price=?, publish_date=?, status=?, invoice_status=?, payment_status=?, notes=? WHERE id=?""",
        (g.prospect_id, g.title, g.article_url, g.anchor, g.target_url, g.price,
         g.publish_date, g.status, g.invoice_status, g.payment_status, g.notes, gp_id),
    )
    if existing["status"] != g.status and g.status == "Published":
        conn.execute(
            "INSERT INTO activity_log (prospect_id, type, description) VALUES (?, 'publication', ?)",
            (g.prospect_id, f"Guest post published: {g.title or g.target_url}"),
        )
        conn.execute("UPDATE prospects SET status='Published' WHERE id=?", (g.prospect_id,))
    conn.commit()
    conn.close()
    return {"message": "Guest post updated"}


@router.delete("/{gp_id}")
def delete_guest_post(gp_id: int):
    conn = get_connection()
    existing = conn.execute("SELECT id FROM guest_posts WHERE id = ?", (gp_id,)).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Guest post not found")
    conn.execute("DELETE FROM guest_posts WHERE id = ?", (gp_id,))
    conn.commit()
    conn.close()
    return {"message": "Guest post deleted"}
