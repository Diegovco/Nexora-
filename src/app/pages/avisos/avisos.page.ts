import { ChangeDetectorRef, Component, NgZone, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { RouterLink, RouterLinkActive } from '@angular/router';
import {
  IonContent,
  IonHeader,
  IonToolbar,
  IonFooter,
  IonIcon
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  timeOutline,
  shieldCheckmarkOutline,
  homeOutline,
  gridOutline,
  receiptOutline,
  alertCircleOutline,
  cubeOutline,
  scanOutline,
  documentTextOutline,
  checkmarkDoneOutline
} from 'ionicons/icons';
import { environment } from '../../../environments/environment';

export interface AvisoRecordatorio {
  idReserva: string;
  titulo: string;
  mensaje: string;
  recurso: string;
  ubicacion: string;
  rangoHoras: string;
  solicitante: string;
  fechaCreacionISO: string;
  etiquetaTiempo: string;
  leido: boolean;
  esAdmin: boolean;
}

@Component({
  selector: 'app-avisos',
  templateUrl: './avisos.page.html',
  styleUrls: ['./avisos.page.scss'],
  standalone: true,
  imports: [
    IonContent,
    IonHeader,
    IonToolbar,
    IonFooter,
    IonIcon,
    CommonModule,
    FormsModule,
    RouterLink,
    RouterLinkActive
  ],
})
export class AvisosPage implements OnInit {
  private apiUrl = environment.apiUrl;
  private readonly STORAGE_KEY = 'nexora_avisos_persistentes';

  avisos: AvisoRecordatorio[] = [];
  cargando = false;
  esEstudiante = true;

  constructor(
    private http: HttpClient,
    private cdr: ChangeDetectorRef,
    private zone: NgZone
  ) {
    addIcons({
      timeOutline,
      shieldCheckmarkOutline,
      homeOutline,
      gridOutline,
      receiptOutline,
      alertCircleOutline,
      cubeOutline,
      scanOutline,
      documentTextOutline,
      checkmarkDoneOutline
    });
  }

  ngOnInit() {
    this.inicializarVista();
  }

  ionViewWillEnter() {
    this.inicializarVista();
  }

  private inicializarVista() {
    this.detectarRolSesion();
    this.cargarAvisosGuardados();
    this.verificarRolEnBDYCargarReservas();
  }

  // Lee exactamente las llaves de sesión de tu app: 'nexora_active_user' y 'usuarioNexora'
  private obtenerUsuarioActivo(): any {
    const raw =
      localStorage.getItem('nexora_active_user') ||
      localStorage.getItem('usuarioNexora') ||
      localStorage.getItem('usuario') ||
      '{}';
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }

  private detectarRolSesion() {
    const u = this.obtenerUsuarioActivo();
    const rol = String(u.rol || u.tipo || u.tipoUsuario || u.strrol || '').toLowerCase().trim();
    const esAdmin = rol.includes('admin') || u.esAdmin === true;
    this.esEstudiante = !esAdmin;
  }

  // Confirma el rol directo en /getUsers y después carga las reservas de mañana
  private verificarRolEnBDYCargarReservas() {
    const u = this.obtenerUsuarioActivo();
    const correo = String(u.correo || u.email || u.strcorreo || '').toLowerCase().trim();
    const matricula = String(u.matricula || u.strmatricula || '').toLowerCase().trim();

    if (!correo && !matricula) {
      this.verificarReservasManana();
      return;
    }

    this.http.get<any>(`${this.apiUrl}/getUsers?t=${Date.now()}`).subscribe({
      next: (resp) => {
        this.zone.run(() => {
          const usuarios: any[] = Array.isArray(resp) ? resp : (resp?.Respuesta || []);
          const encontrado = usuarios.find((usr) => {
            const c = String(usr.correo || usr.email || usr.strcorreo || '').toLowerCase().trim();
            const m = String(usr.matricula || usr.strmatricula || '').toLowerCase().trim();
            return (correo && c === correo) || (matricula && m === matricula);
          });

          if (encontrado) {
            const rolBD = String(encontrado.rol || encontrado.tipo || encontrado.strrol || '').toLowerCase().trim();
            const esAdmin = rolBD.includes('admin') || encontrado.esAdmin === true;
            this.esEstudiante = !esAdmin;
            this.cargarAvisosGuardados();
          }

          this.verificarReservasManana();
        });
      },
      error: () => {
        this.verificarReservasManana();
      }
    });
  }

  private obtenerStorageKeyUsuario(): string {
    const u = this.obtenerUsuarioActivo();
    const id = String(u.correo || u.email || u.matricula || 'general').toLowerCase().trim();
    const prefijo = this.esEstudiante ? 'est' : 'admin';
    return `${this.STORAGE_KEY}_${prefijo}_${id}`;
  }

  private cargarAvisosGuardados() {
    try {
      const data = localStorage.getItem(this.obtenerStorageKeyUsuario());
      const lista: AvisoRecordatorio[] = data ? JSON.parse(data) : [];
      const esAdmin = !this.esEstudiante;

      this.avisos = lista.map((a) => ({
        ...a,
        titulo: esAdmin ? 'Hay una reserva mañana' : 'Tienes una reserva mañana',
        mensaje: esAdmin
          ? `"${a.recurso}" ocupado mañana de ${a.rangoHoras} (Solicitante: ${a.solicitante}).`
          : `"${a.recurso}" en ${a.ubicacion} mañana de ${a.rangoHoras}.`,
        esAdmin
      }));
    } catch {
      this.avisos = [];
    }
  }

  private guardarAvisos() {
    localStorage.setItem(this.obtenerStorageKeyUsuario(), JSON.stringify(this.avisos));
  }

  private extraerId(rawId: any): string {
    if (!rawId) return '';
    if (typeof rawId === 'object' && rawId.$oid) return String(rawId.$oid).trim();
    return String(rawId).trim();
  }

  private normalizarFechaISO(raw: any): string {
    const s = String(raw || '').trim().slice(0, 10);
    if (!s) return '';
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) {
      const [d, m, y] = s.split('/');
      return `${y}-${m}-${d}`;
    }
    return s;
  }

  private obtenerFechaISO(diasOffset: number): string {
    const d = new Date();
    d.setDate(d.getDate() + diasOffset);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private obtenerHoraActual(): string {
    const ahora = new Date();
    const hh = String(ahora.getHours()).padStart(2, '0');
    const mm = String(ahora.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  verificarReservasManana() {
    this.cargando = true;
    const fechaHoy = this.obtenerFechaISO(0);
    const fechaManana = this.obtenerFechaISO(1);
    const esAdmin = !this.esEstudiante;

    const u = this.obtenerUsuarioActivo();
    const correoUsuario = String(u.correo || u.email || u.strcorreo || '').toLowerCase().trim();
    const matriculaUsuario = String(u.matricula || u.strmatricula || '').toLowerCase().trim();

    this.http.get<any>(`${this.apiUrl}/getReservas?t=${Date.now()}`).subscribe({
      next: (resp) => {
        this.zone.run(() => {
          const crudas: any[] = Array.isArray(resp) ? resp : (resp?.Respuesta || []);
          let huboNuevos = false;

          for (const r of crudas) {
            const id = this.extraerId(r._id || r.reserva_id);
            const fecha = this.normalizarFechaISO(r.fecha || r.strfecha || r.fechaReserva);
            const estado = String(r.estado || r.strestado || '').toLowerCase().trim();
            const solicitanteRaw = String(
              r.solicitante || r.matricula || r.strmatricula || r.correo || r.strcorreoUsuario || 'Usuario'
            ).trim();
            const solicitanteLower = solicitanteRaw.toLowerCase();

            // Admin ve TODAS las reservas de mañana; Estudiante ve SOLO las suyas
            const correspondeAlUsuario = esAdmin
              ? true
              : ((correoUsuario !== '' && solicitanteLower.includes(correoUsuario)) ||
                 (matriculaUsuario !== '' && solicitanteLower.includes(matriculaUsuario)));

            const esActiva = estado === 'aprobada' || estado === 'pendiente';

            if (id && correspondeAlUsuario && esActiva && fecha === fechaManana) {
              const yaExiste = this.avisos.some((a) => a.idReserva === id);

              if (!yaExiste) {
                const nombreRecurso = String(
                  r.nombreRecurso || r.strnombreRecurso || r.recurso || r.nombre || 'Recurso'
                ).trim();
                const ubicacion = String(r.ubicacion || r.strubicacion || 'Campus UTC').trim();
                const horaInicio = String(r.horaInicio || r.strhoraInicio || '00:00').trim();
                const horaFin = String(r.horaFin || r.strhoraFin || '').trim();
                const rangoHoras = horaFin ? `${horaInicio} - ${horaFin}` : horaInicio;

                const titulo = esAdmin
                  ? 'Hay una reserva mañana'
                  : 'Tienes una reserva mañana';

                const mensaje = esAdmin
                  ? `"${nombreRecurso}" ocupado mañana de ${rangoHoras} (Solicitante: ${solicitanteRaw}).`
                  : `"${nombreRecurso}" en ${ubicacion} mañana de ${rangoHoras}.`;

                this.avisos.unshift({
                  idReserva: id,
                  titulo,
                  mensaje,
                  recurso: nombreRecurso,
                  ubicacion,
                  rangoHoras,
                  solicitante: solicitanteRaw,
                  fechaCreacionISO: fechaHoy,
                  etiquetaTiempo: this.obtenerHoraActual(),
                  leido: false,
                  esAdmin
                });
                huboNuevos = true;
              }
            }
          }

          if (huboNuevos) {
            this.guardarAvisos();
          }

          this.cargando = false;
          this.cdr.detectChanges();
        });
      },
      error: (err) => {
        console.error('Error al verificar reservas de mañana:', err);
        this.zone.run(() => {
          this.cargando = false;
          this.cdr.detectChanges();
        });
      }
    });
  }

  avisosHoy(): AvisoRecordatorio[] {
    const hoy = this.obtenerFechaISO(0);
    return this.avisos.filter((a) => a.fechaCreacionISO === hoy);
  }

  avisosAnteriores(): AvisoRecordatorio[] {
    const hoy = this.obtenerFechaISO(0);
    return this.avisos.filter((a) => a.fechaCreacionISO !== hoy);
  }

  marcarComoLeido(aviso: AvisoRecordatorio) {
    if (!aviso.leido) {
      aviso.leido = true;
      this.guardarAvisos();
    }
  }

  marcarTodosLeidos() {
    this.avisos.forEach((a) => (a.leido = true));
    this.guardarAvisos();
  }
}