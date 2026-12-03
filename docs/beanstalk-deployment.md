# Elastic Beanstalk deployment

The GitHub Actions workflow runs the existing test suite against an isolated
PostgreSQL service on pull requests and pushes. After the checks pass on
`main`, it packages the tracked commit and deploys it to an existing Elastic
Beanstalk environment. The bundle excludes untracked files, including `.env`
and `.env.admin`.

The workflow targets `srca-site-env` in us-east-1. Its AWS OIDC role trusts
only the `main` branch of `Reece-Bunnage/INTEX-SRCA` and has permissions for
the SRCA application, environment and artifact prefix. AWS identifiers in
the workflow are not credentials. The Beanstalk environment needs its own instance profile, network
access to Aurora, and the app's database settings; never place the admin
database credentials in the application environment or GitHub repository.
Store the app's database password in an AWS-managed secret and configure the
Beanstalk environment to inject it. The local `127.0.0.1` tunnel and local CA
file path do not work on Beanstalk instances. For Aurora in us-east-1, set
`DB_HOST` to the cluster endpoint, `DB_SSL=true`, and
`DB_SSL_CA_FILE=certs/rds-us-east-1-bundle.pem`. The bundle is AWS's public
regional RDS trust bundle; it contains public CA certificates, not credentials.

Configure HTTPS before staff sign-in is available publicly. Verify the app can
connect to Aurora and that inquiry submissions and staff access work after
deployment. `/health` checks only whether the web process responds; it does
not check the database. SQL migrations are not run by this workflow. The load
balancer's HTTP listener redirects to HTTPS; the included nginx configuration
also redirects HTTP forwarded to the application if the listener is reset.
