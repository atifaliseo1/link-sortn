"""
AI drafting layer for the DMAARK Outreach Agent.

If the user has added their own Anthropic API key in Settings, this calls the
real Claude API (api.anthropic.com) to draft a fully personalized email based
on the research pulled by scraper.py. If no key is configured, it falls back
to deterministic template substitution so the app still works with zero
external dependencies.
"""
import json
import requests

ANTHROPIC_URL = "https://api.anthropic.com/v1/messages"
MODEL = "claude-sonnet-4-6"


def _call_claude(api_key: str, system: str, user_prompt: str, max_tokens: int = 700) -> str:
    resp = requests.post(
        ANTHROPIC_URL,
        headers={
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
            "content-type": "application/json",
        },
        json={
            "model": MODEL,
            "max_tokens": max_tokens,
            "system": system,
            "messages": [{"role": "user", "content": user_prompt}],
        },
        timeout=60,
    )
    resp.raise_for_status()
    data = resp.json()
    parts = [b["text"] for b in data.get("content", []) if b.get("type") == "text"]
    return "\n".join(parts).strip()


SYSTEM_PROMPT = (
    "You are an experienced, human digital PR / link building outreach manager. "
    "You write short, specific, natural outreach emails. Never use AI cliches "
    "(no 'I hope this email finds you well', no 'I came across your website', "
    "no exclamation-point enthusiasm, no generic flattery). Reference something "
    "concrete from the research provided. Keep it under 130 words. No subject "
    "line repetition inside the body. Sound like a real person who read the site."
)


def draft_personalized_email(api_key: str, prospect: dict, research: dict, sequence_step: str,
                              agency_name: str, signature: str) -> dict:
    """Returns {'subject': ..., 'body': ...}. Falls back to a template if no API key."""
    if not api_key:
        return _fallback_email(prospect, sequence_step, signature)

    context = {
        "website": prospect.get("website"),
        "niche": prospect.get("niche"),
        "opportunity_types": research.get("opportunity_types") if research else None,
        "raw_text_sample": (research.get("raw_text_sample") if research else "")[:1500],
        "sequence_step": sequence_step,
        "agency_name": agency_name,
    }
    user_prompt = (
        "Write a personalized outreach email for the following link-building opportunity. "
        "Respond ONLY with valid JSON: {\"subject\": \"...\", \"body\": \"...\"} and nothing else.\n\n"
        f"Context:\n{json.dumps(context, indent=2)}\n\n"
        f"End the body with this exact signature block:\n{signature}"
    )
    try:
        raw = _call_claude(api_key, SYSTEM_PROMPT, user_prompt)
        cleaned = raw.strip().strip("`")
        if cleaned.lower().startswith("json"):
            cleaned = cleaned[4:].strip()
        parsed = json.loads(cleaned)
        return {"subject": parsed.get("subject", ""), "body": parsed.get("body", "")}
    except Exception:
        return _fallback_email(prospect, sequence_step, signature)


def _fallback_email(prospect: dict, sequence_step: str, signature: str) -> dict:
    website = prospect.get("website", "your site")
    niche = prospect.get("niche", "this space")
    if sequence_step == "Follow-up 1":
        subject = f"Re: Quick idea for {website}"
        body = (
            f"Hi there,\n\nJust floating this back to the top of your inbox in case it got buried. "
            f"No worries if now isn't a good time - happy to send more detail whenever works.\n\n{signature}"
        )
    elif sequence_step == "Follow-up 2":
        subject = f"Following up - {website}"
        body = (
            f"Hi there,\n\nOne more nudge on this - totally understand inboxes get busy. If a contribution "
            f"isn't something {website} is doing right now, just let me know and I won't follow up again.\n\n{signature}"
        )
    elif sequence_step == "Final Follow-up":
        subject = f"Last check-in - {website}"
        body = (
            f"Hi there,\n\nI'll leave this here as my last note - if things open up down the road for "
            f"contributions on {website}, feel free to reach out anytime.\n\n{signature}"
        )
    else:
        subject = f"Quick idea for {website}"
        body = (
            f"Hi there,\n\nI've been reading {website} and think there's a natural fit for a piece in the "
            f"{niche} space that could work well for your audience. Happy to send over a short outline if "
            f"you're open to outside contributions.\n\nDo you accept guest content on {website}?\n\n{signature}"
        )
    return {"subject": subject, "body": body}


def suggest_negotiation_reply(api_key: str, prospect: dict, their_message: str, original_price: float,
                               current_offer: float, max_budget: float, round_number: int,
                               max_rounds: int, signature: str) -> dict:
    """Suggest a counter-offer message and a numeric counter price."""
    if not api_key:
        return _fallback_negotiation(their_message, original_price, current_offer, max_budget, round_number, signature)

    system = (
        "You are a professional, polite link-building negotiator. Never insult pricing. "
        "Always stay respectful. Your goal is the lowest reasonable price without souring "
        "the relationship. Ask about bulk/agency pricing where relevant. Keep replies under 80 words."
    )
    user_prompt = (
        f"Website: {prospect.get('website')}\n"
        f"Original quoted price: ${original_price}\n"
        f"Current offer on the table: ${current_offer}\n"
        f"Our maximum budget: ${max_budget}\n"
        f"Negotiation round: {round_number} of {max_rounds}\n"
        f"Their latest message: \"{their_message}\"\n\n"
        "Respond ONLY with JSON: {\"counter_price\": number, \"message\": \"...\"} and nothing else. "
        f"End the message with this signature:\n{signature}"
    )
    try:
        raw = _call_claude(api_key, system, user_prompt, max_tokens=400)
        cleaned = raw.strip().strip("`")
        if cleaned.lower().startswith("json"):
            cleaned = cleaned[4:].strip()
        parsed = json.loads(cleaned)
        return {"counter_price": parsed.get("counter_price"), "message": parsed.get("message", "")}
    except Exception:
        return _fallback_negotiation(their_message, original_price, current_offer, max_budget, round_number, signature)


def _fallback_negotiation(their_message, original_price, current_offer, max_budget, round_number, signature):
    target = max(min(current_offer * 0.8, max_budget), 0) if current_offer else max_budget
    message = (
        f"Thanks for the quote. Would there be any flexibility on pricing? We're planning "
        f"several placements this month, so if we place multiple articles, could you offer "
        f"agency pricing on the set? Would ${round(target, 2)} work?\n\n{signature}"
    )
    return {"counter_price": round(target, 2), "message": message}
