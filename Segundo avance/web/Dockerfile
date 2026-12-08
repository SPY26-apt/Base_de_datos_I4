FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
ENV MR5_HOST=0.0.0.0
EXPOSE 8081
RUN useradd --create-home mr5
USER mr5
CMD ["python", "-u", "app.py"]
