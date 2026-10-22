#!/usr/bin/env bash
set -euo pipefail

TIPPECANOE_VERSION="${TIPPECANOE_VERSION:-2.79.0}"
PMTILES_VERSION="${PMTILES_VERSION:-1.28.0}"
# Pinned integrity values. Change them together with the versions above.
# go-pmtiles publishes no checksums file for v1.28.0; these sha256 values were computed from the
# release assets on 2026-10-22 (trust-on-first-use) and are verified on every install.
TIPPECANOE_COMMIT="${TIPPECANOE_COMMIT:-68ab8dcc229f95b8b25877697d5e8d66783af503}"
PMTILES_SHA256_X86_64="${PMTILES_SHA256_X86_64:-35c33b3881fabf2669f85455bd38e8102d76acd58802d7f310164e2bab1a5e23}"
PMTILES_SHA256_ARM64="${PMTILES_SHA256_ARM64:-f21c4d61812ddf0c209ad642dd5d8b9744ca9513fdc7d40c09ef91e92f792840}"
# Expected major versions for apt-provided tools (Ubuntu 24.04: GDAL 3.8, osmium-tool 1.16;
# Debian 13: GDAL 3.10, osmium-tool 1.18). --check requires the major to match exactly.
GDAL_MAJOR="${GDAL_MAJOR:-3}"
OSMIUM_MAJOR="${OSMIUM_MAJOR:-1}"
MYSQL2SQLITE_COMMIT="d14d22ad7029cdf4d11825ee3c96922e8fbb0122"
MYSQL2SQLITE_SHA256="2c8bcdb6bb9f46714dc5dab5177bc84bd939a67331b733a6d3a648b5eb587a70"
LOCAL_BIN="${HOME}/.local/bin"
TOOLS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/tools"
MYSQL2SQLITE_PATH="${TOOLS_DIR}/mysql2sqlite"
export PATH="${LOCAL_BIN}:${PATH}"

MODE="install"
WRITE_MANIFEST=0
SUDO=()

usage() {
  cat <<'EOF'
用法 / Usage: bash scripts/setup-tools.sh [--check] [--help]

默认模式 / Default:
  Install osmium-tool, gdal-bin, sqlite3, jq, unzip, build tools,
  tippecanoe (from felt/tippecanoe) and the go-pmtiles CLI.

  Also downloads mysql2sqlite (dumblob/mysql2sqlite, MIT) to tools/mysql2sqlite.

  Environment overrides:
    TIPPECANOE_VERSION  default 2.79.0
    PMTILES_VERSION     default 1.28.0

--check   打印各工具版本；缺一个或版本不符（tippecanoe/pmtiles 严格相等，gdal/osmium 主版本）则以非 0 退出。
--manifest  与 --check 同用：把工具版本写入 data-raw/MANIFEST.json 的 tools 字段。
          Print each tool version; exit 1 if any tool is missing or has the wrong version.
--help    显示本帮助 / Show this help.
EOF
}

if ((EUID != 0)) && command -v sudo >/dev/null 2>&1; then
  SUDO=(sudo)
fi

install_packages() {
  local packages=(
    osmium-tool
    gdal-bin
    sqlite3
    jq
    unzip
    build-essential
    libsqlite3-dev
    zlib1g-dev
    git
    curl
  )
  local missing=()

  if ! command -v apt-get >/dev/null 2>&1; then
    echo "error: apt-get not found; this script supports Debian/Ubuntu." >&2
    exit 1
  fi

  local package
  for package in "${packages[@]}"; do
    if ! dpkg -s "${package}" >/dev/null 2>&1; then
      missing+=("${package}")
    fi
  done

  if ((${#missing[@]} == 0)); then
    echo "apt packages: already installed"
    return 0
  fi

  if ((EUID != 0)) && ((${#SUDO[@]} == 0)); then
    echo "error: root or sudo is required to install apt packages." >&2
    exit 1
  fi

  echo "apt packages: installing ${missing[*]}"
  "${SUDO[@]}" apt-get update
  "${SUDO[@]}" apt-get install -y "${missing[@]}"
}

install_tippecanoe() {
  if tippecanoe_version_ok; then
    echo "tippecanoe: ${TIPPECANOE_VERSION} already installed"
    return 0
  fi
  if command -v tippecanoe >/dev/null 2>&1; then
    echo "tippecanoe: installed version $(numeric_version tippecanoe) != ${TIPPECANOE_VERSION}; rebuilding pinned version"
  fi

  local tmp
  tmp="$(mktemp -d)"
  echo "tippecanoe: building ${TIPPECANOE_VERSION} in ${tmp}"

  git clone --depth 1 --branch "${TIPPECANOE_VERSION}" \
    https://github.com/felt/tippecanoe "${tmp}/tippecanoe"
  local head
  head="$(git -C "${tmp}/tippecanoe" rev-parse HEAD)"
  if [[ "${head}" != "${TIPPECANOE_COMMIT}" ]]; then
    echo "error: tippecanoe tag ${TIPPECANOE_VERSION} resolved to ${head}, expected ${TIPPECANOE_COMMIT}" >&2
    rm -rf "${tmp}"
    exit 1
  fi
  echo "tippecanoe: source commit ${head} verified"
  make -C "${tmp}/tippecanoe" -j"$(nproc)"

  if ((EUID == 0)); then
    make -C "${tmp}/tippecanoe" install
  elif ((${#SUDO[@]} > 0)); then
    "${SUDO[@]}" make -C "${tmp}/tippecanoe" install
  else
    make -C "${tmp}/tippecanoe" install PREFIX="${HOME}/.local"
    echo "note: ${LOCAL_BIN} must be on PATH to use tippecanoe." >&2
  fi

  rm -rf "${tmp}"
}

install_pmtiles() {
  if pmtiles_version_ok; then
    echo "pmtiles: ${PMTILES_VERSION} already installed"
    return 0
  fi
  if command -v pmtiles >/dev/null 2>&1; then
    echo "pmtiles: installed version $(numeric_version pmtiles) != ${PMTILES_VERSION}; reinstalling pinned version"
  fi

  local machine
  machine="$(uname -m)"
  local asset expected_sha
  case "${machine}" in
    x86_64 | amd64)
      asset="go-pmtiles_${PMTILES_VERSION}_Linux_x86_64.tar.gz"
      expected_sha="${PMTILES_SHA256_X86_64}"
      ;;
    aarch64 | arm64)
      asset="go-pmtiles_${PMTILES_VERSION}_Linux_arm64.tar.gz"
      expected_sha="${PMTILES_SHA256_ARM64}"
      ;;
    *)
      echo "error: unsupported architecture for go-pmtiles: ${machine}" >&2
      exit 1
      ;;
  esac

  local tmp
  tmp="$(mktemp -d)"
  local url
  url="https://github.com/protomaps/go-pmtiles/releases/download/v${PMTILES_VERSION}/${asset}"
  echo "pmtiles: downloading ${url}"

  curl -fsSL "${url}" -o "${tmp}/${asset}"
  local actual_sha
  actual_sha="$(sha256sum "${tmp}/${asset}" | awk '{print $1}')"
  if [[ "${actual_sha}" != "${expected_sha}" ]]; then
    echo "error: sha256 mismatch for ${asset}: got ${actual_sha}, expected ${expected_sha}" >&2
    rm -rf "${tmp}"
    exit 1
  fi
  echo "pmtiles: sha256 ${actual_sha} verified"
  tar -xzf "${tmp}/${asset}" -C "${tmp}"

  local binary="${tmp}/pmtiles"
  if [[ ! -f "${binary}" ]]; then
    binary="$(find "${tmp}" -type f -name pmtiles -print -quit)"
  fi
  if [[ -z "${binary}" ]]; then
    echo "error: pmtiles binary not found in ${asset}" >&2
    exit 1
  fi

  if ((EUID == 0)); then
    install -m 0755 "${binary}" /usr/local/bin/pmtiles
  elif ((${#SUDO[@]} > 0)); then
    "${SUDO[@]}" install -m 0755 "${binary}" /usr/local/bin/pmtiles
  else
    mkdir -p "${LOCAL_BIN}"
    install -m 0755 "${binary}" "${LOCAL_BIN}/pmtiles"
    echo "note: ${LOCAL_BIN} must be on PATH to use pmtiles." >&2
  fi

  rm -rf "${tmp}"
}

install_mysql2sqlite() {
  mkdir -p "${TOOLS_DIR}"

  local actual=""
  if [[ -f "${MYSQL2SQLITE_PATH}" ]]; then
    actual="$(sha256sum "${MYSQL2SQLITE_PATH}" | awk '{print $1}')"
    if [[ "${actual}" == "${MYSQL2SQLITE_SHA256}" ]]; then
      echo "mysql2sqlite: already installed"
      return 0
    fi
    echo "mysql2sqlite: existing file has wrong sha256; replacing"
  fi

  local url
  url="https://raw.githubusercontent.com/dumblob/mysql2sqlite/${MYSQL2SQLITE_COMMIT}/mysql2sqlite"
  local tmp
  tmp="$(mktemp)"
  echo "mysql2sqlite: downloading ${url}"
  curl -fsSL "${url}" -o "${tmp}"

  actual="$(sha256sum "${tmp}" | awk '{print $1}')"
  if [[ "${actual}" != "${MYSQL2SQLITE_SHA256}" ]]; then
    rm -f "${tmp}"
    echo "error: mysql2sqlite sha256 mismatch: expected ${MYSQL2SQLITE_SHA256}, got ${actual}" >&2
    exit 1
  fi

  install -m 0755 "${tmp}" "${MYSQL2SQLITE_PATH}"
  rm -f "${tmp}"
  echo "mysql2sqlite: installed ${MYSQL2SQLITE_COMMIT:0:8}"
}

version_of() {
  local name="$1"
  case "${name}" in
    osmium) { osmium --version 2>&1 || true; } | head -n 1 ;;
    ogr2ogr) ogr2ogr --version ;;
    sqlite3) sqlite3 --version ;;
    jq) jq --version ;;
    unzip) { unzip -v 2>&1 || true; } | head -n 1 ;;
    tippecanoe) tippecanoe --version 2>&1 ;;
    pmtiles) pmtiles version ;;
    awk) { awk -W version 2>&1 || awk --version 2>&1 || command -v awk; } | head -n 1 ;;
    *) echo "unknown" ;;
  esac
}

# Numeric version (x.y.z) reported by a tool, or empty if it cannot be determined.
numeric_version() {
  local name="$1"
  { version_of "${name}" 2>/dev/null || true; } | grep -oE '[0-9]+\.[0-9]+(\.[0-9]+)?' | head -n 1
}

tippecanoe_version_ok() {
  command -v tippecanoe >/dev/null 2>&1 && [[ "$(numeric_version tippecanoe)" == "${TIPPECANOE_VERSION}" ]]
}

pmtiles_version_ok() {
  command -v pmtiles >/dev/null 2>&1 && [[ "$(numeric_version pmtiles)" == "${PMTILES_VERSION}" ]]
}

# Prints "ok" or a mismatch description for tools with a pinned (exact) or major-only expectation.
version_status() {
  local name="$1" actual
  actual="$(numeric_version "${name}")"
  case "${name}" in
    tippecanoe)
      [[ "${actual}" == "${TIPPECANOE_VERSION}" ]] && echo ok || echo "expected ${TIPPECANOE_VERSION}, got ${actual:-unknown}" ;;
    pmtiles)
      [[ "${actual}" == "${PMTILES_VERSION}" ]] && echo ok || echo "expected ${PMTILES_VERSION}, got ${actual:-unknown}" ;;
    ogr2ogr)
      [[ "${actual%%.*}" == "${GDAL_MAJOR}" ]] && echo ok || echo "expected GDAL major ${GDAL_MAJOR}, got ${actual:-unknown}" ;;
    osmium)
      [[ "${actual%%.*}" == "${OSMIUM_MAJOR}" ]] && echo ok || echo "expected osmium major ${OSMIUM_MAJOR}, got ${actual:-unknown}" ;;
    *) echo ok ;;
  esac
}

check_mysql2sqlite() {
  if [[ ! -f "${MYSQL2SQLITE_PATH}" ]]; then
    printf 'mysql2sqlite: MISSING\n'
    return 1
  fi

  local actual
  actual="$(sha256sum "${MYSQL2SQLITE_PATH}" | awk '{print $1}')"
  if [[ "${actual}" != "${MYSQL2SQLITE_SHA256}" ]]; then
    printf 'mysql2sqlite: MISMATCH (expected %s, got %s)\n' "${MYSQL2SQLITE_SHA256}" "${actual}"
    return 1
  fi

  printf 'mysql2sqlite: %s sha256 ok\n' "${MYSQL2SQLITE_COMMIT:0:8}"
}

check_tools() {
  local tools=(osmium ogr2ogr sqlite3 jq unzip tippecanoe pmtiles awk)
  local failed=0
  local name output status

  for name in "${tools[@]}"; do
    if command -v "${name}" >/dev/null 2>&1; then
      output="$(version_of "${name}" 2>&1)" || output="unknown"
      status="$(version_status "${name}")"
      if [[ "${status}" == "ok" ]]; then
        printf '%s: %s\n' "${name}" "${output}"
      else
        printf '%s: VERSION MISMATCH (%s) — %s\n' "${name}" "${status}" "${output}"
        failed=1
      fi
    else
      printf '%s: MISSING\n' "${name}"
      failed=1
    fi
  done

  if ! check_mysql2sqlite; then
    failed=1
  fi

  if ((failed != 0)); then
    echo "setup-tools: check failed — 先运行 bash scripts/setup-tools.sh (run bash scripts/setup-tools.sh first)" >&2
  fi
  return "${failed}"
}

# Records tool versions in data-raw/MANIFEST.json under "tools" (round-2 A8).
write_manifest() {
  local root manifest tmp
  root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
  manifest="${root}/data-raw/MANIFEST.json"
  mkdir -p "${root}/data-raw"
  [[ -s "${manifest}" ]] || echo '{}' >"${manifest}"
  tmp="$(mktemp)"
  jq --arg osmium "$(numeric_version osmium)" \
    --arg gdal "$(numeric_version ogr2ogr)" \
    --arg sqlite3 "$(numeric_version sqlite3)" \
    --arg jq "$(numeric_version jq)" \
    --arg tippecanoe "$(numeric_version tippecanoe)" \
    --arg tippecanoeCommit "${TIPPECANOE_COMMIT}" \
    --arg pmtiles "$(numeric_version pmtiles)" \
    --arg mysql2sqlite "${MYSQL2SQLITE_COMMIT}" \
    --arg mysql2sqliteSha256 "${MYSQL2SQLITE_SHA256}" \
    '.tools = { osmium: $osmium, gdal: $gdal, sqlite3: $sqlite3, jq: $jq,
                tippecanoe: $tippecanoe, tippecanoeCommit: $tippecanoeCommit,
                pmtiles: $pmtiles, mysql2sqlite: $mysql2sqlite,
                mysql2sqliteSha256: $mysql2sqliteSha256 }' \
    "${manifest}" >"${tmp}"
  mv "${tmp}" "${manifest}"
  echo "setup-tools: wrote tool versions to ${manifest}"
}

while (($# > 0)); do
  case "$1" in
    --check)
      MODE="check"
      shift
      ;;
    --manifest)
      WRITE_MANIFEST=1
      shift
      ;;
    --help | -h)
      usage
      exit 0
      ;;
    *)
      echo "error: unknown option: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

if [[ "${MODE}" == "check" ]]; then
  if check_tools; then
    if ((WRITE_MANIFEST == 1)); then
      write_manifest
    fi
    exit 0
  fi
  exit 1
fi

install_packages
install_tippecanoe
install_pmtiles
install_mysql2sqlite
check_tools
