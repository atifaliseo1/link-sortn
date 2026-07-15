import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from database import init_db
from routers import (
    prospects,
    contacts,
    emails,
    negotiations,
    followups,
    guest_posts,
    link_insertions,
    templates,
    settings,
    dashboard,
    reports,
    agent,
)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
FRONTEND_DIR = os.path.join(os.path.dirname(BASE_DIR), "frontend")

app = FastAPI(title="DMAARK Outreach CRM", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def startup():
    init_db()


app.include_router(prospects.router)
app.include_router(contacts.router)
app.include_router(emails.router)
app.include_router(negotiations.router)
app.include_router(followups.router)
app.include_router(guest_posts.router)
app.include_router(link_insertions.router)
app.include_router(templates.router)
app.include_router(settings.router)
app.include_router(dashboard.router)
app.include_router(reports.router)
app.include_router(agent.router)

app.mount("/static", StaticFiles(directory=FRONTEND_DIR), name="static")


@app.get("/")
def serve_index():
    return FileResponse(os.path.join(FRONTEND_DIR, "index.html"))


@app.get("/api/health")
def health():
    return {"status": "ok"}
