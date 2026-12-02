"""One-command bootstrap for the project and marketplace."""

import _bootstrap
import os
import subprocess
import sys
from config import API_SERVER_SCRIPT_PATH, DEPLOY_DIR, MODEL_PATH, PROJECT_ROOT, RUN_ALL_SCRIPT_PATH


def stage(number, title):
    print(f"\n[BOOT {number}/5] {title}", flush=True)


def run(command, cwd, label):
    print(f"[RUN:{label}] {' '.join(map(str, command))}", flush=True)
    result = subprocess.run(command, cwd=str(cwd), env=os.environ.copy())
    if result.returncode:
        raise RuntimeError(f"{label} thất bại, exit code={result.returncode}")


def main():
    os.environ["PYTHONIOENCODING"] = "utf-8"
    print("=== FAKE REVIEW DETECTION + MARKETPLACE ===", flush=True)
    print(f"[BOOT:ROOT] {PROJECT_ROOT}", flush=True)
    try:
        stage(1, "Kiểm tra công cụ và cấu hình")
        if not API_SERVER_SCRIPT_PATH.is_file():
            raise RuntimeError("Không tìm thấy MaNguon/BlockChain/api_server.py tại repository root")
        if not (DEPLOY_DIR / "docker-compose.yml").is_file():
            raise RuntimeError("Không tìm thấy ThuMucChienKhai/docker-compose.yml")
        if subprocess.run(["docker", "--version"], capture_output=True).returncode:
            raise RuntimeError("Không gọi được Docker CLI; hãy mở Docker Desktop")
        print(f"[BOOT:OK] Python {sys.version.split()[0]} · Docker CLI sẵn sàng", flush=True)

        stage(2, "Khởi động PostgreSQL hiện tại")
        run(["docker", "compose", "up", "-d"], DEPLOY_DIR, "DOCKER/POSTGRES")

        stage(3, "Chạy các bước pipeline cần thiết nếu có thay đổi")
        run([sys.executable, str(RUN_ALL_SCRIPT_PATH)], PROJECT_ROOT, "PIPELINE/ML")
        if not MODEL_PATH.is_file():
            raise RuntimeError(f"Không có model sau pipeline: {MODEL_PATH}")

        stage(4, "Chờ PostgreSQL và chuẩn bị dịch vụ sàn")
        import db

        connection = db.connect()
        try:
            cursor = connection.cursor()
            cursor.execute("SELECT current_database(),current_setting('server_version')")
            database_name, version = cursor.fetchone()
            cursor.close()
            model_run = db.get_latest_model_run(connection)
            if model_run is None:
                raise RuntimeError("DB/MODEL: bảng model_runs chưa có lần chạy; pipeline chưa tạo dữ liệu model")
            print(f"[BOOT:DB] Đã kết nối {database_name} · PostgreSQL {version}", flush=True)
            print(f"[BOOT:MODEL] Sẵn sàng model_run id={model_run['id']}", flush=True)
        finally:
            connection.close()

        stage(5, "Khởi chạy web, API, nhập CSV lần đầu và mô phỏng")
        base = "http://127.0.0.1:8000"
        print("[BOOT:URL] Các đường dẫn truy cập:", flush=True)
        print(f"  - Học máy nâng cao (ML UI) : {base}/", flush=True)
        print(f"  - Sàn giả lập Marketplace   : {base}/marketplace/", flush=True)
        print(f"  - Blockchain - Trang chính : {base}/BlockChain_Luu_Ket_Qua_Phan_Loai_Review/Trang_Chinh.html", flush=True)
        print(f"  - Blockchain - Xác minh    : {base}/BlockChain_Luu_Ket_Qua_Phan_Loai_Review/Xac_Minh.html", flush=True)
        print(f"  - API Health               : {base}/api/health", flush=True)
        print("[BOOT:LOG] Xem nhãn [SAN:DB], [SAN:CSV], [SAN:SCAN], [SAN:SIM] để theo dõi từng tầng.", flush=True)
        run([sys.executable, str(API_SERVER_SCRIPT_PATH)], PROJECT_ROOT, "API/WEB/MARKETPLACE")
    except KeyboardInterrupt:
        print("\n[STOP:USER] Người dùng đã dừng dịch vụ.", flush=True)
    except Exception as error:
        print(f"\n[STOP:BOOT] {type(error).__name__}: {error}", file=sys.stderr, flush=True)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
