import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { Layout } from './components/Layout';
import { AiCacheSync } from './components/AiCacheSync';
import { Home } from './pages/Home';
import { Competitors } from './pages/Competitors';
import { CompetitorProfile } from './pages/CompetitorProfile';
import { CompetitorRaceAnalysis } from './pages/CompetitorRaceAnalysis';
import { HallOfFame } from './pages/HallOfFame';
import { CrystalGlobes } from './pages/CrystalGlobes';
import { AiPredictions } from './pages/AiPredictions';
import { Events } from './pages/Events';
import { SprintEvents } from './pages/SprintEvents';
import { PursuitEvents } from './pages/PursuitEvents';
import { RelayEvents } from './pages/RelayEvents';
import { IndividualEvents } from './pages/IndividualEvents';
import { EventsByType } from './pages/EventsByType';
import { EventCreate } from './pages/EventCreate';
import { EventDashboard } from './pages/EventDashboard';
import { Race } from './pages/Race';
import { PursuitRace } from './pages/PursuitRace';
import { IndividualRace } from './pages/IndividualRace';
import { RelayRace } from './pages/RelayRace';
import { ManualRaceEntry } from './pages/ManualRaceEntry';
import { Settings } from './pages/Settings';
import { ShootingHub } from './pages/ShootingHub';
import { ShootingCreate } from './pages/ShootingCreate';
import { ShootingContestView } from './pages/ShootingContestView';

import { LocationProvider } from './context/LocationContext';
import { SelectLocation } from './pages/SelectLocation';
import { GlobalRankings } from './pages/GlobalRankings';

function App() {
  return (
    <HashRouter>
      <LocationProvider>
        <AiCacheSync />
        <Toaster
          position="top-right"
          toastOptions={{
            style: {
              background: '#1e293b',
              color: '#fff',
              borderRadius: '12px',
              border: '1px solid rgba(255,255,255,0.1)',
            },
          }}
        />
        <Routes>
          <Route path="/select-location" element={<SelectLocation />} />
          <Route path="/" element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="competitors" element={<Competitors />} />
            <Route path="competitors/:id" element={<CompetitorProfile />} />
            <Route path="competitors/:id/analysis/:raceId" element={<CompetitorRaceAnalysis />} />
            <Route path="events" element={<Events />} />
            <Route path="events/sprint" element={<SprintEvents />} />
            <Route path="events/pursuit" element={<PursuitEvents />} />
            <Route path="events/relay" element={<RelayEvents />} />
            <Route path="events/individual" element={<IndividualEvents />} />
            <Route
              path="events/short_sprint"
              element={
                <EventsByType
                  type="short_sprint"
                  title="Sprint Court"
                  description="Format exclusif Méribel : petit tour, 1 tir couché + 1 tir debout (tours de pénalité)"
                />
              }
            />
            <Route
              path="events/short_individual"
              element={
                <EventsByType
                  type="short_individual"
                  title="Individuel Court"
                  description="Format exclusif Méribel : piste courte, Couché–Debout–Couché–Debout (+15s / balle manquée)"
                />
              }
            />
            <Route path="events/new/:type" element={<EventCreate />} />
            <Route path="events/:id" element={<EventDashboard />} />
            <Route path="race/:id" element={<Race />} />
            <Route path="race-individual/:id" element={<IndividualRace />} />
            <Route path="race-mass/:id" element={<PursuitRace />} />
            <Route path="race-relay/:id" element={<RelayRace />} />
            <Route path="race/manual/:id" element={<ManualRaceEntry />} />
            <Route path="stats/*" element={<Navigate to="/global-rankings" replace />} />
            <Route path="global-rankings" element={<GlobalRankings />} />
            <Route path="ai-predictions" element={<AiPredictions />} />
            <Route path="hall-of-fame" element={<HallOfFame />} />
            <Route path="globes" element={<CrystalGlobes />} />
            <Route path="crystal-globes" element={<CrystalGlobes />} />
            <Route path="shooting" element={<ShootingHub />} />
            <Route path="shooting/new" element={<ShootingCreate />} />
            <Route path="shooting/:id" element={<ShootingContestView />} />
            <Route path="settings" element={<Settings />} />
          </Route>
        </Routes>
      </LocationProvider>
    </HashRouter>
  );
}

export default App;
