import { Injectable } from '@angular/core';
import { LocalNotifications } from '@capacitor/local-notifications';

/**
 * Notificaciones locales del celular (no necesitan internet ni Firebase).
 * - Avisa cuando se envía una solicitud de reserva.
 * - Avisa cuando una reserva cambia a Aprobada o Rechazada.
 * - Programa un recordatorio 30 minutos antes de una reserva aprobada.
 */
@Injectable({ providedIn: 'root' })
export class NotificacionesService {
  // Aquí se guarda el último estado conocido de cada reserva para detectar cambios
  private readonly claveEstados = 'nexora_estados_reservas';
  private readonly minutosAntes = 30;

  /** Pide permiso al usuario para mostrar notificaciones. Regresa true si lo dio. */
  async pedirPermiso(): Promise<boolean> {
    try {
      let permiso = await LocalNotifications.checkPermissions();
      if (permiso.display !== 'granted') {
        permiso = await LocalNotifications.requestPermissions();
      }
      return permiso.display === 'granted';
    } catch {
      return false;
    }
  }

  /** Muestra una notificación en este momento. */
  async avisar(titulo: string, mensaje: string): Promise<void> {
    if (!(await this.pedirPermiso())) {
      return;
    }
    try {
      await LocalNotifications.schedule({
        notifications: [
          {
            id: this.nuevoId(),
            title: titulo,
            body: mensaje,
            schedule: { at: new Date(Date.now() + 1000) },
          },
        ],
      });
    } catch (error) {
      console.log('No se pudo mostrar la notificación', error);
    }
  }

  /** Programa un recordatorio 30 minutos antes de que empiece la reserva. */
  async programarRecordatorio(reserva: any): Promise<void> {
    const inicio = this.fechaHora(reserva.fecha, reserva.horaInicio);
    if (inicio === null) {
      return;
    }

    const momentoAviso = new Date(inicio.getTime() - this.minutosAntes * 60 * 1000);
    if (momentoAviso.getTime() <= Date.now()) {
      return; // ya pasó la hora del recordatorio
    }

    if (!(await this.pedirPermiso())) {
      return;
    }
    try {
      await LocalNotifications.schedule({
        notifications: [
          {
            id: this.idDesdeTexto(String(reserva._id || reserva.nombreRecurso)),
            title: 'Tu reserva empieza pronto',
            body: `${reserva.nombreRecurso} a las ${reserva.horaInicio} (${reserva.ubicacion || 'Campus UTC'})`,
            schedule: { at: momentoAviso, allowWhileIdle: true },
          },
        ],
      });
    } catch (error) {
      console.log('No se pudo programar el recordatorio', error);
    }
  }

  /**
   * Compara el estado actual de las reservas con el último que se guardó.
   * Si alguna cambió a Aprobada o Rechazada, avisa al usuario.
   */
  async revisarCambiosDeEstado(reservas: any[]): Promise<void> {
    const anteriores = this.leerEstadosGuardados();
    const actuales: { [id: string]: string } = {};
    const cambios: any[] = [];

    // 1) Detectar qué reservas cambiaron de estado
    for (const reserva of reservas) {
      const id = String(reserva._id || '');
      if (id === '') {
        continue;
      }
      const estadoActual = String(reserva.estado || 'Pendiente');
      const estadoAnterior = anteriores[id];
      actuales[id] = estadoActual;

      // La primera vez que vemos la reserva solo la guardamos, no avisamos
      if (estadoAnterior !== undefined && estadoAnterior !== estadoActual) {
        cambios.push(reserva);
      }
    }

    // 2) Guardar primero, así no se repite el aviso si la pantalla carga dos veces
    this.guardarEstados(actuales);

    // 3) Avisar de cada cambio
    for (const reserva of cambios) {
      if (reserva.estado === 'Aprobada') {
        await this.avisar(
          'Reserva aprobada ✅',
          `${reserva.nombreRecurso} el ${reserva.fecha} de ${reserva.horaInicio} a ${reserva.horaFin}`,
        );
        await this.programarRecordatorio(reserva);
      } else if (reserva.estado === 'Rechazada') {
        await this.avisar('Reserva rechazada', `Tu solicitud de ${reserva.nombreRecurso} fue rechazada.`);
      }
    }
  }

  // ---------------- Funciones de apoyo ----------------

  private leerEstadosGuardados(): { [id: string]: string } {
    try {
      const texto = localStorage.getItem(this.claveEstados);
      return texto ? JSON.parse(texto) : {};
    } catch {
      return {};
    }
  }

  private guardarEstados(estados: { [id: string]: string }): void {
    try {
      localStorage.setItem(this.claveEstados, JSON.stringify(estados));
    } catch {
      // Si no se puede guardar, solo no habrá avisos de cambio
    }
  }

  /** Convierte "2026-11-30" + "09:00" en una fecha. Regresa null si no es válida. */
  private fechaHora(fecha: string, hora: string): Date | null {
    const partesFecha = String(fecha || '').slice(0, 10).split('-');
    const partesHora = String(hora || '').split(':');
    if (partesFecha.length !== 3 || partesHora.length < 2) {
      return null;
    }
    const resultado = new Date(
      Number(partesFecha[0]),
      Number(partesFecha[1]) - 1,
      Number(partesFecha[2]),
      Number(partesHora[0]),
      Number(partesHora[1]),
    );
    return isNaN(resultado.getTime()) ? null : resultado;
  }

  /** Android pide que cada notificación tenga un número entero como id. */
  private contador = 0;
  private nuevoId(): number {
    // Se suma un contador para que dos avisos en el mismo milisegundo no se reemplacen
    this.contador = this.contador + 1;
    return Math.floor(Date.now() % 1000000000) + this.contador;
  }

  /** El mismo texto siempre da el mismo número (así no se repite el recordatorio). */
  private idDesdeTexto(texto: string): number {
    let numero = 0;
    for (let i = 0; i < texto.length; i++) {
      numero = (numero * 31 + texto.charCodeAt(i)) % 1000000000;
    }
    return numero;
  }
}
