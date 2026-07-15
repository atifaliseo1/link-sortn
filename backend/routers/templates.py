from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from database import get_connection, rows_to_list, row_to_dict

router = APIRouter(prefix="/api/templates", tags=["templates"])


class TemplateIn(BaseModel):
    name: str
    category: str = "Custom"
    subject: str = ""
    body: str = ""


@router.get("")
def list_templates(category: Optional[str] = None):
    conn = get_connection()
    query = "SELECT * FROM templates WHERE 1=1"
    params = []
    if category:
        query += " AND category = ?"
        params.append(category)
    query += " ORDER BY category, name"
    rows = conn.execute(query, params).fetchall()
    conn.close()
    return rows_to_list(rows)


@router.get("/{template_id}")
def get_template(template_id: int):
    conn = get_connection()
    row = conn.execute("SELECT * FROM templates WHERE id = ?", (template_id,)).fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Template not found")
    return row_to_dict(row)


@router.post("")
def create_template(t: TemplateIn):
    conn = get_connection()
    cur = conn.execute(
        "INSERT INTO templates (name, category, subject, body) VALUES (?,?,?,?)",
        (t.name, t.category, t.subject, t.body),
    )
    conn.commit()
    template_id = cur.lastrowid
    conn.close()
    return {"id": template_id, "message": "Template created"}


@router.put("/{template_id}")
def update_template(template_id: int, t: TemplateIn):
    conn = get_connection()
    existing = conn.execute("SELECT id FROM templates WHERE id = ?", (template_id,)).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Template not found")
    conn.execute(
        "UPDATE templates SET name=?, category=?, subject=?, body=?, updated_at=datetime('now') WHERE id=?",
        (t.name, t.category, t.subject, t.body, template_id),
    )
    conn.commit()
    conn.close()
    return {"message": "Template updated"}


@router.delete("/{template_id}")
def delete_template(template_id: int):
    conn = get_connection()
    existing = conn.execute("SELECT id FROM templates WHERE id = ?", (template_id,)).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Template not found")
    conn.execute("DELETE FROM templates WHERE id = ?", (template_id,))
    conn.commit()
    conn.close()
    return {"message": "Template deleted"}


@router.post("/{template_id}/render")
def render_template(template_id: int, variables: dict):
    """Substitute {{variable}} placeholders with provided values."""
    conn = get_connection()
    row = conn.execute("SELECT * FROM templates WHERE id = ?", (template_id,)).fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Template not found")
    subject = row["subject"]
    body = row["body"]
    for k, v in variables.items():
        subject = subject.replace("{{" + k + "}}", str(v))
        body = body.replace("{{" + k + "}}", str(v))
    return {"subject": subject, "body": body}
