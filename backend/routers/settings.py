from fastapi import APIRouter
from pydantic import BaseModel
from typing import Dict
from database import get_connection

router = APIRouter(prefix="/api/settings", tags=["settings"])


class SettingsIn(BaseModel):
    values: Dict[str, str]


SENSITIVE_KEYS = {"smtp_password", "imap_password", "google_oauth_client_secret", "anthropic_api_key"}


@router.get("")
def get_settings(reveal_secrets: bool = False):
    conn = get_connection()
    rows = conn.execute("SELECT key, value FROM settings").fetchall()
    conn.close()
    result = {}
    for r in rows:
        if r["key"] in SENSITIVE_KEYS and not reveal_secrets:
            result[r["key"]] = "••••••••" if r["value"] else ""
        else:
            result[r["key"]] = r["value"]
    return result


@router.put("")
def update_settings(s: SettingsIn):
    conn = get_connection()
    for k, v in s.values.items():
        # Don't overwrite a real secret with the masked placeholder from the UI
        if k in SENSITIVE_KEYS and v == "••••••••":
            continue
        conn.execute(
            "INSERT INTO settings (key, value) VALUES (?, ?) "
            "ON CONFLICT(key) DO UPDATE SET value=excluded.value",
            (k, v),
        )
    conn.commit()
    conn.close()
    return {"message": "Settings updated"}
