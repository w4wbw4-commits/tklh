# Partner portal components

- Partner portal look lives in `src/styles/partner.css`, scoped to `.tk-portal` and `html[data-area="partner"]` (dialogs), with shared pieces in `vendor/portal/parts.tsx`; restyling a partner screen changes markup classes only, never its queries, handlers, columns or numbers, so the legacy `/vendor` page and admin never inherit it.
- Components shared with the legacy `/vendor` page (`VendorCalendar`) keep their own classes and only gain `tkpcal-*` hook classes that `partner.css` styles under `.tk-portal` / `html[data-area="partner"]`; never reuse a short prefix without searching `src/styles` first (`.tkc` and `.tkpc` belong to the store).
- The portal root takes its direction from the language (`dir={L("rtl","ltr")}`), page titles use the plain sans, and Radix `Tabs` inside it must be given the same `dir`, or the tab body silently flips to left-to-right.
