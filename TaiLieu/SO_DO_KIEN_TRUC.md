# Sơ đồ kiến trúc toàn bộ dự án Du_An_Hoc_May_Nang_Cao

## 1. Tổng quan luồng dữ liệu 6 tầng

```mermaid
flowchart TD
  BOOT["1. Khởi chạy (Chay_San_Gia_Lap.bat)"]
  DATA["2. Dữ liệu & PostgreSQL (:5434)"]
  ML["3. Học máy nâng cao (TF-IDF + LR)"]
  SYNC["4. Đồng bộ DB & DuLieuDemo (.js)"]
  API["5. Backend API & Sàn (:8000)"]
  UI["6. Giao diện Web, Blockchain & Sàn"]

  BOOT --> DATA
  BOOT --> ML
  BOOT --> API
  DATA --> ML
  ML --> SYNC
  DATA <--> SYNC
  SYNC --> UI
  DATA <--> API
  ML --> API
  API <--> UI

  linkStyle default stroke:#38bdf8,stroke-width:3px
```

## 2. Chi tiết thành phần theo phân hệ

```mermaid
flowchart LR
  subgraph S1["Khởi chạy & Cấu hình"]
    Bat["Chay_San_Gia_Lap.bat"]
    StartPy["start_project.py"]
    RunAll["run_all.py"]
    Cfg["config.py + runtime_paths.py"]
    Bat --> StartPy
    StartPy --> RunAll
    Cfg -.-> RunAll
  end

  subgraph S2["Học máy & Dữ liệu"]
    Raw["DuLieuTho (CSV gốc)"]
    DataPy["data.py -> DuLieuDaXuLy"]
    TrainPy["features.py -> train_baseline.py"]
    Model["MoHinh/baseline_lr_tfidf.pkl"]
    Classify["translate.py -> classify.py"]
    Raw --> DataPy
    DataPy --> TrainPy
    TrainPy --> Model
    Model --> Classify
  end

  subgraph S3["CSDL & Đồng bộ"]
    LoadDB["load_db.py"]
    DbPy["db.py (pg8000)"]
    DB[("PostgreSQL fakereview_db")]
    ExportJS["export_web_data.py"]
    DemoJS["DuLieuDemo (data_meta + data_reviews)"]
    LoadDB --> DbPy
    DbPy <--> DB
    DB --> ExportJS
    ExportJS --> DemoJS
  end

  RunAll --> DataPy
  RunAll --> TrainPy
  RunAll --> LoadDB
  RunAll --> ExportJS

  linkStyle default stroke:#38bdf8,stroke-width:3px
```

## 3. Chi tiết Backend API & Giao diện người dùng

```mermaid
flowchart LR
  subgraph BE["Backend (MaNguon/BlockChain)"]
    ApiSrv["api_server.py (:8000)"]
    BcApi["blockchain_api.py"]
    MktPy["marketplace.py + catalog + ml"]
    BcApi <--> ApiSrv
    MktPy <--> ApiSrv
  end

  subgraph FE["Giao diện người dùng"]
    WebUI["Web/ (index.html + truc_quan.html)"]
    MarketUI["SanThuongMaiGiaLap/ (/marketplace/)"]
    BcUI["BlockChain_Luu_Ket_Qua_Phan_Loai_Review/"]
    Roles["Admin (Quét ML) / Shopper / Owner / Auditor / Verifier"]
    BcUI --> Roles
  end

  ApiSrv <--> WebUI
  ApiSrv <--> MarketUI
  ApiSrv <--> BcUI

  linkStyle default stroke:#38bdf8,stroke-width:3px
```
