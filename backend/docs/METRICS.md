# Metrics Catalogue

This document describes the existing metrics, their sources, and how data is collected or provided.

## Metric Categories
- Collected metrics: populated automatically by scheduled scripts/tasks that fetch and process external data.
- Admin-provided metrics: defined and maintained by users in the Django admin; initial definitions are shipped as fixtures, and values are entered manually (no automatic collection).

## How Collection Works
- Collection jobs subclass `DataCollectionScriptBase` and implement:
  - `collect_data()`: fetches external data and stores it in `self.context`.
  - `get_mappings()`: maps metric slugs to filler methods that save data.
  - `get_script_frequency()`: sets the cadence (e.g., month) used for saving.
- Saving uses Redis cache keys to avoid duplicate writes within the same period.

## Collected Metrics — Summary

| Metric (slug) | Source | Collector | Frequency | Method |
|---|---|---|---|---|
| `bj_ns_stat` | DNS (`nic.bj` NS, AAAA check) | `BjSNCollector` | Month | `dns.resolver` queries; IPv6 support per NS |
| `sonde_atlas` | RIPE Atlas API | `SondeAtlasDataCollector` | Month | `requests` to `https://atlas.ripe.net/api/v2/probes/?country_code__in=BJ` |
| `sonde_atlas_stat` | Derived from `sonde_atlas` | `SondeAtlasDataCollector` | Month | Count probes by status |
| `ip_asn` | AFRINIC delegated dataset | `BjIpAsnDataCollector` | Month | Parse `delegated-afrinic-extended-latest`; join ASN owner via RIPE |
| `asn_data` | AFRINIC delegated dataset | `BjIpAsnDataCollector` | Month | Extract ASN entries; enrich owner name |
| `ipv4_data` | AFRINIC delegated dataset | `BjIpAsnDataCollector` | Month | Extract IPv4 blocks; compute prefix; attach ASN |
| `ipv6_data` | AFRINIC delegated dataset | `BjIpAsnDataCollector` | Month | Extract IPv6 blocks; attach ASN |
| `ipv4_count` | AFRINIC delegated dataset | `BjIpAsnDataCollector` | Month | Count IPv4 allocations |
| `ipv6_count` | AFRINIC delegated dataset | `BjIpAsnDataCollector` | Month | Count IPv6 allocations |
| `stat_asn` | Derived from ASN/IPv data | `BjIpAsnDataCollector` | Month | Aggregate stats per ASN |
| `stat_ipv4` | Derived from IPv4 data | `BjIpAsnDataCollector` | Month | Aggregate stats |
| `stat_ipv6` | Derived from IPv6 data | `BjIpAsnDataCollector` | Month | Aggregate stats |
| `ipv4_blacklist` | DNSBL | `BjIpAsnDataCollector` | Month | Check IPv4 addresses via `pydnsbl` |
| `ipv4_blacklist_stat` | Derived from blacklist | `BjIpAsnDataCollector` | Month | Aggregate blacklist counts |
| `routing_sec` | RIPE Stat: RO/RPKI | `BjIpAsnDataCollector` | Month | Validate RO / RPKI per prefix |
| `routing_sec_stat` | Derived from routing_sec | `BjIpAsnDataCollector` | Month | Aggregate routing security |
| `masscan_results` | Masscan | `BjIpAsnDataCollector` | Month | Scan allocated IPv4 ranges, cache per-month results |
| `open_ports` | Masscan | `BjIpAsnDataCollector` | Month | Extract open port list per IP |
| `internet_cut_cost` | NetBlocks Cost Tool | `shutdown_cost_script` | Month | Headless Chrome (Pyppeteer) scrape |
| `social_network_cut_cost` | NetBlocks Cost Tool | `shutdown_cost_script` | Month | Headless Chrome (Pyppeteer) scrape for major platforms |

## Details by Metric Group

### .BJ Nameservers (`bj_ns_stat`)
- Source: DNS NS records for `nic.bj` using `dns.resolver`.
- Collection: For each NS, check AAAA record to determine IPv6 support.
- Saved shape: `{"value": [{"ns": "<host>", "ipv6": true|false}]}`.
- Frequency: Month.

### RIPE Atlas (`sonde_atlas`, `sonde_atlas_stat`)
- Source: `https://atlas.ripe.net/api/v2/probes/?country_code__in=BJ`.
- Collection: Fetch probe list; store raw; compute counts by status for stats.
- Saved shape:
  - `sonde_atlas`: `{"value": [<probe objects from API>]}`.
  - `sonde_atlas_stat`: `{"value": {"Total": N, "Connected": X, ...}}`.
- Frequency: Month.

### IP/ASN (`ip_asn`, `asn_data`, `ipv4_data`, `ipv6_data`, counts, stats)
- Source: AFRINIC delegated dataset `http://ftp.afrinic.net/stats/afrinic/delegated-afrinic-extended-latest`.
- Enrichment: RIPE Stat APIs for ASN names and network info; prefix computation; Whois/RIPE for ASN where applicable.
- Blacklist: `pydnsbl` checks for IPv4.
- Routing Security: RIPE Stat endpoints for RO and RPKI validation.
- Saved shapes:
  - `ip_asn`: list of combined IP/ASN rows with owner and statuses.
  - `asn_data`, `ipv4_data`, `ipv6_data`: per-type lists with enriched fields.
  - `ipv4_count`, `ipv6_count`: numeric counts in `{"value": <number>}`.
  - `stat_*`: aggregated stats in labeled maps.
- Frequency: Month.
- Notes: Masscan scanning is cached in Redis for 2 weeks per IP/CIDR and month to throttle heavy scans.

### Shutdown Cost (`internet_cut_cost`, `social_network_cut_cost`)
- Source: NetBlocks Cost Tool `https://netblocks.org/cost/`.
- Collection: Headless Chrome via Pyppeteer with `GOOGLE_CHROME_BIN`; fill form for country and per-service.
- Saved shapes:
  - `internet_cut_cost`: `{"value": <integer CFA cost>}`.
  - `social_network_cut_cost`: `{"value": {"Facebook": N, "WhatsApp": M, ...}}`.
- Frequency: Month.

## Admin-Provided Metrics — Summary

These metrics are defined in fixtures and maintained by users via the Django admin. They do not have automated collectors; values are entered or updated manually based on authoritative sources (regulator reports, surveys, etc.).

| Name | Slug | Type | Entry Method | Notes |
|---|---|---|---|---|
| Nombres d'utilisateurs d'Internet au fil du temps | `count_internet_user` | `number` | Django admin | Time series of total internet users |
| Teledensité (% sur total Utilisation Sur le territoire) | `teledensity` | `percentage` | Django admin | Overall tele-density percentage |
| Taux de pénétration nationale d’Internet au Bénin | `internet_penetration_contry_wide` | `list-of-label-number` | Django admin | National penetration by period/label |
| Pénétration d'Internet au Bénin par Région | `internet_penetration_region_wide` | `number` | Django admin | Per-region penetration (aggregated) |
| Les chiffres d’utilisation de l’Internet mobile au Bénin | `internet_use` | `object` | Django admin | Composite usage stats |
| Temps moyen d’utilisation de l’Internet quotidiennement | `mean_internet_use_time` | `number` | Django admin | Average daily usage time |
| Type d’usage principal de l’accès à Internet | `purpose_internet_usage` | `list-of-label-percentage` | Django admin | Share by usage types |
| Les Principaux supports d’accès à Internet | `internet_access_media` | `list-of-label-percentage` | Django admin | Access media distribution |
| Perception sur l’abordabilité du coût d’accès | `internet_access_affordance` | `list-of-label-percentage` | Django admin | Affordability perception |
| Perception sur l’accessibilité et disponibilité | `region_wide_internet_affordance` | `list-of-label-percentage` | Django admin | Availability/coverage perceptions |
| Débit moyen de la connexion par région | `region_wide_internet_speed` | `object` | Django admin | Regional speed metrics |
| Coût d'un Go d'internet mobile | `cost_of_giga` | `list-of-label-number` | Django admin | Per-operator or plan pricing |
| Coût des tarifs de l'internet mobile | `internet_mobile_cost` | `object` | Django admin | Tariff details by operator |
| Coût mensuel d’un abonnement ADSL | `montly_adsl_subscription_cost` | `list-of-label-number` | Django admin | Subscription price per plan |
| Coût mensuel d’un abonnement Fibre Optique | `montly_fibre_optic_subscription_cost` | `list-of-label-number` | Django admin | Subscription price per plan |
| Coût mensuel ADSL (grand public) | `monthly_adsl_cost_public` | `object` | Django admin | Public plan pricing |
| Coût mensuel Fibre Optique (grand public) | `monthly_fo_cost_public` | `object` | Django admin | Public plan pricing |
| Coût mensuel BLR (grand public) | `monthly_blr_cost_public` | `object` | Django admin | Public plan pricing |
| Coût mensuel Fibre Optique (entreprise) | `monthly_fo_cost_entreprise` | `object` | Django admin | Enterprise plan pricing |
| Coût mensuel BLR (entreprise) | `monthly_blr_cost_entreprise` | `object` | Django admin | Enterprise plan pricing |
| Chiffre d’affaire opérateurs mobiles | `mobile_operator_turn_over` | `number` | Django admin | Turnover in billions |
| Coût licence opérateurs GSM | `gsm_provider_licence_cost` | `list-of-label-number` | Django admin | License fee per operator |
| Coût licence fournisseurs d’accès | `internet_provider_licence_cost` | `list-of-label-number` | Django admin | License fee per provider |
| Parc d’abonnées Internet Mobile | `mobile_internet_share` | `list-of-label-number` | Django admin | Mobile subscribers distribution |
| Parc d’abonnés Internet mobile / Technologie | `mobile_internet_subscriber_share_by_technology` | `list-of-label-percentage` | Django admin | Share by 3G/4G technologies |
| Répartition des abonnés Internet mobile par technologie | `mobile_internet_division_by_technology` | `object` | Django admin | Counts by access technology |
| Parc d’abonnés Fixe (BTS) | `fixed_subscriber_share` | `list-of-label-number` | Django admin | Fixed subscribers distribution |
| Répartition du parc Internet fixe par débit | `subscriber_share_by_speed` | `list-of-label-percentage` | Django admin | Fixed speed tiers shares |
| Répartition du parc Internet fixe par débit (détails) | `fixed_internet_division_by_speed` | `list-of-label-number` | Django admin | Fixed speed tier counts |
| Technologies Internet Fixe | `fixed_internet_technology` | `list-of-label-number` | Django admin | Fixed access technologies |
| Evolution du parc Internet fixe par technologie | `fixed_line_internet_subscription_grow_by_technology` | `object` | Django admin | Growth over time |
| Fournisseurs d’accès et part du marché | `provider_market_share` | `list-of-label-percentage` | Django admin | Market share by provider |
| Parc d’abonnés FAI | `subscriber_share_internet_providers` | `list-of-label-number` | Django admin | Counts by provider |
| Liste des réseaux sociaux et nombre d’utilisateurs | `social_network_user_count` | `list-of-label-number` | Django admin | Platform user counts |
| Liste des sites web inaccessibles | `banned_web_sites` | `object` | Django admin | Websites blocked/inaccessible |
| Liste des VPN bloqués | `banned_vpn` | `object` | Django admin | VPNs blocked |
| Liste des apps de messagerie bloquées | `banned_chat_app` | `object` | Django admin | Messaging apps blocked |
| Vérifiez la sécurité de votre site/domaine | `check_web_site_security` | `number` | Django admin | Score or count metric |
| Signature du .BJ en DNSSEC | `bj_signature` | `boolean` | Django admin | Whether DNSSEC is enabled |
| Évolutivité noms de domaines .BJ actifs | `active_bj_domaine_name_growth` | `list-of-label-number` | Django admin | Active .BJ domain growth |
| Nombre d’organisations Béninoises membres d’AFRINIC | `afrinic_beninese_member_count` | `number` | Django admin | AFRINIC member count |

## Admin-Provided Metrics — Details

- Entry workflow:
  - Create or locate the `Metric` in the Django admin and ensure its `slug`, `metric_type`, `category`, and `min_frequency` align with intended usage.
  - Add `MetricValue` entries manually for each period/label as appropriate to the `metric_type`.
  - For composite/object types, populate JSON fields according to the model schema in `docs/MODELS.md`.
- Source guidance:
  - Use regulator reports (ARCEP/ARTCI), operator disclosures, and surveys; record the reference in the `MetricValue` description when relevant.
  - Recommended cadences: monthly for pricing/market shares; quarterly/yearly for penetration and user counts.
- Fixtures:
  - The repository includes YAML fixtures that predefine these metrics for convenience. They provide initial `Metric` records and expected `metric_type` schemas; values are added later by admins.
## Related Configuration
- `GOOGLE_CHROME_BIN`: path to Chrome/Chromium for scraping.
- `DOMAIN_SCAN_API_HOST_NAME`: domain scan service base URL for availability tests (`mesureapi`).
- Redis: used to dedupe saves and cache scan results.

## Adding New Metrics
- For collected metrics:
  - Define the `Metric` in admin (name, slug, type, category, min_frequency).
  - Create a collector script extending `DataCollectionScriptBase` with `collect_data()` and filler methods named in `get_mappings()`.
  - Return data in the appropriate shape for the metric type and schedule via Celery beat or management command.
- For admin-provided metrics:
  - Define the `Metric` in admin and set the appropriate `metric_type`.
  - Establish a manual update cadence; add `MetricValue` entries via Django admin when new data is available.
  - Optionally import CSVs through custom commands or admin actions if bulk entry is required.