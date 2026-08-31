const statusEl = document.getElementById("status");
const sourceFileEl = document.getElementById("source-file");
const table = document.getElementById("queue-table");
const thead = table.querySelector("thead");
const tbody = table.querySelector("tbody");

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
  try {
    const response = await fetch("/api/queue-preview");
    if (!response.ok) {
      throw new Error(`Request failed: ${response.status}`);
    }

    const data = await response.json();
    renderTable(data.columns, data.rows);

    sourceFileEl.textContent = `Source: ${data.source_file}`;
    statusEl.textContent = `Showing ${data.rows.length} rows.`;
  } catch (error) {
    statusEl.textContent = `Could not load data preview. ${error.message}`;
    statusEl.classList.add("error");
  }
}

loadQueuePreview();
