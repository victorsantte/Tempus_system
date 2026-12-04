import { render, screen } from '@testing-library/react';
import App from './App';

test('renders the login screen with the Tempus brand', () => {
  render(<App />);
  expect(screen.getByRole('heading', { level: 1, name: 'Tempus' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /entrar/i })).toBeInTheDocument();
});
