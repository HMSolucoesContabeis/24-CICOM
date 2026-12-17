#!/usr/bin/env bash
# Execute uma vez no Cloud Shell com a conta que administra a conta de serviço.
set -euo pipefail
project=cicom-517914
account="frota-24cicom@${project}.iam.gserviceaccount.com"
team=helitonportela-9319
pool=cicom-production
provider=cicom-production
subject="owner:$team:project:24-cicom-producao:environment:production"
condition="assertion.owner_id=='team_Q90eiixfDURZQERVUAHDK2M9' && assertion.project_id=='prj_JnPOTKKQyvCndBXFp6FrDpcaC6RT' && assertion.environment=='production' && assertion.sub=='$subject'"
number=$(gcloud projects describe "$project" --format='value(projectNumber)')
[[ $number =~ ^[0-9]{6,20}$ ]]
gcloud iam service-accounts describe "$account" --project="$project" --format='value(email)' | grep -Fx "$account"
roles=$(gcloud projects get-iam-policy "$project" --flatten="bindings[].members" --filter="bindings.members:serviceAccount:$account" --format="value(bindings.role)")
if [[ -n $roles ]]; then
  echo "A conta de serviço tem papéis de projeto. Use uma conta dedicada sem esses papéis antes de federar." >&2
  exit 1
fi
gcloud services enable iamcredentials.googleapis.com sts.googleapis.com sheets.googleapis.com --project="$project"
common=(--project="$project" --location=global)
# Um pool exclusivo evita que outro provedor possa emitir o mesmo subject.
gcloud iam workload-identity-pools create "$pool" "${common[@]}" --display-name="24 CICOM Producao"
gcloud iam workload-identity-pools providers create-oidc "$provider" "${common[@]}" \
  --workload-identity-pool="$pool" --issuer-uri="https://oidc.vercel.com/$team" \
  --allowed-audiences="https://vercel.com/$team" --attribute-mapping="google.subject=assertion.sub" \
  --attribute-condition="$condition"
gcloud iam service-accounts add-iam-policy-binding "$account" --project="$project" \
  --role=roles/iam.workloadIdentityUser \
  --member="principal://iam.googleapis.com/projects/$number/locations/global/workloadIdentityPools/$pool/subject/$subject" --format=none
echo "SHEETS_PROJECT_NUMBER=$number"
