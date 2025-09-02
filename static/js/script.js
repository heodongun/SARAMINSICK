document.addEventListener('DOMContentLoaded', function() {
    // DOM 요소 참조
    const redLight = document.getElementById('red-light');
    const greenLight = document.getElementById('green-light');
    const countdown = document.getElementById('countdown');
    const startWebcamBtn = document.getElementById('start-webcam');
    const resetSignalBtn = document.getElementById('reset-signal');
    const statusText = document.getElementById('status-text');
    const personCount = document.getElementById('person-count');
    const webcamElement = document.getElementById('webcam');
    const detectionCanvas = document.getElementById('detection-canvas');
    const detectionStatus = document.getElementById('detection-status');
    const modelStatus = document.getElementById('model-status');
    
    // 캔버스 컨텍스트
    const ctx = detectionCanvas.getContext('2d');
    
    // 변수 초기화
    let timer;
    let timeLeft = 10;
    let personDetected = false;
    let currentLight = 'green'; // 초기 신호등 상태
    let webcamActive = false;
    let detectionInterval;
    let model = null;
    let detectionCount = 0;
    let lastPersonCount = 0;

    // coco-ssd 모델 로드 함수
    async function loadModel() {
        try {
            modelStatus.textContent = "모델 로딩 중...";
            model = await cocoSsd.load();
            modelStatus.textContent = "모델 로드 완료!";
        } catch (error) {
            console.error('모델 로드 오류:', error);
            modelStatus.textContent = "모델 로드 실패";
        }
    }

    // 페이지 로드 시 모델 로드 시작
    loadModel();

    // 웹캠 시작/중지 토글 함수
    startWebcamBtn.addEventListener('click', toggleWebcam);

    async function toggleWebcam() {
        if (webcamActive) {
            // 웹캠 중지
            if (webcamElement.srcObject) {
                const tracks = webcamElement.srcObject.getTracks();
                tracks.forEach(track => track.stop());
                webcamElement.srcObject = null;
            }
            clearInterval(detectionInterval);
            webcamActive = false;
            startWebcamBtn.textContent = '웹캠 시작';
            startWebcamBtn.classList.remove('active');
            detectionStatus.textContent = '웹캠이 꺼져 있습니다';
        } else {
            // 모델이 로드되었는지 확인
            if (!model) {
                alert('모델이 아직 로드되지 않았습니다. 잠시 후 다시 시도해주세요.');
                return;
            }

            // 웹캠 시작
            try {
                const stream = await navigator.mediaDevices.getUserMedia({
                    video: { width: 640, height: 360 }
                });
                webcamElement.srcObject = stream;
                
                // 비디오 크기에 맞게 캔버스 크기 설정
                webcamElement.onloadedmetadata = () => {
                    detectionCanvas.width = webcamElement.videoWidth;
                    detectionCanvas.height = webcamElement.videoHeight;
                    
                    // 비디오가 로드되면 감지 시작
                    webcamActive = true;
                    startWebcamBtn.textContent = '웹캠 중지';
                    startWebcamBtn.classList.add('active');
                    detectionStatus.textContent = '사람 인식 중...';
                    
                    // 객체 감지 시작
                    startObjectDetection();
                };
            } catch (error) {
                console.error('웹캠 액세스 오류:', error);
                detectionStatus.textContent = '웹캠 액세스 오류: ' + error.message;
            }
        }
    }

    // 객체 감지 시작 함수
    function startObjectDetection() {
        // 이전 인터벌 중지
        if (detectionInterval) {
            clearInterval(detectionInterval);
        }
        
        // 일정 간격으로 객체 감지 실행
        detectionInterval = setInterval(detectObjects, 1000);
    }

    // 객체 감지 함수
    async function detectObjects() {
        if (!webcamActive || !webcamElement.srcObject || !model) return;
        
        try {
            // 모델을 사용하여 비디오 프레임에서 객체 감지
            const predictions = await model.detect(webcamElement);
            
            // 캔버스 초기화
            ctx.clearRect(0, 0, detectionCanvas.width, detectionCanvas.height);
            
            // 사람 객체만 필터링
            const persons = predictions.filter(prediction => prediction.class === 'person');
            
            // 사람 수 업데이트
            lastPersonCount = persons.length;
            personCount.textContent = lastPersonCount;
            
            // 사람이 감지되었는지 확인
            personDetected = lastPersonCount > 0;
            
            // 감지된 객체 바운딩 박스 그리기
            persons.forEach(person => {
                // 바운딩 박스 그리기
                ctx.beginPath();
                ctx.rect(
                    person.bbox[0], 
                    person.bbox[1], 
                    person.bbox[2], 
                    person.bbox[3]
                );
                ctx.lineWidth = 2;
                ctx.strokeStyle = 'green';
                ctx.fillStyle = 'rgba(0, 255, 0, 0.2)';
                ctx.fill();
                ctx.stroke();
                
                // 레이블 그리기
                ctx.font = '16px Arial';
                ctx.fillStyle = 'green';
                ctx.fillText(
                    `${person.class}: ${Math.round(person.score * 100)}%`, 
                    person.bbox[0], 
                    person.bbox[1] > 10 ? person.bbox[1] - 5 : 10
                );
            });
            
            // 상태 업데이트
            if (personDetected) {
                detectionStatus.textContent = `사람 감지됨: ${lastPersonCount}명`;
                detectionCount++; // 연속 감지 횟수 증가
                
                // 3회 이상 연속으로 사람이 감지되면 신호 로직 활성화
                if (detectionCount >= 3 && currentLight === 'green' && timeLeft <= 5) {
                    statusText.textContent = "보행자 인식됨 - 신호 연장 중";
                }
            } else {
                detectionStatus.textContent = '사람이 감지되지 않음';
                detectionCount = 0; // 감지 횟수 초기화
            }
            
            // 서버에 감지 결과 전송
            try {
                await fetch('/api/update_detection', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        detected: personDetected,
                        count: lastPersonCount
                    }),
                });
            } catch (error) {
                console.error('서버 통신 오류:', error);
            }
        } catch (error) {
            console.error('객체 감지 오류:', error);
            detectionStatus.textContent = '감지 오류 발생';
        }
    }

    // 카운트다운 함수
    function startCountdown() {
        statusText.textContent = "신호 카운트다운 중";
        
        clearInterval(timer);
        timer = setInterval(() => {
            // 사람이 인식되고 카운트다운이 5초 이하일 때 정지
            // 최소 3회 연속 감지된 경우에만 적용
            if (personDetected && detectionCount >= 3 && timeLeft <= 5 && currentLight === 'green') {
                statusText.textContent = `보행자 인식됨 (${lastPersonCount}명) - 신호 연장 중`;
                return; // 카운트다운 정지
            }
            
            timeLeft--;
            countdown.textContent = timeLeft;
            
            if (timeLeft <= 0) {
                clearInterval(timer);
                changeLight();
            }
        }, 1000);
    }

    // 신호등 변경 함수 - 노란불 단계 제거
    function changeLight() {
        switch(currentLight) {
            case 'green':
                // 녹색 -> 빨간색 (노란색 단계 제거)
                greenLight.classList.remove('active');
                redLight.classList.add('active');
                currentLight = 'red';
                timeLeft = 10;
                countdown.textContent = timeLeft;
                statusText.textContent = "빨간불 - 정지";
                detectionCount = 0; // 감지 카운트 초기화
                startCountdown();
                break;
            
            case 'red':
                // 빨간색 -> 녹색
                redLight.classList.remove('active');
                greenLight.classList.add('active');
                currentLight = 'green';
                timeLeft = 10;
                countdown.textContent = timeLeft;
                statusText.textContent = "녹색불 - 보행 가능";
                personDetected = false; // 인식 상태 초기화
                detectionCount = 0; // 감지 카운트 초기화
                startCountdown();
                break;
        }
    }

    // 신호 초기화 버튼 이벤트
    resetSignalBtn.addEventListener('click', function() {
        clearInterval(timer);
        
        // 모든 신호 비활성화
        redLight.classList.remove('active');
        greenLight.classList.add('active');
        
        // 녹색 신호로 초기화
        currentLight = 'green';
        timeLeft = 10;
        countdown.textContent = timeLeft;
        personDetected = false;
        detectionCount = 0;
        statusText.textContent = "신호 초기화됨";
        
        // 카운트다운 재시작
        startCountdown();
    });

    // 초기 카운트다운 시작
    startCountdown();
});