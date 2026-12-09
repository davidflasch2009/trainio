# Styleguide

How Trainio looks and why. Colors, type sizes and radii live in `@trainio/core/theme`; this file holds the rules the code cannot show. Follow Apple's Human Interface Guidelines where this file is silent.

## Identity

The default design of `legacy/`: night blue and chalk like a club jersey, gold only for records. Numbers and headings are set in Saira Semi Condensed (600), body text in the system font. Dark is the default; light keeps the same roles.

## Two layers

- **Content:** lists, stats, charts. Sits on `bg`, groups in `surface` cards, `raised` for a quiet fill inside a card, `line` for dividers.
- **Controls that float:** the tab bar, sheets, the one primary action of a screen. They hover over content, which scrolls underneath, and keep 12 px from the safe area.

## Color

- `ink` for text, `dim` for secondary text. Never lower the opacity of text instead.
- `accent` is the selected state and the primary action; text on it is `accent-ink`.
- `gold` only for records and a perfect workout score. `danger` only for destructive actions and errors.

## Layout and type

- Type sizes come from `type` (15 px × 1.25ⁿ). Headings and big numbers use the display face.
- Radii from `radius`: controls 8, cards 12, sheets 24; pills and rings are fully round.
- Spacing on a 4 px grid. Touch targets at least 44 × 44 px.
- Content is one column of at most 48 rem, left aligned.
- Lists of things a person opens are rows in one card, split by `line`, with a chevron.

## Motion

Motion answers an action: sheets rise, pressed buttons shrink to 0.97. Nothing moves on its own. Reduced motion turns all of it off.

## Accessibility

- Every icon-only control has a label from `@trainio/core/i18n`.
- Keyboard focus is always visible (2 px `ink` outline).
- Check both color schemes.
