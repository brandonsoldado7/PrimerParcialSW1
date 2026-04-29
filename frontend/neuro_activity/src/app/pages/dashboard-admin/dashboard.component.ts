import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, NavigationEnd } from '@angular/router';
import { filter, Subscription } from 'rxjs';
import { NavbarDashboardComponent } from '../../componentes/navbar/navbar-dashboard/navbar-dashboard.component';
import { SidebarComponent, SidebarRoute } from '../../componentes/sidebar/sidebar-dashboard-admin/sidebar.component';
import { ProfileModalComponent } from '../../componentes/dashboard-admin-component/profile-modal-component/profile-modal.component';
import { DiagramaService, Diagrama } from '../../core/services/diagrama.service';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    NavbarDashboardComponent,
    SidebarComponent,
    ProfileModalComponent
  ],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.css']
})
export class DashboardComponent implements OnInit, OnDestroy {

  // Reemplaza showProfile — controla qué vista se muestra
  activeView: SidebarRoute | null = null;

  projects: Diagrama[] = [];
  isLoading = true;
  isCreating = false;

  showNewProjectModal = false;
  newProjectName = '';
  newProjectNameError = '';

  private routerSub!: Subscription;
  private retryCount = 0;
  private maxRetries = 3;

  constructor(
    private diagramaService: DiagramaService,
    private authService: AuthService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.initialLoad();

    this.routerSub = this.router.events.pipe(
      filter(e => e instanceof NavigationEnd)
    ).subscribe((e) => {
      const nav = e as NavigationEnd;
      if (nav.urlAfterRedirects.endsWith('/dashboard')) {
        // Al volver al dashboard, resetea la vista activa
        this.activeView = null;
        this.loadProjects();
      }
    });
  }

  ngOnDestroy(): void {
    if (this.routerSub) this.routerSub.unsubscribe();
  }

  /**
   * Callback del sidebar — cambia la vista interna sin navegar
   */
  onViewChange(view: SidebarRoute | null): void {
    this.activeView = view;
  }

  private initialLoad(): void {
    this.isLoading = true;
    setTimeout(() => {
      this.loadProjects();
    }, 100);
  }

  loadProjects(): void {
    let user = this.authService.getUser();

    if (!user || !user.id) {
      const storedUser = localStorage.getItem('user');
      if (storedUser) {
        user = JSON.parse(storedUser);
      }
    }

    if (user && user.id) {
      this.isLoading = true;
      this.diagramaService.porUsuario(user.id).subscribe({
        next: (data: Diagrama[]) => {
          this.projects = data;
          this.isLoading = false;
          this.retryCount = 0;
          this.cdr.detectChanges();
        },
        error: (err) => {
          console.error('Error en la petición:', err);
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      });
    } else {
      if (this.retryCount < this.maxRetries) {
        this.retryCount++;
        setTimeout(() => this.loadProjects(), 500);
      } else {
        this.isLoading = false;
        console.warn('Dashboard: No se encontró sesión de usuario activa.');
        this.cdr.detectChanges();
      }
    }
  }

  // ===============================
  // GESTIÓN DE PROYECTOS
  // ===============================

  openNewProjectModal(): void {
    this.newProjectName = '';
    this.newProjectNameError = '';
    this.showNewProjectModal = true;
  }

  closeNewProjectModal(): void {
    this.showNewProjectModal = false;
  }

  confirmCreateProject(): void {
    const name = this.newProjectName.trim();
    if (!name) {
      this.newProjectNameError = 'El nombre es obligatorio';
      return;
    }

    const user = this.authService.getUser();
    if (!user?.id) return;

    this.isCreating = true;
    const nuevo: Diagrama = {
      usuarioId: user.id,
      nombre: name,
      json: '{ "class": "GraphLinksModel", "nodeDataArray": [], "linkDataArray": [] }'
    };

    this.diagramaService.crear(nuevo).subscribe({
      next: (creado) => {
        this.isCreating = false;
        this.closeNewProjectModal();
        this.router.navigate(['/project', creado.id]);
      },
      error: () => this.isCreating = false
    });
  }

  openProject(project: Diagrama): void {
    if (!project.id) return;
    this.diagramaService.saveDiagrama(project);
    this.router.navigate(['/project', project.id]);
  }

  deleteProject(event: MouseEvent, projectId: string): void {
    event.stopPropagation();
    if (confirm('¿Eliminar proyecto?')) {
      this.diagramaService.eliminar(projectId).subscribe(() => this.loadProjects());
    }
  }
}