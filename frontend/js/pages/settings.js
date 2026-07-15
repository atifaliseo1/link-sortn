async function renderSettings(container) {
  const s = await api.get("/settings");
  container.innerHTML = `
    <div class="two-col">
      <div style="display:flex;flex-direction:column;gap:20px;">

        <div class="panel">
          <div class="section-header" style="margin-top:0;"><h3>Agency Information</h3></div>
          <div class="form-grid">
            <div class="form-row"><label>Agency Name</label><input id="s_agency_name" value="${escapeHtml(s.agency_name)}"/></div>
            <div class="form-row"><label>Agency Email</label><input id="s_agency_email" value="${escapeHtml(s.agency_email)}"/></div>
            <div class="form-row"><label>Agency Website</label><input id="s_agency_website" value="${escapeHtml(s.agency_website)}"/></div>
            <div class="form-row"><label>Maximum Budget per Link ($)</label><input id="s_max_budget" type="number" value="${escapeHtml(s.max_budget)}"/></div>
          </div>
          <div class="form-row"><label>Email Signature</label><textarea id="s_signature">${escapeHtml(s.signature)}</textarea></div>
          <div class="form-row"><label>Negotiation Rules</label><textarea id="s_negotiation_rules">${escapeHtml(s.negotiation_rules)}</textarea></div>
        </div>

        <div class="panel">
          <div class="section-header" style="margin-top:0;"><h3>SMTP (Sending)</h3></div>
          <div class="form-grid">
            <div class="form-row"><label>SMTP Host</label><input id="s_smtp_host" value="${escapeHtml(s.smtp_host)}" placeholder="smtp.gmail.com"/></div>
            <div class="form-row"><label>SMTP Port</label><input id="s_smtp_port" value="${escapeHtml(s.smtp_port)}"/></div>
            <div class="form-row"><label>SMTP Username</label><input id="s_smtp_user" value="${escapeHtml(s.smtp_user)}"/></div>
            <div class="form-row"><label>SMTP Password / App Password</label><input id="s_smtp_password" type="password" value="${escapeHtml(s.smtp_password)}"/></div>
          </div>
          <label class="checkbox-row"><input type="checkbox" id="s_smtp_use_tls" ${s.smtp_use_tls === "1" ? "checked" : ""}/> Use STARTTLS</label>
        </div>

        <div class="panel">
          <div class="section-header" style="margin-top:0;"><h3>IMAP (Reading Replies)</h3></div>
          <div class="form-grid">
            <div class="form-row"><label>IMAP Host</label><input id="s_imap_host" value="${escapeHtml(s.imap_host)}" placeholder="imap.gmail.com"/></div>
            <div class="form-row"><label>IMAP Port</label><input id="s_imap_port" value="${escapeHtml(s.imap_port)}"/></div>
            <div class="form-row"><label>IMAP Username</label><input id="s_imap_user" value="${escapeHtml(s.imap_user)}"/></div>
            <div class="form-row"><label>IMAP Password / App Password</label><input id="s_imap_password" type="password" value="${escapeHtml(s.imap_password)}"/></div>
          </div>
        </div>

        <div class="panel">
          <div class="section-header" style="margin-top:0;"><h3>Google OAuth</h3></div>
          <div class="kpi-mini" style="margin-bottom:10px;">Optional — only needed if you'd rather send/read Gmail via OAuth instead of an app password.</div>
          <div class="form-grid">
            <div class="form-row"><label>Client ID</label><input id="s_google_client_id" value="${escapeHtml(s.google_oauth_client_id)}"/></div>
            <div class="form-row"><label>Client Secret</label><input id="s_google_client_secret" type="password" value="${escapeHtml(s.google_oauth_client_secret)}"/></div>
          </div>
        </div>

        <div class="panel">
          <div class="section-header" style="margin-top:0;"><h3>Outreach Agent (AI Drafting)</h3></div>
          <div class="kpi-mini" style="margin-bottom:10px;">Add your own Anthropic API key to enable AI-personalized email drafts and negotiation replies. Without a key, the agent falls back to template-based drafts.</div>
          <div class="form-row"><label>Anthropic API Key</label><input id="s_anthropic_key" type="password" value="${escapeHtml(s.anthropic_api_key)}" placeholder="sk-ant-..."/></div>
        </div>

        <button class="btn btn-primary" id="saveSettingsBtn" style="align-self:flex-start;">Save All Settings</button>
      </div>

      <div class="panel" style="height:fit-content;">
        <div class="section-header" style="margin-top:0;"><h3>How This App Runs Locally</h3></div>
        <div class="kpi-mini" style="line-height:1.7;">
          Everything here — prospects, contacts, emails, negotiations — lives in a local SQLite file at
          <code>backend/data/dmaark.db</code>. No cloud services are used. SMTP/IMAP credentials are stored
          in that same local database, never sent anywhere except your own mail server.
          <br><br>
          For Gmail, use an <b>App Password</b> (Google Account → Security → App Passwords) rather than your
          normal password, since Gmail blocks plain SMTP/IMAP logins by default.
          <br><br>
          The Outreach Agent's website research (Prospects → Add → Auto-research) makes real HTTP requests
          to the site you enter, so it needs the machine running this app to have internet access.
        </div>
      </div>
    </div>
  `;

  document.getElementById("saveSettingsBtn").addEventListener("click", async () => {
    const values = {
      agency_name: document.getElementById("s_agency_name").value,
      agency_email: document.getElementById("s_agency_email").value,
      agency_website: document.getElementById("s_agency_website").value,
      max_budget: document.getElementById("s_max_budget").value,
      signature: document.getElementById("s_signature").value,
      negotiation_rules: document.getElementById("s_negotiation_rules").value,
      smtp_host: document.getElementById("s_smtp_host").value,
      smtp_port: document.getElementById("s_smtp_port").value,
      smtp_user: document.getElementById("s_smtp_user").value,
      smtp_password: document.getElementById("s_smtp_password").value,
      smtp_use_tls: document.getElementById("s_smtp_use_tls").checked ? "1" : "0",
      imap_host: document.getElementById("s_imap_host").value,
      imap_port: document.getElementById("s_imap_port").value,
      imap_user: document.getElementById("s_imap_user").value,
      imap_password: document.getElementById("s_imap_password").value,
      google_oauth_client_id: document.getElementById("s_google_client_id").value,
      google_oauth_client_secret: document.getElementById("s_google_client_secret").value,
      anthropic_api_key: document.getElementById("s_anthropic_key").value,
    };
    try {
      await api.put("/settings", { values });
      toast("Settings saved", "success");
    } catch (e) {
      toast("Save failed: " + e.message, "error");
    }
  });
}
