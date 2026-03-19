async function load() {
  const defaults = { bridgeHttp: "http://127.0.0.1:18793", token: "" };
  const data = await chrome.storage.sync.get(defaults);
  document.getElementById("bridgeHttp").value = String(data.bridgeHttp || defaults.bridgeHttp);
  document.getElementById("token").value = String(data.token || "");
}

function setDebugText(text) {
  const el = document.getElementById("debug");
  if (!el) return;
  el.textContent = text;
}

async function refreshDebug() {
  try {
    const resp = await chrome.runtime.sendMessage({ type: "getDebugStatus" });
    setDebugText(JSON.stringify(resp, null, 2));
  } catch (err) {
    setDebugText(err?.message || String(err));
  }
}

async function save() {
  const bridgeHttp = String(document.getElementById("bridgeHttp").value || "").trim();
  const token = String(document.getElementById("token").value || "").trim();
  await chrome.storage.sync.set({
    bridgeHttp: bridgeHttp || "http://127.0.0.1:18793",
    token,
  });
  const status = document.getElementById("status");
  status.textContent = "Saved";
  setTimeout(() => {
    status.textContent = "";
  }, 1200);
  await refreshDebug();
}

let autosaveTimer = null;
function scheduleAutoSave() {
  if (autosaveTimer) clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => {
    save().catch((err) => {
      const status = document.getElementById("status");
      if (status) status.textContent = err?.message || String(err);
    });
  }, 300);
}

document.getElementById("save").addEventListener("click", () => {
  save().catch((err) => {
    document.getElementById("status").textContent = err?.message || String(err);
  });
});

document.getElementById("bridgeHttp").addEventListener("input", scheduleAutoSave);
document.getElementById("token").addEventListener("input", scheduleAutoSave);

document.getElementById("refreshDebug").addEventListener("click", () => {
  refreshDebug();
});

document.getElementById("openJson").addEventListener("click", async () => {
  const defaults = { bridgeHttp: "http://127.0.0.1:18793" };
  const data = await chrome.storage.sync.get(defaults);
  const base = String(data.bridgeHttp || defaults.bridgeHttp).trim() || defaults.bridgeHttp;
  const url = new URL("/json", base);
  await chrome.tabs.create({ url: url.toString() });
});

load().catch((err) => {
  document.getElementById("status").textContent = err?.message || String(err);
});

refreshDebug();
