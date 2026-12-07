# Partner portal components

- Partner portal look lives in `src/styles/partner.css`, scoped to `.tk-portal` and `html[data-area="partner"]` (dialogs), with shared pieces in `vendor/portal/parts.tsx`; restyling a partner screen changes markup classes only, never its queries, handlers, columns or numbers, so the legacy `/vendor` page and admin never inherit it.
