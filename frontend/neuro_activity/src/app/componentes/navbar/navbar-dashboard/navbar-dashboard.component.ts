import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService, Usuario } from '../../../core/services/auth.service';

@Component({
  selector: 'app-navbar-dashboard',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './navbar-dashboard.component.html',
  styleUrls: ['./navbar-dashboard.component.css']
})
export class NavbarDashboardComponent implements OnInit {

  userInitials: string = 'U';
  userEmail: string = 'usuario@gmail.com';
  avatarColor: string = '#2c3e50';

  constructor(
    private router: Router,
    private authService: AuthService
  ) {}

  ngOnInit(): void {
    const user: Usuario | null = this.authService.getUser();

    if (user) {
      this.userInitials = user.avatar_initial ?? 'Null';
      this.userEmail = user.email ?? 'null@gmail.com';
      this.avatarColor = user.avatar_color ?? '#2c3e50';
    }
  }

  onLogout(): void {
    this.authService.logout();
    this.router.navigate(['/'], { replaceUrl: true });
  }
}