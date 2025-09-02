from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
import uvicorn

app = FastAPI(title="생명인식신호등")

# 정적 파일 및 템플릿 설정
app.mount("/static", StaticFiles(directory="static"), name="static")
templates = Jinja2Templates(directory="templates")

@app.get("/", response_class=HTMLResponse)
async def get_index(request: Request):
    return templates.TemplateResponse("index.html", {"request": request})

# 사람 인식 결과를 처리하는 API (클라이언트 측에서 감지 후 서버에 알림)
@app.post("/api/update_detection")
async def update_detection(data: dict):
    # 클라이언트에서 전송한 감지 결과 처리
    person_detected = data.get("detected", False)
    person_count = data.get("count", 0)
    
    return {
        "success": True,
        "person_detected": person_detected,
        "person_count": person_count
    }

if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)