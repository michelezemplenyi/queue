const statusEl = document.getElementById("status");
const sourceFileEl = document.getElementById("source-file");
const table = document.getElementById("queue-table");
const thead = table.querySelector("thead");
const tbody = table.querySelector("tbody");
const startYearFilterEl = document.getElementById("start-year-filter");
const developerFilterEl = document.getElementById("developer-filter");
const developerSuggestionsEl = document.getElementById("developer-suggestions");

let isYearSelectorInitialized = false;
let developerInputDebounceId;
let currentDeveloperSuggestions = [];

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

  rows.slice(0, 10).forEach((row) => {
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

async function loadQueuePreview() {
  const selectedYear = Number.parseInt(startYearFilterEl.value, 10);
  const minStartYear = Number.isNaN(selectedYear) ? 2022 : selectedYear;
  const developerQuery = developerFilterEl.value.trim();
  const exactDeveloperMatch = currentDeveloperSuggestions.find(
    (name) => name.toLowerCase() === developerQuery.toLowerCase(),
  );

  const searchParams = new URLSearchParams({
    min_start_year: String(minStartYear),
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

    sourceFileEl.textContent = `Source: ${data.source_file}`;
    const yearInfo = `Start Date year ≥ ${data.filter?.start_date_min_year ?? minStartYear}`;
    const developerInfo = data.filter?.developer_query
      ? `, Developer contains "${data.filter.developer_query}"`
      : "";
    statusEl.textContent = `Showing ${data.rows.length} of ${data.filter?.filtered_row_count ?? data.rows.length} rows (${yearInfo}${developerInfo}).`;
    statusEl.classList.remove("error");
  } catch (error) {
    statusEl.textContent = `Could not load data preview. ${error.message}`;
    statusEl.classList.add("error");
  }
}

startYearFilterEl.addEventListener("change", () => {
  loadQueuePreview();
});

developerFilterEl.addEventListener("input", () => {
  window.clearTimeout(developerInputDebounceId);
  developerInputDebounceId = window.setTimeout(() => {
    loadQueuePreview();
  }, 200);
});

developerFilterEl.addEventListener("change", () => {
  loadQueuePreview();
});

loadQueuePreview();
