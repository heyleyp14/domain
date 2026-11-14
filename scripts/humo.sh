#!/usr/bin/env bash
# Prueba de humo de punta a punta (HU-1 a HU-12) para Ferretería Ambiente Murano 3D
# Uso: ./scripts/humo.sh [--evidencia]
#   Sin argumentos: imprime solo en pantalla (stdout/stderr)
#   --evidencia: escribe un archivo NUEVO scripts/evidencia/humo-AAAA-MM-DD_HHMMSS.txt
# Requiere: curl, jq, pdftotext (poppler-utils), docker compose up

set -euo pipefail

# Parsear argumentos
EVIDENCIA_MODE=false
for arg in "$@"; do
    case "$arg" in
        --evidencia) EVIDENCIA_MODE=true ;;
        *) echo "Uso: $0 [--evidencia]" >&2; exit 1 ;;
    esac
done

# Cargar variables de entorno desde .env (en la raíz del domain/)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${SCRIPT_DIR}/../.env"
if [[ -f "$ENV_FILE" ]]; then
    set -a
    # shellcheck disable=SC1090
    source "$ENV_FILE"
    set +a
fi

# Configuración
AUTHCORE="${AUTHCORE:-http://localhost:8081}"
DOMAIN="${DOMAIN:-http://localhost:8085}"

# Configurar salida de evidencia solo si se pide
if [[ "$EVIDENCIA_MODE" == true ]]; then
    EVIDENCIA_DIR="scripts/evidencia"
    mkdir -p "$EVIDENCIA_DIR"
    FECHA="$(date '+%Y-%m-%d_%H%M%S')"
    EVIDENCIA_FILE="$EVIDENCIA_DIR/humo-$FECHA.txt"
    # log escribe a archivo Y a consola
    log() {
        echo "$*" | tee -a "$EVIDENCIA_FILE"
    }
else
    # log escribe solo a consola
    log() {
        echo "$*"
    }
fi

# Función para paso OK
ok() {
    log "OK $1"
}

# Función para fallar
fail() {
    log "FAIL $1: $2"
    exit 1
}

# Función para hacer request y validar código HTTP
# Uso: http_code <esperado> <método> <url> [<datos>] [<headers...>]
http_code() {
    local expected="$1"; shift
    local method="$1"; shift
    local url="$1"; shift
    local data="${1:-}"; shift
    local headers=("$@")
    local curl_cmd=(curl -s -w "\n%{http_code}" -X "$method" "$url")
    if [[ -n "$data" ]]; then
        curl_cmd+=(-H "Content-Type: application/json" -d "$data")
    fi
    for h in "${headers[@]}"; do
        curl_cmd+=(-H "$h")
    done
    local response
    response="$("${curl_cmd[@]}")"
    local code
    code="$(echo "$response" | tail -n1)"
    local body
    body="$(echo "$response" | head -n-1)"
    if [[ "$code" != "$expected" ]]; then
        echo "Código esperado: $expected, recibido: $code" >&2
        echo "Respuesta: $body" >&2
        return 1
    fi
    echo "$body"
    return 0
}

# Descarga un PDF a un archivo y valida código HTTP y cabecera %PDF.
# Uso: descargar_pdf <url> <token> <archivo>
# Los PDF son binarios: pasarlos por una variable de bash borra los bytes nulos, y con
# pipefail un "echo | head" sobre más de 64 KB falla aunque el PDF esté bien.
descargar_pdf() {
    local url="$1" token="$2" archivo="$3" code
    code="$(curl -s -o "$archivo" -w '%{http_code}' -H "Authorization: Bearer $token" "$url")"
    if [[ "$code" != "200" ]]; then
        echo "Código esperado: 200, recibido: $code" >&2
        return 1
    fi
    [[ "$(head -c 4 "$archivo")" == "%PDF" ]]
}

# Verificar dependencias
for cmd in curl jq pdftotext openssl; do
    if ! command -v "$cmd" &>/dev/null; then
        fail "DEPENDENCIA" "Falta $cmd"
    fi
done

log "=== Prueba de humo Ferretería Ambiente Murano 3D ==="
log "Fecha: $(date)"
log "AUTHCORE: $AUTHCORE"
log "DOMAIN: $DOMAIN"
log ""

# ============================================================
# HU-1: Registro de usuario
# ============================================================
log "--- HU-1: Registro ---"
VENDEDOR="vendedor-$RANDOM"
# Clave aleatoria en cada corrida: este usuario recibe el rol ADMIN en HU-3 y no hay endpoint
# para borrarlo, así que una clave fija y pública dejaría un administrador abierto en el servidor.
PASS_VENDEDOR="V$(openssl rand -hex 12)"

body=$(http_code 201 POST "$AUTHCORE/api/auth/register" "{\"username\":\"$VENDEDOR\",\"password\":\"$PASS_VENDEDOR\"}") || fail "HU-1 registro" "No se pudo crear usuario"
echo "$body" | jq -e '.id and .username' >/dev/null || fail "HU-1 registro" "Respuesta inválida: $body"
ok "HU-1 registro (201)"

# Repetido debe dar 409
http_code 409 POST "$AUTHCORE/api/auth/register" "{\"username\":\"$VENDEDOR\",\"password\":\"$PASS_VENDEDOR\"}" >/dev/null || fail "HU-1 duplicado" "Usuario repetido no dio 409"
ok "HU-1 duplicado (409)"

# ============================================================
# HU-2: Login
# ============================================================
log "--- HU-2: Login ---"
body=$(http_code 200 POST "$AUTHCORE/api/auth/login" "{\"username\":\"$VENDEDOR\",\"password\":\"$PASS_VENDEDOR\"}") || fail "HU-2 login" "Login falló"
TOKEN_VENDEDOR=$(echo "$body" | jq -r '.token')
[[ -n "$TOKEN_VENDEDOR" && "$TOKEN_VENDEDOR" != "null" ]] || fail "HU-2 login" "Token vacío"
ok "HU-2 login correcto (200, token)"

# Clave errónea -> 401
http_code 401 POST "$AUTHCORE/api/auth/login" "{\"username\":\"$VENDEDOR\",\"password\":\"wrong\"}" >/dev/null || fail "HU-2 clave errónea" "No dio 401"
ok "HU-2 clave errónea (401)"

# Usuario inexistente -> 401 (mismo mensaje)
http_code 401 POST "$AUTHCORE/api/auth/login" "{\"username\":\"noexiste-$RANDOM\",\"password\":\"wrong\"}" >/dev/null || fail "HU-2 usuario inexistente" "No dio 401"
ok "HU-2 usuario inexistente (401)"

# ============================================================
# HU-3: Roles (ADMIN)
# ============================================================
log "--- HU-3: Roles ---"
if [[ -z "${ADMIN_PASSWORD:-}" ]]; then
    fail "HU-3 admin login" "Variable ADMIN_PASSWORD no definida en el entorno"
fi
ADMIN_PASS="$ADMIN_PASSWORD"

# Login admin
body=$(http_code 200 POST "$AUTHCORE/api/auth/login" "{\"username\":\"admin\",\"password\":\"$ADMIN_PASS\"}") || fail "HU-3 admin login" "No se pudo loguear admin"
TOKEN_ADMIN=$(echo "$body" | jq -r '.token')
[[ -n "$TOKEN_ADMIN" && "$TOKEN_ADMIN" != "null" ]] || fail "HU-3 admin login" "Token admin vacío"
ok "HU-3 admin login (200)"

# Obtener ID del vendedor
# La lista es paginada: { total, pagina, tamano, totalPaginas, usuarios: [...] }
body=$(http_code 200 GET "$AUTHCORE/api/auth/users?tamano=100" "" "Authorization: Bearer $TOKEN_ADMIN") || fail "HU-3 listar usuarios" "No se pudo listar usuarios"
VENDEDOR_ID=$(echo "$body" | jq -r --arg u "$VENDEDOR" '.usuarios[] | select(.username==$u) | .id')
[[ -n "$VENDEDOR_ID" && "$VENDEDOR_ID" != "null" ]] || fail "HU-3 ID vendedor" "No se encontró ID del vendedor"
ok "HU-3 listar usuarios (200)"

# Asignar rol ADMIN al vendedor
http_code 204 POST "$AUTHCORE/api/auth/users/$VENDEDOR_ID/roles" '{"role":"ADMIN"}' "Authorization: Bearer $TOKEN_ADMIN" >/dev/null || fail "HU-3 asignar ADMIN" "No se pudo asignar rol"
ok "HU-3 asignar ADMIN (204)"

# Verificar que aparece en la lista con el rol
body=$(http_code 200 GET "$AUTHCORE/api/auth/users?tamano=100" "" "Authorization: Bearer $TOKEN_ADMIN") || fail "HU-3 verificar rol" "No se pudo listar usuarios tras asignar"
echo "$body" | jq -e --arg u "$VENDEDOR" '.usuarios[] | select(.username==$u) | .roles[] | select(.=="ADMIN")' >/dev/null || fail "HU-3 verificar rol" "Rol ADMIN no aparece en lista"
ok "HU-3 rol ADMIN visible en lista"

# USER intentando asignar rol -> 403
http_code 403 POST "$AUTHCORE/api/auth/users/$VENDEDOR_ID/roles" '{"role":"ADMIN"}' "Authorization: Bearer $TOKEN_VENDEDOR" >/dev/null || fail "HU-3 USER asignar" "USER no dio 403 al asignar rol"
ok "HU-3 USER asignar rol (403)"

# ID inexistente -> 404
http_code 404 POST "$AUTHCORE/api/auth/users/999999/roles" '{"role":"ADMIN"}' "Authorization: Bearer $TOKEN_ADMIN" >/dev/null || fail "HU-3 ID inexistente" "ID inexistente no dio 404"
ok "HU-3 ID inexistente (404)"

# ============================================================
# HU-4 y HU-6: Autenticación y autorización en domain
# ============================================================
log "--- HU-4/HU-6: Auth en domain ---"

# Sin token -> 401
http_code 401 GET "$DOMAIN/api/productos" >/dev/null || fail "HU-4 sin token" "Sin token no dio 401"
ok "HU-4 sin token (401)"

# Token alterado -> 401
http_code 401 GET "$DOMAIN/api/productos" "" "Authorization: Bearer token.invalido.falso" >/dev/null || fail "HU-4 token alterado" "Token alterado no dio 401"
ok "HU-4 token alterado (401)"

# USER GET -> 200
http_code 200 GET "$DOMAIN/api/productos" "" "Authorization: Bearer $TOKEN_VENDEDOR" >/dev/null || fail "HU-6 USER GET" "USER GET no dio 200"
ok "HU-6 USER GET productos (200)"

# USER POST -> 403
http_code 403 POST "$DOMAIN/api/productos" '{"codigo":"TEST","nombre":"Test","precioBase":100,"aplicaIva":true,"stockInicial":10,"proveedorId":1}' "Authorization: Bearer $TOKEN_VENDEDOR" >/dev/null || fail "HU-6 USER POST" "USER POST no dio 403"
ok "HU-6 USER POST productos (403)"

# ============================================================
# HU-8: Catálogo (ADMIN)
# ============================================================
log "--- HU-8: Catálogo ---"

# Crear proveedor
PROVEEDOR_NOMBRE="Proveedor Test $RANDOM"
body=$(http_code 201 POST "$DOMAIN/api/proveedores" "{\"nombre\":\"$PROVEEDOR_NOMBRE\",\"telefono\":\"3000000000\",\"correo\":\"test@example.com\",\"direccion\":\"Calle 1\"}" "Authorization: Bearer $TOKEN_ADMIN") || fail "HU-8 crear proveedor" "No se pudo crear proveedor"
PROVEEDOR_ID=$(echo "$body" | jq -r '.id')
[[ -n "$PROVEEDOR_ID" && "$PROVEEDOR_ID" != "null" ]] || fail "HU-8 proveedor ID" "ID de proveedor vacío"
ok "HU-8 crear proveedor (201)"

# Crear producto
PRODUCTO_COD="TEST-$RANDOM"
body=$(http_code 201 POST "$DOMAIN/api/productos" "{\"codigo\":\"$PRODUCTO_COD\",\"nombre\":\"Producto Test\",\"precioBase\":10000,\"aplicaIva\":true,\"stockInicial\":50,\"proveedorId\":$PROVEEDOR_ID}" "Authorization: Bearer $TOKEN_ADMIN") || fail "HU-8 crear producto" "No se pudo crear producto"
ok "HU-8 crear producto (201)"

# Código repetido -> 409
http_code 409 POST "$DOMAIN/api/productos" "{\"codigo\":\"$PRODUCTO_COD\",\"nombre\":\"Otro\",\"precioBase\":100,\"aplicaIva\":true,\"stockInicial\":1,\"proveedorId\":$PROVEEDOR_ID}" "Authorization: Bearer $TOKEN_ADMIN" >/dev/null || fail "HU-8 código repetido" "Código repetido no dio 409"
ok "HU-8 código repetido (409)"

# Precio negativo -> 400
http_code 400 POST "$DOMAIN/api/productos" "{\"codigo\":\"NEG-$RANDOM\",\"nombre\":\"Negativo\",\"precioBase\":-1,\"aplicaIva\":true,\"stockInicial\":1,\"proveedorId\":$PROVEEDOR_ID}" "Authorization: Bearer $TOKEN_ADMIN" >/dev/null || fail "HU-8 precio negativo" "Precio negativo no dio 400"
ok "HU-8 precio negativo (400)"

# Búsqueda ?q=
body=$(http_code 200 GET "$DOMAIN/api/productos?q=$PRODUCTO_COD" "" "Authorization: Bearer $TOKEN_ADMIN") || fail "HU-8 búsqueda" "Búsqueda falló"
echo "$body" | jq -e --arg c "$PRODUCTO_COD" '.productos[] | select(.codigo==$c)' >/dev/null || fail "HU-8 búsqueda" "Producto no encontrado en búsqueda"
ok "HU-8 búsqueda por código (200)"

# Desactivar producto (POST /api/productos/{codigo}/desactivar)
http_code 200 POST "$DOMAIN/api/productos/$PRODUCTO_COD/desactivar" "" "Authorization: Bearer $TOKEN_ADMIN" >/dev/null || fail "HU-8 desactivar" "No se pudo desactivar producto"
ok "HU-8 desactivar producto (200)"

# Verificar desactivado
body=$(http_code 200 GET "$DOMAIN/api/productos?q=$PRODUCTO_COD" "" "Authorization: Bearer $TOKEN_ADMIN")
echo "$body" | jq -e '.productos[0].activo == false' >/dev/null || fail "HU-8 verificar desactivado" "Producto no está desactivado"
ok "HU-8 verificado desactivado"

# Reactivar producto (POST /api/productos/{codigo}/activar)
http_code 200 POST "$DOMAIN/api/productos/$PRODUCTO_COD/activar" "" "Authorization: Bearer $TOKEN_ADMIN" >/dev/null || fail "HU-8 reactivar" "No se pudo reactivar producto"
ok "HU-8 reactivar producto (200)"

# Verificar reactivado
body=$(http_code 200 GET "$DOMAIN/api/productos?q=$PRODUCTO_COD" "" "Authorization: Bearer $TOKEN_ADMIN")
echo "$body" | jq -e '.productos[0].activo == true' >/dev/null || fail "HU-8 verificar reactivado" "Producto no está activo"
ok "HU-8 verificado reactivado"

# ============================================================
# HU-9: Ventas y facturas (USER)
# ============================================================
log "--- HU-9: Ventas y facturas ---"

# Necesitamos un producto con stock para vender
# Crear otro producto con stock
PRODUCTO_VENTA_COD="VENTA-$RANDOM"
body=$(http_code 201 POST "$DOMAIN/api/productos" "{\"codigo\":\"$PRODUCTO_VENTA_COD\",\"nombre\":\"Producto Venta\",\"precioBase\":50000,\"aplicaIva\":true,\"stockInicial\":10,\"proveedorId\":$PROVEEDOR_ID}" "Authorization: Bearer $TOKEN_ADMIN") || fail "HU-9 crear producto venta" "No se pudo crear producto para venta"
ok "HU-9 crear producto para venta (201)"

# Obtener ID del producto
body=$(http_code 200 GET "$DOMAIN/api/productos?q=$PRODUCTO_VENTA_COD" "" "Authorization: Bearer $TOKEN_ADMIN")
PRODUCTO_VENTA_ID=$(echo "$body" | jq -r '.productos[0].id')
STOCK_INICIAL=$(echo "$body" | jq -r '.productos[0].stock')
ok "HU-9 stock inicial: $STOCK_INICIAL"

# USER vende 2 unidades
body=$(http_code 201 POST "$DOMAIN/api/facturas" "{\"clienteNombre\":\"Cliente Test\",\"clienteDireccion\":\"Calle 123\",\"clienteTelefono\":\"3001112233\",\"items\":[{\"codigo\":\"$PRODUCTO_VENTA_COD\",\"cantidad\":2}]}" "Authorization: Bearer $TOKEN_VENDEDOR") || fail "HU-9 venta" "Venta falló"
NUMERO_FACTURA=$(echo "$body" | jq -r '.numero')
TOTAL_FACTURA=$(echo "$body" | jq -r '.total')
[[ -n "$NUMERO_FACTURA" && "$NUMERO_FACTURA" != "null" ]] || fail "HU-9 número factura" "Número de factura vacío"
ok "HU-9 venta exitosa (201, $NUMERO_FACTURA)"

# Verificar stock bajó 2
body=$(http_code 200 GET "$DOMAIN/api/productos?q=$PRODUCTO_VENTA_COD" "" "Authorization: Bearer $TOKEN_VENDEDOR")
STOCK_DESPUES=$(echo "$body" | jq -r '.productos[0].stock')
if [[ "$STOCK_DESPUES" -ne $((STOCK_INICIAL - 2)) ]]; then
    fail "HU-9 stock" "Stock no bajó correctamente: era $STOCK_INICIAL, ahora $STOCK_DESPUES"
fi
ok "HU-9 stock decrementado ($STOCK_DESPUES)"

# Vender más del stock -> 409
body=$(http_code 409 POST "$DOMAIN/api/facturas" "{\"clienteNombre\":\"Cliente Test\",\"clienteDireccion\":\"Calle 123\",\"clienteTelefono\":\"3001112233\",\"items\":[{\"codigo\":\"$PRODUCTO_VENTA_COD\",\"cantidad\":100}]}" "Authorization: Bearer $TOKEN_VENDEDOR") || fail "HU-9 stock insuficiente" "Venta con stock insuficiente no dio 409"
# Verificar que el stock NO cambió
body=$(http_code 200 GET "$DOMAIN/api/productos?q=$PRODUCTO_VENTA_COD" "" "Authorization: Bearer $TOKEN_VENDEDOR")
STOCK_IGUAL=$(echo "$body" | jq -r '.productos[0].stock')
if [[ "$STOCK_IGUAL" -ne "$STOCK_DESPUES" ]]; then
    fail "HU-9 stock no consumido" "Stock cambió tras venta fallida: era $STOCK_DESPUES, ahora $STOCK_IGUAL"
fi
ok "HU-9 stock insuficiente (409, stock intacto)"

# PDF de la factura
PDF_TMP=$(mktemp --suffix=.pdf)
descargar_pdf "$DOMAIN/api/facturas/$NUMERO_FACTURA/pdf" "$TOKEN_VENDEDOR" "$PDF_TMP" || { rm -f "$PDF_TMP"; fail "HU-9 PDF" "No se pudo descargar el PDF o no empieza con %PDF"; }
rm -f "$PDF_TMP"
ok "HU-9 PDF factura (%PDF)"

# ADMIN anula con motivo (POST /api/facturas/{numero}/anulacion)
body=$(http_code 200 POST "$DOMAIN/api/facturas/$NUMERO_FACTURA/anulacion" '{"motivo":"Prueba de anulación"}' "Authorization: Bearer $TOKEN_ADMIN") || fail "HU-9 anular" "Anulación falló"
echo "$body" | jq -e '.estado == "ANULADA"' >/dev/null || fail "HU-9 estado anulada" "Estado no es ANULADA"
ok "HU-9 anular factura (200, ANULADA)"

# Verificar stock volvió
body=$(http_code 200 GET "$DOMAIN/api/productos?q=$PRODUCTO_VENTA_COD" "" "Authorization: Bearer $TOKEN_VENDEDOR")
STOCK_RESTAURADO=$(echo "$body" | jq -r '.productos[0].stock')
if [[ "$STOCK_RESTAURADO" -ne "$STOCK_INICIAL" ]]; then
    fail "HU-9 stock restaurado" "Stock no volvió al original: era $STOCK_INICIAL, ahora $STOCK_RESTAURADO"
fi
ok "HU-9 stock restaurado ($STOCK_RESTAURADO)"

# Anular de nuevo -> 409
http_code 409 POST "$DOMAIN/api/facturas/$NUMERO_FACTURA/anulacion" '{"motivo":"Otra vez"}' "Authorization: Bearer $TOKEN_ADMIN" >/dev/null || fail "HU-9 anular doble" "Segunda anulación no dio 409"
ok "HU-9 anular doble (409)"

# USER intenta anular -> 403
http_code 403 POST "$DOMAIN/api/facturas/$NUMERO_FACTURA/anulacion" '{"motivo":"USER"}' "Authorization: Bearer $TOKEN_VENDEDOR" >/dev/null || fail "HU-9 USER anular" "USER anular no dio 403"
ok "HU-9 USER anular (403)"

# ============================================================
# HU-10: Compras (ADMIN)
# ============================================================
log "--- HU-10: Compras ---"

# Registrar compra
# El servidor valida las fechas en hora de Bogotá; en una EC2 (UTC) "date" adelanta el día desde las 19:00.
FECHA_HOY=$(TZ=America/Bogota date '+%Y-%m-%d')
body=$(http_code 201 POST "$DOMAIN/api/compras" "{\"proveedorId\":$PROVEEDOR_ID,\"fecha\":\"$FECHA_HOY\",\"items\":[{\"codigo\":\"$PRODUCTO_VENTA_COD\",\"cantidad\":5,\"precioCompra\":30000}]}" "Authorization: Bearer $TOKEN_ADMIN") || fail "HU-10 compra" "Compra falló"
CODIGO_COMPRA=$(echo "$body" | jq -r '.codigo')
[[ -n "$CODIGO_COMPRA" && "$CODIGO_COMPRA" != "null" ]] || fail "HU-10 código compra" "Código de compra vacío"
ok "HU-10 compra registrada (201, $CODIGO_COMPRA)"

# Verificar stock subió
body=$(http_code 200 GET "$DOMAIN/api/productos?q=$PRODUCTO_VENTA_COD" "" "Authorization: Bearer $TOKEN_ADMIN")
STOCK_TRAS_COMPRA=$(echo "$body" | jq -r '.productos[0].stock')
if [[ "$STOCK_TRAS_COMPRA" -ne $((STOCK_INICIAL + 5)) ]]; then
    fail "HU-10 stock subió" "Stock no subió correctamente: era $STOCK_INICIAL, ahora $STOCK_TRAS_COMPRA"
fi
ok "HU-10 stock incrementado ($STOCK_TRAS_COMPRA)"

# Filtros de fecha: en PostgreSQL un parámetro de fecha sin tipo daba 500 (H2 no lo detecta)
body=$(http_code 200 GET "$DOMAIN/api/compras?desde=$FECHA_HOY&hasta=$FECHA_HOY&producto=$PRODUCTO_VENTA_COD" "" "Authorization: Bearer $TOKEN_ADMIN") || fail "HU-10 filtro fechas" "Listar compras con desde/hasta no dio 200"
echo "$body" | jq -e --arg c "$CODIGO_COMPRA" '.compras[] | select(.codigo==$c)' >/dev/null || fail "HU-10 filtro fechas" "La compra de hoy no aparece al filtrar por fecha"
body=$(http_code 200 GET "$DOMAIN/api/compras?desde=2000-01-01&hasta=2000-01-02" "" "Authorization: Bearer $TOKEN_ADMIN") || fail "HU-10 filtro fechas" "Rango sin compras no dio 200"
[[ "$(echo "$body" | jq -r '.total')" == "0" ]] || fail "HU-10 filtro fechas" "Un rango sin compras devolvió resultados"
ok "HU-10 filtro por fechas (200)"

# Fecha futura -> 400
FECHA_FUTURA=$(TZ=America/Bogota date -d '+1 day' '+%Y-%m-%d')
http_code 400 POST "$DOMAIN/api/compras" "{\"proveedorId\":$PROVEEDOR_ID,\"fecha\":\"$FECHA_FUTURA\",\"items\":[{\"codigo\":\"$PRODUCTO_VENTA_COD\",\"cantidad\":1,\"precioCompra\":10000}]}" "Authorization: Bearer $TOKEN_ADMIN" >/dev/null || fail "HU-10 fecha futura" "Fecha futura no dio 400"
ok "HU-10 fecha futura (400)"

# USER intenta compra -> 403
http_code 403 POST "$DOMAIN/api/compras" "{\"proveedorId\":$PROVEEDOR_ID,\"fecha\":\"$FECHA_HOY\",\"items\":[{\"codigo\":\"$PRODUCTO_VENTA_COD\",\"cantidad\":1,\"precioCompra\":10000}]}" "Authorization: Bearer $TOKEN_VENDEDOR" >/dev/null || fail "HU-10 USER compra" "USER compra no dio 403"
ok "HU-10 USER compra (403)"

# ============================================================
# HU-11: Comparación de precios (ADMIN)
# ============================================================
log "--- HU-11: Comparación de precios ---"

# Crear segundo proveedor
PROVEEDOR2_NOMBRE="Proveedor2-$RANDOM"
body=$(http_code 201 POST "$DOMAIN/api/proveedores" "{\"nombre\":\"$PROVEEDOR2_NOMBRE\",\"telefono\":\"3000000001\",\"correo\":\"test2@example.com\",\"direccion\":\"Calle 2\"}" "Authorization: Bearer $TOKEN_ADMIN") || fail "HU-11 prov2" "No se pudo crear segundo proveedor"
PROVEEDOR2_ID=$(echo "$body" | jq -r '.id')
ok "HU-11 crear segundo proveedor (201)"

# Crear segundo producto para comparar
PRODUCTO_COMP_COD="COMP-$RANDOM"
body=$(http_code 201 POST "$DOMAIN/api/productos" "{\"codigo\":\"$PRODUCTO_COMP_COD\",\"nombre\":\"Producto Comparar\",\"precioBase\":20000,\"aplicaIva\":true,\"stockInicial\":0,\"proveedorId\":$PROVEEDOR_ID}" "Authorization: Bearer $TOKEN_ADMIN") || fail "HU-11 prod comparar" "No se pudo crear producto para comparar"
ok "HU-11 crear producto comparar (201)"

# Registrar compra del mismo producto en proveedor 1 (precio mayor)
body=$(http_code 201 POST "$DOMAIN/api/compras" "{\"proveedorId\":$PROVEEDOR_ID,\"fecha\":\"$FECHA_HOY\",\"items\":[{\"codigo\":\"$PRODUCTO_COMP_COD\",\"cantidad\":5,\"precioCompra\":20000}]}" "Authorization: Bearer $TOKEN_ADMIN") || fail "HU-11 compra prov1" "Compra en proveedor 1 falló"
ok "HU-11 compra proveedor 1 (201)"

# Registrar compra del mismo producto en proveedor 2 con precio menor
body=$(http_code 201 POST "$DOMAIN/api/compras" "{\"proveedorId\":$PROVEEDOR2_ID,\"fecha\":\"$FECHA_HOY\",\"items\":[{\"codigo\":\"$PRODUCTO_COMP_COD\",\"cantidad\":10,\"precioCompra\":15000}]}" "Authorization: Bearer $TOKEN_ADMIN") || fail "HU-11 compra prov2" "Compra en proveedor 2 falló"
ok "HU-11 compra proveedor 2 (201)"

# Comparar precios
body=$(http_code 200 GET "$DOMAIN/api/productos/$PRODUCTO_COMP_COD/comparacion-precios" "" "Authorization: Bearer $TOKEN_ADMIN") || fail "HU-11 comparar" "Comparación falló"
echo "$body" | jq -e '.ofertas | length == 2' >/dev/null || fail "HU-11 dos ofertas" "No hay dos ofertas"
# Verificar que se marca el menor
echo "$body" | jq -e '.ofertas[] | select(.esMenor == true)' >/dev/null || fail "HU-11 menor precio" "No se marca el menor precio"
ok "HU-11 comparación con dos proveedores (menor marcado)"

# Producto sin compras -> 200 con mensaje
PRODUCTO_SIN_COMP_COD="SINCOMP-$RANDOM"
body=$(http_code 201 POST "$DOMAIN/api/productos" "{\"codigo\":\"$PRODUCTO_SIN_COMP_COD\",\"nombre\":\"Sin Compras\",\"precioBase\":10000,\"aplicaIva\":true,\"stockInicial\":0,\"proveedorId\":$PROVEEDOR_ID}" "Authorization: Bearer $TOKEN_ADMIN") || fail "HU-11 prod sin compras" "No se pudo crear producto sin compras"
body=$(http_code 200 GET "$DOMAIN/api/productos/$PRODUCTO_SIN_COMP_COD/comparacion-precios" "" "Authorization: Bearer $TOKEN_ADMIN") || fail "HU-11 sin compras request" "Request falló"
echo "$body" | jq -e '.mensaje == "Este producto aún no tiene compras registradas"' >/dev/null || fail "HU-11 sin compras mensaje" "Mensaje incorrecto: $(echo "$body" | jq -r '.mensaje')"
ok "HU-11 producto sin compras (200, mensaje)"

# Producto inexistente -> 404
http_code 404 GET "$DOMAIN/api/productos/INEXISTENTE/comparacion-precios" "" "Authorization: Bearer $TOKEN_ADMIN" >/dev/null || fail "HU-11 inexistente" "Producto inexistente no dio 404"
ok "HU-11 producto inexistente (404)"

# ============================================================
# HU-12: Reporte diario (ADMIN)
# ============================================================
log "--- HU-12: Reporte diario ---"

# Reporte de hoy
body=$(http_code 200 GET "$DOMAIN/api/reportes/ventas-diarias?fecha=$FECHA_HOY" "" "Authorization: Bearer $TOKEN_ADMIN") || fail "HU-12 reporte hoy" "Reporte de hoy falló"
echo "$body" | jq -e '.fecha' >/dev/null || fail "HU-12 fecha" "Sin fecha en reporte"
ok "HU-12 reporte diario (200)"

# PDF del reporte
PDF_TMP=$(mktemp --suffix=.pdf)
descargar_pdf "$DOMAIN/api/reportes/ventas-diarias/pdf?fecha=$FECHA_HOY" "$TOKEN_ADMIN" "$PDF_TMP" || { rm -f "$PDF_TMP"; fail "HU-12 PDF reporte" "No se pudo descargar el PDF del reporte o no empieza con %PDF"; }
rm -f "$PDF_TMP"
ok "HU-12 PDF reporte (%PDF)"

# Fecha inválida -> 400
http_code 400 GET "$DOMAIN/api/reportes/ventas-diarias?fecha=invalida" "" "Authorization: Bearer $TOKEN_ADMIN" >/dev/null || fail "HU-12 fecha inválida" "Fecha inválida no dio 400"
ok "HU-12 fecha inválida (400)"

# USER pide reporte -> 403
http_code 403 GET "$DOMAIN/api/reportes/ventas-diarias?fecha=$FECHA_HOY" "" "Authorization: Bearer $TOKEN_VENDEDOR" >/dev/null || fail "HU-12 USER reporte" "USER reporte no dio 403"
ok "HU-12 USER reporte (403)"

# ============================================================
# Consistencia (RNF-09): total en JSON == total en PDF
# ============================================================
log "--- RNF-09: Consistencia JSON/PDF ---"

# Obtener total del JSON de la factura (usar la factura anulada)
body=$(http_code 200 GET "$DOMAIN/api/facturas/$NUMERO_FACTURA" "" "Authorization: Bearer $TOKEN_ADMIN")
TOTAL_JSON=$(echo "$body" | jq -r '.total')

# Extraer total del PDF (formato colombiano: 119.000,00)
PDF_TMP=$(mktemp --suffix=.pdf)
descargar_pdf "$DOMAIN/api/facturas/$NUMERO_FACTURA/pdf" "$TOKEN_ADMIN" "$PDF_TMP" || { rm -f "$PDF_TMP"; fail "RNF-09 PDF" "No se pudo descargar el PDF de la factura"; }
TEXTO_PDF=$(pdftotext "$PDF_TMP" -)
rm -f "$PDF_TMP"

# La factura imprime "Total" y el monto en celdas separadas, así que se busca el monto exacto:
# el total del JSON (2380.00) se convierte a formato colombiano (2.380,00) y debe aparecer en el PDF.
TOTAL_FIJO=$(LC_ALL=C printf '%.2f' "$TOTAL_JSON")
ENTERO=$(cut -d. -f1 <<<"$TOTAL_FIJO")
DECIMALES=$(cut -d. -f2 <<<"$TOTAL_FIJO")
ESPERADO="$(sed -E ':a;s/([0-9])([0-9]{3})($|\.)/\1.\2\3/;ta' <<<"$ENTERO"),$DECIMALES"
TOTAL_PDF_COLOMBIANO=$(grep -oF -- "$ESPERADO" <<<"$TEXTO_PDF" | head -n1 || true)
TOTAL_PDF_NORMALIZADO=$(sed 's/\.//g; s/,/./' <<<"$TOTAL_PDF_COLOMBIANO")

log "Total JSON: $TOTAL_JSON"
log "Total PDF (colombiano): $TOTAL_PDF_COLOMBIANO"
log "Total PDF (normalizado): $TOTAL_PDF_NORMALIZADO"

# Comparar
if [[ -n "$TOTAL_PDF_COLOMBIANO" && "$TOTAL_FIJO" == "$TOTAL_PDF_NORMALIZADO" ]]; then
    ok "RNF-09 total JSON ($TOTAL_JSON) == total PDF ($TOTAL_PDF_COLOMBIANO)"
else
    fail "RNF-09 consistencia" "Total JSON ($TOTAL_JSON) != total PDF normalizado ($TOTAL_PDF_NORMALIZADO)"
fi

log ""
log "=== TODAS LAS PRUEBAS PASARON ==="
if [[ "$EVIDENCIA_MODE" == true ]]; then
    log "Evidencia guardada en: $EVIDENCIA_FILE"
fi
exit 0