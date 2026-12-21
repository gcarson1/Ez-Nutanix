import { render } from 'preact';
import './styles/fonts.css';
import { installLooks } from './looks';
import { App } from './ui/shell/App';

installLooks();

render(<App />, document.getElementById('app')!);
