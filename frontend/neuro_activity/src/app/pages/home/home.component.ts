import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NavbarComponent } from '../../componentes/navbar/navbar-home/navbar.component';
// 1. Importa el componente de funcionalidades (ajusta la ruta si es necesario)
import { FeaturesComponent } from '../../componentes/home-component/features/features.component'; // <--- AGREGAR ESTO
import { LoginModalComponent } from '../../componentes/modals/home-modal/login-modal/login-modal.component';
import { RegisterModalComponent } from '../../componentes/modals/home-modal/register-modal/register-modal.component';

@Component({
  selector: 'app-home',
  standalone: true,
  // 2. Agrégalo aquí a la lista de imports
  imports: [
    CommonModule, 
    NavbarComponent, 
    FeaturesComponent, // <--- AGREGAR ESTO
    LoginModalComponent, 
    RegisterModalComponent
  ],
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.css']
})
export class HomeComponent {
  showLoginModal = false;
  showRegisterModal = false;

  openLoginModal(): void {
    this.showLoginModal = true;
    this.showRegisterModal = false;
  }

  openRegisterModal(): void {
    this.showRegisterModal = true;
    this.showLoginModal = false;
  }

  closeModals(): void {
    this.showLoginModal = false;
    this.showRegisterModal = false;
  }
}