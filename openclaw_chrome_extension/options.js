async function load() {
  const defaults = { bridgeHttp: "http://127.0.0.1:18793", token: "" };
  const data = await chrome.storage.sync.get(defaults);
  document.getElementById("bridgeHttp").value = String(data.bridgeHttp || defaults.bridgeHttp);
  document.getElementById("token").value = String(data.token || "");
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
}

document.getElementById("save").addEventListener("click", () => {
  save().catch((err) => {
    document.getElementById("status").textContent = err?.message || String(err);
  });
});

load().catch((err) => {
  document.getElementById("status").textContent = err?.message || String(err);
});

