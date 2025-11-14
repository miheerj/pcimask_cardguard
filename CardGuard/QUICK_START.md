# Quick Start

1. Install backend dependencies:

```powershell
cd CardGuard/backend
python -m venv env; .\env\Scripts\Activate; pip install -r requirements.txt
```

2. Copy `.env.example` to `.env` and set `OPENAI_API_KEY`.

3. Run backend:

```powershell
uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

4. Load the extension in Chrome/Edge via `chrome://extensions` -> Load unpacked -> select `CardGuard` folder.
