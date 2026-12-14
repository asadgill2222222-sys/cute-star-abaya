# Cute Star Abaya & Shela

Cute Star is an independent abaya and shela boutique in Mohamed Bin Zayed City, Abu Dhabi. The English site follows a garment from the rail through a fitting. The photographs show its drape, the edge of a cuff and the hands adjusting a sleeve.

## Palette

The [stylesheet](site.css) defines the colour tokens. Alabaster sets the browser theme. The two short fades leave the middle of each photograph at its original brightness.

| Token | Hex | Use |
|---|---|---|
| silk alabaster | #FAF7F1 | main page background |
| ivory crepe | #F1ECE2 | alternating section bands, cards |
| sand chiffon | #E8E1D4 | calm panels, image mats, footer |
| obsidian espresso | #231C18 | primary buttons, floating WhatsApp icon, small details (never a full-width dark band) |
| champagne gold | #BFA06A | fine rules, stars and seam lines |
| taupe silk | #B7AA98 | soft accents |
| espresso ink | #1F1916 | headings, body text, links |
| bronze satin | #6E5530 | small labels, numerals, captions |
| warm graphite | #544B44 | secondary text |
| pale champagne | #E9DCC0 | light star and line details |

### Contrast

| Text | silk alabaster #FAF7F1 | ivory crepe #F1ECE2 | sand chiffon #E8E1D4 |
|---|---:|---:|---:|
| espresso ink #1F1916 | 16.25 | 14.75 | 13.36 |
| bronze satin #6E5530 | 6.54 | 5.94 | 5.37 |
| warm graphite #544B44 | 7.96 | 7.23 | 6.55 |

Alabaster on obsidian espresso measures 15.70:1. Pale champagne on the same surface measures 12.36:1. The lowest text pair is bronze on sand at 5.37:1. Run [the palette check](qa/contrast.py) after any colour change.

## Typography

Cormorant SC Regular (400) sets the name, large headings and fitting numbers. Its fine serifs and the lowered height of the capitals let the full name stretch across the floor of the boutique. On phones, set Cute Star large, with Abaya & Shela close underneath. Hubot Sans at weight 380 and width 96 sets the copy, labels, captions, links and menu. Keep its natural sentence case and spacing. Both faces ship as local Latin WOFF2 subsets with the accompanying font notices in the [fonts folder](fonts/).

## Layout signature

Follow the fine gold line on a black cuff. At the foot of the cover it runs towards the story link, interrupted by a long-pointed star inspired by the pin dish. The same star sits beside the name, marks the current page on the menu that drops from above, and joins the lines at the last invitation. Wide fields of alabaster and ivory meet with flat edges. Keep the original light across the open centre of every cover.

The opening spread sets a small square detail against a much larger portrait with a narrow pale margin. Show the three collection portraits in different sizes on a shared rail, with touch and button control on phones. Give the full Collection page a separate reading rhythm with the names beside the photographs. Run the fitting portraits alternately left and right with a single bronze numeral on a short line at each turn. Fit notes change by touch or keyboard. In the lookbook, pair movement in two different lights with close views of folds, with an option to open each view. Still photographs, subtle movement only in controls, immediate changes with reduced motion.

The light invitation brings directions and reviews alongside a single dark WhatsApp action. Put the compact link columns above an address and telephone line. Let Cute and Star fill the bottom margin either side of the same star, fading into the sand surface.

The [Footer with Big Wordmark by @vilqor](https://21st.dev/@vilqor/components/wordmark-footer) uses the boutique’s type and colours. See [the section and image register](SECTIONS.md) for the order of photographs and headings.
