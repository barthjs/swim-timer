import { describe, expect, it } from 'vitest';
import { faker } from '@faker-js/faker';

import {
  DEFAULT_VISIBILITY,
  elementLabel,
  isRotatable,
  layoutChildren,
  newGroupElement,
  newHeadingElement,
  newLaneRowElement,
  newImageElement,
  newSplitsElement,
  newStartListElement,
  newTextElement,
} from '@/lib/layout/layoutElements';

/** Looks up a text of the interface by its key. */
const translate = (key: string): string => `t:${key}`;

describe('layoutChildren', () => {
  it('returns the children of a group and nothing for another element', () => {
    const text = newTextElement(faker.lorem.word());
    const group = newGroupElement([text]);

    expect(layoutChildren(group)).toEqual([text]);
    expect(layoutChildren(text)).toBeUndefined();
  });
});

describe('isRotatable', () => {
  it('turns every element but a group', () => {
    const text = newTextElement(faker.lorem.word());

    expect(isRotatable(text)).toBe(true);
    expect(isRotatable(newSplitsElement(faker.lorem.word()))).toBe(true);
    expect(isRotatable(newGroupElement([text]))).toBe(false);
  });
});

describe('elementLabel', () => {
  it('names an element by its own name first', () => {
    const element = newTextElement(faker.lorem.word());
    element.name = faker.lorem.words(2);

    expect(elementLabel(element, translate)).toBe(element.name);
  });

  it('names a text by the start of its filled template', () => {
    const element = newTextElement(faker.lorem.word());
    element.text!.template = '{{event}}   heat';

    expect(
      elementLabel(element, translate, (template) => template.replace('{{event}}', '12')),
    ).toBe('12 heat');
  });

  it('names an image by its file and another element by its kind', () => {
    const image = newImageElement(`${faker.lorem.word()}.png`, 2, 16 / 9);

    expect(elementLabel(image, translate)).toBe(image.image!.asset);
    expect(elementLabel(newSplitsElement(faker.lorem.word()), translate)).toBe(
      't:pages.editor.kind.splits',
    );
  });
});

describe('newTextElement', () => {
  it('shows the name of the event in the font on the surface color, always', () => {
    const font = faker.lorem.word();

    const element = newTextElement(font);

    expect(element.text?.template).toBe('{{eventName}}');
    expect(element.text?.font).toBe(font);
    expect(element.text?.background.color).toBe('$surface');
    expect(element.visibility).toEqual(DEFAULT_VISIBILITY.text);
  });
});

describe('newImageElement', () => {
  it('keeps the shape of the image in the image of the layout', () => {
    const element = newImageElement(`${faker.lorem.word()}.png`, 2, 16 / 9);

    expect((element.w * 16) / (element.h * 9)).toBeCloseTo(2, 9);
    expect(element.x + element.w / 2).toBeCloseTo(0.5, 9);
  });
});

describe('newSplitsElement', () => {
  it('lists eight splits in the font', () => {
    const font = faker.lorem.word();

    const element = newSplitsElement(font);

    expect(element.splits?.rows).toBe(8);
    expect(element.splits?.style.font).toBe(font);
  });
});

describe('newStartListElement', () => {
  it('lists ten lanes with the record badge', () => {
    const badge = faker.lorem.word();

    const element = newStartListElement(faker.lorem.word(), badge);

    expect(element.startList?.rows).toBe(10);
    expect(element.startList?.recordBadge).toBe(badge);
    expect(element.visibility).toEqual(DEFAULT_VISIBILITY.startList);
  });
});

describe('newHeadingElement', () => {
  it('names the heat in the font on a background', () => {
    const font = faker.lorem.word();

    const element = newHeadingElement(font);

    expect(element.heading?.style.font).toBe(font);
    expect(element.heading?.background).toBe(true);
    expect(element.visibility).toEqual(DEFAULT_VISIBILITY.heading);
  });
});

describe('newLaneRowElement', () => {
  it('shows lane 1 with the year of birth and the club in the font', () => {
    const font = faker.lorem.word();

    const element = newLaneRowElement(font);

    expect(element.laneRow?.style.font).toBe(font);
    expect(element.laneRow?.lane).toBe(1);
    expect(element.laneRow?.showClub).toBe(true);
    expect(element.visibility).toEqual(DEFAULT_VISIBILITY.laneRow);
  });
});

describe('newGroupElement', () => {
  it('spans its children without a box of its own', () => {
    const children = [newTextElement(faker.lorem.word()), newSplitsElement(faker.lorem.word())];

    const group = newGroupElement(children);

    expect(group.group?.children).toEqual(children);
    expect(group.w).toBe(0);
  });
});
