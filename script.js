const statusEl = document.getElementById("status");
const sourceFileEl = document.getElementById("source-file");
const table = document.getElementById("queue-table");
const thead = table.querySelector("thead");
const tbody = table.querySelector("tbody");
const startYearFilterEl = document.getElementById("start-year-filter");
const developerFilterEl = document.getElementById("developer-filter");
const developerSuggestionsEl = document.getElementById("developer-suggestions");
const prevPageBtn = document.getElementById("prev-page");
const nextPageBtn = document.getElementById("next-page");
const pageInfoEl = document.getElementById("page-info");

let isYearSelectorInitialized = false;
let developerInputDebounceId;
let currentDeveloperSuggestions = [];
let currentPage = 1;
const pageSize = 20;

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

async function loadQueuePreview() {
  const selectedYear = Number.parseInt(startYearFilterEl.value, 10);
  const minStartYear = Number.isNaN(selectedYear) ? 2022 : selectedYear;
  const developerQuery = developerFilterEl.value.trim();
  const exactDeveloperMatch = currentDeveloperSuggestions.find(
    (name) => name.toLowerCase() === developerQuery.toLowerCase(),
  );

  const searchParams = new URLSearchParams({
    min_start_year: String(minStartYear),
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

    sourceFileEl.textContent = `Source: ${data.source_file}`;
    const yearInfo = `Start Date year ≥ ${data.filter?.start_date_min_year ?? minStartYear}`;
    const developerInfo = data.filter?.developer_query
      ? `, Developer contains "${data.filter.developer_query}"`
      : "";
    const totalRows = data.pagination?.total_rows ?? data.filter?.filtered_row_count ?? data.rows.length;
    const startRow = totalRows === 0 ? 0 : (currentPage - 1) * pageSize + 1;
    const endRow = Math.min(currentPage * pageSize, totalRows);
    statusEl.textContent = `Showing rows ${startRow}-${endRow} of ${totalRows} (${yearInfo}${developerInfo}).`;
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
