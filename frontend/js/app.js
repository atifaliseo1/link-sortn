/* ===================== Core shell ===================== */
const PAGE_TITLES = {
  dashboard: ["Dashboard", "OUTREACH DESK — AT A GLANCE"],
  prospects: ["Prospects", "PUBLISHER PIPELINE"],
  outreach: ["Outreach", "EMAIL COMPOSER & SEND QUEUE"],
  conversations: ["Conversations", "THREADS BY PROSPECT"],
  negotiations: ["Negotiations", "PRICE ROUNDS & SAVINGS"],
  templates: ["Email Templates", "REUSABLE SEQUENCES"],
  contacts: ["Contacts", "PEOPLE BEHIND THE SITES"],
  guestposts: ["Guest Posts", "PITCHED → PUBLISHED"],
  linkinsertions: ["Link Insertions", "NICHE EDITS & INSERTIONS"],
  calendar: ["Calendar", "FOLLOW-UP SCHEDULE"],
  reports: ["Reports", "PERFORMANCE & ROI"],
  settings: ["Settings", "AGENCY, SMTP, IMAP, NEGOTIATION RULES"],
};

let CURRENT_PAGE = "dashboard";

function setActiveNav(page) {
  document.querySelectorAll(".nav-item").forEach((el) => {
    el.classList.toggle("active", el.dataset.page === page);
  });
  const [title, sub] = PAGE_TITLES[page] || [page, ""];
  document.getElementById("pageTitle").textContent = title;
  document.getElementById("pageSub").textContent = sub;
}

async function navigate(page) {
  CURRENT_PAGE = page;
  window.location.hash = page;
  setActiveNav(page);
  const content = document.getElementById("content");
  content.innerHTML = `<div class="empty-state">Loading ${page}…</div>`;
  try {
    await RENDERERS[page](content);
  } catch (err) {
    content.innerHTML = `<div class="panel"><b>Something went wrong loading this page.</b><div class="kpi-mini" style="margin-top:8px;">${escapeHtml(err.message || String(err))}</div></div>`;
  }
}

document.getElementById("nav").addEventListener("click", (e) => {
  const item = e.target.closest(".nav-item");
  if (item) navigate(item.dataset.page);
});

window.addEventListener("hashchange", () => {
  const page = window.location.hash.replace("#", "") || "dashboard";
  if (RENDERERS[page]) navigate(page);
});

/* ===================== Theme ===================== */
function initTheme() {
  const saved = localStorage.getItem("dmaark_theme") || "dark";
  applyTheme(saved);
  document.getElementById("themeBtn").addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme");
    applyTheme(cur === "dark" ? "light" : "dark");
  });
}
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("dmaark_theme", theme);
  document.getElementById("themeLabel").textContent = theme === "dark" ? "Dark edition" : "Print edition";
}

/* ===================== Toast ===================== */
function toast(message, type = "info") {
  const root = document.getElementById("toastRoot");
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

/* ===================== Modal ===================== */
function openModal({ title, bodyHtml, footerHtml, onMount }) {
  const root = document.getElementById("modalRoot");
  root.innerHTML = `
    <div class="modal-overlay" id="modalOverlay">
      <div class="modal">
        <div class="modal-header"><h3>${title}</h3><button class="btn btn-ghost btn-sm" id="modalClose">✕</button></div>
        <div class="modal-body">${bodyHtml}</div>
        <div class="modal-footer">${footerHtml}</div>
      </div>
    </div>`;
  document.getElementById("modalClose").onclick = closeModal;
  document.getElementById("modalOverlay").addEventListener("click", (e) => {
    if (e.target.id === "modalOverlay") closeModal();
  });
  if (onMount) onMount(root);
}
function closeModal() {
  document.getElementById("modalRoot").innerHTML = "";
}

/* ===================== Helpers ===================== */
function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}
function fmtMoney(n) { return "$" + Number(n || 0).toFixed(2); }
function fmtNum(n) { return Number(n || 0).toLocaleString(); }
function fmtDate(s) { if (!s) return "—"; return new Date(s.replace(" ", "T")).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }); }
function fmtDateTime(s) { if (!s) return "—"; return new Date(s.replace(" ", "T")).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }); }
function badgeClass(status) { return "badge badge-" + String(status || "").toLowerCase().replace(/\s+/g, "-"); }
function timeAgo(s) {
  if (!s) return "";
  const diff = (Date.now() - new Date(s.replace(" ", "T")).getTime()) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return Math.floor(diff / 60) + "m ago";
  if (diff < 86400) return Math.floor(diff / 3600) + "h ago";
  return Math.floor(diff / 86400) + "d ago";
}

/* ===================== Global search ===================== */
let searchDebounce;
document.getElementById("globalSearch").addEventListener("input", (e) => {
  clearTimeout(searchDebounce);
  const val = e.target.value.trim();
  searchDebounce = setTimeout(async () => {
    if (!val) return;
    if (CURRENT_PAGE === "prospects" || CURRENT_PAGE === "contacts") return; // those pages have local search
    navigate("prospects").then(() => {
      setTimeout(() => {
        const input = document.getElementById("prospectSearchInput");
        if (input) { input.value = val; input.dispatchEvent(new Event("input")); }
      }, 60);
    });
  }, 350);
});

/* ===================== Ticker ===================== */
async function loadTicker() {
  try {
    const activity = await api.get("/dashboard/recent-activity?limit=20");
    const track = document.getElementById("tickerTrack");
    if (!activity.length) {
      track.innerHTML = "<span>No activity yet — add a prospect to get started.</span>";
      return;
    }
    const items = activity.map(a => `<span><b>${escapeHtml(a.website || "System")}</b> — ${escapeHtml(a.description)} · ${timeAgo(a.created_at)}</span>`);
    track.innerHTML = items.join("") + items.join(""); // duplicate for seamless loop
  } catch (e) {
    document.getElementById("tickerTrack").innerHTML = "<span>Wire offline — backend not reachable.</span>";
  }
}

/* ===================== Dashboard ===================== */
async function renderDashboard(container) {
  const [stats, breakdown, activity] = await Promise.all([
    api.get("/dashboard/stats"),
    api.get("/dashboard/status-breakdown"),
    api.get("/dashboard/recent-activity?limit=10"),
  ]);

  const cards = [
    ["Total Prospects", fmtNum(stats.total_prospects), ""],
    ["Emails Sent", fmtNum(stats.emails_sent), ""],
    ["Replies", fmtNum(stats.replies), "teal"],
    ["Positive Replies", fmtNum(stats.positive_replies), "teal"],
    ["Negative Replies", fmtNum(stats.negative_replies), "rose"],
    ["Pending Replies", fmtNum(stats.pending_replies), "amber"],
    ["Follow-ups Due", fmtNum(stats.followups_due), "amber"],
    ["Average Price", fmtMoney(stats.average_price), ""],
    ["Money Saved", fmtMoney(stats.money_saved), "teal"],
    ["Negotiated Savings", stats.negotiated_savings_pct + "%", "teal"],
    ["Links Published", fmtNum(stats.links_published), "teal"],
    ["Pending Publications", fmtNum(stats.pending_publications), "amber"],
    ["Average DR", fmtNum(stats.average_dr), ""],
    ["Average Traffic", fmtNum(stats.average_traffic), ""],
    ["Success Rate", stats.success_rate + "%", "teal"],
    ["Reply Rate", stats.reply_rate + "%", ""],
    ["Acceptance Rate", stats.acceptance_rate + "%", "teal"],
  ];

  container.innerHTML = `
    <div class="stat-grid">
      ${cards.map(([label, val, cls]) => `
        <div class="stat-card">
          <div class="label">${label}</div>
          <div class="value ${cls}">${val}</div>
        </div>`).join("")}
    </div>

    <div class="two-col">
      <div class="panel">
        <div class="section-header" style="margin-top:0;"><h3>Pipeline by Status</h3></div>
        ${breakdown.length ? breakdown.map(b => `
          <div style="margin-bottom:10px;">
            <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:4px;">
              <span class="${badgeClass(b.status)}">${escapeHtml(b.status)}</span>
              <span class="kpi-mini">${b.count}</span>
            </div>
            <div class="progress-track"><div class="progress-fill" style="width:${Math.min(100, (b.count / stats.total_prospects * 100) || 0)}%"></div></div>
          </div>`).join("") : `<div class="empty-state">No prospects yet.</div>`}
      </div>
      <div class="panel">
        <div class="section-header" style="margin-top:0;"><h3>Recent Activity</h3></div>
        ${activity.length ? activity.map(a => `
          <div class="timeline-item">
            <div class="timeline-dot"></div>
            <div>
              <div class="timeline-text"><b>${escapeHtml(a.website || "System")}</b> — ${escapeHtml(a.description)}</div>
              <div class="timeline-meta">${fmtDateTime(a.created_at)}</div>
            </div>
          </div>`).join("") : `<div class="empty-state">Nothing logged yet.</div>`}
      </div>
    </div>
  `;
}

/* ===================== Boot ===================== */
const RENDERERS = {
  dashboard: renderDashboard,
  prospects: renderProspects,
  outreach: renderOutreach,
  conversations: renderConversations,
  negotiations: renderNegotiations,
  templates: renderTemplates,
  contacts: renderContacts,
  guestposts: renderGuestPosts,
  linkinsertions: renderLinkInsertions,
  calendar: renderCalendar,
  reports: renderReports,
  settings: renderSettings,
};

(function boot() {
  initTheme();
  loadTicker();
  setInterval(loadTicker, 45000);
  const startPage = window.location.hash.replace("#", "") || "dashboard";
  navigate(RENDERERS[startPage] ? startPage : "dashboard");
})();
