import { TestBed } from '@angular/core/testing';
import { HTTP_INTERCEPTORS, HttpClient, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';
import { tokenDePrueba } from './sesion-de-prueba';

describe('AuthInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let auth: AuthService;
  const usuario = { id_cuenta: 1, nombres: 'P', correo: 'p@x.com', rol: 'Secretaría' };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: HTTP_INTERCEPTORS, useClass: AuthInterceptor, multi: true }
      ]
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    spyOn(TestBed.inject(Router), 'navigate');
  });

  afterEach(() => backend.verify());

  it('agrega el token como Bearer', () => {
    const token = tokenDePrueba(3600);
    auth.login(token, usuario);
    http.get('/api/pacientes').subscribe();
    expect(backend.expectOne('/api/pacientes').request.headers.get('Authorization')).toBe(`Bearer ${token}`);
  });

  it('ante un 401 cierra la sesión y vuelve al login', () => {
    auth.login(tokenDePrueba(3600), usuario);
    http.get('/api/pacientes').subscribe({ error: () => {} });
    backend.expectOne('/api/pacientes').flush({ message: 'Sesión expirada' }, { status: 401, statusText: 'Unauthorized' });
    expect(auth.getToken()).toBeNull();
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/login']);
  });

  it('un 403 (rol sin permiso) NO cierra la sesión', () => {
    auth.login(tokenDePrueba(3600), usuario);
    http.get('/api/pacientes').subscribe({ error: () => {} });
    backend.expectOne('/api/pacientes').flush({ message: 'Rol sin permiso' }, { status: 403, statusText: 'Forbidden' });
    expect(auth.getToken()).not.toBeNull();
  });
});
