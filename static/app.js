const runBtn = document.getElementById("run");
const groupEl = document.getElementById("group_by");
const startEl = document.getElementById("start_date");
const endEl = document.getElementById("end_date");
const tableWrap = document.getElementById("table-wrap");
const ctx = document.getElementById("chart").getContext("2d");
let chart;

// Tabs and lists
const tabButtons = document.querySelectorAll(".tab-btn");
const tabs = document.querySelectorAll(".tab");
const customersList = document.getElementById("customers-list");
const productsList = document.getElementById("products-list");
const customersFilter = document.getElementById("customers-filter");
const productsFilter = document.getElementById("products-filter");
const customersRefresh = document.getElementById("customers-refresh");
const productsRefresh = document.getElementById("products-refresh");
const customersStatsEl = document.getElementById("customers-stats");
const productsStatsEl = document.getElementById("products-stats");
const customersCitySelect = document.getElementById("customers-city");
const customersCountrySelect = document.getElementById("customers-country");
const customersCountEl = document.getElementById("customers-count");
const customersTotalEl = document.getElementById("customers-total");
const productsLineSelect = document.getElementById("products-line");
const productsCountEl = document.getElementById("products-count");
const productsTotalEl = document.getElementById("products-total");

async function fetchData() {
  const group_by = groupEl.value;
  const params = new URLSearchParams();
  params.set("group_by", group_by);
  if (startEl.value) params.set("start_date", startEl.value);
  if (endEl.value) params.set("end_date", endEl.value);

  const res = await fetch(`/api/stats/sales?${params.toString()}`);
  if (!res.ok) {
    tableWrap.innerText = "Error fetching data";
    return;
  }
  const j = await res.json();
  return j;
}

function renderTable(data) {
  tableWrap.innerHTML = "";
  const table = document.createElement("table");
  const thead = document.createElement("thead");
  const tbody = document.createElement("tbody");

  if (!data.data || data.data.length === 0) {
    tableWrap.innerText = "No data";
    return;
  }

  const cols = [...data.group_by, "total_sales"];
  const tr = document.createElement("tr");
  cols.forEach((c) => {
    const th = document.createElement("th");
    th.innerText = c;
    tr.appendChild(th);
  });
  thead.appendChild(tr);

  data.data.forEach((row) => {
    const tr = document.createElement("tr");
    cols.forEach((c) => {
      const td = document.createElement("td");
      td.innerText = row[c];
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });

  table.appendChild(thead);
  table.appendChild(tbody);
  tableWrap.appendChild(table);
}

function renderChart(data) {
  const labels = data.data.map((r) =>
    data.group_by.map((g) => r[g]).join(" - "),
  );
  const values = data.data.map((r) => r.total_sales);

  if (chart) chart.destroy();

  // palette for bars (repeats if more bars than colors)
  const palette = [
    "rgba(46,204,113,0.9)",
    "rgba(39,174,96,0.9)",
    "rgba(163,230,53,0.9)",
    "rgba(134,239,172,0.9)",
    "rgba(22,163,74,0.9)",
    "rgba(101,163,13,0.9)",
    "rgba(74,222,128,0.9)",
    "rgba(22,101,52,0.9)",
  ];
  const bg = labels.map((_, i) => palette[i % palette.length]);

  chart = new Chart(ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          label: "Total Sales",
          data: values,
          backgroundColor: bg,
          borderColor: bg.map((c) => c.replace(/0\.9\)$/, "1)")),
          borderWidth: 1,
        },
      ],
    },
    options: {
      responsive: true,
      plugins: {
        legend: { display: false, labels: { color: "#e8f8ea" } },
        tooltip: {
          backgroundColor: "#0b6b9a",
          titleColor: "#ffffff",
          bodyColor: "#ffffff",
          callbacks: {
            label: function (context) {
              let val = 0;
              if (context.parsed == null) {
                val = 0;
              } else if (
                typeof context.parsed === "object" &&
                context.parsed.y !== undefined
              ) {
                val = context.parsed.y;
              } else {
                val = context.parsed;
              }
              return typeof val === "number" ? val.toLocaleString() : val;
            },
          },
        },
      },
      scales: {
        x: {
          ticks: { color: "#e8f8ea" },
          grid: { color: "rgba(255,255,255,0.02)" },
        },
        y: {
          ticks: {
            color: "#e8f8ea",
            callback: (v) => (v >= 1000 ? v.toLocaleString() : v),
          },
          grid: { color: "rgba(255,255,255,0.04)" },
        },
      },
    },
  });
}

runBtn.addEventListener("click", async () => {
  runBtn.disabled = true;
  runBtn.innerText = "Loading...";
  try {
    const data = await fetchData();
    if (data) {
      renderTable(data);
      renderChart(data);
    }
  } finally {
    runBtn.disabled = false;
    runBtn.innerText = "Run";
  }
});

// Pies: top products and customers
let pieProductsChart = null;
let pieCustomersChart = null;

async function loadPieCharts() {
  // build common params from dashboard filters
  const params = new URLSearchParams();
  if (startEl.value) params.set("start_date", startEl.value);
  if (endEl.value) params.set("end_date", endEl.value);

  // Top products
  try {
    const resp = await fetch(
      `/api/stats/sales?group_by=product&${params.toString()}`,
    );
    if (resp.ok) {
      const j = await resp.json();
      const sorted = (j.data || [])
        .sort((a, b) => b.total_sales - a.total_sales)
        .slice(0, 8);
      const labels = sorted.map((r) => r.product || r.productName || "Unknown");
      const values = sorted.map((r) => r.total_sales);
      renderPie("pie-products", labels, values, "Products");
    }
  } catch (e) {
    console.warn("pie products error", e);
  }

  // Top customers
  try {
    const resp = await fetch(
      `/api/stats/sales?group_by=customer&${params.toString()}`,
    );
    if (resp.ok) {
      const j = await resp.json();
      const sorted = (j.data || [])
        .sort((a, b) => b.total_sales - a.total_sales)
        .slice(0, 8);
      const labels = sorted.map(
        (r) => r.customer || r.customerName || "Unknown",
      );
      const values = sorted.map((r) => r.total_sales);
      renderPie("pie-customers", labels, values, "Customers");
    }
  } catch (e) {
    console.warn("pie customers error", e);
  }
}

function renderPie(canvasId, labels, values, title) {
  const ctx = document.getElementById(canvasId)?.getContext("2d");
  if (!ctx) return;
  // destroy previous if exists
  if (canvasId === "pie-products" && pieProductsChart)
    pieProductsChart.destroy();
  if (canvasId === "pie-customers" && pieCustomersChart)
    pieCustomersChart.destroy();

  // compute total for percentage display
  const total = (values || []).reduce((s, v) => s + (v || 0), 0);
  const colors = [
    "#2ecc71",
    "#27ae60",
    "#a3e635",
    "#86efac",
    "#16a34a",
    "#65a30d",
    "#4ade80",
    "#166534",
  ];

  // keep labels raw for canvas but tooltips will show percentage; legend is kept clear and readable
  const cfg = {
    type: "pie",
    data: {
      labels: labels,
      datasets: [
        { data: values, backgroundColor: colors.slice(0, labels.length) },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false, // let CSS control height
      cutout: 0, // full pie (not doughnut)
      plugins: {
        legend: {
          position: "right",
          align: "start",
          labels: {
            color: "#e6f4ea",
            boxWidth: 14,
            padding: 8,
            font: { size: 13 },
            usePointStyle: false,
          },
        },
        tooltip: {
          backgroundColor: "#0b6b9a",
          titleColor: "#ffffff",
          bodyColor: "#ffffff",
          padding: 10,
          callbacks: {
            label: function (context) {
              const val = context.parsed || 0;
              const pct = total ? (val / total) * 100 : 0;
              // format with thousands separator
              const formatted =
                typeof val === "number" ? val.toLocaleString() : val;
              return `${context.label}: ${formatted} (${pct.toFixed(1)}%)`;
            },
          },
        },
        title: { display: false },
      },
    },
  };

  const chart = new Chart(ctx, cfg);
  if (canvasId === "pie-products") pieProductsChart = chart;
  if (canvasId === "pie-customers") pieCustomersChart = chart;
}

// After running main bar chart also refresh pies
const originalRender = renderChart;
renderChart = function (data) {
  originalRender(data);
  loadPieCharts();
};

// Load pies on initial page load so dashboard shows pies before Run
document.addEventListener("DOMContentLoaded", () => {
  // small delay to allow page elements
  setTimeout(() => {
    loadPieCharts();
  }, 250);
});

// Tab switching
tabButtons.forEach((btn) =>
  btn.addEventListener("click", () => {
    tabButtons.forEach((b) => b.classList.remove("active"));
    tabs.forEach((t) => t.classList.remove("active"));
    btn.classList.add("active");
    const target = btn.dataset.tab;
    document.getElementById("tab-" + target).classList.add("active");
    // Load content when tab is shown
    if (target === "customers") loadCustomers();
    if (target === "products") loadProducts();
  }),
);

// Customers / Products helpers
async function loadCustomers() {
  customersList.innerHTML = "Loading...";
  // fetch stats
  try {
    // build params from filters
    const params = new URLSearchParams();
    if (customersFilter.value) params.set("search", customersFilter.value);
    if (customersCitySelect && customersCitySelect.value)
      params.set("city", customersCitySelect.value);
    if (customersCountrySelect && customersCountrySelect.value)
      params.set("country", customersCountrySelect.value);

    const sres = await fetch(`/api/customers/stats?${params.toString()}`);
    if (sres.ok) {
      const s = await sres.json();
      const countText = (s.count || 0).toLocaleString();
      const creditText =
        s.total_credit_limit != null
          ? Number(s.total_credit_limit).toLocaleString()
          : "N/A";
      if (customersCountEl)
        customersCountEl.innerHTML = `<div class="stat-title">Customers</div><div class="stat-value">${countText}</div>`;
      if (customersTotalEl)
        customersTotalEl.innerHTML = `<div class="stat-title">Total credit</div><div class="stat-value">${creditText}</div>`;
    } else {
      if (customersCountEl) customersCountEl.innerText = "Stats unavailable";
      if (customersTotalEl) customersTotalEl.innerText = "Stats unavailable";
    }
  } catch (e) {
    if (customersCountEl) customersCountEl.innerText = "Stats error";
    if (customersTotalEl) customersTotalEl.innerText = "Stats error";
  }

  // fetch list
  try {
    // fetch customer list (increase limit for population of city/country selectors)
    const listParams = new URLSearchParams();
    if (customersFilter.value) listParams.set("search", customersFilter.value);
    if (customersCitySelect && customersCitySelect.value)
      listParams.set("city", customersCitySelect.value);
    if (customersCountrySelect && customersCountrySelect.value)
      listParams.set("country", customersCountrySelect.value);
    listParams.set("limit", "1000");
    const r = await fetch("/api/customers?" + listParams.toString());
    if (!r.ok) {
      customersList.innerText = "Error loading customers";
      return;
    }
    const arr = await r.json();
    if (!arr.length) {
      customersList.innerText = "No customers";
      return;
    }
    // populate city/country selects with available values (preserve selection)
    try {
      if (customersCitySelect) {
        const prev = customersCitySelect.value;
        const cities = Array.from(
          new Set(arr.map((c) => c.city || "Unknown")),
        ).sort();
        customersCitySelect.innerHTML =
          '<option value="">All cities</option>' +
          cities.map((c) => `<option value="${c}">${c}</option>`).join("");
        if (prev) customersCitySelect.value = prev;
      }
      if (customersCountrySelect) {
        const prevC = customersCountrySelect.value;
        const countries = Array.from(
          new Set(arr.map((c) => c.country || "Unknown")),
        ).sort();
        customersCountrySelect.innerHTML =
          '<option value="">All countries</option>' +
          countries.map((c) => `<option value="${c}">${c}</option>`).join("");
        if (prevC) customersCountrySelect.value = prevC;
      }
    } catch (e) {
      console.warn("populate selects error", e);
    }
    const ul = document.createElement("table");
    const thead = document.createElement("thead");
    const tbody = document.createElement("tbody");
    thead.innerHTML =
      "<tr><th>#</th><th>Name</th><th>Phone</th><th>City</th><th>Country</th></tr>";
    arr.forEach((c) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td>${c.customerNumber}</td><td>${c.customerName}</td><td>${c.phone || ""}</td><td>${c.city || ""}</td><td>${c.country || ""}</td>`;
      tbody.appendChild(tr);
    });
    ul.appendChild(thead);
    ul.appendChild(tbody);
    customersList.innerHTML = "";
    customersList.appendChild(ul);
  } catch (e) {
    customersList.innerText = "Error loading customers";
  }
}

async function loadProducts() {
  productsList.innerHTML = "Loading...";
  try {
    // build params from filters
    const params = new URLSearchParams();
    if (productsFilter.value) params.set("search", productsFilter.value);
    if (productsLineSelect && productsLineSelect.value)
      params.set("line", productsLineSelect.value);
    const sres = await fetch("/api/products/stats?" + params.toString());
    if (sres.ok) {
      const s = await sres.json();
      const countText = (s.count || 0).toLocaleString();
      const invText =
        s.total_inventory_value != null
          ? Number(s.total_inventory_value).toLocaleString()
          : "N/A";
      if (productsCountEl)
        productsCountEl.innerHTML = `<div class="stat-title">Products</div><div class="stat-value">${countText}</div>`;
      if (productsTotalEl)
        productsTotalEl.innerHTML = `<div class="stat-title">Total inventory</div><div class="stat-value">${invText}</div>`;
    } else {
      if (productsCountEl) productsCountEl.innerText = "Stats unavailable";
      if (productsTotalEl) productsTotalEl.innerText = "Stats unavailable";
    }
  } catch (e) {
    if (productsCountEl) productsCountEl.innerText = "Stats error";
    if (productsTotalEl) productsTotalEl.innerText = "Stats error";
  }

  try {
    // fetch product list (use limit to populate product-line select)
    const listParams = new URLSearchParams();
    if (productsFilter.value) listParams.set("search", productsFilter.value);
    if (productsLineSelect && productsLineSelect.value)
      listParams.set("line", productsLineSelect.value);
    listParams.set("limit", "1000");
    const r = await fetch("/api/products?" + listParams.toString());
    if (!r.ok) {
      productsList.innerText = "Error loading products";
      return;
    }
    const arr = await r.json();
    if (!arr.length) {
      productsList.innerText = "No products";
      return;
    }
    // populate product line select options
    try {
      if (productsLineSelect) {
        const prev = productsLineSelect.value;
        const lines = Array.from(
          new Set(arr.map((p) => p.productLine || "Other")),
        ).sort();
        productsLineSelect.innerHTML =
          '<option value="">All lines</option>' +
          lines.map((l) => `<option value="${l}">${l}</option>`).join("");
        if (prev) productsLineSelect.value = prev;
      }
    } catch (e) {
      console.warn("populate product lines error", e);
    }
    const ul = document.createElement("table");
    const thead = document.createElement("thead");
    const tbody = document.createElement("tbody");
    thead.innerHTML =
      "<tr><th>Code</th><th>Name</th><th>Line</th><th>In stock</th><th>Buy price</th></tr>";
    arr.forEach((p) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td>${p.productCode}</td><td>${p.productName}</td><td>${p.productLine || ""}</td><td>${p.quantityInStock || 0}</td><td>${p.buyPrice || ""}</td>`;
      tbody.appendChild(tr);
    });
    ul.appendChild(thead);
    ul.appendChild(tbody);
    productsList.innerHTML = "";
    productsList.appendChild(ul);
  } catch (e) {
    productsList.innerText = "Error loading products";
  }
}

customersRefresh.addEventListener("click", loadCustomers);
productsRefresh.addEventListener("click", loadProducts);

// Ensure only one tab is visible on load — enforce dashboard as default
document.addEventListener("DOMContentLoaded", () => {
  const allTabs = document.querySelectorAll(".tab");
  const allBtns = document.querySelectorAll(".tab-btn");
  // If multiple tabs mistakenly have .active, keep the first and remove others
  let kept = false;
  allTabs.forEach((t, i) => {
    if (t.classList.contains("active")) {
      if (!kept) {
        kept = true;
      } else {
        t.classList.remove("active");
      }
    }
  });
  // If none active, activate the dashboard tab
  if (!kept && allTabs[0]) allTabs[0].classList.add("active");

  // Align buttons: give only the corresponding button the active class
  const activeIndex = Array.from(allTabs).findIndex((t) =>
    t.classList.contains("active"),
  );
  allBtns.forEach((b, i) => {
    if (i === activeIndex) b.classList.add("active");
    else b.classList.remove("active");
  });
});
