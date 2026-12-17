import React, { useCallback, useEffect, useState } from 'react';
import { Anchor, Sparkles, Radio, User, Terminal } from 'lucide-react';
import { api } from './services/api';
import { getSocket } from './services/socket';
import UserPage from './pages/UserPage';
import BackendPage from './pages/BackendPage';

function getInitialView() {
  if (typeof window !== 'undefined' && window.location.hash === '#backend') {
    return 'backend';
  }
  return 'user';
}

export default function App() {
  const [activeView, setActiveView] = useState(getInitialView);
  const [health, setHealth] = useState(null);
  const [overview, setOverview] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [socketConnected, setSocketConnected] = useState(false);

  // Shared real-time AI execution state (streams via Socket.IO even across tabs)
  const [liveWorkflow, setLiveWorkflow] = useState({
    activeRequest: null,
    thinking: null,
    steps: [],
    finished: null,
  });

  const switchView = (view) => {
    setActiveView(view);
    if (typeof window !== 'undefined') {
      window.location.hash = view === 'backend' ? '#backend' : '#user';
    }
  };

  const loadCore = useCallback(async () => {
    try {
      const [h, ov, al] = await Promise.all([
        api.getHealth(),
        api.getOverview(),
        api.getAlerts(),
      ]);
      setHealth(h);
      setOverview(ov);
      setAlerts(al.alerts || []);
    } catch {
      // ignore if backend still starting
    }
  }, []);

  useEffect(() => {
    loadCore();
    const socket = getSocket();

    const onHashChange = () => setActiveView(getInitialView());
    window.addEventListener('hashchange', onHashChange);

    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);

    const onStarted = (reqInfo) => {
      setLiveWorkflow({
        activeRequest: reqInfo,
        thinking: null,
        steps: [],
        finished: null,
      });
    };

    const onThinking = (payload) => {
      setLiveWorkflow((prev) => ({
        ...prev,
        thinking: payload,
      }));
    };

    const onStep = (payload) => {
      if (!payload?.step) return;
      setLiveWorkflow((prev) => ({
        ...prev,
        thinking: null,
        steps: [...prev.steps, payload.step],
      }));
    };

    const onCompleted = (payload) => {
      setLiveWorkflow((prev) => ({
        ...prev,
        thinking: null,
        finished: {
          request: payload.request,
          detectedFailures: payload.failures || [],
          tokenUsage: payload.request?.tokenUsage || 0,
        },
      }));
      loadCore();
    };

    const onAlertNew = (a) => setAlerts((prev) => [a, ...prev.filter((x) => x.alertId !== a.alertId)]);
    const onAlertResolved = (u) => setAlerts((prev) => prev.map((x) => (x.alertId === u.alertId ? u : x)));

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('workflow:started', onStarted);
    socket.on('workflow:thinking', onThinking);
    socket.on('workflow:step', onStep);
    socket.on('request:completed', onCompleted);
    socket.on('alert:new', onAlertNew);
    socket.on('alert:resolved', onAlertResolved);

    if (socket.connected) setSocketConnected(true);

    return () => {
      window.removeEventListener('hashchange', onHashChange);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('workflow:started', onStarted);
      socket.off('workflow:thinking', onThinking);
      socket.off('workflow:step', onStep);
      socket.off('request:completed', onCompleted);
      socket.off('alert:new', onAlertNew);
      socket.off('alert:resolved', onAlertResolved);
    };
  }, [loadCore]);

  const modelReady =
    health?.ollama?.available &&
    health?.ollama?.modelInstalled &&
    !health?.runtimeConfig?.demoModePreferred;

  return (
    <div>
      <header className="single-navbar">
        <div className="navbar-inner">
          <div className="brand-row">
            <div className="brand-icon" aria-hidden="true">
              <Anchor size={19} />
            </div>
            <div>
              <div className="brand-name">SINDHU SHIPPING LINE</div>
              <div className="brand-sub">AI Booking &amp; Failure Monitor</div>
            </div>
          </div>

          {/* Clear 2-Page Switcher */}
          <div className="view-switcher" role="tablist" aria-label="Switch View">
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'user'}
              className={`view-tab ${activeView === 'user' ? 'active' : ''}`}
              onClick={() => switchView('user')}
            >
              <User size={15} /> User Page
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'backend'}
              className={`view-tab ${activeView === 'backend' ? 'active' : ''}`}
              onClick={() => switchView('backend')}
            >
              <Terminal size={15} /> Backend &amp; Live AI
            </button>
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span className={`badge ${socketConnected ? 'green' : 'orange'}`}>
              <Radio size={12} /> {socketConnected ? 'Live' : 'Connecting'}
            </span>
            <span className={`badge ${modelReady ? 'green' : 'orange'}`}>
              <Sparkles size={12} />
              {modelReady ? `AI: ${health?.runtimeConfig?.ollamaModel}` : 'Demo Mode'}
            </span>
          </div>
        </div>
      </header>

      {activeView === 'user' ? (
        <UserPage
          onSwitchToBackend={() => switchView('backend')}
          onDataMutated={loadCore}
        />
      ) : (
        <BackendPage
          health={health}
          overview={overview}
          alerts={alerts}
          liveWorkflow={liveWorkflow}
          onClearLiveWorkflow={() =>
            setLiveWorkflow({ activeRequest: null, thinking: null, steps: [], finished: null })
          }
          onDataMutated={loadCore}
        />
      )}
    </div>
  );
}
