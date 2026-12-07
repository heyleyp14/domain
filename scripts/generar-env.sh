#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$ROOT/.env"

if [[ -e "$ENV_FILE" ]]; then
  echo ".env already exists; leaving it untouched."
  exit 0
fi

# 36 random bytes -> 48 base64 characters, within the 32-63 byte range.
JWT_SECRET="$(openssl rand -base64 36)"
JWT_SECRET_BASE64="$(printf '%s' "$JWT_SECRET" | base64 -w0)"
MYSQL_ROOT_PASSWORD="$(openssl rand -hex 16)"
MYSQL_PASSWORD="$(openssl rand -hex 16)"
POSTGRES_PASSWORD="$(openssl rand -hex 16)"
MYSQL_DATABASE="authcoredb"
MYSQL_USER="authcore"
POSTGRES_DB="ferreteria"
POSTGRES_USER="ferreteria"
# AdminBootstrapRunner hardcodes this password (D2); AuthCore ignores the variable for now.
ADMIN_PASSWORD="admin123"
# Correo del administrador. Recibe el código para promover a otro usuario a ADMIN.
# Debe ser un buzón real si quieres probar la promoción con código por correo.
ADMIN_EMAIL=
# SMTP para verificar el correo del auto-registro y enviar el código de promoción.
# Sin MAIL_HOST/USERNAME/PASSWORD el registro crea la cuenta pero no puede enviar el enlace,
# y la promoción a ADMIN queda bloqueada con un aviso claro.
MAIL_HOST=
MAIL_PORT=587
MAIL_USERNAME=
MAIL_PASSWORD=
MAIL_FROM=
MAIL_VERIFICATION_URL=http://localhost:8080/verificar-correo

umask 077
cat > "$ENV_FILE" <<EOF
JWT_SECRET=$JWT_SECRET
JWT_SECRET_BASE64=$JWT_SECRET_BASE64
MYSQL_ROOT_PASSWORD=$MYSQL_ROOT_PASSWORD
MYSQL_DATABASE=$MYSQL_DATABASE
MYSQL_USER=$MYSQL_USER
MYSQL_PASSWORD=$MYSQL_PASSWORD
POSTGRES_DB=$POSTGRES_DB
POSTGRES_USER=$POSTGRES_USER
POSTGRES_PASSWORD=$POSTGRES_PASSWORD
ADMIN_PASSWORD=$ADMIN_PASSWORD
ADMIN_EMAIL=$ADMIN_EMAIL
MAIL_HOST=$MAIL_HOST
MAIL_PORT=$MAIL_PORT
MAIL_USERNAME=$MAIL_USERNAME
MAIL_PASSWORD=$MAIL_PASSWORD
MAIL_FROM=$MAIL_FROM
MAIL_VERIFICATION_URL=$MAIL_VERIFICATION_URL
NEGOCIO_NOMBRE="Ferretería Ambiente Murano 3D"
NEGOCIO_NIT=
NEGOCIO_DIRECCION=
NEGOCIO_TELEFONO=
NEGOCIO_CIUDAD=Cúcuta
# Cloudinary. Opcion recomendada: la URL firmada.
CLOUDINARY_URL=
# Alternativa sin secret (preset unsigned): nombre de la nube y preset.
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_UPLOAD_PRESET=
EOF

echo "Created $ENV_FILE"
