import { Component, type ReactNode } from 'react';

/** Catches render errors so one broken view never blanks the whole app. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error(error); }
  render() {
    if (!this.state.error) return this.props.children;
    const sv = document.documentElement.lang === 'sv';
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-lg flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="display text-[30px]">{sv ? 'Något gick fel' : 'Something went wrong'}</h1>
        <p className="text-[14px] text-mute">{sv ? 'Sidan kunde inte visas. Din data är kvar. Ladda om sidan, eller gå tillbaka till översikten.' : 'This view could not be shown. Your data is safe. Reload the page or go back to the overview.'}</p>
        <code className="max-w-full overflow-x-auto rounded bg-side px-3 py-2 text-[12px] text-mute">{this.state.error.message}</code>
        <div className="flex gap-2">
          <button className="h-9 rounded-md border border-line bg-card px-4 text-[14px]" onClick={() => location.reload()}>{sv ? 'Ladda om' : 'Reload'}</button>
          <a className="inline-flex h-9 items-center rounded-md bg-ink px-4 text-[14px] text-on-ink" href="#/app" onClick={() => this.setState({ error: null })}>{sv ? 'Till översikten' : 'Go to overview'}</a>
        </div>
      </div>
    );
  }
}
