# Card Guard Security

This document outlines the security posture for the Card Guard project.

Key points:
- Environment variables for API keys (`.env`), never checked into source
- OpenAI API key format validation (expected `sk-[48 chars]`)
- Rate limiting for all endpoints
- Sanitization of input before analysis
- Hashing of sensitive values in logs (SHA256)
- CORS restricted to `http://localhost:8000`

Do not run the backend on public interfaces without additional hardening.
