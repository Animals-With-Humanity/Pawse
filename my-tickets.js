const $ = (id) => document.getElementById(id);

const state = {
  otpConfig: null,
  method: "email",
  directMethod: "email",
  contact: "",
  otpSent: false,
  resendTimer: null,
  resendSeconds: 0,
};

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phoneRegex = /^[6-9]\d{9}$/;

function apiUrl(path) {
  return `${CONFIG.API_BASE}${path}`;
}

function eventIdParam() {
  return CONFIG.EVENT_ID || null;
}

function clearError() {
  $("search-err").textContent = "";
  $("otp-err").textContent = "";
  $("direct-search-err").textContent = "";
  $("email-search")?.classList.remove("error");
  $("phone-search")?.classList.remove("error");
  $("direct-email-search")?.classList.remove("error");
  $("direct-phone-search")?.classList.remove("error");
}

function setMethod(method) {
  state.method = method;
  const emailTab = $("method-email");
  const phoneTab = $("method-phone");
  if (!emailTab || !phoneTab) return;
  emailTab.classList.toggle("active", method === "email");
  phoneTab.classList.toggle("active", method === "phone");
  emailTab.setAttribute("aria-selected", method === "email" ? "true" : "false");
  phoneTab.setAttribute("aria-selected", method === "phone" ? "true" : "false");
  $("email-field-group").classList.toggle("hidden", method !== "email");
  $("phone-field-group").classList.toggle("hidden", method !== "phone");
  clearError();
}

function setDirectMethod(method) {
  state.directMethod = method;
  $("direct-method-email").classList.toggle("active", method === "email");
  $("direct-method-phone").classList.toggle("active", method === "phone");
  $("direct-email-field-group").classList.toggle("hidden", method !== "email");
  $("direct-phone-field-group").classList.toggle("hidden", method !== "phone");
  $("direct-search-err").textContent = "";
}

function readContact(forDirect = false) {
  const method = forDirect ? state.directMethod : state.method;
  if (method === "email") {
    const id = forDirect ? "direct-email-search" : "email-search";
    return $(id).value.trim().toLowerCase();
  }
  const id = forDirect ? "direct-phone-search" : "phone-search";
  return $(id).value.trim().replace(/\s/g, "");
}

function validateContact(forDirect = false) {
  const method = forDirect ? state.directMethod : state.method;
  const value = readContact(forDirect);
  if (method === "email") {
    if (!emailRegex.test(value)) {
      const errId = forDirect ? "direct-search-err" : "search-err";
      $(errId).textContent = "Enter the email you used when booking";
      $(forDirect ? "direct-email-search" : "email-search").classList.add("error");
      return null;
    }
  } else if (!phoneRegex.test(value)) {
    const errId = forDirect ? "direct-search-err" : "search-err";
    $(errId).textContent = "Enter a valid 10-digit Indian mobile number";
    $(forDirect ? "direct-phone-search" : "phone-search").classList.add("error");
    return null;
  }
  clearError();
  return value;
}

function showOtpStep() {
  $("step-contact").classList.remove("hidden");
  $("step-direct").classList.add("hidden");
  $("step-contact").classList.remove("hidden");
  $("step-otp").classList.add("visible");
  $("otp-destination-label").textContent =
    state.method === "email" ? state.contact : `+91 ${state.contact}`;
  const first = document.querySelector(".otp-digit");
  if (first) first.focus();
}

function showContactStep() {
  $("step-otp").classList.remove("visible");
  $("step-contact").classList.remove("hidden");
  state.otpSent = false;
  clearOtpInputs();
  stopResendTimer();
  $("results").innerHTML = "";
}

function clearOtpInputs() {
  document.querySelectorAll(".otp-digit").forEach((el) => {
    el.value = "";
  });
}

function getOtpValue() {
  return Array.from(document.querySelectorAll(".otp-digit"))
    .map((el) => el.value.trim())
    .join("");
}

function startResendTimer(seconds) {
  stopResendTimer();
  const btn = $("resend-otp-btn");
  const cooldown =
    seconds ??
    state.otpConfig?.resendCooldownSeconds ??
    60;
  state.resendSeconds = cooldown;
  btn.disabled = true;
  btn.textContent = `Resend code (${state.resendSeconds}s)`;
  state.resendTimer = setInterval(() => {
    state.resendSeconds -= 1;
    if (state.resendSeconds <= 0) {
      stopResendTimer();
      btn.disabled = false;
      btn.textContent = "Resend code";
      return;
    }
    btn.textContent = `Resend code (${state.resendSeconds}s)`;
  }, 1000);
}

function stopResendTimer() {
  if (state.resendTimer) {
    clearInterval(state.resendTimer);
    state.resendTimer = null;
  }
}

async function postJson(path, body) {
  const res = await fetch(apiUrl(path), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

async function sendOtp() {
  const contact = validateContact(false);
  if (!contact) return;

  state.contact = contact;
  const btn = $("send-otp-btn");
  btn.textContent = "Sending…";
  btn.disabled = true;
  $("search-err").textContent = "";

  try {
    const data = await postJson("/api/my-tickets/otp/send", {
      channel: state.method,
      contact,
      eventId: eventIdParam(),
    });
    state.otpSent = true;
    showOtpStep();
    startResendTimer(data.resendCooldownSeconds);
    if (data.message) {
      $("otp-ui-notice").textContent = data.message;
      $("otp-ui-notice").classList.remove("hidden");
    }
  } catch (err) {
    $("search-err").textContent = err.message;
  } finally {
    btn.textContent = "Send OTP";
    btn.disabled = false;
  }
}

function wireOtpInputs() {
  const digits = Array.from(document.querySelectorAll(".otp-digit"));
  digits.forEach((input, idx) => {
    input.addEventListener("input", () => {
      input.value = input.value.replace(/\D/g, "").slice(0, 1);
      if (input.value && idx < digits.length - 1) digits[idx + 1].focus();
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Backspace" && !input.value && idx > 0) digits[idx - 1].focus();
    });
    input.addEventListener("paste", (e) => {
      e.preventDefault();
      const paste = (e.clipboardData?.getData("text") || "").replace(/\D/g, "").slice(0, 6);
      paste.split("").forEach((ch, i) => {
        if (digits[i]) digits[i].value = ch;
      });
      if (paste.length >= 6) digits[5].focus();
      else if (paste.length > 0) digits[Math.min(paste.length, 5)].focus();
    });
  });
}

function renderTickets(data) {
  const resultsEl = $("results");
  resultsEl.innerHTML = "";

  if (!data.tickets?.length) {
    resultsEl.innerHTML = `<p style="text-align:center; color:var(--text-dim);">No tickets found.</p>`;
    return;
  }

  const summary = document.createElement("div");
  summary.className = "ticket-summary-banner";
  summary.innerHTML = `
    <span class="tsb-icon">🎟️</span>
    <span class="tsb-text">${data.tickets.length} ticket${data.tickets.length > 1 ? "s" : ""} found</span>
  `;
  resultsEl.appendChild(summary);

  data.tickets.forEach((ticket) => {
    const item = document.createElement("div");
    item.className = "ticket-item";

    const date = new Date(ticket.createdAt).toLocaleDateString("en-IN", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

    item.innerHTML = `
      <div class="ticket-info">
        <h4>${ticket.name}</h4>
        <p>ID: ${ticket.ticketId}</p>
        <p>Booked on: ${date} ${ticket.isUsed ? '<span style="color:var(--red)">(Used)</span>' : '<span style="color:var(--green)">(Active)</span>'}</p>
      </div>
      <a href="ticket.html?id=${ticket.ticketId}" class="view-btn">View Ticket</a>
    `;
    resultsEl.appendChild(item);
  });

  if (data.tickets.length > 1) {
    const allIds = data.tickets.map((t) => t.ticketId).join(",");
    const viewAll = document.createElement("div");
    viewAll.style.cssText = "text-align: center; margin-top: 1rem;";
    viewAll.innerHTML = `<a href="ticket.html?ids=${allIds}" class="view-btn" style="display: inline-flex; gap: 0.5rem; padding: 0.75rem 1.5rem;">🎟️ View All ${data.tickets.length} Tickets Together</a>`;
    resultsEl.appendChild(viewAll);
  }
}

function applyOtpConfig(cfg) {
  state.otpConfig = cfg;
  const hint = $("page-hint");

  if (cfg.directLookupEnabled) {
    $("step-direct").classList.remove("hidden");
    $("step-contact").classList.add("hidden");
    $("step-otp").classList.remove("visible");
    hint.innerHTML =
      "Enter the <strong>email</strong> or <strong>phone</strong> you used when booking.";
    $("direct-method-tabs")?.classList.remove("hidden");
    return;
  }

  $("step-direct").classList.add("hidden");
  $("step-contact").classList.remove("hidden");

  const methodTabs = document.querySelector("#step-contact .otp-method-tabs");
  if (cfg.mode === "email") {
    methodTabs?.classList.add("hidden");
    setMethod("email");
    hint.innerHTML = "We'll send a one-time code to your <strong>email</strong> from booking.";
  } else if (cfg.mode === "phone") {
    methodTabs?.classList.add("hidden");
    setMethod("phone");
    hint.innerHTML = "We'll send a one-time code to your <strong>phone</strong> from booking.";
  } else {
    methodTabs?.classList.remove("hidden");
    hint.innerHTML =
      "Verify with a one-time code sent to your <strong>email</strong> or <strong>phone</strong> from booking.";
    if (cfg.emailOtpEnabled && !cfg.phoneOtpEnabled) setMethod("email");
    else if (!cfg.emailOtpEnabled && cfg.phoneOtpEnabled) setMethod("phone");
  }
}

async function loadConfig() {
  try {
    const res = await fetch(apiUrl("/api/my-tickets/config"));
    const cfg = await res.json();
    if (!res.ok) throw new Error(cfg.error || "Failed to load settings");
    applyOtpConfig(cfg);
  } catch (err) {
    console.error(err);
    $("page-hint").textContent =
      "Could not load verification settings. Try again later.";
  }
}

function bindUi() {
  $("method-email")?.addEventListener("click", () => setMethod("email"));
  $("method-phone")?.addEventListener("click", () => setMethod("phone"));
  $("direct-method-email")?.addEventListener("click", () => setDirectMethod("email"));
  $("direct-method-phone")?.addEventListener("click", () => setDirectMethod("phone"));

  $("send-otp-btn")?.addEventListener("click", () => sendOtp());

  $("resend-otp-btn")?.addEventListener("click", async () => {
    if (state.resendSeconds > 0 || !state.contact) return;
    clearOtpInputs();
    $("otp-err").textContent = "";
    const btn = $("resend-otp-btn");
    btn.disabled = true;
    try {
      const data = await postJson("/api/my-tickets/otp/send", {
        channel: state.method,
        contact: state.contact,
        eventId: eventIdParam(),
      });
      startResendTimer(data.resendCooldownSeconds);
    } catch (err) {
      $("otp-err").textContent = err.message;
      btn.disabled = false;
    }
  });

  $("change-contact-btn")?.addEventListener("click", showContactStep);

  $("verify-otp-btn")?.addEventListener("click", async () => {
    const code = getOtpValue();
    const errEl = $("otp-err");
    const btn = $("verify-otp-btn");
    const resultsEl = $("results");

    if (code.length !== (state.otpConfig?.otpLength || 6)) {
      errEl.textContent = "Enter the full 6-digit code";
      return;
    }
    errEl.textContent = "";
    btn.textContent = "Verifying…";
    btn.disabled = true;
    resultsEl.innerHTML = "";

    try {
      const data = await postJson("/api/my-tickets/otp/verify", {
        channel: state.method,
        contact: state.contact,
        code,
        eventId: eventIdParam(),
      });
      renderTickets(data);
    } catch (err) {
      errEl.textContent = err.message;
    } finally {
      btn.textContent = "Verify & show tickets";
      btn.disabled = false;
    }
  });

  $("find-tickets-btn")?.addEventListener("click", async () => {
    const contact = validateContact(true);
    if (!contact) return;
    const btn = $("find-tickets-btn");
    const resultsEl = $("results");
    btn.textContent = "Searching…";
    btn.disabled = true;
    resultsEl.innerHTML = "";
    $("direct-search-err").textContent = "";

    try {
      const data = await postJson("/api/my-tickets/lookup", {
        channel: state.directMethod,
        contact,
        eventId: eventIdParam(),
      });
      renderTickets(data);
    } catch (err) {
      $("direct-search-err").textContent = err.message;
    } finally {
      btn.textContent = "Find my tickets";
      btn.disabled = false;
    }
  });
}

wireOtpInputs();
bindUi();
loadConfig();

(function () {
  const toggle = document.getElementById("mobile-menu-toggle");
  const menu = document.getElementById("mobile-menu");
  const bookBtn = document.getElementById("mobile-book-btn");
  if (!toggle) return;

  toggle.addEventListener("click", function () {
    const isOpen = menu.style.display === "flex";
    menu.style.display = isOpen ? "none" : "flex";
    toggle.classList.toggle("open", !isOpen);
  });

  bookBtn?.addEventListener("click", function () {
    menu.style.display = "none";
    toggle.classList.remove("open");
  });
})();