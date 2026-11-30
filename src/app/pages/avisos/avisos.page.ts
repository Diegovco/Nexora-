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
  private readonly LEIDOS_KEY = 'nexora_avisos_leidos';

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
    this.verificarRolEnBDYCargarReservas();
  }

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

  private verificarRolEnBDYCargarReservas() {
    const u = this.obtenerUsuarioActivo();
    const correo = String(u.correo || u.email || u.strcorreo || '').toLowerCase().trim();
    const matricula = String(u.matricula || u.strmatricula || '').toLowerCase().trim();

    if (!correo && !matricula) {
      this.cargarReservasDiaSiguiente();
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
          }

          this.cargarReservasDiaSiguiente();
        });
      },
      error: () => {
        this.cargarReservasDiaSiguiente();
      }
    });
  }

  private obtenerIdsLeidos(): Set<string> {
    const u = this.obtenerUsuarioActivo();
    const idUser = String(u.correo || u.email || u.matricula || 'general').toLowerCase().trim();
    const key = `${this.LEIDOS_KEY}_${this.esEstudiante ? 'est' : 'admin'}_${idUser}`;
    try {
      const data = localStorage.getItem(key);
      return new Set<string>(data ? JSON.parse(data) : []);
    } catch {
      return new Set<string>();
    }
  }

  private guardarIdsLeidos(ids: Set<string>) {
    const u = this.obtenerUsuarioActivo();
    const idUser = String(u.correo || u.email || u.matricula || 'general').toLowerCase().trim();
    const key = `${this.LEIDOS_KEY}_${this.esEstudiante ? 'est' : 'admin'}_${idUser}`;
    localStorage.setItem(key, JSON.stringify(Array.from(ids)));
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

  cargarReservasDiaSiguiente() {
    this.cargando = true;
    const fechaHoy = this.obtenerFechaISO(0);
    const fechaManana = this.obtenerFechaISO(1);
    const esAdmin = !this.esEstudiante;

    const u = this.obtenerUsuarioActivo();
    const correoUsuario = String(u.correo || u.email || u.strcorreo || '').toLowerCase().trim();
    const matriculaUsuario = String(u.matricula || u.strmatricula || '').toLowerCase().trim();
    const leidosSet = this.obtenerIdsLeidos();

    this.http.get<any>(`${this.apiUrl}/getReservas?t=${Date.now()}`).subscribe({
      next: (resp) => {
        this.zone.run(() => {
          const crudas: any[] = Array.isArray(resp) ? resp : (resp?.Respuesta || []);
          const resultadosManana: AvisoRecordatorio[] = [];

          for (const r of crudas) {
            const id = this.extraerId(r._id || r.reserva_id) || `${r.codigoRecurso}_${r.fecha}_${r.horaInicio}`;
            const fecha = this.normalizarFechaISO(r.fecha || r.strfecha || r.fechaReserva);
            const estado = String(r.estado || r.strestado || '').toLowerCase().trim();

            // 1. FILTRO ESTRICTO: Solo las reservas del día siguiente (mañana)
            if (fecha !== fechaManana) continue;

            // Solo reservas activas (no canceladas ni rechazadas)
            const esActiva = estado === 'aprobada' || estado === 'pendiente';
            if (!esActiva) continue;

            // 2. FILTRO POR ROL:
            // - Administrador: ve ABSOLUTAMENTE TODAS las reservas de mañana.
            // - Estudiante: comprueba sus datos y muestra SOLO las suyas.
            const solicitanteRaw = String(
              r.solicitante || r.matricula || r.strmatricula || r.correo || r.strcorreoUsuario || 'Usuario'
            ).trim();

            if (!esAdmin) {
              const camposUsuarioReserva = [
                r.solicitante,
                r.matricula,
                r.strmatricula,
                r.correo,
                r.strcorreo,
                r.strcorreoUsuario,
                r.usuario
              ]
                .filter(Boolean)
                .map((v) => String(v).toLowerCase().trim())
                .join(' ');

              const esMia =
                (correoUsuario !== '' && camposUsuarioReserva.includes(correoUsuario)) ||
                (matriculaUsuario !== '' && camposUsuarioReserva.includes(matriculaUsuario));

              if (!esMia) continue;
            }

            const nombreRecurso = String(
              r.nombreRecurso || r.strnombreRecurso || r.recurso || r.nombre || 'Recurso'
            ).trim();
            const ubicacion = String(r.ubicacion || r.strubicacion || 'Campus UTC').trim();
            const horaInicio = String(r.horaInicio || r.strhoraInicio || '00:00').trim();
            const horaFin = String(r.horaFin || r.strhoraFin || '').trim();
            const rangoHoras = horaFin ? `${horaInicio} - ${horaFin}` : horaInicio;

            resultadosManana.push({
              idReserva: id,
              titulo: esAdmin ? 'Hay una reserva mañana' : 'Tienes una reserva mañana',
              mensaje: esAdmin
                ? `"${nombreRecurso}" ocupado mañana de ${rangoHoras} (Solicitante: ${solicitanteRaw}).`
                : `"${nombreRecurso}" en ${ubicacion} mañana de ${rangoHoras}.`,
              recurso: nombreRecurso,
              ubicacion,
              rangoHoras,
              solicitante: solicitanteRaw,
              fechaCreacionISO: fechaHoy,
              etiquetaTiempo: horaInicio,
              leido: leidosSet.has(id),
              esAdmin
            });
          }

          // Reemplaza la lista completa para mostrar ÚNICAMENTE las de mañana
          this.avisos = resultadosManana;
          this.cargando = false;
          this.cdr.detectChanges();
        });
      },
      error: (err) => {
        console.error('Error al cargar reservas del día siguiente:', err);
        this.zone.run(() => {
          this.avisos = [];
          this.cargando = false;
          this.cdr.detectChanges();
        });
      }
    });
  }

  avisosHoy(): AvisoRecordatorio[] {
    return this.avisos;
  }

  avisosAnteriores(): AvisoRecordatorio[] {
    return [];
  }

  marcarComoLeido(aviso: AvisoRecordatorio) {
    if (!aviso.leido) {
      aviso.leido = true;
      const ids = this.obtenerIdsLeidos();
      ids.add(aviso.idReserva);
      this.guardarIdsLeidos(ids);
    }
  }

  marcarTodosLeidos() {
    const ids = this.obtenerIdsLeidos();
    this.avisos.forEach((a) => {
      a.leido = true;
      ids.add(a.idReserva);
    });
    this.guardarIdsLeidos(ids);
  }
}