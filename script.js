const statusEl = document.getElementById("status");
const sourceFileEl = document.getElementById("source-file");
const table = document.getElementById("queue-table");
const thead = table.querySelector("thead");
const tbody = table.querySelector("tbody");
const startYearFilterEl = document.getElementById("start-year-filter");
const minPvEssFilterEl = document.getElementById("min-pv-ess-filter");
const maxPvEssFilterEl = document.getElementById("max-pv-ess-filter");
const developerFilterEl = document.getElementById("developer-filter");
const developerSuggestionsEl = document.getElementById("developer-suggestions");
const prevPageBtn = document.getElementById("prev-page");
const nextPageBtn = document.getElementById("next-page");
const pageInfoEl = document.getElementById("page-info");
const projectCompleteChartEl = document.getElementById("project-complete-chart");
const topDevelopersChartEl = document.getElementById("top-developers-chart");
const pvEssScatterChartEl = document.getElementById("pv-ess-scatter-chart");
const cesirCostBoxplotChartEl = document.getElementById("cesir-cost-boxplot-chart");

let isYearSelectorInitialized = false;
let developerInputDebounceId;
let pvEssInputDebounceId;
let currentDeveloperSuggestions = [];
let currentPage = 1;
const pageSize = 20;
let projectCompleteChart;
let topDevelopersChart;
let pvEssScatterChart;
let cesirCostBoxplotChart;

function renderTable(columns, rows) {
  thead.innerHTML = "";
  tbody.innerHTML = "";

  const headerRow = document.createElement("tr");
  columns.forEach((column) => {
    const th = document.createElement("th");
    th.textContent = column;
    headerRow.appendChild(th);
  });
  thead.appendChild(headerRow);

  rows.forEach((row) => {
    const tr = document.createElement("tr");
    columns.forEach((column) => {
      const td = document.createElement("td");
      td.textContent = row[column] ?? "";
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });

  const tableWrap = document.querySelector(".table-wrap");
  if (tableWrap) {
    tableWrap.scrollLeft = 0;
  }
}

function updatePaginationControls(pagination) {
  const page = pagination?.page ?? 1;
  const totalPages = pagination?.total_pages ?? 1;

  pageInfoEl.textContent = `Page ${page} of ${totalPages}`;
  prevPageBtn.disabled = page <= 1;
  nextPageBtn.disabled = page >= totalPages;
}

function renderProjectCompleteChart(summary) {
  if (!projectCompleteChartEl || typeof window.Chart !== "function") {
    return;
  }

  const counts = summary?.project_complete_counts ?? { Y: 0, N: 0, W: 0 };
  const labels = ["Y", "N", "W"];
  const values = labels.map((label) => Number(counts[label] ?? 0));

  if (projectCompleteChart) {
    projectCompleteChart.data.datasets[0].data = values;
    projectCompleteChart.update();
    return;
  }

  projectCompleteChart = new window.Chart(projectCompleteChartEl, {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          label: "# of Applications",
          data: values,
          backgroundColor: ["#1f6feb", "#f59e0b", "#8b5cf6"],
          borderWidth: 0,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false,
        },
      },
      scales: {
        x: {
          title: {
            display: true,
            text: "Project Complete (Y/N/W)",
          },
        },
        y: {
          beginAtZero: true,
          ticks: {
            precision: 0,
          },
          title: {
            display: true,
            text: "# of Applications",
          },
        },
      },
    },
  });
}

function renderCesirCostBoxplotChart(summary) {
  if (!cesirCostBoxplotChartEl || typeof window.Chart !== "function") {
    return;
  }

  const labels = summary?.cesir_cost_boxplot?.labels ?? ["Y", "N", "W"];
  const boxes = summary?.cesir_cost_boxplot?.boxes ?? [
    { min: 0, q1: 0, median: 0, q3: 0, max: 0 },
    { min: 0, q1: 0, median: 0, q3: 0, max: 0 },
    { min: 0, q1: 0, median: 0, q3: 0, max: 0 },
  ];

  if (cesirCostBoxplotChart) {
    cesirCostBoxplotChart.data.labels = labels;
    cesirCostBoxplotChart.data.datasets[0].data = boxes;
    cesirCostBoxplotChart.update();
    return;
  }

  cesirCostBoxplotChart = new window.Chart(cesirCostBoxplotChartEl, {
    type: "boxplot",
    data: {
      labels,
      datasets: [
        {
          label: "CESIR Study cost paid by applicant",
          data: boxes,
          backgroundColor: "rgba(24, 233, 142, 0.45)",
          borderColor: "#10b981",
          borderWidth: 1.5,
          outlierColor: "#f59e0b",
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false,
        },
      },
      scales: {
        x: {
          title: {
            display: true,
            text: "Project Complete (Y/N/W)",
          },
        },
        y: {
          beginAtZero: true,
          title: {
            display: true,
            text: "CESIR Study cost paid by applicant ($)",
          },
          ticks: {
            callback(value) {
              return `$${Number(value).toLocaleString()}`;
            },
          },
        },
      },
    },
  });
}

function renderTopDevelopersChart(summary) {
  if (!topDevelopersChartEl || typeof window.Chart !== "function") {
    return;
  }

  const topDevelopers = summary?.top_developers ?? [];
  const labels = topDevelopers.map((item) => item.developer ?? "");
  const values = topDevelopers.map((item) => Number(item.applications ?? 0));

  if (topDevelopersChart) {
    topDevelopersChart.data.labels = labels;
    topDevelopersChart.data.datasets[0].data = values;
    topDevelopersChart.update();
    return;
  }

  topDevelopersChart = new window.Chart(topDevelopersChartEl, {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          label: "# of Applications",
          data: values,
          backgroundColor: "#18e98e",
          borderWidth: 0,
        },
      ],
    },
    options: {
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false,
        },
      },
      scales: {
        x: {
          beginAtZero: true,
          ticks: {
            precision: 0,
          },
          title: {
            display: true,
            text: "# of Applications",
          },
        },
        y: {
          title: {
            display: true,
            text: "Developer",
          },
        },
      },
    },
  });
}

function renderPvEssScatterChart(summary) {
  if (!pvEssScatterChartEl || typeof window.Chart !== "function") {
    return;
  }

  const points = summary?.pv_vs_ess_points ?? [];

  if (pvEssScatterChart) {
    pvEssScatterChart.data.datasets[0].data = points;
    pvEssScatterChart.update();
    return;
  }

  pvEssScatterChart = new window.Chart(pvEssScatterChartEl, {
    type: "scatter",
    data: {
      datasets: [
        {
          label: "Applications",
          data: points,
          pointRadius: 3,
          pointHoverRadius: 4,
          pointBackgroundColor: "rgba(31, 111, 235, 0.45)",
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false,
        },
      },
      scales: {
        x: {
          beginAtZero: true,
          title: {
            display: true,
            text: "PV (kWAC)",
          },
        },
        y: {
          beginAtZero: true,
          title: {
            display: true,
            text: "ESS (kWAC)",
          },
        },
      },
    },
  });
}

async function loadQueuePreview() {
  const selectedYear = Number.parseInt(startYearFilterEl.value, 10);
  const minStartYear = Number.isNaN(selectedYear) ? 2022 : selectedYear;
  const parsedMinPvEss = Number.parseFloat(minPvEssFilterEl.value);
  const parsedMaxPvEss = Number.parseFloat(maxPvEssFilterEl.value);
  let minPvEssKwac = Number.isNaN(parsedMinPvEss) ? 50 : parsedMinPvEss;
  let maxPvEssKwac = Number.isNaN(parsedMaxPvEss) ? 5000 : parsedMaxPvEss;
  if (maxPvEssKwac < minPvEssKwac) {
    const temp = minPvEssKwac;
    minPvEssKwac = maxPvEssKwac;
    maxPvEssKwac = temp;
  }
  const developerQuery = developerFilterEl.value.trim();
  const exactDeveloperMatch = currentDeveloperSuggestions.find(
    (name) => name.toLowerCase() === developerQuery.toLowerCase(),
  );

  const searchParams = new URLSearchParams({
    min_start_year: String(minStartYear),
    min_pv_ess_kwac: String(minPvEssKwac),
    max_pv_ess_kwac: String(maxPvEssKwac),
    page: String(currentPage),
    page_size: String(pageSize),
  });

  if (developerQuery) {
    searchParams.set("developer_query", developerQuery);
  }

  if (exactDeveloperMatch) {
    searchParams.set("developer", exactDeveloperMatch);
  }

  try {
    const response = await fetch(`/api/queue-preview?${searchParams.toString()}`);
    if (!response.ok) {
      throw new Error(`Request failed: ${response.status}`);
    }

    const data = await response.json();
    renderTable(data.columns, data.rows);
    renderProjectCompleteChart(data.summary);
    renderCesirCostBoxplotChart(data.summary);
    renderTopDevelopersChart(data.summary);
    renderPvEssScatterChart(data.summary);
    currentPage = data.pagination?.page ?? currentPage;
    updatePaginationControls(data.pagination);
    currentDeveloperSuggestions = data.filter?.developer_suggestions ?? [];
    developerSuggestionsEl.innerHTML = "";
    currentDeveloperSuggestions.forEach((developerName) => {
      const option = document.createElement("option");
      option.value = developerName;
      developerSuggestionsEl.appendChild(option);
    });

    if (!isYearSelectorInitialized) {
      const years = [...(data.filter?.available_start_years ?? [])].sort((a, b) => b - a);

      startYearFilterEl.innerHTML = "";
      years.forEach((year) => {
        const option = document.createElement("option");
        option.value = String(year);
        option.textContent = String(year);
        startYearFilterEl.appendChild(option);
      });

      const defaultYear = String(data.filter?.start_date_min_year ?? 2022);
      if (!years.includes(Number(defaultYear))) {
        const option = document.createElement("option");
        option.value = defaultYear;
        option.textContent = defaultYear;
        startYearFilterEl.appendChild(option);
      }

      startYearFilterEl.value = defaultYear;
      isYearSelectorInitialized = true;
    }

    minPvEssFilterEl.value = String(data.filter?.pv_ess_min_kwac ?? minPvEssKwac);
    maxPvEssFilterEl.value = String(data.filter?.pv_ess_max_kwac ?? maxPvEssKwac);

    sourceFileEl.textContent = `Source: ${data.source_file}`;
    const yearInfo = `Start Date year ≥ ${data.filter?.start_date_min_year ?? minStartYear}`;
    const pvEssInfo = `, PV+ESS between ${data.filter?.pv_ess_min_kwac ?? minPvEssKwac}-${data.filter?.pv_ess_max_kwac ?? maxPvEssKwac} kWAC`;
    const developerInfo = data.filter?.developer_query
      ? `, Developer contains "${data.filter.developer_query}"`
      : "";
    const totalRows = data.pagination?.total_rows ?? data.filter?.filtered_row_count ?? data.rows.length;
    const startRow = totalRows === 0 ? 0 : (currentPage - 1) * pageSize + 1;
    const endRow = Math.min(currentPage * pageSize, totalRows);
    statusEl.textContent = `Showing rows ${startRow}-${endRow} of ${totalRows} (${yearInfo}${pvEssInfo}${developerInfo}).`;
    statusEl.classList.remove("error");
  } catch (error) {
    statusEl.textContent = `Could not load data preview. ${error.message}`;
    statusEl.classList.add("error");
  }
}

startYearFilterEl.addEventListener("change", () => {
  currentPage = 1;
  loadQueuePreview();
});

minPvEssFilterEl.addEventListener("input", () => {
  window.clearTimeout(pvEssInputDebounceId);
  pvEssInputDebounceId = window.setTimeout(() => {
    currentPage = 1;
    loadQueuePreview();
  }, 250);
});

maxPvEssFilterEl.addEventListener("input", () => {
  window.clearTimeout(pvEssInputDebounceId);
  pvEssInputDebounceId = window.setTimeout(() => {
    currentPage = 1;
    loadQueuePreview();
  }, 250);
});

minPvEssFilterEl.addEventListener("change", () => {
  currentPage = 1;
  loadQueuePreview();
});

maxPvEssFilterEl.addEventListener("change", () => {
  currentPage = 1;
  loadQueuePreview();
});

developerFilterEl.addEventListener("input", () => {
  window.clearTimeout(developerInputDebounceId);
  developerInputDebounceId = window.setTimeout(() => {
    currentPage = 1;
    loadQueuePreview();
  }, 200);
});

developerFilterEl.addEventListener("change", () => {
  currentPage = 1;
  loadQueuePreview();
});

prevPageBtn.addEventListener("click", () => {
  if (currentPage > 1) {
    currentPage -= 1;
    loadQueuePreview();
  }
});

nextPageBtn.addEventListener("click", () => {
  currentPage += 1;
  loadQueuePreview();
});

loadQueuePreview();
