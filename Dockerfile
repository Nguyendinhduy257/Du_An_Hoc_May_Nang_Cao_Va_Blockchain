FROM python:3.11-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONIOENCODING=utf-8 \
    HOST=0.0.0.0 \
    PORT=7860

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Thư mục lưu bản sao dataset toàn vẹn có quyền ghi trong container
RUN mkdir -p /tmp/trustreview_data && chmod 777 /tmp/trustreview_data
ENV HOME=/tmp/trustreview_data

EXPOSE 7860

CMD ["python", "MaNguon/BlockChain/api_server.py"]
