import { describe, expect, it } from 'vitest';
import { faker } from '@faker-js/faker';

import type { LayoutPaletteRequest } from '@/api/types/layout';
import {
  colorVariables,
  resolveColor,
  roleColor,
  widgetColors,
  withOpacity,
} from '@/lib/overlay/colors';

/** Returns a palette of random colors. */
function palette(): LayoutPaletteRequest {
  return {
    primary: faker.color.rgb(),
    accent: faker.color.rgb(),
    text: faker.color.rgb(),
    ink: faker.color.rgb(),
    surface: faker.color.rgb(),
    row: faker.color.rgb(),
  };
}

describe('resolveColor', () => {
  it('returns the color of the palette for a reference to a role', () => {
    const colors = palette();

    expect(resolveColor(roleColor('accent'), colors)).toBe(colors.accent);
  });

  it('returns a color as it is', () => {
    const color = faker.color.rgb();

    expect(resolveColor(color, palette())).toBe(color);
  });

  it('returns a reference to an unknown role as it is', () => {
    expect(resolveColor('$unknown', palette())).toBe('$unknown');
  });
});

describe('widgetColors', () => {
  it('takes the colors a widget sets and the palette for the others', () => {
    const colors = palette();
    const own = faker.color.rgb();

    const resolved = widgetColors(
      {
        primary: own,
        accent: roleColor('text'),
        text: '',
        ink: '',
        surface: '',
        row: '',
      },
      colors,
    );

    expect(resolved).toEqual({
      ...colors,
      primary: own,
      accent: colors.text,
    });
  });
});

describe('colorVariables', () => {
  it('names a CSS variable after every role', () => {
    const colors = palette();

    const variables = colorVariables(colors);

    expect(variables['--color-row']).toBe(colors.row);
    expect(Object.keys(variables)).toHaveLength(6);
  });
});

describe('withOpacity', () => {
  it.each([
    {
      color: '#ff8000',
      opacity: 0.5,
      expected: 'rgba(255, 128, 0, 0.5)',
    },
    {
      color: '#ff800080',
      opacity: 0.5,
      expected: 'rgba(255, 128, 0, 0.251)',
    },
  ])('multiplies the alpha of $color by $opacity', ({ color, opacity, expected }) => {
    expect(withOpacity(color, opacity)).toBe(expected);
  });

  it('returns a color of another form as it is', () => {
    expect(withOpacity('red', 0.5)).toBe('red');
  });
});
