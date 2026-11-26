import React from 'react';
import { useLocation } from 'react-router-dom';
import { TriangleAlert } from 'lucide-react';
import { Button, EmptyState } from './ds';
import { mailto } from '../lib/site';

interface Props {
  fallback: React.ReactNode;
  children: React.ReactNode;
}

interface State { error: Error | null }

export default class ErrorBoundary extends React.Component<Props, State> {
  declare props: Readonly<Props>;
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    return this.state.error ? this.props.fallback : this.props.children;
  }
}

export const PageErrorBoundary: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pathname } = useLocation();
  return (
    <ErrorBoundary
      key={pathname}
      fallback={
        <div className="ui-page">
          <EmptyState
            icon={TriangleAlert}
            title="This page could not load"
            description={<>Something went wrong talking to the server. Reload to try again, or <a className="ui-link" href={mailto('Page error report')}>let us know</a> if it keeps happening.</>}
            action={<Button onClick={() => window.location.reload()}>Reload page</Button>}
          />
        </div>
      }
    >
      {children}
    </ErrorBoundary>
  );
};
