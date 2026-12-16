// Links a recovery case to a W.A.P.A.S. Network incident.
// Hand-off URL (from the command centre, Android app or extension): ./?incident=<id>#recover
// The incident id is remembered on this device; when the recovery workspace saves a case,
// the case id is written to the incident with PATCH /v1/incidents/{id} (only if this
// browser is paired with the network). Nothing here changes recovery facts or outcomes.
const PENDING_KEY = "wapas-net-incident";      // incident handed off, waiting for a case
const LINK_KEY = "wapas-net-link";              // {incident, caseId} waiting to be written
const TOKEN_KEY = "wapas-net-device";
const ID_RE = /^inc_[A-Za-z0-9_-]{1,64}$/;

const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const session = () => { try { const v = JSON.parse(read(TOKEN_KEY) || "null"); return v?.token ? v : null; } catch { return null; } };

async function link(lang) {
  let pending = null;
  try { pending = JSON.parse(read(LINK_KEY) || "null"); } catch { pending = null; }
  const s = session();
  if (!pending?.incident || !pending?.caseId || !s) return false;
  try {
    const res = await fetch(`v1/incidents/${encodeURIComponent(pending.incident)}`, {
      method: "PATCH",
      headers: { "content-type": "application/json", authorization: `Bearer ${s.token}` },
      body: JSON.stringify({ recovery_case_id: pending.caseId, status: "recovery_in_progress" }),
    });
    if (res.ok || res.status === 404 || res.status === 403) { try { localStorage.removeItem(LINK_KEY); } catch { /* ignore */ } }
    if (res.ok) banner(lang() === "hi" ? "यह रिकवरी केस आपकी W.A.P.A.S. नेटवर्क घटना से जुड़ गया।" : "This recovery case is now linked to your W.A.P.A.S. Network incident.");
    return res.ok;
  } catch { return false; }
}

function banner(text, href) {
  let el = document.getElementById("netIncidentBanner");
  if (!el) {
    el = document.createElement("p");
    el.id = "netIncidentBanner";
    el.className = "notice";
    el.setAttribute("role", "status");
    document.getElementById("app")?.prepend(el);
  }
  el.textContent = text + " ";
  if (href) {
    const a = document.createElement("a");
    a.href = href;
    a.textContent = "W.A.P.A.S. Network →";
    el.append(a);
  }
  el.hidden = false;
}

/** Call before anything clears the URL fragment (initHelper does). */
export function initNetworkLink({ lang, show }) {
  const params = new URLSearchParams(location.search);
  const incident = params.get("incident");
  const wantsRecovery = location.hash === "#recover";
  if (incident && ID_RE.test(incident)) {
    try { localStorage.setItem(PENDING_KEY, incident); } catch { /* storage unavailable */ }
    params.delete("incident");
    const q = params.toString();
    history.replaceState(null, "", location.pathname + (q ? `?${q}` : ""));
    if (!session()) {
      banner(lang() === "hi"
        ? "इस रिकवरी केस को अपनी नेटवर्क घटना से जोड़ने के लिए इस ब्राउज़र को W.A.P.A.S. नेटवर्क से जोड़ें। रिकवरी इसके बिना भी चलती है।"
        : "To link this recovery case to your network incident, pair this browser with the W.A.P.A.S. Network. Recovery works without it.",
      "./network.html");
    }
    if (wantsRecovery) show("report");
  }
  // Only a case saved after the hand-off is linked, never an older unrelated case.
  window.addEventListener("wapas:case-saved", (e) => {
    const incidentId = read(PENDING_KEY);
    if (!incidentId || !e.detail?.caseId) return;
    try {
      localStorage.setItem(LINK_KEY, JSON.stringify({ incident: incidentId, caseId: e.detail.caseId }));
      localStorage.removeItem(PENDING_KEY);
    } catch { return; }
    void link(lang);
  });
  void link(lang);
}
