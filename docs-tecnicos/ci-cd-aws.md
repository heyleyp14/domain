# CI/CD on GitHub Actions + AWS

Production URL: **https://www.ferreteriamurano3dferreteriamu.tech**

```
browser ──► CloudFront (HTTPS, ACM certificate)
              ├── /*      ──► S3 bucket (React build, private through OAC)
              └── /api/*  ──► EC2 ec2-ferreteria :80 (nginx ──► authcore / domain) ──► RDS
```

## Pipelines

| Repository | Workflow | Trigger | What it does |
|---|---|---|---|
| `domain` | `ci.yml` | PR and push to `main` | `mvn verify` (Java 17) and frontend lint, unit tests and build (Node 24) |
| `domain` | `deploy.yml` | CI green on `main`, or manual | Frontend: build → S3 → CloudFront invalidation. Backend: SSM runs `scripts/aws/desplegar-servidor.sh domain <sha>` on the EC2, then a smoke test |
| `authcore` | `ci.yml` | PR and push to `main` | `gradlew check` (Java 21) against a MySQL 8.4 service container |
| `authcore` | `deploy.yml` | CI green on `main`, or manual | SSM runs `scripts/aws/desplegar-servidor.sh authcore <sha>` (from this repository's checkout on the server), then a smoke test |

Both deploy workflows share the `deploy-production` concurrency group per repository, so two deploys of the same repository never overlap.

## Authentication: no secrets in GitHub

- GitHub Actions assumes the IAM role `ferreteria-github-deploy` through **OIDC**. The trust policy only accepts `repo:heyleyp14/domain:ref:refs/heads/main` and `repo:heyleyp14/authcore:ref:refs/heads/main`.
- The role can only: write to the front bucket, invalidate the distribution, and send `AWS-RunShellScript` to `i-07bd6b4c8070440d6`.
- The backend is deployed through **AWS Systems Manager (SSM)**, not SSH. The EC2 has the instance profile `ferreteria-ec2-ssm` (`AmazonSSMManagedInstanceCore`). No `.pem` key is stored anywhere.

## Server layout

- Code: `~/ferreteria/authcore` and `~/ferreteria/domain`, cloned from `heyleyp14/*` (branch `main`).
- Compose project `pi`; files selected by `COMPOSE_FILE` in `~/.bashrc` (`docker-compose.yml:docker-compose.prod.yml:docker-compose.rds.yml:docker-compose.aws.yml`). These overlays and `.env` exist only on the server:
  - `docker-compose.rds.yml`: points authcore and domain to Amazon RDS.
  - `docker-compose.aws.yml`: turns the `frontend` service into a plain `nginx:1.27-alpine` that only proxies `/api/*` (config in `~/ferreteria/nginx-api.conf`; any other path returns 404). The React app is no longer served from the EC2.
- Security group `seg-ec2-ferreteria`: port 80 is open only to the AWS-managed CloudFront origin-facing prefix list (`pl-b6a144df`); port 22 only to the admin IP. The EC2 cannot be reached directly over HTTP.
- Previous code (from the `Juan-88/*` repositories) is kept in `~/ferreteria-juan88-20261207`.

## Rollback

- Code: re-run `deploy.yml` manually on an earlier commit, or revert on `main`.
- Databases: manual snapshots `pre-heyleyp14-db-authcore1-20261207` and `pre-heyleyp14-db-domain-20261207` were taken before switching to these repositories.

## AWS resources

| Resource | Identifier |
|---|---|
| S3 bucket | `ferreteria-murano3d-front-329756216620` |
| CloudFront distribution | `E9UM6RZ0DDO2Q` (`d33d5dmmh6k8fz.cloudfront.net`) |
| CloudFront function (SPA fallback) | `ferreteria-spa-rewrite` |
| ACM certificate (us-east-1) | `bc2e8d13-35aa-42d3-ae1a-fd985515f747` |
| IAM roles | `ferreteria-github-deploy`, `ferreteria-ec2-ssm` |

DNS is hosted at get.tech: `www` is a CNAME to the CloudFront domain.
