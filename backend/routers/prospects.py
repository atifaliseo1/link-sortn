import csv
import io
import json
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from typing import Optional
from database import get_connection, rows_to_list, row_to_dict

router = APIRouter(prefix="/api/prospects", tags=["prospects"])


class ProspectIn(BaseModel):
    website: str
    dr: int = 0
    traffic: int = 0
    authority: int = 0
    country: str = ""
    language: str = "English"
    niche: str = ""
    owner: str = ""
    editor: str = ""
    email: str = ""
    socials: dict = {}
    write_for_us: bool = False
    sponsored: bool = False
    guest_post: bool = False
    status: str = "New"
    notes: str = ""
    spam_score: int = 0


@router.get("")
def list_prospects(
    search: Optional[str] = None,
    country: Optional[str] = None,
    niche: Optional[str] = None,
    status: Optional[str] = None,
    owner: Optional[str] = None,
    editor: Optional[str] = None,
    language: Optional[str] = None,
    min_dr: Optional[int] = None,
    max_dr: Optional[int] = None,
    min_traffic: Optional[int] = None,
    sort_by: str = "created_at",
    sort_dir: str = "desc",
):
    conn = get_connection()
    query = "SELECT * FROM prospects WHERE 1=1"
    params = []

    if search:
        query += " AND (website LIKE ? OR niche LIKE ? OR owner LIKE ? OR editor LIKE ? OR email LIKE ? OR notes LIKE ?)"
        like = f"%{search}%"
        params += [like, like, like, like, like, like]
    if country:
        query += " AND country = ?"
        params.append(country)
    if niche:
        query += " AND niche = ?"
        params.append(niche)
    if status:
        query += " AND status = ?"
        params.append(status)
    if owner:
        query += " AND owner LIKE ?"
        params.append(f"%{owner}%")
    if editor:
        query += " AND editor LIKE ?"
        params.append(f"%{editor}%")
    if language:
        query += " AND language = ?"
        params.append(language)
    if min_dr is not None:
        query += " AND dr >= ?"
        params.append(min_dr)
    if max_dr is not None:
        query += " AND dr <= ?"
        params.append(max_dr)
    if min_traffic is not None:
        query += " AND traffic >= ?"
        params.append(min_traffic)

    allowed_sort = {"website", "dr", "traffic", "authority", "country", "status", "created_at"}
    if sort_by not in allowed_sort:
        sort_by = "created_at"
    sort_dir = "ASC" if sort_dir.lower() == "asc" else "DESC"
    query += f" ORDER BY {sort_by} {sort_dir}"

    rows = conn.execute(query, params).fetchall()
    conn.close()
    result = rows_to_list(rows)
    for r in result:
        try:
            r["socials"] = json.loads(r["socials"] or "{}")
        except Exception:
            r["socials"] = {}
    return result


@router.get("/export.csv")
def export_csv():
    conn = get_connection()
    rows = conn.execute("SELECT * FROM prospects ORDER BY created_at DESC").fetchall()
    conn.close()
    output = io.StringIO()
    if rows:
        writer = csv.DictWriter(output, fieldnames=rows[0].keys())
        writer.writeheader()
        for r in rows:
            writer.writerow(dict(r))
    else:
        writer = csv.writer(output)
        writer.writerow(["website", "dr", "traffic", "authority", "country", "language", "niche",
                          "owner", "editor", "email", "status", "notes"])
    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=prospects_export.csv"},
    )


@router.get("/{prospect_id}")
def get_prospect(prospect_id: int):
    conn = get_connection()
    row = conn.execute("SELECT * FROM prospects WHERE id = ?", (prospect_id,)).fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Prospect not found")
    d = row_to_dict(row)
    try:
        d["socials"] = json.loads(d["socials"] or "{}")
    except Exception:
        d["socials"] = {}
    return d


@router.post("")
def create_prospect(p: ProspectIn):
    conn = get_connection()
    cur = conn.execute(
        """INSERT INTO prospects
        (website, dr, traffic, authority, country, language, niche, owner, editor, email,
         socials, write_for_us, sponsored, guest_post, status, notes, spam_score)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (
            p.website, p.dr, p.traffic, p.authority, p.country, p.language, p.niche,
            p.owner, p.editor, p.email, json.dumps(p.socials), int(p.write_for_us),
            int(p.sponsored), int(p.guest_post), p.status, p.notes, p.spam_score,
        ),
    )
    prospect_id = cur.lastrowid
    conn.execute(
        "INSERT INTO activity_log (prospect_id, type, description) VALUES (?, 'note', ?)",
        (prospect_id, f"Prospect created: {p.website}"),
    )
    conn.commit()
    conn.close()
    return {"id": prospect_id, "message": "Prospect created"}


@router.put("/{prospect_id}")
def update_prospect(prospect_id: int, p: ProspectIn):
    conn = get_connection()
    existing = conn.execute("SELECT * FROM prospects WHERE id = ?", (prospect_id,)).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Prospect not found")

    conn.execute(
        """UPDATE prospects SET website=?, dr=?, traffic=?, authority=?, country=?, language=?,
        niche=?, owner=?, editor=?, email=?, socials=?, write_for_us=?, sponsored=?, guest_post=?,
        status=?, notes=?, spam_score=?, updated_at=datetime('now') WHERE id=?""",
        (
            p.website, p.dr, p.traffic, p.authority, p.country, p.language, p.niche,
            p.owner, p.editor, p.email, json.dumps(p.socials), int(p.write_for_us),
            int(p.sponsored), int(p.guest_post), p.status, p.notes, p.spam_score, prospect_id,
        ),
    )
    if existing["status"] != p.status:
        conn.execute(
            "INSERT INTO activity_log (prospect_id, type, description) VALUES (?, 'status_change', ?)",
            (prospect_id, f"Status changed from {existing['status']} to {p.status}"),
        )
    conn.commit()
    conn.close()
    return {"message": "Prospect updated"}


@router.delete("/{prospect_id}")
def delete_prospect(prospect_id: int):
    conn = get_connection()
    row = conn.execute("SELECT id FROM prospects WHERE id = ?", (prospect_id,)).fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Prospect not found")
    conn.execute("DELETE FROM prospects WHERE id = ?", (prospect_id,))
    conn.commit()
    conn.close()
    return {"message": "Prospect deleted"}


@router.get("/{prospect_id}/timeline")
def get_timeline(prospect_id: int):
    conn = get_connection()
    rows = conn.execute(
        "SELECT * FROM activity_log WHERE prospect_id = ? ORDER BY created_at DESC", (prospect_id,)
    ).fetchall()
    conn.close()
    return rows_to_list(rows)


@router.get("/meta/filters")
def get_filter_options():
    """Return distinct values for filter dropdowns."""
    conn = get_connection()
    def distinct(col):
        rows = conn.execute(f"SELECT DISTINCT {col} FROM prospects WHERE {col} IS NOT NULL AND {col} != '' ORDER BY {col}").fetchall()
        return [r[0] for r in rows]
    data = {
        "countries": distinct("country"),
        "niches": distinct("niche"),
        "statuses": distinct("status"),
        "owners": distinct("owner"),
        "editors": distinct("editor"),
        "languages": distinct("language"),
    }
    conn.close()
    return data
