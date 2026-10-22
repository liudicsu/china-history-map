#!/usr/bin/env bash
set -euo pipefail

TIPPECANOE_VERSION="${TIPPECANOE_VERSION:-2.79.0}"
PMTILES_VERSION="${PMTILES_VERSION:-1.28.0}"
LOCAL_BIN="${HOME}/.local/bin"
export PATH="${LOCAL_BIN}:${PATH}"

MODE="install"
SUDO=()

usage() {
  cat <<'EOF'
用法 / Usage: bash scripts/setup-tools.sh [--check] [--help]

默认模式 / Default:
  Install osmium-tool, gdal-bin, sqlite3, jq, unzip, build tools,
  tippecanoe (from felt/tippecanoe) and the go-pmtiles CLI.

  Environment overrides:
    TIPPECANOE_VERSION  default 2.79.0
    PMTILES_VERSION     default 1.28.0

--check   打印各工具版本；缺一个则以非 0 退出。
          Print each tool version; exit 1 if any tool is missing.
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
  if command -v tippecanoe >/dev/null 2>&1; then
    echo "tippecanoe: already installed"
    return 0
  fi

  local tmp
  tmp="$(mktemp -d)"
  echo "tippecanoe: building ${TIPPECANOE_VERSION} in ${tmp}"

  git clone --depth 1 --branch "${TIPPECANOE_VERSION}" \
    https://github.com/felt/tippecanoe "${tmp}/tippecanoe"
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
  if command -v pmtiles >/dev/null 2>&1; then
    echo "pmtiles: already installed"
    return 0
  fi

  local machine
  machine="$(uname -m)"
  local asset
  case "${machine}" in
    x86_64 | amd64)
      asset="go-pmtiles_${PMTILES_VERSION}_Linux_x86_64.tar.gz"
      ;;
    aarch64 | arm64)
      asset="go-pmtiles_${PMTILES_VERSION}_Linux_arm64.tar.gz"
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
    *) echo "unknown" ;;
  esac
}

check_tools() {
  local tools=(osmium ogr2ogr sqlite3 jq unzip tippecanoe pmtiles)
  local missing=0
  local name
  local output

  for name in "${tools[@]}"; do
    if command -v "${name}" >/dev/null 2>&1; then
      output="$(version_of "${name}" 2>&1)" || output="unknown"
      printf '%s: %s\n' "${name}" "${output}"
    else
      printf '%s: MISSING\n' "${name}"
      missing=1
    fi
  done

  return "${missing}"
}

while (($# > 0)); do
  case "$1" in
    --check)
      MODE="check"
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
    exit 0
  fi
  exit 1
fi

install_packages
install_tippecanoe
install_pmtiles
check_tools
