# VV BEAUTY – Glossy by VV BEAUTY

Storefront for vvbeautycmr.com (Yaoundé, Cameroon): a single-page vanilla HTML/CSS/JS site with clean URLs, French/English, customer accounts and mobile-money checkout. Backend: Supabase (database, auth, RLS). Hosting: Netlify.

## Structure
- `index.html` – the whole site (`404.html` is a copy so any URL works)
- `assets/` – images and hero video
- `_redirects`, `_headers` – Netlify routing and caching
- `netlify/functions/` – `order-email`, `order-status-email` (order emails)
- `supabase/` – SQL for order-status emails, likes and reviews

## Secrets (never commit)
Set in Netlify > Site settings > Environment variables: `RESEND_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and optionally `SUPABASE_URL`, `ORDER_EMAIL_FROM`, `SELLER_EMAIL`. Only the Supabase publishable key is used in the browser.

## Updating
Edit `index.html` (keep `404.html` identical), then deploy.
