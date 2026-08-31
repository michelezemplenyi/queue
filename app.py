from __future__ import annotations

import json
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import pandas as pd

ROOT_DIR = Path(__file__).resolve().parent
DATA_DIR = ROOT_DIR / "data"
HOST = "127.0.0.1"
PORT = 8000


def build_box_stats(values: pd.Series) -> dict[str, float]:
    if values.empty:
        return {
            "min": 0.0,
            "q1": 0.0,
            "median": 0.0,
            "q3": 0.0,
            "max": 0.0,
        }

    numeric_values = values.astype(float)
    return {
        "min": float(numeric_values.min()),
        "q1": float(numeric_values.quantile(0.25)),
        "median": float(numeric_values.quantile(0.50)),
        "q3": float(numeric_values.quantile(0.75)),
        "max": float(numeric_values.max()),
    }


def find_csv_file() -> Path:
    csv_files = sorted(DATA_DIR.glob("*.csv"))
    if not csv_files:
        raise FileNotFoundError("No CSV files found in the data folder.")
    return csv_files[0]


def read_preview_rows(
    page: int = 1,
    page_size: int = 20,
    min_start_year: int = 2022,
    min_pv_ess_kwac: float = 50,
    max_pv_ess_kwac: float = 5000,
    developer_query: str = "",
    developer_exact: str = "",
) -> dict:
    csv_path = find_csv_file()
    # Read with pandas, then explicitly use row 3 (index 2) as header.
    raw = pd.read_csv(
        csv_path,
        header=None,
        dtype=str,
        encoding="utf-8-sig",
        keep_default_na=False,
    )

    if len(raw.index) < 1:
        raise ValueError("CSV must contain at least three rows.")

    header = (
        raw.iloc[0]
        .fillna("")
        .astype(str)
        .str.replace(r"\s+", " ", regex=True)
        .str.strip()
    )
    dataframe = raw.iloc[1:].copy()
    dataframe.columns = header

    dataframe = dataframe.apply(
        lambda column: column.astype(str).str.replace(r"\s+", " ", regex=True).str.strip()
    )
    dataframe = dataframe[dataframe.ne("").any(axis=1)]

    # Defensive: if a repeated header row appears in data, remove it.
    if not dataframe.empty:
        first_row = dataframe.iloc[0].astype(str)
        repeated_header_matches = int((first_row.values == header.values).sum())
        if repeated_header_matches >= max(3, len(header) // 2):
            dataframe = dataframe.iloc[1:]

    pv_column = "PV (kWAC)"
    ess_column = "ESS (kWAC)"
    pv_ess_column = "PV+ESS (kWAC)"
    if pv_column in dataframe.columns and ess_column in dataframe.columns:
        pv_values = pd.to_numeric(
            dataframe[pv_column].astype(str).str.replace(",", "", regex=False).str.strip(),
            errors="coerce",
        )
        ess_values = pd.to_numeric(
            dataframe[ess_column].astype(str).str.replace(",", "", regex=False).str.strip(),
            errors="coerce",
        )
        pv_ess_values = pv_values.fillna(0) + ess_values.fillna(0)
        formatted_pv_ess = pv_ess_values.map(
            lambda value: str(int(value)) if float(value).is_integer() else f"{value:.2f}".rstrip("0").rstrip(".")
        )

        insert_at = dataframe.columns.get_loc(ess_column) + 1
        if pv_ess_column in dataframe.columns:
            dataframe[pv_ess_column] = formatted_pv_ess
        else:
            dataframe.insert(insert_at, pv_ess_column, formatted_pv_ess)

        if max_pv_ess_kwac < min_pv_ess_kwac:
            min_pv_ess_kwac, max_pv_ess_kwac = max_pv_ess_kwac, min_pv_ess_kwac

        dataframe["_pv_ess_numeric"] = pv_ess_values
        dataframe = dataframe[
            (dataframe["_pv_ess_numeric"] >= float(min_pv_ess_kwac))
            & (dataframe["_pv_ess_numeric"] <= float(max_pv_ess_kwac))
        ]
        dataframe = dataframe.drop(columns=["_pv_ess_numeric"])

    start_date_column = "Start Date"
    developer_column = "Developer"
    if start_date_column in dataframe.columns:
        cleaned_start_dates = dataframe[start_date_column].replace("", pd.NA)
        try:
            parsed_start_dates = pd.to_datetime(
                cleaned_start_dates,
                format="mixed",
                errors="coerce",
            )
        except TypeError:
            parsed_start_dates = pd.to_datetime(cleaned_start_dates, errors="coerce")

        dataframe["_start_year"] = parsed_start_dates.dt.year
        available_start_years = sorted(
            {
                int(year)
                for year in dataframe["_start_year"].dropna().astype(int).tolist()
            }
        )
        dataframe = dataframe[
            dataframe["_start_year"].notna()
            & (dataframe["_start_year"] >= int(min_start_year))
        ]
        dataframe = dataframe.drop(columns=["_start_year"])
    else:
        available_start_years = []

    developer_query = (developer_query or "").strip()
    developer_exact = (developer_exact or "").strip()
    developer_suggestions: list[str] = []

    if developer_column in dataframe.columns:
        developer_series = dataframe[developer_column].fillna("").astype(str).str.strip()
        unique_developers = sorted({name for name in developer_series.tolist() if name})

        if developer_query:
            developer_query_lower = developer_query.lower()
            developer_suggestions = [
                name for name in unique_developers if developer_query_lower in name.lower()
            ][:20]

            dataframe = dataframe[
                developer_series.str.contains(developer_query, case=False, regex=False)
            ]

        if developer_exact:
            developer_series = dataframe[developer_column].fillna("").astype(str).str.strip()
            dataframe = dataframe[
                developer_series.str.casefold() == developer_exact.casefold()
            ]

    project_complete_column = "Project Complete (Y/N/W)"
    project_complete_counts = {"Y": 0, "N": 0, "W": 0}
    if project_complete_column in dataframe.columns:
        project_complete_series = (
            dataframe[project_complete_column]
            .fillna("")
            .astype(str)
            .str.strip()
            .str.upper()
            .str.extract(r"^([YNW])", expand=False)
        )
        counts = project_complete_series.value_counts()
        for key in project_complete_counts:
            project_complete_counts[key] = int(counts.get(key, 0))

    top_developers: list[dict[str, int | str]] = []
    if developer_column in dataframe.columns:
        top_developer_counts = (
            dataframe[developer_column]
            .fillna("")
            .astype(str)
            .str.strip()
        )
        top_developer_counts = top_developer_counts[top_developer_counts != ""]
        counts = top_developer_counts.value_counts().head(10)
        top_developers = [
            {"developer": str(name), "applications": int(count)}
            for name, count in counts.items()
        ]

    cesir_cost_boxplot = {
        "labels": ["Y", "N", "W"],
        "boxes": [
            {"min": 0.0, "q1": 0.0, "median": 0.0, "q3": 0.0, "max": 0.0},
            {"min": 0.0, "q1": 0.0, "median": 0.0, "q3": 0.0, "max": 0.0},
            {"min": 0.0, "q1": 0.0, "median": 0.0, "q3": 0.0, "max": 0.0},
        ],
    }
    cesir_cost_column = "CESIR Study cost paid by applicant"
    if project_complete_column in dataframe.columns and cesir_cost_column in dataframe.columns:
        completion_series = (
            dataframe[project_complete_column]
            .fillna("")
            .astype(str)
            .str.strip()
            .str.upper()
            .str.extract(r"^([YNW])", expand=False)
        )
        cesir_cost_series = pd.to_numeric(
            dataframe[cesir_cost_column]
            .fillna("")
            .astype(str)
            .str.strip()
            .str.replace(r"[^0-9.\-]", "", regex=True),
            errors="coerce",
        ).fillna(0.0)

        cesir_cost_boxplot["boxes"] = [
            build_box_stats(cesir_cost_series[completion_series == category])
            for category in cesir_cost_boxplot["labels"]
        ]

    pv_vs_ess_points: list[dict[str, float]] = []
    if pv_column in dataframe.columns and ess_column in dataframe.columns:
        pv_series = pd.to_numeric(
            dataframe[pv_column].astype(str).str.replace(",", "", regex=False).str.strip(),
            errors="coerce",
        ).fillna(0)
        ess_series = pd.to_numeric(
            dataframe[ess_column].astype(str).str.replace(",", "", regex=False).str.strip(),
            errors="coerce",
        ).fillna(0)
        pv_vs_ess_points = [
            {"x": float(pv), "y": float(ess)}
            for pv, ess in zip(pv_series.tolist(), ess_series.tolist())
        ]

    total_rows = int(len(dataframe.index))
    page = max(1, int(page))
    page_size = max(1, int(page_size))
    total_pages = max(1, (total_rows + page_size - 1) // page_size)
    if page > total_pages:
        page = total_pages

    start_index = (page - 1) * page_size
    end_index = start_index + page_size

    preview = dataframe.iloc[start_index:end_index].fillna("")
    columns = [str(column) for column in dataframe.columns.tolist()]
    rows = preview.to_dict(orient="records")

    return {
        "source_file": csv_path.name,
        "columns": columns,
        "rows": rows,
        "pagination": {
            "page": page,
            "page_size": page_size,
            "total_rows": total_rows,
            "total_pages": total_pages,
        },
        "summary": {
            "project_complete_counts": project_complete_counts,
            "top_developers": top_developers,
            "pv_vs_ess_points": pv_vs_ess_points,
            "cesir_cost_boxplot": cesir_cost_boxplot,
        },
        "filter": {
            "start_date_min_year": int(min_start_year),
            "pv_ess_min_kwac": float(min_pv_ess_kwac),
            "pv_ess_max_kwac": float(max_pv_ess_kwac),
            "available_start_years": available_start_years,
            "filtered_row_count": total_rows,
            "developer_query": developer_query,
            "developer_selected": developer_exact,
            "developer_suggestions": developer_suggestions,
        },
    }


class QueueHandler(SimpleHTTPRequestHandler):
    def do_GET(self) -> None:
        parsed_path = urlparse(self.path)

        if parsed_path.path == "/api/queue-preview":
            try:
                query = parse_qs(parsed_path.query)
                min_start_year = 2022
                if "min_start_year" in query and query["min_start_year"]:
                    try:
                        min_start_year = int(query["min_start_year"][0])
                    except ValueError:
                        min_start_year = 2022

                developer_query = ""
                if "developer_query" in query and query["developer_query"]:
                    developer_query = query["developer_query"][0]

                developer_exact = ""
                if "developer" in query and query["developer"]:
                    developer_exact = query["developer"][0]

                page = 1
                if "page" in query and query["page"]:
                    try:
                        page = int(query["page"][0])
                    except ValueError:
                        page = 1

                page_size = 20
                if "page_size" in query and query["page_size"]:
                    try:
                        page_size = int(query["page_size"][0])
                    except ValueError:
                        page_size = 20

                min_pv_ess_kwac = 50.0
                if "min_pv_ess_kwac" in query and query["min_pv_ess_kwac"]:
                    try:
                        min_pv_ess_kwac = float(query["min_pv_ess_kwac"][0])
                    except ValueError:
                        min_pv_ess_kwac = 50.0

                max_pv_ess_kwac = 5000.0
                if "max_pv_ess_kwac" in query and query["max_pv_ess_kwac"]:
                    try:
                        max_pv_ess_kwac = float(query["max_pv_ess_kwac"][0])
                    except ValueError:
                        max_pv_ess_kwac = 5000.0

                preview = read_preview_rows(
                    page=page,
                    page_size=page_size,
                    min_start_year=min_start_year,
                    min_pv_ess_kwac=min_pv_ess_kwac,
                    max_pv_ess_kwac=max_pv_ess_kwac,
                    developer_query=developer_query,
                    developer_exact=developer_exact,
                )
                body = json.dumps(preview).encode("utf-8")
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            except Exception as error:  # pragma: no cover
                body = json.dumps({"error": str(error)}).encode("utf-8")
                self.send_response(HTTPStatus.INTERNAL_SERVER_ERROR)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            return

        super().do_GET()


def run_server() -> None:
    print(f"Serving {ROOT_DIR} at http://{HOST}:{PORT}")
    server = ThreadingHTTPServer((HOST, PORT), QueueHandler)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    run_server()
