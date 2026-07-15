"""
Website research engine for the DMAARK Outreach Agent.

Given a root URL, this crawls a small set of high-signal pages (home, about,
contact, write-for-us, etc.), extracts contact information, and classifies
what kind of link opportunity the site likely offers.

Requires `requests` and `beautifulsoup4` (see backend/requirements.txt).
This makes real outbound HTTP requests when the app is run on the user's own
machine with internet access - it is not executed inside this sandbox.
"""
import re
import json
from urllib.parse import urljoin, urlparse

import requests
from bs4 import BeautifulSoup

CANDIDATE_PATHS = [
    "", "about", "about-us", "team", "our-team", "editorial-team", "authors",
    "contact", "contact-us", "write-for-us", "guest-post", "advertise",
    "partnerships", "sponsors", "press", "media-kit", "careers",
]

EMAIL_RE = re.compile(r"[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+")
SOCIAL_PATTERNS = {
    "linkedin": re.compile(r"linkedin\.com/[^\s\"'<>]+", re.I),
    "twitter": re.compile(r"(?:twitter|x)\.com/[^\s\"'<>]+", re.I),
    "facebook": re.compile(r"facebook\.com/[^\s\"'<>]+", re.I),
    "instagram": re.compile(r"instagram\.com/[^\s\"'<>]+", re.I),
}

ROLE_KEYWORDS = [
    "founder", "owner", "ceo", "editor", "managing editor", "content manager",
    "seo manager", "marketing manager", "editorial team", "partnership manager",
    "guest post manager", "publisher",
]

OPPORTUNITY_SIGNALS = {
    "Guest Posts": ["write for us", "guest post", "contribute", "submit an article", "become a contributor"],
    "Sponsored Posts": ["sponsored post", "advertise with us", "advertising", "paid post"],
    "Link Insertions": ["link insertion", "existing article", "update our content"],
    "Resource Pages": ["resources", "useful links", "recommended tools"],
    "PR Features": ["press", "media kit", "newsroom", "in the news"],
    "Partnerships": ["partnership", "partner with us", "collaborate"],
}

HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; DMAARK-Outreach-Agent/1.0; +https://example.com/bot)"
}


def fetch(url, timeout=12):
    try:
        resp = requests.get(url, headers=HEADERS, timeout=timeout)
        if resp.status_code == 200:
            return resp.text
    except requests.RequestException:
        return None
    return None


def normalize_root(url):
    if not url.startswith("http"):
        url = "https://" + url
    parsed = urlparse(url)
    return f"{parsed.scheme}://{parsed.netloc}"


def research_website(url: str, max_pages: int = 8) -> dict:
    root = normalize_root(url)
    visited_pages = []
    all_text = []
    emails_found = set()
    socials_found = {"linkedin": set(), "twitter": set(), "facebook": set(), "instagram": set()}
    people = []
    opportunity_hits = {k: 0 for k in OPPORTUNITY_SIGNALS}

    pages_checked = 0
    for path in CANDIDATE_PATHS:
        if pages_checked >= max_pages:
            break
        page_url = urljoin(root + "/", path)
        html = fetch(page_url)
        pages_checked += 1
        if not html:
            continue
        visited_pages.append(page_url)
        soup = BeautifulSoup(html, "html.parser")
        text = soup.get_text(separator=" ", strip=True)
        all_text.append(text)

        for m in EMAIL_RE.findall(html):
            local, _, domain = m.partition("@")
            if m.lower().endswith((".png", ".jpg", ".jpeg", ".gif", ".svg")):
                continue
            if re.match(r"^v?\d+(\.\d+)+$", domain):  # e.g. checkout@v2.1.0 (action/package versions)
                continue
            if "." not in domain:
                continue
            emails_found.add(m)

        for platform, pattern in SOCIAL_PATTERNS.items():
            for m in pattern.findall(html):
                socials_found[platform].add("https://" + m.split("://")[-1])

        lower_text = text.lower()
        for opp, keywords in OPPORTUNITY_SIGNALS.items():
            for kw in keywords:
                if kw in lower_text:
                    opportunity_hits[opp] += 1

        # crude name+role extraction: look for role keyword near a capitalized phrase
        for role in ROLE_KEYWORDS:
            idx = lower_text.find(role)
            if idx != -1:
                snippet = text[max(0, idx - 60): idx + 60]
                people.append({"context_snippet": snippet.strip(), "likely_role": role})

    combined_text = " ".join(all_text)[:20000]

    opportunities = [k for k, v in opportunity_hits.items() if v > 0]
    if not opportunities:
        opportunities = ["Unclassified - manual review recommended"]

    return {
        "root_url": root,
        "pages_checked": pages_checked,
        "pages_with_content": visited_pages,
        "emails_found": sorted(emails_found),
        "socials_found": {k: sorted(v) for k, v in socials_found.items()},
        "possible_team_mentions": people[:10],
        "opportunity_types": opportunities,
        "opportunity_signal_strength": opportunity_hits,
        "raw_text_sample": combined_text[:2000],
        "verified_email": bool(emails_found),
    }
