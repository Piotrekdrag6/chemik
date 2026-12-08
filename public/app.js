"use strict";
const $ = (id) => document.getElementById(id);
let me = null,
  searchTimer = null,
  searchSequence = 0;
async function api(url, options = {}) {
  const headers = new Headers(options.headers || {});
  if (options.body && !(options.body instanceof FormData))
    headers.set("Content-Type", "application/json");
  if (me && options.method && options.method !== "GET")
    headers.set("X-CSRF-Token", me.csrf);
  let res;
  try {
    res = await fetch(url, { ...options, headers, credentials: "same-origin" });
  } catch {
    throw new Error("Nie można połączyć się z serwerem.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && url !== "/api/login") {
      me = null;
      showLogin();
    }
    throw new Error(data.error || "Błąd połączenia z serwerem.");
  }
  return data;
}
function showLogin() {
  $("loading").hidden = true;
  $("appView").hidden = true;
  $("loginView").hidden = false;
  $("password").value = "";
}
function showApp() {
  $("loading").hidden = true;
  $("loginView").hidden = true;
  $("appView").hidden = false;
  $("userName").textContent = `${me.name} (${me.role})`;
  $("addButton").hidden = me.role === "viewer";
  $("permissionNotice").hidden = me.role !== "viewer";
  go("home");
}
function globalError(error) {
  $("globalError").textContent = error.message;
  $("globalError").hidden = false;
}
async function updateStats() {
  try {
    const stats = await api("/api/stats");
    $("homeProducts").textContent = stats.products;
    $("productCount").textContent = stats.products;
    $("homeUsers").textContent = stats.users;
  } catch (e) {
    globalError(e);
  }
}
const titles = {
  home: "Panel zarządzania",
  products: "Dodaj mieszaninę",
  pending: "Materiały oczekujące",
  reports: "Zestawienia",
  documents: "Dokumenty",
  hazards: "Zagrożenia/SEVESO",
  charts: "Wykresy",
};
function go(page) {
  $("globalError").hidden = true;
  $("pageTitle").textContent = titles[page] || titles.home;
  $("homeView").hidden = page !== "home";
  $("productsView").hidden = page !== "products";
  $("futureView").hidden = page === "home" || page === "products";
  document.querySelectorAll(".nav [data-page]").forEach((b) => {
    const a = b.dataset.page === page;
    b.classList.toggle("active", a);
    if (a) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  if (page === "home" || page === "products") updateStats();
  if (page === "products") {
    tab(false);
    runSearch();
  }
}
document
  .querySelectorAll("[data-page]")
  .forEach((button) =>
    button.addEventListener("click", () => go(button.dataset.page)),
  );
function tab(history) {
  $("searchView").hidden = history;
  $("historyView").hidden = !history;
  for (const [id, on] of [
    ["searchTab", !history],
    ["historyTab", history],
  ]) {
    $(id).classList.toggle("selected", on);
    $(id).setAttribute("aria-pressed", String(on));
  }
  if (history) loadHistory();
}
$("searchTab").addEventListener("click", () => tab(false));
$("historyTab").addEventListener("click", () => tab(true));
function addCell(tr, text) {
  const td = document.createElement("td");
  td.textContent = text || "—";
  tr.append(td);
  return td;
}
async function runSearch() {
  const name = $("filterName").value.trim(),
    supplier = $("filterSupplier").value.trim(),
    seq = ++searchSequence;
  $("productRows").replaceChildren();
  $("searchStatus").textContent = "";
  if (!name && !supplier) {
    $("productEmpty").hidden = false;
    $("productEmpty").textContent =
      "Aby zobaczyć wyniki, wpisz nazwę produktu lub dostawcy w filtrze kolumny.";
    return;
  }
  $("productEmpty").hidden = false;
  $("productEmpty").textContent = "Wyszukiwanie…";
  try {
    const params = new URLSearchParams({ name, supplier }),
      rows = await api("/api/products?" + params);
    if (seq !== searchSequence) return;
    rows.forEach((p) => {
      const tr = document.createElement("tr");
      addCell(tr, p.name);
      addCell(tr, p.supplier);
      addCell(tr, p.places);
      $("productRows").append(tr);
    });
    $("productEmpty").hidden = rows.length > 0;
    $("productEmpty").textContent =
      "Nie znaleziono produktu. Możesz dodać produkt i kartę charakterystyki poniżej.";
    $("searchStatus").textContent =
      `Wyniki: ${rows.length}${rows.length === 100 ? " (maksymalnie 100; doprecyzuj filtr)" : ""}`;
  } catch (e) {
    if (seq !== searchSequence) return;
    $("productEmpty").hidden = false;
    $("productEmpty").textContent = e.message;
  }
}
for (const id of ["filterName", "filterSupplier"])
  $(id).addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchSequence++;
    searchTimer = setTimeout(runSearch, 250);
  });
async function loadHistory() {
  try {
    $("historyEmpty").hidden = false;
    $("historyEmpty").textContent = "Ładowanie…";
    const rows = await api("/api/documents");
    $("historyRows").replaceChildren();
    rows.forEach((d) => {
      const tr = document.createElement("tr");
      addCell(tr, d.product + (d.description ? " — " + d.description : ""));
      addCell(tr, d.creator);
      const date = new Date(d.created_at);
      addCell(
        tr,
        Number.isNaN(date.getTime())
          ? d.created_at
          : new Intl.DateTimeFormat("pl-PL").format(date),
      );
      const td = document.createElement("td"),
        a = document.createElement("a");
      a.href = "/api/documents/" + encodeURIComponent(d.id);
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = d.original_name + " ↗";
      td.append(a);
      tr.append(td);
      $("historyRows").append(tr);
    });
    $("historyEmpty").hidden = !!rows.length;
    $("historyEmpty").textContent =
      "Nie dodano jeszcze żadnych kart charakterystyki.";
  } catch (e) {
    $("historyEmpty").hidden = false;
    $("historyEmpty").textContent = e.message;
  }
}
async function loadPlaces() {
  const places = await api("/api/places");
  $("places").replaceChildren();
  places.forEach((p) => {
    const label = document.createElement("label"),
      input = document.createElement("input");
    label.className = "place";
    input.type = "checkbox";
    input.value = p.id;
    input.name = "place";
    label.append(input, document.createTextNode(p.name));
    $("places").append(label);
  });
  if (!places.length)
    $("places").textContent = "Brak skonfigurowanych miejsc użycia.";
}
$("addButton").addEventListener("click", async () => {
  $("productForm").reset();
  $("formError").textContent = "";
  $("name").value = $("filterName").value.trim();
  $("supplier").value = $("filterSupplier").value.trim();
  $("places").textContent = "Ładowanie…";
  $("saveProduct").disabled = true;
  $("dialog").showModal();
  try {
    await loadPlaces();
    $("saveProduct").disabled = false;
  } catch (e) {
    $("places").textContent = "Nie udało się pobrać miejsc użycia.";
    $("formError").textContent = e.message;
  }
});
$("cancelDialog").addEventListener("click", () => $("dialog").close());
$("closeDialog").addEventListener("click", () => $("dialog").close());
$("dialog").addEventListener("close", () => {
  if (!$("addButton").hidden) $("addButton").focus();
});
$("productForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("name").value.trim(),
    supplier = $("supplier").value.trim(),
    files = Array.from($("files").files);
  $("formError").textContent = "";
  if (!name || !supplier) {
    $("formError").textContent = "Podaj nazwę produktu i dostawcę.";
    return;
  }
  if (
    !files.length ||
    files.length > 5 ||
    files.some(
      (f) =>
        !f.name.toLowerCase().endsWith(".pdf") || f.size > 10 * 1024 * 1024,
    )
  ) {
    $("formError").textContent =
      "Wybierz od 1 do 5 plików PDF o maksymalnym rozmiarze 10 MB każdy.";
    return;
  }
  const body = new FormData();
  body.set("name", name);
  body.set("supplier", supplier);
  body.set("description", $("description").value.trim());
  body.set(
    "places",
    JSON.stringify(
      Array.from(document.querySelectorAll("input[name=place]:checked"), (i) =>
        Number(i.value),
      ),
    ),
  );
  files.forEach((f) => body.append("files", f));
  $("saveProduct").disabled = true;
  try {
    await api("/api/products", { method: "POST", body });
    $("dialog").close();
    $("filterName").value = name;
    $("filterSupplier").value = "";
    await Promise.all([updateStats(), runSearch()]);
  } catch (err) {
    $("formError").textContent = err.message;
  } finally {
    $("saveProduct").disabled = false;
  }
});
$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const button = e.currentTarget.querySelector("button");
  button.disabled = true;
  $("loginError").textContent = "";
  try {
    await api("/api/login", {
      method: "POST",
      body: JSON.stringify({
        email: $("email").value,
        password: $("password").value,
      }),
    });
    $("password").value = "";
    me = await api("/api/me");
    showApp();
  } catch (err) {
    $("loginError").textContent = err.message;
  } finally {
    button.disabled = false;
  }
});
$("logout").addEventListener("click", async () => {
  try {
    await api("/api/logout", { method: "POST" });
    me = null;
    showLogin();
  } catch (e) {
    globalError(e);
  }
});
(async () => {
  try {
    me = await api("/api/me");
    showApp();
  } catch (err) {
    showLogin();
    if (!/Zaloguj|Sesja wygasła/.test(err.message))
      $("loginError").textContent = err.message;
  }
})();
