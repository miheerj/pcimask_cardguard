import os
import hashlib
from typing import Optional
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, validator
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded
import httpx
from dotenv import load_dotenv

load_dotenv()

API_KEY = os.getenv('OPENAI_API_KEY', '')

app = FastAPI(title='Card Guard API')

# CORS: restrict to localhost
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:8000"],
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

limiter = Limiter(key_func=get_remote_address)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

def sha256_hash(s: str) -> str:
    return hashlib.sha256(s.encode('utf-8')).hexdigest()


class AnalyzeRequest(BaseModel):
    text: str = Field(..., max_length=1024)
    context: Optional[str]

    @validator('text')
    def sanitize_text(cls, v):
        return v.replace('<','').replace('>','').replace('\\','')


class AnalyzeResponse(BaseModel):
    analysis: dict


@app.get('/')
async def root():
    return {'status':'ok','service':'Card Guard API'}


@app.get('/api/health')
@limiter.limit('30/minute')
async def health(request: Request):
    return {'status':'healthy'}


@app.get('/api/stats')
@limiter.limit('30/minute')
async def stats(request: Request):
    return {'protected_today':0,'protected_total':0}


@app.post('/api/analyze', response_model=AnalyzeResponse)
@limiter.limit('60/minute')
async def analyze(req: AnalyzeRequest, request: Request):
    text = req.text.strip()
    ctx = req.context or ''

    # Basic rule-based analysis
    result = {
        'risk': 0.5,
        'confidence': 'medium',
        'labels': ['rule-based']
    }

    # Domain heuristics
    if 'test' in ctx or 'localhost' in ctx:
        result.update({'risk': 0.1, 'confidence':'low'})

    # If premium configured, try OpenAI
    if API_KEY and API_KEY.startswith('sk-'):
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                payload = {
                    'model': 'gpt-3.5-turbo',
                    'messages': [{'role':'system','content':'Analyze credit card context and risk'},
                                 {'role':'user','content':f'Text: {text}\nContext: {ctx}'}],
                    'max_tokens': 150,
                }
                headers = {'Authorization': f'Bearer {API_KEY}'}
                r = await client.post('https://api.openai.com/v1/chat/completions', json=payload, headers=headers)
                if r.status_code == 200:
                    j = r.json()
                    ai_label = j.get('choices',[{}])[0].get('message',{}).get('content','')
                    result.update({'risk':0.4,'confidence':'high','llm': ai_label[:200]})
        except Exception as e:
            print('LLM error', e)

    # Hash the sensitive value for logs
    log_entry = {'hash': sha256_hash(text[:64]), 'context': ctx[:128], 'result': {'risk': result['risk']}}
    print('ANALYSIS', log_entry)

    return {'analysis': result}
