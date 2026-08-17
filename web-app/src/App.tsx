// Point d'entrée des routes : associe chaque URL à sa page, publique ou protégée par rôle.
import { Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { RequireAuth, RequireRole, RequirePermission, RoleRedirect } from './routes/guards';
import { AppShell } from './components/AppShell';
import { MANAGER_NAV, MANAGER_TITLES, TECHNICIEN_NAV, TECHNICIEN_TITLES, DEVELOPPEUR_NAV, DEVELOPPEUR_TITLES } from './routes/roleConfig';

import { LoginPage } from './pages/LoginPage';
import { EvaluationPage } from './pages/public/EvaluationPage';
import { AssistanceRequestPage } from './pages/public/AssistanceRequestPage';

import { DashboardPage as ManagerDashboardPage } from './pages/manager/DashboardPage';
import { MissionsPage as ManagerMissionsPage } from './pages/manager/MissionsPage';
import { RapportsPage as ManagerRapportsPage } from './pages/manager/RapportsPage';
import { TicketsPage as ManagerTicketsPage } from './pages/manager/TicketsPage';
import { AssistanceTicketsPage as ManagerAssistanceTicketsPage } from './pages/manager/AssistanceTicketsPage';
import { AgentIAPage as ManagerAgentIAPage } from './pages/manager/AgentIAPage';
import { ClientsPage as ManagerClientsPage } from './pages/manager/ClientsPage';
import { DocumentationPage as ManagerDocumentationPage } from './pages/manager/DocumentationPage';
import { UsersPage as ManagerUsersPage } from './pages/manager/UsersPage';
import { SettingsPage as ManagerSettingsPage } from './pages/manager/SettingsPage';

import { TechnicienDashboardPage } from './pages/technicien/DashboardPage';
import { TechnicienMissionsPage } from './pages/technicien/MissionsPage';
import { TechnicienPlanningPage } from './pages/technicien/PlanningPage';
import { TechnicienRapportsPage } from './pages/technicien/RapportsPage';
import { TechnicienTicketsPage } from './pages/technicien/TicketsPage';
import { AssistanceTicketsPage as TechnicienAssistanceTicketsPage } from './pages/technicien/AssistanceTicketsPage';
import { TechnicienSettingsPage } from './pages/technicien/SettingsPage';

import { DeveloppeurDashboardPage } from './pages/developpeur/DashboardPage';
import { DeveloppeurTicketsPage } from './pages/developpeur/TicketsPage';
import { DeveloppeurIndicateursPage } from './pages/developpeur/IndicateursPage';
import { DeveloppeurRetoursPage } from './pages/developpeur/RetoursPage';
import { DeveloppeurSettingsPage } from './pages/developpeur/SettingsPage';

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        {/* RG14 — publique, sans authentification, en dehors de RequireAuth. */}
        <Route path="/evaluation/:token" element={<EvaluationPage />} />
        {/* Nouveau module — lien public indépendant du lien d'évaluation ci-dessus. */}
        <Route path="/assistance" element={<AssistanceRequestPage />} />

        <Route element={<RequireAuth />}>
          <Route index element={<RoleRedirect />} />

          <Route
            path="manager"
            element={
              <RequireRole role="manager">
                <AppShell navItems={MANAGER_NAV} titles={MANAGER_TITLES} basePath="/manager" roleLabel="Manager" />
              </RequireRole>
            }
          >
            <Route index element={<ManagerDashboardPage />} />
            <Route path="missions" element={<ManagerMissionsPage />} />
            <Route path="rapports" element={<ManagerRapportsPage />} />
            <Route path="tickets" element={<ManagerTicketsPage />} />
            <Route path="tickets-assistance" element={<ManagerAssistanceTicketsPage />} />
            <Route path="agent-ia" element={<ManagerAgentIAPage />} />
            <Route path="clients" element={<ManagerClientsPage />} />
            <Route path="documentation" element={<ManagerDocumentationPage />} />
            <Route path="utilisateurs" element={<ManagerUsersPage />} />
            <Route path="parametres" element={<ManagerSettingsPage />} />
          </Route>

          <Route
            path="technicien"
            element={
              <RequireRole role="technicien">
                <AppShell navItems={TECHNICIEN_NAV} titles={TECHNICIEN_TITLES} basePath="/technicien" roleLabel="Technicien" />
              </RequireRole>
            }
          >
            <Route index element={<TechnicienDashboardPage />} />
            <Route path="missions" element={<TechnicienMissionsPage />} />
            <Route path="planning" element={<TechnicienPlanningPage />} />
            <Route path="rapports" element={<TechnicienRapportsPage />} />
            <Route path="tickets" element={<TechnicienTicketsPage />} />
            {/* Grisée dans le menu (roleConfig.ts), mais accessible directement par cette route pour les tests. */}
            <Route path="tickets-assistance" element={<TechnicienAssistanceTicketsPage />} />
            <Route path="parametres" element={<TechnicienSettingsPage />} />
            {/* Pages "manager" débloquées individuellement par permission (division du rôle). */}
            <Route
              path="gestion-missions"
              element={
                <RequirePermission anyOf={['missions.creer', 'missions.modifier', 'missions.annuler', 'missions.supprimer']}>
                  <ManagerMissionsPage />
                </RequirePermission>
              }
            />
            <Route path="gestion-clients" element={<RequirePermission anyOf={['clients.gerer']}><ManagerClientsPage /></RequirePermission>} />
            <Route path="gestion-utilisateurs" element={<RequirePermission anyOf={['users.gerer']}><ManagerUsersPage /></RequirePermission>} />
            <Route path="validation-rapports" element={<RequirePermission anyOf={['rapports.valider']}><ManagerRapportsPage /></RequirePermission>} />
          </Route>

          <Route
            path="developpeur"
            element={
              <RequireRole role="developpeur">
                <AppShell navItems={DEVELOPPEUR_NAV} titles={DEVELOPPEUR_TITLES} basePath="/developpeur" roleLabel="Développeur" />
              </RequireRole>
            }
          >
            <Route index element={<DeveloppeurDashboardPage />} />
            <Route path="tickets" element={<DeveloppeurTicketsPage />} />
            <Route path="indicateurs" element={<DeveloppeurIndicateursPage />} />
            <Route path="retours" element={<DeveloppeurRetoursPage />} />
            <Route path="parametres" element={<DeveloppeurSettingsPage />} />
            {/* Pages "manager" débloquées individuellement par permission (division du rôle). */}
            <Route
              path="gestion-missions"
              element={
                <RequirePermission anyOf={['missions.creer', 'missions.modifier', 'missions.annuler', 'missions.supprimer']}>
                  <ManagerMissionsPage />
                </RequirePermission>
              }
            />
            <Route path="gestion-clients" element={<RequirePermission anyOf={['clients.gerer']}><ManagerClientsPage /></RequirePermission>} />
            <Route path="gestion-utilisateurs" element={<RequirePermission anyOf={['users.gerer']}><ManagerUsersPage /></RequirePermission>} />
            <Route path="validation-rapports" element={<RequirePermission anyOf={['rapports.valider']}><ManagerRapportsPage /></RequirePermission>} />
          </Route>

          <Route path="*" element={<RoleRedirect />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}
