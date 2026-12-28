# AB Promoters Property Intelligence — deployment notes

## Live pages
- Staff dashboard: https://murgabadri.github.io/abpromoters/intelligence.html
- Buyer requirement form: https://murgabadri.github.io/abpromoters/buyer-intelligence.html

## Database
The production Supabase project contains the intelligence tables:
- intelligence_staff
- data_sources
- source_jobs
- discovered_listings
- listing_snapshots
- buyer_requirements
- buyer_consent
- property_matches
- price_observations
- lead_activities
- ai_processing_logs

All intelligence tables have RLS enabled. Anonymous table privileges are revoked. Staff access is checked through a private-schema authorization function and the intelligence_staff directory. The existing properties, customers, property_leads, seller_leads and site_page_views tables were retained.

## Staff access
The existing property-admin account was registered as the initial intelligence administrator. From the dashboard's Data Sources tab, the administrator can invite additional staff by email. Staff must accept the Supabase Auth invitation and sign in at the dashboard. If an email already has a Supabase Auth account, an administrator must register that existing Auth user ID in public.intelligence_staff.

## Buyer intake
The public form calls the abp-buyer-intake Edge Function. The function validates the submitted fields, requires affirmative consent, records a separate consent event and writes the buyer requirement using the server-side service role. The service-role key is never sent to the browser.

## Staff invitations
The abp-invite-staff Edge Function requires a valid Supabase session and checks that the caller is an active intelligence administrator before inviting another user.

## Discovery and verification
Discovered listings remain private in discovered_listings. Marking a discovery as verified does not publish it. Staff should check the source, availability, property details and right to reuse before separately adding an approved listing to the existing public properties table.

## Source connectors
Initial source records are intentionally marked Planned. No third-party portal or social network is being scraped. Enable integrations only after obtaining the relevant API credentials, account authorization, partner feed or license. The first release supports manual discovery entry and buyer form submissions; automated source connectors and AI extraction require separate API setup and testing.

## Current matching
The dashboard currently includes a transparent weighted rule-based matching engine (location, type, budget and area). It stores match scores and reasons in property_matches. It is not yet a generative-AI extraction pipeline.
