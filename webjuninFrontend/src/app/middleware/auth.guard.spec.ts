import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, provideRouter } from '@angular/router';
import { authGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { tokenDePrueba } from './sesion-de-prueba';

describe('authGuard', () => {
  const usuario = { id_cuenta: 1, nombres: 'P', correo: 'p@x.com', rol: 'Secretaría' };
  const ejecutar = () => TestBed.runInInjectionContext(() =>
    authGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    spyOn(TestBed.inject(Router), 'navigate');
  });

  it('sin sesión redirige al login', () => {
    expect(ejecutar()).toBeFalse();
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/login']);
  });

  it('con sesión vigente deja pasar', () => {
    TestBed.inject(AuthService).login(tokenDePrueba(3600), usuario);
    expect(ejecutar()).toBeTrue();
  });

  it('con token vencido redirige al login', () => {
    TestBed.inject(AuthService).login(tokenDePrueba(-1), usuario);
    expect(ejecutar()).toBeFalse();
  });
});
