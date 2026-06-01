from fastapi import FastAPI, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from ultralytics import YOLO
import cv2
import numpy as np
import asyncio
import base64

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

model = YOLO("best.pt")

last_valid_detections = []
frames_without_detection = 0
PERSISTENCE_THRESHOLD = 5

@app.post("/detectar")
async def detectar(file: UploadFile = File(...)):
    global last_valid_detections, frames_without_detection
    try:
        contenido = await file.read()
        nparr = np.frombuffer(contenido, np.uint8)
        frame = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        
        if frame is None:
            return {"detecciones": [], "imagen_recortada": ""}

        frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        loop = asyncio.get_event_loop()
        resultados = await loop.run_in_executor(None, lambda: model(frame, conf=0.45, imgsz=640))

        detecciones = []
        imagen_base64 = ""
        
        for r in resultados:
            for box in r.boxes:
                clase_id = int(box.cls[0])
                x1, y1, x2, y2 = map(int, box.xyxy[0])
                detecciones.append({
                    "nombre": model.names[clase_id],
                    "confianza": float(box.conf[0]),
                    "x1": x1, "y1": y1, "x2": x2, "y2": y2
                })
        
        if len(detecciones) > 0:
            # Recortar la primera detección
            d = detecciones[0]
            recorte = frame[d["y1"]:d["y2"], d["x1"]:d["x2"]]
            if recorte.size > 0:
                _, buffer = cv2.imencode('.jpg', cv2.cvtColor(recorte, cv2.COLOR_RGB2BGR))
                imagen_base64 = base64.b64encode(buffer).decode('utf-8')
            
            last_valid_detections = detecciones
            frames_without_detection = 0
            return {"detecciones": detecciones, "imagen_recortada": imagen_base64}
        else:
            frames_without_detection += 1
            if frames_without_detection <= PERSISTENCE_THRESHOLD:
                return {"detecciones": last_valid_detections, "imagen_recortada": ""}
            else:
                last_valid_detections = []
                return {"detecciones": [], "imagen_recortada": ""}
    except Exception as e:
        print(f"Error: {e}")
        return {"detecciones": [], "imagen_recortada": ""}