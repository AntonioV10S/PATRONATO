import { TestBed } from '@angular/core/testing';
import { AuthService } from './auth.service';
import { tokenDePrueba } from './sesion-de-prueba';

describe('AuthService', () => {
  let service: AuthService;
  const usuario = { id_cuenta: 1, nombres: 'Prueba', correo: 'p@x.com', rol: 'Secretaría' };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    service = TestBed.inject(AuthService);
  });

  it('sin token no hay sesión', () => {
    expect(service.isLoggedIn()).toBeFalse();
  });

  it('un token vigente mantiene la sesión', () => {
    service.login(tokenDePrueba(3600), usuario);
    expect(service.isLoggedIn()).toBeTrue();
    expect(service.getRol()).toBe('Secretaría');
  });

  it('un token vencido cierra la sesión y limpia el almacenamiento', () => {
    service.login(tokenDePrueba(-60), usuario);
    expect(service.isLoggedIn()).toBeFalse();
    expect(service.getToken()).toBeNull();
    expect(service.getUsuario()).toBeNull();
  });

  it('un token mal formado no se acepta', () => {
    localStorage.setItem('token', 'no-es-un-jwt');
    expect(service.isLoggedIn()).toBeFalse();
  });
});
