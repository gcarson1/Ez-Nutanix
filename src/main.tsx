import { render } from 'preact';
import './styles/tokens.css';
import './styles/base.css';
import './styles/app.css';
import { App } from './ui/shell/App';
import { PRESENTER_PATH, PresenterWindow } from './ui/shell/presenter-window';

// The presenter window is this same file opened at #/presenter (see presenter-window.tsx).
const presenter = location.hash.replace(/^#\/?/, '').split('?')[0] === PRESENTER_PATH;
render(presenter ? <PresenterWindow /> : <App />, document.getElementById('app')!);
