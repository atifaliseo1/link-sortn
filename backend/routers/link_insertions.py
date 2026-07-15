from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from database import get_connection, rows_to_list

router = APIRouter(prefix="/api/link-insertions", tags=["link_insertions"])


class LinkInsertionIn(BaseModel):
    prospect_id: int
    page_url: str = ""
    anchor: str = ""
    target_url: str = ""
    price: float = 0
    date_inserted: Optional[str] = None
    status: str = "Requested"
    notes: str = ""


@router.get("")
def list_link_insertions(status: Optional[str] = None, prospect_id: Optional[int] = None):
    conn = get_connection()
    query = """SELECT l.*, p.website FROM link_insertions l
               LEFT JOIN prospects p ON p.id = l.prospect_id WHERE 1=1"""
    params = []
    if status:
        query += " AND l.status = ?"
        params.append(status)
    if prospect_id:
        query += " AND l.prospect_id = ?"
        params.append(prospect_id)
    query += " ORDER BY l.created_at DESC"
    rows = conn.execute(query, params).fetchall()
    conn.close()
    return rows_to_list(rows)


@router.post("")
def create_link_insertion(l: LinkInsertionIn):
    conn = get_connection()
    cur = conn.execute(
        """INSERT INTO link_insertions (prospect_id, page_url, anchor, target_url, price,
        date_inserted, status, notes) VALUES (?,?,?,?,?,?,?,?)""",
        (l.prospect_id, l.page_url, l.anchor, l.target_url, l.price, l.date_inserted, l.status, l.notes),
    )
    li_id = cur.lastrowid
    conn.execute(
        "INSERT INTO activity_log (prospect_id, type, description) VALUES (?, 'publication', ?)",
        (l.prospect_id, f"Link insertion requested on {l.page_url}"),
    )
    conn.commit()
    conn.close()
    return {"id": li_id, "message": "Link insertion created"}


@router.put("/{li_id}")
def update_link_insertion(li_id: int, l: LinkInsertionIn):
    conn = get_connection()
    existing = conn.execute("SELECT id FROM link_insertions WHERE id = ?", (li_id,)).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Link insertion not found")
    conn.execute(
        """UPDATE link_insertions SET prospect_id=?, page_url=?, anchor=?, target_url=?, price=?,
        date_inserted=?, status=?, notes=? WHERE id=?""",
        (l.prospect_id, l.page_url, l.anchor, l.target_url, l.price, l.date_inserted, l.status, l.notes, li_id),
    )
    conn.commit()
    conn.close()
    return {"message": "Link insertion updated"}


@router.delete("/{li_id}")
def delete_link_insertion(li_id: int):
    conn = get_connection()
    existing = conn.execute("SELECT id FROM link_insertions WHERE id = ?", (li_id,)).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Link insertion not found")
    conn.execute("DELETE FROM link_insertions WHERE id = ?", (li_id,))
    conn.commit()
    conn.close()
    return {"message": "Link insertion deleted"}
