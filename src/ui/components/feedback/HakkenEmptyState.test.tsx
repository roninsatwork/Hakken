import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import HakkenEmptyState from './HakkenEmptyState';

describe('HakkenEmptyState Component', () => {
  it('renders title and description properly', () => {
    render(<HakkenEmptyState title="No Users Found" description="Try adjusting your search filters." />);
    
    expect(screen.getByText('No Users Found')).toBeDefined();
    expect(screen.getByText('Try adjusting your search filters.')).toBeDefined();
  });

  it('renders action button if provided', () => {
    const actionNode = <button data-testid="mock-action">Click Me</button>;
    
    render(
      <HakkenEmptyState 
        title="Empty" 
        description="Nothing here" 
        action={actionNode} 
      />
    );
    
    expect(screen.getByTestId('mock-action')).toBeDefined();
  });

  // The new look (docs/design-system/components/EmptyState, 17 December 2026): a grey icon with no box of its own.
  it('draws its icon bare, with no box, fill or rounded corners round it', () => {
    const { container } = render(<HakkenEmptyState title="No clients yet" description="Add one and it shows here." />);

    const icon = container.querySelector('svg');
    expect(icon).toHaveClass('text-muted');
    expect(icon?.parentElement?.className ?? '').not.toMatch(/border|rounded|\bbg-/);
  });
});
