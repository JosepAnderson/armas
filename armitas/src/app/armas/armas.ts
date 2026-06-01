import { Component, ViewChild, ElementRef, Inject, PLATFORM_ID, OnInit, ChangeDetectorRef } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { CommonModule, isPlatformBrowser } from '@angular/common';

@Component({
  selector: 'app-armas',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './armas.html',
  styleUrls: ['./armas.css']
})
export class Armas implements OnInit {

  @ViewChild('videoElement') video!: ElementRef<HTMLVideoElement>;
  @ViewChild('canvasElement') canvas!: ElementRef<HTMLCanvasElement>;

  detecciones: any[] = [];
  imagenRecortada: string = '';

  camaraEncendida = false;

  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;

  // Evidencia
  ultimaCaptura: string = '';
  ultimaDeteccion = 0;

  constructor(
    private http: HttpClient,
    @Inject(PLATFORM_ID) private platformId: Object,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
    if (isPlatformBrowser(this.platformId)) {
      const AudioCtx =
        (window as any).AudioContext ||
        (window as any).webkitAudioContext;

      this.audioCtx = new AudioCtx();
    }
  }

  reproducirPitido() {

    if (!this.audioCtx) return;

    const osc = this.audioCtx.createOscillator();

    osc.connect(this.audioCtx.destination);

    osc.frequency.setValueAtTime(
      800,
      this.audioCtx.currentTime
    );

    osc.start();

    osc.stop(this.audioCtx.currentTime + 0.1);
  }

  capturarEvidencia() {

    const canvas = document.createElement('canvas');
    const video = this.video.nativeElement;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext('2d');

    if (!ctx) return;

    ctx.drawImage(video, 0, 0);

    // Solo guardar para mostrar en pantalla
    this.ultimaCaptura = canvas.toDataURL('image/jpeg');
  }

  async toggleCamara() {

    if (this.camaraEncendida) {

      this.stream?.getTracks().forEach(t => t.stop());

      this.camaraEncendida = false;

    } else if (isPlatformBrowser(this.platformId)) {

      this.stream = await navigator.mediaDevices.getUserMedia({
        video: true
      });

      this.video.nativeElement.srcObject = this.stream;

      this.camaraEncendida = true;

      this.loopProcesamiento();
    }

    this.cdr.detectChanges();
  }

  loopProcesamiento() {

    if (!this.camaraEncendida) return;

    const ctx = this.canvas.nativeElement.getContext('2d');

    if (!ctx) return;

    ctx.drawImage(
      this.video.nativeElement,
      0,
      0,
      640,
      480
    );

    this.canvas.nativeElement.toBlob((blob) => {

      if (blob) {

        const fd = new FormData();

        fd.append('file', blob, 'f.jpg');

        this.http.post<any>(
          'http://127.0.0.1:8000/detectar',
          fd
        ).subscribe(res => {

          this.detecciones = res.detecciones || [];

          this.imagenRecortada = res.imagen_recortada
            ? `data:image/jpeg;base64,${res.imagen_recortada}`
            : '';

          ctx.drawImage(
            this.video.nativeElement,
            0,
            0,
            640,
            480
          );

          this.dibujarCajas(ctx);

          if (this.detecciones.length > 0) {

            this.reproducirPitido();

            const ahora = Date.now();

            if (ahora - this.ultimaDeteccion > 5000) {

              this.capturarEvidencia();

              this.ultimaDeteccion = ahora;
            }
          }

          this.cdr.detectChanges();

          if (this.camaraEncendida) {

            setTimeout(
              () => this.loopProcesamiento(),
              300
            );
          }

        });
      }

    }, 'image/jpeg');
  }

  dibujarCajas(ctx: CanvasRenderingContext2D) {

    this.detecciones.forEach(d => {

      const color =
        d.confianza > 0.9
          ? '#22c55e'
          : (d.confianza > 0.7
              ? '#eab308'
              : '#ef4444');

      ctx.strokeStyle = color;
      ctx.lineWidth = 4;

      ctx.strokeRect(
        d.x1,
        d.y1,
        d.x2 - d.x1,
        d.y2 - d.y1
      );

      const texto =
        `${d.nombre.toUpperCase()} ${Math.round(d.confianza * 100)}%`;

      ctx.font = 'bold 18px Arial';

      const anchoTexto =
        ctx.measureText(texto).width;

      ctx.fillStyle = color;

      ctx.fillRect(
        d.x1,
        d.y1 - 35,
        anchoTexto + 10,
        35
      );

      ctx.fillStyle = '#ffffff';

      ctx.fillText(
        texto,
        d.x1 + 5,
        d.y1 - 10
      );
    });
  }
}