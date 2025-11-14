# Troubleshooting

- If extension doesn't load: ensure `manifest.json` exists and has manifest_version 3.
- If backend not reachable: confirm `uvicorn` is running on `127.0.0.1:8000` and CORS allowed.
- If LLM calls fail: check `.env` and `OPENAI_API_KEY` format `sk-[48 chars]`.
- Check browser console for content script errors.
