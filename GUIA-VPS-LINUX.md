# Guia Completo: Rodando o PokéIdle Central 24h em VPS Linux Gratuita (Oracle Cloud / Ubuntu)

Este guia ensina como hospedar e rodar o PokéIdle Central 24 horas por dia em um servidor na nuvem sem precisar deixar o seu computador pessoal ligado.

---

## 1. O que foi modificado no aplicativo para funcionar 100% no Linux?

O aplicativo já possuía a estrutura base para Linux, mas realizamos melhorias essenciais para ambientes de servidor:
1. **Suporte para execução como root no `ABRIR.sh`**:
   - Em servidores Linux/VPS, é comum operar como usuário `root`. O Chromium/Electron bloqueia execução como root por padrão a menos que a flag `--no-sandbox` seja passada. O script `ABRIR.sh` agora detecta automaticamente e aplica a flag necessária.
2. **Fallback automático de rede no Painel Celular (`src/painel-celular.js`)**:
   - Servidores em nuvem não costumam ter IPs locais padrão (como `192.168.x.x`). O servidor do celular agora se adapta e vincula diretamente ao IP do **Tailscale** caso uma interface local física não exista.
3. **Script de Instalação Automática (`setup-vps-linux.sh`)**:
   - Criamos um script que baixa e configura Node.js 20 LTS, todas as bibliotecas gráficas do Electron/Chromium, o ambiente leve XFCE4 e o servidor XRDP com apenas um comando.

---

## 2. Passo a Passo: Configuração na Nuvem (Ex: Oracle Cloud Free Tier)

### Passo A: Criar a Máquina Virtual (VM)
1. Crie sua conta gratuita na [Oracle Cloud Free Tier](https://www.oracle.com/cloud/free/).
2. No painel da Oracle, vá em **Compute > Instances > Create Instance**.
3. Escolha:
   * **Image**: Ubuntu 22.04 ou 24.04 LTS.
   * **Shape**: 
     * Opção 1 (Melhor): **Ampere ARM (VM.Standard.A1.Flex)** com 2 a 4 OCPUs e 8 a 16 GB RAM (totalmente gratuita).
     * Opção 2: **AMD (VM.Standard.E2.1.Micro)** com 1 GB RAM (gratuita, mas pode ficar apertada para 4 contas).
4. Baixe sua chave SSH privada (`.key`) e clique em **Create**.

### Passo B: Liberar a Porta de Acesso Remoto (3389)
No painel da Oracle:
1. Vá na sua instância > clique na sua **Subnet** > clique na **Default Security List**.
2. Clique em **Add Ingress Rules**:
   * **Source CIDR**: `0.0.0.0/0`
   * **IP Protocol**: `TCP`
   * **Destination Port Range**: `3389`
   * Clique em **Add Ingress Rules**.

---

## 3. Configuração Inicial no Servidor (SSH)

Conecte-se na sua VPS via terminal/PowerShell com sua chave:
```bash
ssh -i sua-chave.key ubuntu@IP_DA_SUA_VPS
```

Dentro da máquina, defina uma senha para o usuário `ubuntu` (usada no login do Windows Remoto):
```bash
sudo passwd ubuntu
```
*(Digite uma senha segura e confirme)*

Em seguida, transfira a pasta do projeto (ou clone via git) e execute o script de instalação automática:
```bash
cd Pokemon
sudo bash setup-vps-linux.sh
```
O script fará o download e a configuração completa de todos os pacotes.

---

## 4. Conectando pela Conexão de Área de Trabalho Remota do Windows

1. No seu PC Windows de casa, aperte a tecla **Windows**, digite **Conexão de Área de Trabalho Remota** (ou `mstsc.exe`) e abra.
2. No campo **Computador**, coloque o **IP público da sua VPS** e clique em **Conectar**.
3. Na tela de login que abrir:
   * **Session**: `Xorg`
   * **username**: `ubuntu`
   * **password**: a senha que você definiu no `sudo passwd ubuntu`.
4. Uma área de trabalho leve (XFCE) abrirá na sua tela.

---

## 5. Abrindo o PokéIdle Central na VPS

Na área de trabalho remota da VPS:
1. Abra o **Terminal** do XFCE.
2. Navegue até a pasta do jogo e inicie:
   ```bash
   cd Pokemon
   ./ABRIR.sh
   ```
3. O app abrirá normalmente com a interface idêntica ao Windows.
4. Faça o login nas suas **4 contas** (resolvendo qualquer captcha do Cloudflare que apareça pela primeira vez no novo IP).
5. Ative as rotinas desejadas (Top Catch, Hunts, Sniper, etc.).

---

## 6. Monitorando 24h pelo Celular via Tailscale

Para não precisar nem abrir a Área de Trabalho Remota no dia a dia:
1. Instale o [Tailscale](https://tailscale.com/) na VPS:
   ```bash
   curl -fsSL https://tailscale.com/install.sh | sh
   sudo tailscale up
   ```
2. Instale o app do Tailscale no seu celular com a mesma conta.
3. No PokéIdle Central da VPS, vá na aba **Config** e ligue o **Painel no Celular**.
4. Escaneie o QR Code ou use o link `http://100.x.x.x:47740` no navegador do celular.

Pronto! Você pode **fechar a janela da Conexão de Área de Trabalho Remota** no seu PC. A máquina na nuvem continuará executando as 4 contas e você controla tudo diretamente da palma da sua mão.
