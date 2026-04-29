import { Routes } from '@angular/router';
import { HomeComponent } from './pages/home/home.component';
import { DashboardComponent } from './pages/dashboard-admin/dashboard.component';
import { DashboardFuncionarioComponent } from './pages/dashboard-funcionario/dashboard-funcionario.component';
import { ProjectEditorComponent } from './pages/project-editor/project-editor.component';

export const routes: Routes = [
  { path: '', component: HomeComponent },
  { path: 'dashboard', component: DashboardComponent }, // ADMIN
  { path: 'dashboard-funcionario', component: DashboardFuncionarioComponent }, // FUNCIONARIO
  { path: 'project/:id', component: ProjectEditorComponent },
];
