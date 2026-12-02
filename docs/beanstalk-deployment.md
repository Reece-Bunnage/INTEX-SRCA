# Elastic Beanstalk deployment

The GitHub Actions workflow runs the existing test suite against an isolated
PostgreSQL service on pull requests and pushes. After the checks pass on
`main`, it packages the tracked commit and deploys it to an existing Elastic
Beanstalk environment. The bundle excludes untracked files, including `.env`
and `.env.admin`.

Before enabling deployment, configure a GitHub environment named `beanstalk`
with these variables:

- `AWS_REGION`: the environment's AWS region.
- `AWS_DEPLOY_ROLE_ARN`: an AWS role trusted by GitHub Actions for this repository and environment.
- `EB_APPLICATION`: the Elastic Beanstalk application name.
- `EB_ENVIRONMENT`: the Elastic Beanstalk environment name.
- `EB_BUNDLE_BUCKET`: an S3 bucket in the same region for application versions.

The role needs permissions to upload source bundles and create, deploy and
inspect application versions. Scope it to this repository and the deployment
resources. The Beanstalk environment needs its own instance profile, network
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
not check the database. SQL migrations are not run by this workflow.
