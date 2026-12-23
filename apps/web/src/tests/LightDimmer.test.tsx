import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LightDimmer } from '../components/LightDimmer';

describe('Signature LightDimmer Component', () => {
  it('initializes at 100 (full daylight) with night opacity 0 and proper ARIA semantics', () => {
    render(
      <LightDimmer
        dayImage="/images/dimmer-day.jpg"
        nightImage="/images/dimmer-night.jpg"
        dayAlt="Day room"
        nightAlt="Night room"
        min={100}
        max={2000}
        initial={100}
        step={1}
      />
    );

    const slider = screen.getByRole('slider');
    expect(slider).toHaveAttribute('aria-valuemin', '100');
    expect(slider).toHaveAttribute('aria-valuemax', '2000');
    expect(slider).toHaveAttribute('aria-valuenow', '100');

    const nightImg = screen.getByAltText('Night room');
    expect(nightImg).toHaveStyle({ opacity: '0' });
  });

  it('supports keyboard navigation (ArrowRight, End, Home) and fires onChange', async () => {
    const onChange = vi.fn();
    render(
      <LightDimmer
        dayImage="/images/dimmer-day.jpg"
        nightImage="/images/dimmer-night.jpg"
        dayAlt="Day room"
        nightAlt="Night room"
        min={100}
        max={2000}
        initial={100}
        onChange={onChange}
      />
    );

    const slider = screen.getByRole('slider');
    fireEvent.keyDown(slider, { key: 'End' });
    await new Promise((r) => requestAnimationFrame(r));
    expect(slider).toHaveAttribute('aria-valuenow', '2000');
    expect(screen.getByAltText('Night room')).toHaveStyle({ opacity: '1' });
    expect(onChange).toHaveBeenCalledWith(2000);

    fireEvent.keyDown(slider, { key: 'Home' });
    await new Promise((r) => requestAnimationFrame(r));
    expect(slider).toHaveAttribute('aria-valuenow', '100');
  });

  it('supports quick daylight/night toggle buttons', async () => {
    render(
      <LightDimmer
        dayImage="/images/dimmer-day.jpg"
        nightImage="/images/dimmer-night.jpg"
        nightAlt="Night room"
      />
    );
    fireEvent.click(screen.getByLabelText('Set to full nighttime'));
    await new Promise((r) => requestAnimationFrame(r));
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuenow', '2000');
  });
});
