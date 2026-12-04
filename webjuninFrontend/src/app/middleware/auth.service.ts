import { Injectable } from '@angular/core';

const TOKEN_KEY = 'token';
const USER_KEY = 'usuario';

export interface UsuarioSesion {
  id_cuenta: number;
  nombres: string;
  correo: string;
  rol: string;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {

  constructor() {}

  // Además de que exista el token, se revisa su fecha de expiración (claim
  // "exp" del JWT). Antes un token vencido seguía dejando entrar a las
  // pantallas, que luego fallaban en cada petición al backend.
  isLoggedIn(): boolean {
    const token = this.getToken();
    if (!token) return false;
    if (this.tokenExpirado(token)) {
      this.logout();
      return false;
    }
    return true;
  }

  private tokenExpirado(token: string): boolean {
    try {
      const payloadBase64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(atob(payloadBase64));
      return typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now();
    } catch {
      return true;
    }
  }

  getToken(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  login(token: string, usuario: UsuarioSesion): void {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(usuario));
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  getUsuario(): UsuarioSesion | null {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as UsuarioSesion;
    } catch {
      // Si el JSON guardado quedó corrupto, se descarta la sesión local en
      // lugar de propagar una excepción que rompa guards y menú.
      localStorage.removeItem(USER_KEY);
      return null;
    }
  }

  getRol(): string | null {
    return this.getUsuario()?.rol ?? null;
  }
}
