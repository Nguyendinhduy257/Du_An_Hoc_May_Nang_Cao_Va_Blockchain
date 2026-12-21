"""Danh mục sản phẩm công nghệ và gian hàng (Shop) định danh Blockchain cho sàn marketplace."""

import hashlib

SHOPS_BY_CATEGORY = {
    "Thiết bị di động & máy tính cá nhân": {
        "code": "nova-compute",
        "name": "NovaCompute Official Flagship",
    },
    "Thiết bị đeo thông minh": {
        "code": "pulsewear-lab",
        "name": "PulseWear Smart Studio",
    },
    "Thiết bị âm thanh & hình ảnh": {
        "code": "sonicvision-av",
        "name": "SonicVision Audio & Cinema",
    },
    "Linh kiện & phụ kiện máy tính": {
        "code": "hyperrig-pc",
        "name": "HyperRig PC & Gaming Gear",
    },
    "Nhà thông minh & an ninh": {
        "code": "lumahome-iot",
        "name": "LumaHome Security & IoT",
    },
    "Thiết bị mạng & lưu trữ": {
        "code": "netcore-cloud",
        "name": "NetCore Mesh & Storage",
    },
    "Nhiếp ảnh & thiết bị bay": {
        "code": "aerolens-pro",
        "name": "AeroLens Camera & Drone Hub",
    },
    "Sức khỏe & giao thông thông minh": {
        "code": "vitamove-tech",
        "name": "VitaMove Health & Mobility",
    },
}

DEFAULT_SHOP = {
    "code": "trustreview-mall",
    "name": "TrustReview Official Mall",
}

CATALOG = [
    # 1. Thiết bị Di động & Máy tính cá nhân
    {"slug": "smartphone", "category": "Thiết bị di động & máy tính cá nhân", "name": "Điện thoại thông minh (Smartphone)", "desc": "Thiết bị di động cao cấp cho nhu cầu học tập và làm việc.", "img": "smartphone.jpg", "price": (8_000_000, 35_000_000)},
    {"slug": "tablet", "category": "Thiết bị di động & máy tính cá nhân", "name": "Máy tính bảng (Tablet)", "desc": "Giải pháp di động cho giải trí và ghi chú nhanh.", "img": "tablet.jpg", "price": (5_000_000, 28_000_000)},
    {"slug": "laptop", "category": "Thiết bị di động & máy tính cá nhân", "name": "Máy tính xách tay (Laptop)", "desc": "Laptop đa dụng cho sinh viên và dân văn phòng.", "img": "laptop.jpg", "price": (10_000_000, 55_000_000)},
    {"slug": "desktop-pc", "category": "Thiết bị di động & máy tính cá nhân", "name": "Máy tính để bàn (Desktop PC / All-in-One)", "desc": "Cấu hình ổn định cho làm việc và học tập lâu dài.", "img": "desktop-pc.jpg", "price": (9_000_000, 40_000_000)},
    {"slug": "workstation", "category": "Thiết bị di động & máy tính cá nhân", "name": "Máy trạm xử lý đồ họa (Workstation)", "desc": "Hiệu năng cao cho dựng hình, render và dữ liệu.", "img": "workstation.jpg", "price": (25_000_000, 120_000_000)},
    {"slug": "nas", "category": "Thiết bị di động & máy tính cá nhân", "name": "Máy chủ cá nhân / Lưu trữ mạng (NAS)", "desc": "Lưu trữ tập trung an toàn cho gia đình và nhóm.", "img": "nas.jpg", "price": (4_000_000, 30_000_000)},
    {"slug": "ereader", "category": "Thiết bị di động & máy tính cá nhân", "name": "Máy đọc sách điện tử (E-reader)", "desc": "Đọc sách thoải mái, pin trâu, tiện mang theo.", "img": "ereader.jpg", "price": (2_000_000, 9_000_000)},

    # 2. Thiết bị Đeo thông minh (Wearables)
    {"slug": "smartwatch", "category": "Thiết bị đeo thông minh", "name": "Đồng hồ thông minh (Smartwatch)", "desc": "Theo dõi sức khỏe và thông báo ngay trên cổ tay.", "img": "smartwatch.jpg", "price": (1_500_000, 18_000_000)},
    {"slug": "smartband", "category": "Thiết bị đeo thông minh", "name": "Vòng đeo tay theo dõi sức khỏe (Smartband)", "desc": "Nhẹ, pin lâu, theo dõi bước chân và giấc ngủ.", "img": "smartband.jpg", "price": (500_000, 4_000_000)},
    {"slug": "smart-ring", "category": "Thiết bị đeo thông minh", "name": "Nhẫn thông minh (Smart Ring)", "desc": "Thiết bị đeo gọn nhẹ cho theo dõi sức khỏe cơ bản.", "img": "smart-ring.jpg", "price": (2_000_000, 12_000_000)},
    {"slug": "vr-headset", "category": "Thiết bị đeo thông minh", "name": "Kính thực tế ảo (VR Headset)", "desc": "Trải nghiệm thực tế ảo cho học tập và giải trí.", "img": "vr-headset.jpg", "price": (6_000_000, 30_000_000)},
    {"slug": "ar-glasses", "category": "Thiết bị đeo thông minh", "name": "Kính thực tế tăng cường (AR / Smart Glasses)", "desc": "Lớp thông tin số hiển thị lên thế giới thực.", "img": "ar-glasses.jpg", "price": (8_000_000, 45_000_000)},

    # 3. Thiết bị Âm thanh & Hình ảnh
    {"slug": "tws-anc", "category": "Thiết bị âm thanh & hình ảnh", "name": "Tai nghe không dây chống ồn (TWS / Over-ear ANC)", "desc": "Âm thanh rõ, chống ồn hiệu quả cho học và đi lại.", "img": "tws-anc.jpg", "price": (800_000, 15_000_000)},
    {"slug": "bone-conduction", "category": "Thiết bị âm thanh & hình ảnh", "name": "Tai nghe truyền âm qua xương (Bone Conduction)", "desc": "Nghe an toàn khi vận động ngoài trời.", "img": "bone-conduction.jpg", "price": (1_200_000, 6_000_000)},
    {"slug": "smart-speaker", "category": "Thiết bị âm thanh & hình ảnh", "name": "Loa thông minh tích hợp trợ lý ảo (Smart Speaker)", "desc": "Điều khiển bằng giọng nói, phát nhạc thông minh.", "img": "smart-speaker.jpg", "price": (900_000, 8_000_000)},
    {"slug": "soundbar", "category": "Thiết bị âm thanh & hình ảnh", "name": "Loa thanh rạp hát tại gia (Soundbar)", "desc": "Âm thanh mạnh mẽ cho phim và game.", "img": "soundbar.jpg", "price": (2_500_000, 25_000_000)},
    {"slug": "smart-projector", "category": "Thiết bị âm thanh & hình ảnh", "name": "Máy chiếu thông minh mini (Smart Projector)", "desc": "Chiếu màn hình lớn gọn nhẹ mọi nơi.", "img": "smart-projector.jpg", "price": (3_000_000, 20_000_000)},
    {"slug": "smart-tv", "category": "Thiết bị âm thanh & hình ảnh", "name": "Tivi thông minh (Smart TV OLED / Mini-LED)", "desc": "Giải trí 4K/8K với ứng dụng trực tuyến.", "img": "smart-tv.jpg", "price": (8_000_000, 80_000_000)},
    {"slug": "tv-box", "category": "Thiết bị âm thanh & hình ảnh", "name": "Thiết bị truyền phát nội dung số (TV Box / Streaming Stick)", "desc": "Biến TV thường thành TV thông minh.", "img": "tv-box.jpg", "price": (400_000, 2_500_000)},

    # 4. Linh kiện & Phụ kiện Máy tính (PC & Gaming)
    {"slug": "cpu", "category": "Linh kiện & phụ kiện máy tính", "name": "Bộ vi xử lý (CPU)", "desc": "Trái tim của máy tính, ảnh hưởng hiệu năng tổng thể.", "img": "cpu.jpg", "price": (2_000_000, 30_000_000)},
    {"slug": "gpu", "category": "Linh kiện & phụ kiện máy tính", "name": "Card đồ họa rời (GPU)", "desc": "Tăng khả năng đồ họa, chơi game và render.", "img": "gpu.jpg", "price": (5_000_000, 60_000_000)},
    {"slug": "nvme-ssd", "category": "Linh kiện & phụ kiện máy tính", "name": "Ổ cứng thể rắn tốc độ cao (NVMe SSD)", "desc": "Khởi động và tải ứng dụng nhanh hơn HDD.", "img": "nvme-ssd.jpg", "price": (800_000, 8_000_000)},
    {"slug": "gaming-monitor", "category": "Linh kiện & phụ kiện máy tính", "name": "Màn hình máy tính chuyên game / đồ họa (Gaming / Studio Monitor)", "desc": "Tần số quét cao, màu sắc chuẩn cho công việc.", "img": "gaming-monitor.jpg", "price": (3_000_000, 35_000_000)},
    {"slug": "mechanical-keyboard", "category": "Linh kiện & phụ kiện máy tính", "name": "Bàn phím cơ tùy chỉnh (Custom Mechanical Keyboard)", "desc": "Gõ êm, tùy biến switch và keycap theo sở thích.", "img": "mechanical-keyboard.jpg", "price": (1_000_000, 10_000_000)},
    {"slug": "ergonomic-mouse", "category": "Linh kiện & phụ kiện máy tính", "name": "Chuột công thái học / Chuột chơi game không dây", "desc": "Thoải mái khi dùng lâu, phản hồi nhanh.", "img": "ergonomic-mouse.jpg", "price": (300_000, 5_000_000)},
    {"slug": "handheld-console", "category": "Linh kiện & phụ kiện máy tính", "name": "Máy chơi game cầm tay (Handheld Gaming Console)", "desc": "Chơi game mọi lúc với kho game đa dạng.", "img": "handheld-console.jpg", "price": (5_000_000, 25_000_000)},
    {"slug": "game-controller", "category": "Linh kiện & phụ kiện máy tính", "name": "Bộ điều khiển chơi game (Game Controller / Vô lăng mô phỏng)", "desc": "Tay cầm hoặc vô lăng cho trải nghiệm chân thực.", "img": "game-controller.jpg", "price": (800_000, 15_000_000)},

    # 5. Nhà thông minh & An ninh (Smart Home & IoT)
    {"slug": "robot-vacuum", "category": "Nhà thông minh & an ninh", "name": "Robot hút bụi lau nhà tự động", "desc": "Dọn dẹp nhà cửa theo lịch hẹn, tiết kiệm thời gian.", "img": "robot-vacuum.jpg", "price": (4_000_000, 25_000_000)},
    {"slug": "smart-lock", "category": "Nhà thông minh & an ninh", "name": "Khóa cửa thông minh nhận diện khuôn mặt / vân tay", "desc": "Mở khóa an toàn, quản lý người ra vào tiện lợi.", "img": "smart-lock.jpg", "price": (3_000_000, 18_000_000)},
    {"slug": "ip-camera", "category": "Nhà thông minh & an ninh", "name": "Camera an ninh IP ngoài trời / trong nhà", "desc": "Giám sát 24/7, cảnh báo chuyển động.", "img": "ip-camera.jpg", "price": (500_000, 5_000_000)},
    {"slug": "video-doorbell", "category": "Nhà thông minh & an ninh", "name": "Chuông cửa có hình thông minh (Smart Video Doorbell)", "desc": "Xem và nói chuyện với khách qua điện thoại.", "img": "video-doorbell.jpg", "price": (1_500_000, 6_000_000)},
    {"slug": "smart-plug", "category": "Nhà thông minh & an ninh", "name": "Công tắc / Ổ cắm điện thông minh điều khiển qua Wi-Fi", "desc": "Bật tắt thiết bị từ xa, hẹn giờ tự động.", "img": "smart-plug.jpg", "price": (150_000, 800_000)},
    {"slug": "smart-lighting", "category": "Nhà thông minh & an ninh", "name": "Đèn chiếu sáng thông minh đổi màu (Smart Lighting)", "desc": "Tạo không gian theo tâm trạng, điều khiển giọng nói.", "img": "smart-lighting.jpg", "price": (200_000, 2_000_000)},
    {"slug": "smart-thermostat", "category": "Nhà thông minh & an ninh", "name": "Bộ điều nhiệt và điều hòa thông minh (Smart Thermostat)", "desc": "Tiết kiệm năng lượng, điều chỉnh tự động.", "img": "smart-thermostat.jpg", "price": (2_000_000, 10_000_000)},
    {"slug": "smart-sensor", "category": "Nhà thông minh & an ninh", "name": "Cảm biến khói, rò rỉ nước và chuyển động", "desc": "Cảnh báo sớm nguy hiểm trong nhà.", "img": "smart-sensor.jpg", "price": (300_000, 2_000_000)},

    # 6. Thiết bị Mạng & Lưu trữ
    {"slug": "wifi7-router", "category": "Thiết bị mạng & lưu trữ", "name": "Bộ định tuyến không dây chuẩn mới (Wi-Fi 7 Router)", "desc": "Tốc độ cao, ổn định cho nhiều thiết bị cùng lúc.", "img": "wifi7-router.jpg", "price": (3_000_000, 20_000_000)},
    {"slug": "mesh-wifi", "category": "Thiết bị mạng & lưu trữ", "name": "Hệ thống mạng lưới phủ sóng toàn nhà (Mesh Wi-Fi)", "desc": "Loại bỏ vùng chết sóng trong nhà rộng.", "img": "mesh-wifi.jpg", "price": (2_000_000, 15_000_000)},
    {"slug": "mobile-hotspot", "category": "Thiết bị mạng & lưu trữ", "name": "Bộ phát Wi-Fi di động từ SIM (Mobile Hotspot)", "desc": "Kết nối Internet khi đi công tác, học nhóm.", "img": "mobile-hotspot.jpg", "price": (1_000_000, 4_000_000)},
    {"slug": "usb-c-hub", "category": "Thiết bị mạng & lưu trữ", "name": "Bộ chia cổng kết nối đa năng (USB-C Hub / Docking Station)", "desc": "Mở rộng cổng cho laptop mỏng nhẹ.", "img": "usb-c-hub.jpg", "price": (300_000, 3_000_000)},

    # 7. Nhiếp ảnh, Quay phim & Thiết bị bay
    {"slug": "mirrorless-camera", "category": "Nhiếp ảnh & thiết bị bay", "name": "Máy ảnh không gương lật (Mirrorless Camera)", "desc": "Chất lượng ảnh chuyên nghiệp, kích thước gọn.", "img": "mirrorless-camera.jpg", "price": (15_000_000, 80_000_000)},
    {"slug": "action-camera", "category": "Nhiếp ảnh & thiết bị bay", "name": "Camera hành trình thể thao (Action Camera)", "desc": "Quay phim khi vận động, chống nước.", "img": "action-camera.jpg", "price": (3_000_000, 15_000_000)},
    {"slug": "360-camera", "category": "Nhiếp ảnh & thiết bị bay", "name": "Camera ghi hình 360 độ", "desc": "Quay toàn cảnh cho dự án sáng tạo.", "img": "360-camera.jpg", "price": (5_000_000, 20_000_000)},
    {"slug": "drone", "category": "Nhiếp ảnh & thiết bị bay", "name": "Máy bay không người lái ghi hình (Flycam / Drone)", "desc": "Quay cảnh từ trên cao cho học tập và media.", "img": "drone.jpg", "price": (8_000_000, 60_000_000)},
    {"slug": "gimbal", "category": "Nhiếp ảnh & thiết bị bay", "name": "Tay cầm chống rung (Gimbal)", "desc": "Quay phim mượt mà với điện thoại hoặc máy ảnh.", "img": "gimbal.jpg", "price": (2_000_000, 10_000_000)},

    # 8. Sức khỏe, Chăm sóc cá nhân & Giao thông thông minh
    {"slug": "health-monitor", "category": "Sức khỏe & giao thông thông minh", "name": "Máy đo huyết áp / Đường huyết kết nối ứng dụng", "desc": "Theo dõi chỉ số sức khỏe tại nhà.", "img": "health-monitor.jpg", "price": (500_000, 3_000_000)},
    {"slug": "smart-toothbrush", "category": "Sức khỏe & giao thông thông minh", "name": "Bàn chải đánh răng điện thông minh cảm biến lực", "desc": "Hỗ trợ đánh răng đúng kỹ thuật.", "img": "smart-toothbrush.jpg", "price": (600_000, 4_000_000)},
    {"slug": "smart-scale", "category": "Sức khỏe & giao thông thông minh", "name": "Cân sức khỏe phân tích chỉ số cơ thể (Smart Scale)", "desc": "Theo dõi cân nặng, mỡ, cơ qua ứng dụng.", "img": "smart-scale.jpg", "price": (400_000, 2_000_000)},
    {"slug": "e-bike", "category": "Sức khỏe & giao thông thông minh", "name": "Xe đạp trợ lực điện thông minh (E-Bike)", "desc": "Di chuyển tiện lợi, hỗ trợ leo dốc.", "img": "e-bike.jpg", "price": (12_000_000, 50_000_000)},
    {"slug": "dashcam", "category": "Sức khỏe & giao thông thông minh", "name": "Camera hành trình ô tô tích hợp cảnh báo giao thông (Dashcam)", "desc": "Ghi hành trình và cảnh báo va chạm.", "img": "dashcam.jpg", "price": (1_000_000, 6_000_000)},
    {"slug": "portable-power-station", "category": "Sức khỏe & giao thông thông minh", "name": "Trạm sạc dự phòng công suất lớn (Portable Power Station)", "desc": "Cấp điện cho thiết bị khi cúp điện hoặc đi xa.", "img": "portable-power-station.jpg", "price": (3_000_000, 30_000_000)},
]


def get_shop_for_category(category: str) -> dict:
    """Ánh xạ danh mục sản phẩm sang gian hàng kèm ví và mã định danh Blockchain mô phỏng.

    - Tra `SHOPS_BY_CATEGORY`, không khớp thì dùng `DEFAULT_SHOP`.
    - Băm SHA-256 chuỗi gốc `shop:v1:{code}:{name}` ra `shop_hash` và ví `0x...` 40 hex.
    - Kết quả tất định nên chạy lại nhiều lần vẫn giữ nguyên định danh gian hàng.
    """
    base = SHOPS_BY_CATEGORY.get(str(category or "").strip(), DEFAULT_SHOP)
    seed = f"shop:v1:{base['code']}:{base['name']}".encode("utf-8")
    shop_hash = hashlib.sha256(seed).hexdigest()
    wallet = "0x" + hashlib.sha256(b"wallet:" + seed).hexdigest()[:40]
    return {
        "shop_code": base["code"],
        "shop_name": base["name"],
        "shop_wallet": wallet,
        "shop_hash": shop_hash,
    }


def deterministic_price(slug: str, lo: int, hi: int) -> float:
    """Sinh giá bán cố định theo mã sản phẩm để dữ liệu không nhảy ngẫu nhiên khi dựng lại.

    - Băm SHA-256 chuỗi `price:v1:{slug}` lấy 8 ký tự đầu làm số nguyên ổn định.
    - Quy đổi số đó vào khoảng `[lo, hi]` và làm tròn bội số 1.000đ.
    """
    if hi <= lo:
        return float(round(lo / 1000) * 1000)
    digest = int(hashlib.sha256(f"price:v1:{slug}".encode("utf-8")).hexdigest()[:8], 16)
    span = max(1, (hi - lo) // 1000)
    value = lo + (digest % (span + 1)) * 1000
    return float(round(value / 1000) * 1000)


def pick_price(lo: int, hi: int, slug: str = "item") -> float:
    """Giữ hàm tương thích cũ nhưng tất định theo slug."""
    return deterministic_price(slug, lo, hi)


def image_url(img_name: str) -> str:
    return f"/marketplace/assets/products/{img_name}"

