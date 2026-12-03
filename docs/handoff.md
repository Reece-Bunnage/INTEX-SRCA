# SRCA project handoff

## Security operations and rollout

The admin **Audit log** is at `/office/audit`. It lists persistent events with staff, action, record-type, and UTC date filters, pagination, and links to affected records. Admins can inspect history but cannot edit or delete it through the app. Staff access and MFA changes, field-record reviews, supported inquiry/consent/story changes, and new website draft/publication actions are recorded. Historical website revisions remain in their original editor histories; legacy in-memory site-photo actions are not covered by the central log.

Messages CSV requests now log the staff member, time, dataset, normalized filters, record count, and included record IDs before sending. Search text is withheld because it can contain personal information. An export event means the server issued a CSV, not that a browser saved it. Logging failures prevent issuance. Deleting source records does not automatically erase their IDs from export history; define a retention policy for the audit log.

**Deployment prerequisite:** apply `sql/migrations/014_admin_audit.sql` as schema owner before deploying the matching application. It adds structured audit details and indexes, and explicitly restricts the application role to SELECT and INSERT on the audit table. The deployment workflow does not apply SQL migrations. No live database changes are implied by this documentation.

MFA remains configurable per staff account by project decision. Enable it for privileged users where practical. Review the [short threat model](threat-model.md), including the open CSRF, legacy photo privacy, offline-device, and abuse-prevention risks, before production acceptance. Run the audit integration tests against an isolated test database and verify HTTPS in the target deployment.

## Domain and email delivery: pending launch dependency

Updated December 3, 2026. This section records outstanding work; it does not mean email delivery is implemented or that the requirement has been met.

Requirement: automatic acknowledgments and staff notifications sent from SRCA's own domain, authenticated with SPF, DKIM, and DMARC.

The app currently prepares replies that staff open in Gmail or their email app. It does not send automatic acknowledgments or notifications. The current website uses the course subdomain `srca-5.4-01.is404.net`; that is not an SRCA-owned domain. SRCA has not provided an organization-owned domain or mailbox.

### Ownership and scope

SRCA must choose its domain, approve recurring costs, provide registration contact details, and nominate the people responsible for billing, renewals, DNS access, and the reply mailbox. Domain purchase and mailbox subscription are organization provisioning tasks deferred to handoff. The email delivery requirement remains pending until provisioning, app integration, and verification are complete. Deferral does not remove it from the agreed requirements; confirm acceptance of this outstanding item with the project stakeholder.

Amazon Route 53 can register an available domain for SRCA. For example, `solomonriseandcare.org` would be a domain and `hello@solomonriseandcare.org` would be a mailbox address. This is an illustration only: availability has not been checked and nothing has been purchased. Register the domain under SRCA's ownership, with organization-controlled recovery and billing access. [AWS domain registration](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/domain-register.html)

Use Amazon SES for automated outbound messages. A staff mailbox is a separate service for receiving and answering replies; purchasing a domain or enabling SES does not by itself provide staff with a mailbox interface.

### Estimated incremental costs

USD list prices checked December 3, 2026. These are planning estimates, not a quote or an audit of the current AWS bill. Confirm checkout prices, availability, regional eligibility, and subscriptions before purchasing. Taxes, exchange rates, website/database hosting, implementation labor, and ongoing maintenance are excluded. No free trials or credits are assumed.

| Item | Budget basis | Estimated cost |
| --- | --- | --- |
| Standard `.org` domain through Route 53 | Registration and renewal; premium domains may differ | $16/year |
| Route 53 DNS | One Standard public hosted zone | $0.50/month, plus applicable DNS queries |
| Automated outbound email | SES Essentials, first volume tier, charged per recipient | $0.16 per 1,000 recipient deliveries, plus outgoing data charges |
| One staff mailbox, example provider | Google Workspace Business Starter, annual commitment | $7/user/month ($84/year) |
| Alternative mailbox payment option | Same example provider, flexible monthly plan | $8.40/user/month |
| SPF, DKIM, and DMARC records | Configuration within the DNS zone | No separate authentication subscription assumed; setup labor is excluded |

Sources: [Route 53 domain price list](https://d32ze2gidvkk54.cloudfront.net/Amazon_Route_53_Domain_Registration_Pricing_20140731.pdf), [Route 53 DNS pricing](https://aws.amazon.com/route53/pricing/), [SES pricing](https://aws.amazon.com/ses/pricing/), and [Google Workspace payment plan pricing](https://knowledge.workspace.google.com/admin/billing/compare-flexible-and-annual-fixed-term-payment-plans).

Example: one standard `.org` domain, one Standard DNS zone, one mailbox on the annual plan, and 1,000 SES recipient deliveries each month totals **$107.92/year**, approximately **$9/month averaged across the year**, before the exclusions and usage charges above. Calculation: $16 + (12 x $0.50) + (12 x $7) + (12 x $0.16). The domain is charged annually; the monthly equivalent is for budgeting. Using the flexible mailbox plan gives $124.72/year under the same assumptions.

The example assumes 1,000 total recipient deliveries, not 1,000 inquiries. An acknowledgment to a visitor and a notification to one staff member consume two deliveries. More mailboxes and staff notification recipients increase costs. SES also offers a la carte outbound sending at $0.10 per 1,000 recipient deliveries; confirm the selected plan instead of assuming the lower rate applies automatically. DNS queries, outgoing email data, delivery-event processing, and logs can add usage costs beyond the example.

### Work required before marking email delivery complete

1. SRCA selects and registers its domain, approves the budget, and creates a monitored reply mailbox. Keep the existing course DNS and certificate records intact while arranging a separate production-domain transition.
2. The implementation team verifies the sending domain in SES in the chosen AWS Region, enables DKIM, and sets up a dedicated custom MAIL FROM subdomain with its SPF and MX records. Add DMARC at the appropriate domain and verify alignment with all legitimate senders, including the mailbox provider. Review existing records before changes; do not overwrite another sender's authentication setup. [SES custom MAIL FROM](https://docs.aws.amazon.com/ses/latest/dg/mail-from.html), [SES DMARC guidance](https://docs.aws.amazon.com/ses/latest/dg/send-email-authentication-dmarc.html)
3. Request SES production access if the account is still in the sandbox. Configure bounce and complaint handling before unrestricted sending. [SES production access](https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html)
4. Implement a persistent email outbox tied to saved inquiries, acknowledgment and staff notification templates, an authorized SES sender, a monitored Reply-To address, retries, duplicate protection, and delivery/failure tracking. Configure application permissions and notification recipients. A domain purchase alone does not complete this code work.
5. Verify an inquiry is saved even if sending fails, queued messages recover after temporary failures, and repeated processing does not normally produce repeated emails. Check successful delivery and simulated bounce/complaint handling; distinguish provider acceptance from recipient-server delivery in status reporting.
6. Receive test messages in external mailboxes and inspect headers for `SPF=pass`, `DKIM=pass`, and `DMARC=pass`. Confirm replies reach the monitored mailbox. Record verification evidence, account ownership, renewal responsibility, and the operating procedure in the handoff without storing credentials here.

Authentication improves trust and deliverability; it does not guarantee inbox placement. Keep this requirement marked **pending SRCA domain provisioning and email integration** until the checks above pass.
