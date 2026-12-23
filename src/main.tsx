import {Component, type ErrorInfo, type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{children: ReactNode}, ErrorBoundaryState> {
  state: ErrorBoundaryState = {hasError: false, message: ''};

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {hasError: true, message: error?.message || 'Unerwarteter Fehler'};
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('EdgeControl Fehler:', error, info);
  }

  handleReset = () => {
    try {
      window.localStorage.removeItem('edgecontrol-config-v1');
    } catch {
      // Ignorieren
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#f4f5f7] p-6 text-slate-900 dark:bg-[#0e1116] dark:text-slate-100">
          <div className="max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-[#161a22]">
            <h1 className="text-lg font-semibold">Vorschau konnte nicht geladen werden</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">{this.state.message}</p>
            <button
              type="button"
              onClick={this.handleReset}
              className="rounded-xl bg-[#007aff] px-4 py-2 text-sm font-medium text-white hover:bg-[#0062cc]"
            >
              Einstellungen zurücksetzen &amp; neu laden
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
