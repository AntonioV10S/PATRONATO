import { Component, ElementRef, ViewChild } from '@angular/core';
import { MenuItem } from 'primeng/api';
import { Router } from '@angular/router';
import { LayoutService } from "../../service/app.layout.service";
import { AuthService } from '../../../middleware/auth.service';

@Component({
    selector: 'app-topbar',
    templateUrl: './app.topbar.component.html'
})
export class AppTopBarComponent {

    items!: MenuItem[];

    @ViewChild('menubutton') menuButton!: ElementRef;

    @ViewChild('topbarmenubutton') topbarMenuButton!: ElementRef;

    @ViewChild('topbarmenu') menu!: ElementRef;

    constructor(
        public layoutService: LayoutService,
        private authService: AuthService,
        private router: Router
    ) { }

    get nombreUsuario(): string {
        return this.authService.getUsuario()?.nombres ?? '';
    }

    cerrarSesion(): void {
        this.authService.logout();
        this.router.navigate(['/login']);
    }

    // Perfil, contraseña y firma digital del propio usuario.
    abrirMiPerfil(): void {
        this.router.navigate(['/mi-cuenta']);
    }
}
