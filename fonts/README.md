# Noto Sans

`noto-sans-latin-variable.woff2` is a self-hosted subset of Noto Sans 2.015,
normal style, with the full variable weight axis (100–900) at normal width.
It includes Latin, Latin Extended, the full Polish alphabet, common punctuation,
currency symbols and available arrows. Dashboard text does not need a font CDN
or a system font to render Polish letters consistently.

Source downloaded on 2026-12-05:

- [Official Google Fonts distribution](https://github.com/google/fonts/tree/main/ofl/notosans)
- [Original variable TTF](https://raw.githubusercontent.com/google/fonts/main/ofl/notosans/NotoSans%5Bwdth,wght%5D.ttf)
- Original TTF SHA-256: `bfb7bb691513f12e734dc346c03a03f784912432d7e3fa8e56efcf906fe86b3d`
- Copyright 2022 The Noto Project Authors. See [OFL.txt](OFL.txt) for the SIL Open Font License 1.1.

The subset was generated with FontTools 4.61.1 and Brotli 1.2.0. The width axis
was instantiated at `wdth=100`, retaining `wght=100:900`, and the following
Unicode ranges were retained where present in the original font:

```text
U+0000-024F,U+1E00-1EFF,U+2000-206F,U+20A0-20CF,
U+2100-214F,U+2190-21FF,U+2212,U+FEFF,U+FFFD
```

All layout features and font naming/license metadata were retained. FontTools
verified the final WOFF2 character map contains ASCII letters and digits plus
`ĄĆĘŁŃÓŚŹŻąćęłńóśźż`, and its weight axis remains 100–900.

The supplied WOFF2 is ready to serve; no font tooling is needed to run or publish
the dashboard.
