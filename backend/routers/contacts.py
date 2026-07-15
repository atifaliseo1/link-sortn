from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from database import get_connection, rows_to_list, row_to_dict

router = APIRouter(prefix="/api/contacts", tags=["contacts"])


class ContactIn(BaseModel):
    prospect_id: Optional[int] = None
    name: str = ""
    position: str = ""
    company: str = ""
    email: str = ""
    phone: str = ""
    linkedin: str = ""
    twitter: str = ""
    facebook: str = ""
    instagram: str = ""
    notes: str = ""
    relationship_score: int = 0


@router.get("")
def list_contacts(search: Optional[str] = None):
    conn = get_connection()
    query = "SELECT * FROM contacts WHERE 1=1"
    params = []
    if search:
        query += " AND (name LIKE ? OR company LIKE ? OR email LIKE ? OR position LIKE ?)"
        like = f"%{search}%"
        params += [like, like, like, like]
    query += " ORDER BY created_at DESC"
    rows = conn.execute(query, params).fetchall()
    conn.close()
    return rows_to_list(rows)


@router.get("/{contact_id}")
def get_contact(contact_id: int):
    conn = get_connection()
    row = conn.execute("SELECT * FROM contacts WHERE id = ?", (contact_id,)).fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Contact not found")
    return row_to_dict(row)


@router.post("")
def create_contact(c: ContactIn):
    conn = get_connection()
    cur = conn.execute(
        """INSERT INTO contacts (prospect_id, name, position, company, email, phone,
        linkedin, twitter, facebook, instagram, notes, relationship_score)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
        (c.prospect_id, c.name, c.position, c.company, c.email, c.phone, c.linkedin,
         c.twitter, c.facebook, c.instagram, c.notes, c.relationship_score),
    )
    conn.commit()
    contact_id = cur.lastrowid
    conn.close()
    return {"id": contact_id, "message": "Contact created"}


@router.put("/{contact_id}")
def update_contact(contact_id: int, c: ContactIn):
    conn = get_connection()
    existing = conn.execute("SELECT id FROM contacts WHERE id = ?", (contact_id,)).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Contact not found")
    conn.execute(
        """UPDATE contacts SET prospect_id=?, name=?, position=?, company=?, email=?, phone=?,
        linkedin=?, twitter=?, facebook=?, instagram=?, notes=?, relationship_score=? WHERE id=?""",
        (c.prospect_id, c.name, c.position, c.company, c.email, c.phone, c.linkedin,
         c.twitter, c.facebook, c.instagram, c.notes, c.relationship_score, contact_id),
    )
    conn.commit()
    conn.close()
    return {"message": "Contact updated"}


@router.delete("/{contact_id}")
def delete_contact(contact_id: int):
    conn = get_connection()
    existing = conn.execute("SELECT id FROM contacts WHERE id = ?", (contact_id,)).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Contact not found")
    conn.execute("DELETE FROM contacts WHERE id = ?", (contact_id,))
    conn.commit()
    conn.close()
    return {"message": "Contact deleted"}
