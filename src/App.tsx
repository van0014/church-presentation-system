import { PresentationProvider } from './stores/PresentationContext';
import { OperatorLayout } from './components/layout/OperatorLayout';
import { OutputWindow } from './components/output/OutputWindow';
import './styles/global.css';

function App() {
  const view = new URLSearchParams(window.location.search).get('view');

  // Output windows are pure followers of the operator: no provider, no saved data of their own.
  if (view === 'main' || view === 'stage') return <OutputWindow mode={view} />;

  return (
    <PresentationProvider>
      <OperatorLayout />
    </PresentationProvider>
  );
}

export default App;
