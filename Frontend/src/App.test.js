import { render, screen } from '@testing-library/react';
import App from './App';

test('renders the login screen with the Tempus brand', () => {
  const brand = 'Tempus';
  render(<App />);
  expect(screen.getByText(brand, { selector: 'h1' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /entrar/i })).toBeInTheDocument();
});
