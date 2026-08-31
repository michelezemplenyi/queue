const statusEl = document.getElementById("status");
const sourceFileEl = document.getElementById("source-file");
const table = document.getElementById("queue-table");
const thead = table.querySelector("thead");
const tbody = table.querySelector("tbody");
const startYearFilterEl = document.getElementById("start-year-filter");

let isYearSelectorInitialized = false;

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

  try {
    const response = await fetch(
      `/api/queue-preview?min_start_year=${encodeURIComponent(minStartYear)}`,
    );
    if (!response.ok) {
      throw new Error(`Request failed: ${response.status}`);
    }

    const data = await response.json();
    renderTable(data.columns, data.rows);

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
    statusEl.textContent = `Showing ${data.rows.length} of ${data.filter?.filtered_row_count ?? data.rows.length} rows (Start Date year ≥ ${data.filter?.start_date_min_year ?? minStartYear}).`;
    statusEl.classList.remove("error");
  } catch (error) {
    statusEl.textContent = `Could not load data preview. ${error.message}`;
    statusEl.classList.add("error");
  }
}

startYearFilterEl.addEventListener("change", () => {
  loadQueuePreview();
});

loadQueuePreview();
