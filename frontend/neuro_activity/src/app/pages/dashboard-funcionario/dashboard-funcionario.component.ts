import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, NavigationEnd } from '@angular/router';
import { filter, Subscription } from 'rxjs';

import { NavbarDashboardComponent } from '../../componentes/navbar/navbar-dashboard/navbar-dashboard.component';
import { SidebarDashboardFuncionarioComponent, SidebarRoute } from '../../componentes/sidebar/sidebar-dashboard-funcionario/sidebar-dashboard-funcionario.component';
import { ProfileModalComponent } from '../../componentes/dashboard-admin-component/profile-modal-component/profile-modal.component';

import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-dashboard-funcionario',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    NavbarDashboardComponent,
    SidebarDashboardFuncionarioComponent,
    ProfileModalComponent
  ],
  templateUrl: './dashboard-funcionario.component.html',
  styleUrls: ['./dashboard-funcionario.component.css']
})
export class DashboardFuncionarioComponent implements OnDestroy {

  showProfile = false;
  currentView: SidebarRoute = 'dashboard';

  private routerSub!: Subscription;

  constructor(
    private authService: AuthService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnDestroy(): void {
    if (this.routerSub) this.routerSub.unsubscribe();
  }
}