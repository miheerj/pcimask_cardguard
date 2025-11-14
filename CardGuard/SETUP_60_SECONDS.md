# Setup 60 Seconds

1. Create Python env and install:

```powershell
cd CardGuard/backend
python -m venv env; .\env\Scripts\Activate; pip install -r requirements.txt
```

2. Copy `.env.example` to `.env` and add `OPENAI_API_KEY`.

3. Start backend:

```powershell
uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

4. Load extension in browser (Load unpacked -> select `CardGuard`).
