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

Google sign-in uses `GOOGLE_CLIENT_ID` and `GOOGLE_REDIRECT_URI`
(`https://srca-5.4-01.is404.net/staff/sign-in/google/callback`) as plain
environment properties. `GOOGLE_CLIENT_SECRET` comes from the `client_secret`
key of the Secrets Manager secret `srca/google-oauth`, injected through
`aws:elasticbeanstalk:application:environmentsecrets` like `DB_PASSWORD`. The
instance role `srca-beanstalk-instance-role` may read it through the inline
policy `ReadSrcaGoogleOAuthSecret`.

Inquiry triage reads `GEMINI_API_KEY` from the `api_key` key of the secret
`srca/gemini` (inline policy `ReadSrcaGeminiKey`); `GEMINI_MODEL` is a plain
environment property.

Two-step sign-in reads `MFA_ENCRYPTION_KEY` from the `encryption_key` key of
the secret `srca/mfa` (inline policy `ReadSrcaMfaKey` on the same role). Local
`.env` files must use the same key, because they share the AWS database.

Configure HTTPS before staff sign-in is available publicly. Verify the app can
connect to Aurora and that inquiry submissions and staff access work after
deployment. `/health` checks only whether the web process responds; it does
not check the database. SQL migrations are not run by this workflow. The load
balancer's HTTP listener redirects to HTTPS; the included nginx configuration
also redirects HTTP forwarded to the application if the listener is reset.

## Deployment role repair

The GitHub role `srca-github-beanstalk-deploy` uses the existing inline policy
`DeploySrcaOnly` plus the supplemental inline policy `ManageSrcaRuntimeVersions`.
The supplemental policy is recorded in
[`iam/srca-github-beanstalk-runtime-policy.json`](iam/srca-github-beanstalk-runtime-policy.json).
It grants `s3:DeleteObject` only for this environment's internal runtime files
(including version manifests), `s3:PutObjectAcl` only for the `srca/` source bundle prefix, and
reading the region, bucket policy, and bucket ACL only for the Beanstalk
artifact bucket. It also allows
reading this application's metadata and versions and describing resources in
the exact environment CloudFormation stack. `DescribeStackResources` (plural)
is a separate permission from `DescribeStackResource`. Beanstalk can return an
empty version list when `DescribeApplicationVersions` is missing, which can
hide a permission problem. The S3 delete and bucket-region denials were
recorded in Beanstalk events and CloudTrail during the failed deployment of
commit `ca916d8`.

The policy also permits suspending and resuming processes on the exact SRCA
Auto Scaling group during deployment, plus reading EC2 launch templates and
their versions in us-east-1. The EC2 describe actions require `Resource: "*"`;
the region condition limits those reads. No EC2 mutation permissions are added.
The stack ARN, Auto Scaling group ARN, and S3 runtime prefix must be reviewed
if the environment is recreated.

Beanstalk also uses an application-level embedded-extension cache at
`resources/_runtime/_embedded_extensions/srca-site/` in the artifact bucket.
This differs from the environment-level `resources/environments/.../_runtime/`
prefix. The supplemental policy grants object read, write, ACL, and cleanup
access only to this application's cache prefix. A deployment using a source
bundle already processed by an administrator can succeed while a later new
bundle fails without this access. A subsequent GitHub retry identified an
explicit `s3:GetObject` denial on the application-level cache for commit
`cb1822b`; checking only environment events initially showed the generic
"Failed to deploy application" message.

After adding cache access,
[run 47022091232, attempt 4](https://github.com/Reece-Bunnage/INTEX-SRCA/actions/runs/47022091232/attempts/4)
successfully deployed `cb1822b` on December 2, 2026 (America/Denver).
The environment reported `Ready`, `Green`, and `Ok`; HTTPS `/` and `/health`
returned HTTP 200. IAM Access Analyzer reported no policy findings.

Apply the supplemental policy from the repository root using an authorized
AWS profile (the GitHub deployment role cannot edit its own policies):

```powershell
aws iam put-role-policy --role-name srca-github-beanstalk-deploy --policy-name ManageSrcaRuntimeVersions --policy-document file://docs/iam/srca-github-beanstalk-runtime-policy.json --profile srca-browser
```

If an environment update fails, the workflow's version comparison exits with
code 1 because Beanstalk has kept the previous version. Inspect the underlying
events rather than repeatedly rerunning the job:

```powershell
aws elasticbeanstalk describe-events --environment-name srca-site-env --max-records 20 --region us-east-1 --profile srca-browser
aws elasticbeanstalk describe-environment-health --environment-name srca-site-env --attribute-names All --region us-east-1 --profile srca-browser
```

CloudTrail event history can reveal access denials omitted from Beanstalk's
events; allow several minutes for those records to arrive. After a repair,
rerun the failed job and verify the deployed version, environment health, and
HTTPS responses. A successful `/health` response alone does not verify Aurora.

Verified December 2, 2026 (America/Denver):
[workflow run 47001934419, attempt 19](https://github.com/Reece-Bunnage/INTEX-SRCA/actions/runs/47001934419/attempts/19)
succeeded and deployed
`github-ca916d8065cd009a691c0556995d7f202ef3a403-47001934419-19`.
Beanstalk reported `Ready`, `Green`, and `Ok`; the site's HTTPS home page and
`/health` returned HTTP 200. IAM Access Analyzer reported no policy findings.
The test job had already passed for the same commit and was retained when
rerunning only the failed deployment job.

References: [Beanstalk user permissions](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/concepts-roles-user.html),
[AWS deployment action version visibility](https://github.com/aws-actions/aws-elasticbeanstalk-deploy#reusing-an-existing-version),
and [Beanstalk operations role permissions](https://docs.aws.amazon.com/aws-managed-policy/latest/reference/AWSElasticBeanstalkRoleCore.html).
