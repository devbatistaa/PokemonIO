#!/usr/bin/env bash
# Script de configuração automática para VPS Ubuntu / Debian (x86_64 e ARM64 / Oracle Cloud)
# Instala Node.js, dependências gráficas do Chromium/Electron e desktop leve (XFCE + XRDP)
set -e

if [ "$(id -u)" != "0" ]; then
  echo "Por favor, execute este script como root ou usando sudo:"
  echo "sudo bash setup-vps-linux.sh"
  exit 1
fi

echo "=================================================="
echo "  Configurando VPS para PokéIdle Central          "
echo "=================================================="

echo "[1/4] Atualizando pacotes do sistema..."
apt-get update -y
DEBIAN_FRONTEND=noninteractive apt-get upgrade -y

echo "[2/4] Instalando dependências do Chromium, Electron e Git..."
DEBIAN_FRONTEND=noninteractive apt-get install -y \
  curl git build-essential \
  libgtk-3-0 libnotify4 libnss3 libxss1 libxtst6 xdg-utils \
  libatspi2.0-0 libuuid1 libsecret-1-0 libasound2 libgbm1 \
  libdrm2 libxcomposite1 libxdamage1 libxrandr2 libxkbcommon0 \
  libpango-1.0-0 libpangocairo-1.0-0 dbus-x11

echo "[3/4] Instalando Node.js LTS..."
if ! command -v node >/dev/null 2>&1; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  DEBIAN_FRONTEND=noninteractive apt-get install -y nodejs
fi
echo "Node.js versão: $(node -v)"
echo "NPM versão: $(npm -v)"

echo "[4/4] Instalando ambiente gráfico leve (XFCE4) e Acesso Remoto (XRDP)..."
DEBIAN_FRONTEND=noninteractive apt-get install -y xfce4 xfce4-goodies xrdp

# Configura o XRDP para iniciar o XFCE
echo "xfce4-session" > /etc/skel/.xsession
if [ -n "$SUDO_USER" ] && [ "$SUDO_USER" != "root" ]; then
  echo "xfce4-session" > /home/"$SUDO_USER"/.xsession
  chown "$SUDO_USER":"$SUDO_USER" /home/"$SUDO_USER"/.xsession
fi
echo "xfce4-session" > /root/.xsession

# Ajusta permissões do XRDP
adduser xrdp ssl-cert 2>/dev/null || true
systemctl enable xrdp
systemctl restart xrdp

# Libera a porta 3389 no firewall se existir UFW ou iptables
if command -v ufw >/dev/null 2>&1; then
  ufw allow 3389/tcp || true
fi
iptables -I INPUT -p tcp --dport 3389 -j ACCEPT 2>/dev/null || true

echo "=================================================="
echo "  Instalação concluída com sucesso!               "
echo "=================================================="
echo ""
echo "Como acessar e rodar o PokéIdle Central:"
echo "1. No seu PC Windows, abra 'Conexão de Área de Trabalho Remota'."
echo "2. Conecte no IP da VPS com o usuário e senha da máquina."
echo "3. Dentro da área de trabalho remota, abra o Terminal e execute:"
echo "     ./ABRIR.sh"
echo ""
