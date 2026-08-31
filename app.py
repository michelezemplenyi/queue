from __future__ import annotations

import json
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

import pandas as pd

ROOT_DIR = Path(__file__).resolve().parent
DATA_DIR = ROOT_DIR / "data"
HOST = "127.0.0.1"
PORT = 8000


def find_csv_file() -> Path:
    csv_files = sorted(DATA_DIR.glob("*.csv"))
    if not csv_files:
        raise FileNotFoundError("No CSV files found in the data folder.")
    return csv_files[0]


def read_preview_rows(limit: int = 10) -> dict:
    csv_path = find_csv_file()
    # Read with pandas, then explicitly use row 3 (index 2) as header.
    raw = pd.read_csv(csv_path, header=None, dtype=str, encoding="utf-8-sig")

    if len(raw.index) < 3:
        raise ValueError("CSV must contain at least three rows.")

    header = raw.iloc[2].fillna("").astype(str)
    dataframe = raw.iloc[3:].copy()
    dataframe.columns = header

    preview = dataframe.head(limit).fillna("")
    columns = [str(column) for column in dataframe.columns.tolist()]
    rows = preview.to_dict(orient="records")

    return {
        "source_file": csv_path.name,
        "columns": columns,
        "rows": rows,
    }


class QueueHandler(SimpleHTTPRequestHandler):
    def do_GET(self) -> None:
        parsed_path = urlparse(self.path)

        if parsed_path.path == "/api/queue-preview":
            try:
                preview = read_preview_rows(limit=10)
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
