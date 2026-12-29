"""One-command fast bootstrap for the project and marketplace.

Mặc định chạy chế độ Fast Boot:
  - Nếu PostgreSQL đã sống -> bỏ qua lệnh Docker (~3-5s).
  - Nếu model .pkl và bảng model_runs đã có -> bỏ qua run_all.py (~5-90s).
  - Gọi thẳng api_server.main() trong cùng tiến trình Python (không spawn subprocess thừa).

Dùng `--sync` nếu muốn ép chạy lại pipeline `run_all.py --no-network --no-notebook`.
"""

import _bootstrap
import argparse
import os
import subprocess
import sys
import time

import db
from config import API_SERVER_SCRIPT_PATH, DEPLOY_DIR, MODEL_PATH, PROJECT_ROOT, RUN_ALL_SCRIPT_PATH


def stage(number, title):
    print(f"\n[BOOT {number}/3] {title}", flush=True)


def run(command, cwd, label):
    print(f"[RUN:{label}] {' '.join(map(str, command))}", flush=True)
    result = subprocess.run(command, cwd=str(cwd), env=os.environ.copy())
    if result.returncode:
        raise RuntimeError(f"{label} thất bại, exit code={result.returncode}")


def _ensure_postgres_ready():
    health = db.check_health()
    if health.get("connected"):
        print(f"[BOOT:DB] PostgreSQL đã sẵn sàng ({health['latency_ms']} ms) — bỏ qua bước Docker.", flush=True)
        return

    if not (DEPLOY_DIR / "docker-compose.yml").is_file():
        raise RuntimeError("Không tìm thấy ThuMucChienKhai/docker-compose.yml")
    if subprocess.run(["docker", "--version"], capture_output=True).returncode:
        raise RuntimeError("PostgreSQL chưa chạy và không gọi được Docker CLI; hãy mở Docker Desktop.")
    run(["docker", "compose", "up", "-d"], DEPLOY_DIR, "DOCKER/POSTGRES")


def _ensure_pipeline_ready(force_sync=False):
    need_pipeline = bool(force_sync) or (not MODEL_PATH.is_file())
    if not need_pipeline:
        try:
            conn = db.connect()
            try:
                if db.get_latest_model_run(conn) is None:
                    need_pipeline = True
            finally:
                conn.close()
        except Exception:
            need_pipeline = False

    if need_pipeline:
        run(
            [sys.executable, str(RUN_ALL_SCRIPT_PATH), "--no-network", "--no-notebook"],
            PROJECT_ROOT,
            "PIPELINE/ML",
        )
        if not MODEL_PATH.is_file():
            raise RuntimeError(f"Không có model sau pipeline: {MODEL_PATH}")
    else:
        print("[BOOT:ML] Model & DB đã sẵn sàng — bỏ qua run_all.py (dùng --sync nếu cần chạy lại).", flush=True)


def main():
    parser = argparse.ArgumentParser(description="Khởi chạy nhanh toàn bộ dự án TrustReview.")
    parser.add_argument("--sync", action="store_true", help="Ép chạy lại pipeline run_all.py trước khi mở server.")
    args = parser.parse_args()

    started = time.perf_counter()
    os.environ["PYTHONIOENCODING"] = "utf-8"
    print("=== FAKE REVIEW DETECTION + MARKETPLACE (FAST BOOT) ===", flush=True)
    print(f"[BOOT:ROOT] {PROJECT_ROOT}", flush=True)
    try:
        if not API_SERVER_SCRIPT_PATH.is_file():
            raise RuntimeError("Không tìm thấy MaNguon/BlockChain/api_server.py tại repository root")

        stage(1, "Kiểm tra PostgreSQL")
        _ensure_postgres_ready()

        stage(2, "Kiểm tra Model & dữ liệu khởi tạo")
        _ensure_pipeline_ready(force_sync=args.sync)

        stage(3, f"Khởi chạy web, API, Sàn giả lập & Blockchain ({time.perf_counter() - started:.2f}s)")
        base = "http://127.0.0.1:8000"
        print("[BOOT:URL] Các đường dẫn truy cập:", flush=True)
        print(f"  - Học máy nâng cao (ML UI) : {base}/", flush=True)
        print(f"  - Sàn giả lập Marketplace   : {base}/marketplace/", flush=True)
        print(f"  - Blockchain - Trang chính : {base}/BlockChain_Luu_Ket_Qua_Phan_Loai_Review/Trang_Chinh.html", flush=True)
        print(f"  - Blockchain - Xác minh    : {base}/BlockChain_Luu_Ket_Qua_Phan_Loai_Review/Xac_Minh.html", flush=True)
        print(f"  - API Health               : {base}/api/health", flush=True)

        import api_server
        api_server.main()
    except KeyboardInterrupt:
        print("\n[STOP:USER] Người dùng đã dừng dịch vụ.", flush=True)
    except Exception as error:
        print(f"\n[STOP:BOOT] {type(error).__name__}: {error}", file=sys.stderr, flush=True)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
